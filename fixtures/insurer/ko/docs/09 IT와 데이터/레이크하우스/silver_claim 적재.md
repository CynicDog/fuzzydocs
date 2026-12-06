---
title: 레이크하우스 silver_claim 적재
path: 09 IT와 데이터/레이크하우스/silver_claim 적재.sql
original: 09 IT and data/Lakehouse/silver_claim load.md
render: sql
dialect: spark
author: Priya Raghunathan, 선임 데이터 엔지니어
date: 2025-11-03
audience: 데이터 엔지니어링팀, Shane Mullarkey 데이터거버넌스 담당
---
-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): silver_claim 적재
--
-- 목적      보상시스템의 사고를 silver.claim(사고당 한 행, 현재 상태)으로 표준화하고, silver.claim_financial(사고별
--           월말당 한 행: 누적 지급보험금, 개별추산액, 발생손해액, 재보험 회수 예정액)을 만든다. 지급준비금
--           손해진전삼각형, gold.large_claims, gold.storm_event_claims, IFRS 17 발생사고요소(LIC) 입력값 등 하위의
--           모든 산출물이 이 두 테이블을 읽는다.
-- 작성자    Priya Raghunathan, 데이터·분석팀 선임 데이터 엔지니어
-- 작성일    2025-11-03
-- 서버      KMDW01 (Delta 기반 Spark SQL). KMCLM01의 bronze 복사본이 적재된 뒤 매일 밤 02:30 실행.
-- 원천      kmclm01.CLM.CLAIM(사고 기본), kmclm01.CLM.PAYMENT(보험금 지급), kmclm01.CLM.RESERVE_MVMT(추산액 변동)
--           (Db2 테이블의 bronze 미러, kmclm01 카탈로그로 읽음); kmfin01.ri.recovery(사고 단위 재보험 회수)
-- 적재 대상 silver.claim(MERGE), silver.claim_financial(MERGE, 마감된 최근 3개 월말을 다시 산출)
--
-- 변경 이력
--   2024-03-18  PR  최초 작성. silver.claim만, 매일 밤 전체 덮어쓰기.
--   2025-02-06  PR  재해 코드가 생기기 전에 입력된 폭풍 전담반 사고(TEAM_CD 'STM')는 EVENT_CD가 비어 있음. 2025년
--                   2월 3일~5일의 72시간 안에 발생한 사고는 STORM-FENNICK으로 표시.
--   2025-07-14  PR  개별추산액: 월중 마지막 변동을 MVMT_DT만이 아니라 MVMT_SEQ로 판정(같은 날 변동이 두 건이면
--                   아무것이나 골라졌음). 계리팀이 6월 손해진전삼각형 대사에서 발견.
--   2025-11-03  PR  덮어쓰기 대신 MERGE. ri_recoverable을 kmfin01.ri.recovery에서 가져옴. RO(재개) 상태 표준화.
--
-- 유의사항  - CLM.CLAIM에는 변경 시각 컬럼이 없어 매일 밤 테이블 전체를 비교한다. MERGE는 값이 다른 행(null 안전
--             비교 <=>)만 갱신하므로 Delta 이력을 읽기 쉽게 유지한다.
--           - 지급보험금은 잔존물·구상 회수(CLM.RECOVERY)를 차감하기 전 금액이다. 지급준비금 산출 담당이 따로
--             차감한다.
--           - 자연재해 회수액은 사고별이 아니라 재해 단위로 통보된다(ri.recovery의 claim_number가 null). 그래서
--             ri_recoverable에는 위험별(per-risk), 자동차, 배상책임, 비례재보험 회수만 담긴다.
--           - 종결 사고는 최종 금액 그대로 이후 모든 월말에 이월한다. 손해진전삼각형의 12월 31일 대각선을 빠짐없이
--             채우기 위해서다.
-- =====================================================================================================================

SET spark.sql.shuffle.partitions = 64;

-- 1. 사고 표준화. 보종은 LOB_CD에서 가져오고, 비어 있으면(2016년 시스템에서 전환된 사고) 사고번호에서 읽는다:
--    KM-MOT-2025-000123의 4~6번째 글자.
CREATE OR REPLACE TEMPORARY VIEW claim_conformed AS
SELECT TRIM(c.CLM_NO)                                              AS claim_number,
       TRIM(c.POL_NO)                                              AS policy_number,
       CASE WHEN UPPER(TRIM(c.LOB_CD)) IN ('MOT', 'HHD', 'COM', 'LIA', 'MAR') THEN UPPER(TRIM(c.LOB_CD))
            ELSE substr(c.CLM_NO, 4, 3) END                        AS line_of_business,
       c.OCRD_DT                                                   AS occurrence_date,
       c.RPTD_DT                                                   AS notification_date,
       c.CLSD_DT                                                   AS closed_date,
       CASE UPPER(TRIM(c.CLM_STAT_CD)) WHEN 'OP' THEN 'OPEN'
                                       WHEN 'CL' THEN 'CLOSED'
                                       WHEN 'RO' THEN 'REOPENED'
                                       ELSE 'UNKNOWN' END          AS status,
       TRIM(c.CAUSE_CD)                                            AS cause,
       -- 입력된 재해 코드가 있으면 그대로, 없으면 폭풍 전담반 규칙(2025-02-06 변경분)을 적용. 사고를 한 재해로
       -- 묶는 기준은 자연재해 특약의 72시간 조항이므로 기간은 2월 3일~5일.
       CASE WHEN NULLIF(TRIM(c.EVENT_CD), '') IS NOT NULL THEN UPPER(TRIM(c.EVENT_CD))
            WHEN c.TEAM_CD = 'STM' AND c.OCRD_DT BETWEEN DATE '2025-02-03' AND DATE '2025-02-05'
                 AND c.LOB_CD IN ('HHD', 'COM') THEN 'STORM-FENNICK'
            END                                                    AS event_code,
       INITCAP(TRIM(c.CNTY_NM))                                    AS county,
       -- 지점: 적하보험은 네덜란드 지점만 인수한다. BR_CD가 비어 있으면 보종으로 기본값을 정한다.
       COALESCE(NULLIF(TRIM(c.BR_CD), ''),
                CASE WHEN c.LOB_CD = 'MAR' THEN 'NL' ELSE 'IE' END) AS branch
FROM kmclm01.CLM.CLAIM AS c
WHERE c.CLM_NO RLIKE '^KM-(MOT|HHD|COM|LIA|MAR)-[0-9]{4}-[0-9]{6}$';

MERGE INTO silver.claim AS t
USING claim_conformed AS s
ON t.claim_number = s.claim_number
WHEN MATCHED AND NOT (t.status <=> s.status AND t.closed_date <=> s.closed_date AND t.event_code <=> s.event_code
                      AND t.cause <=> s.cause AND t.county <=> s.county AND t.policy_number <=> s.policy_number
                      AND t.line_of_business <=> s.line_of_business AND t.branch <=> s.branch) THEN
  UPDATE SET t.policy_number = s.policy_number, t.line_of_business = s.line_of_business,
             t.occurrence_date = s.occurrence_date, t.notification_date = s.notification_date,
             t.closed_date = s.closed_date, t.status = s.status, t.cause = s.cause,
             t.event_code = s.event_code, t.county = s.county, t.branch = s.branch
WHEN NOT MATCHED THEN
  INSERT (claim_number, policy_number, line_of_business, occurrence_date, notification_date, closed_date, status,
          cause, event_code, county, branch)
  VALUES (s.claim_number, s.policy_number, s.line_of_business, s.occurrence_date, s.notification_date,
          s.closed_date, s.status, s.cause, s.event_code, s.county, s.branch);

-- 2. 월말 기준축: 모든 사고에 대해 접수월부터 마감된 마지막 달까지 매 월말 한 행.
CREATE OR REPLACE TEMPORARY VIEW claim_month AS
SELECT TRIM(c.CLM_NO) AS claim_number, me.month_end
FROM kmclm01.CLM.CLAIM AS c
LATERAL VIEW explode(sequence(last_day(c.RPTD_DT), last_day(add_months(current_date(), -1)), interval 1 month)) me AS month_end
WHERE c.RPTD_DT <= last_day(add_months(current_date(), -1));

-- 3. 월별 지급보험금(보험금과 손해조사비 지급 모두. 보험금 지급은 전부 EUR). 6단계에서 기준축에 합친다.
CREATE OR REPLACE TEMPORARY VIEW paid_month AS
SELECT TRIM(p.CLM_NO) AS claim_number, last_day(p.PAY_DT) AS month_end, SUM(p.PAY_AMT) AS paid_in_month
FROM kmclm01.CLM.PAYMENT AS p
WHERE p.CCY_CD = 'EUR'
GROUP BY TRIM(p.CLM_NO), last_day(p.PAY_DT);

-- 4. 개별추산액: NEW_RSV_AMT는 변동 후 추산액이므로, 월말 추산액은 추산 유형(IN 보험금, EX 손해조사비)별로 그
--    달 또는 그 이전의 마지막 변동 값이다. 변동액을 합산하면 안 된다. 2025년 6월 손해진전삼각형이 어긋난 원인이
--    바로 그것이었다. 6단계에서 기준축으로 이월한다.
CREATE OR REPLACE TEMPORARY VIEW reserve_month AS
SELECT claim_number, month_end,
       MAX(CASE WHEN rsv_typ_cd = 'IN' THEN new_rsv_amt END) AS indemnity_reserve,
       MAX(CASE WHEN rsv_typ_cd = 'EX' THEN new_rsv_amt END) AS expense_reserve
FROM (SELECT TRIM(r.CLM_NO) AS claim_number, last_day(r.MVMT_DT) AS month_end, r.RSV_TYP_CD AS rsv_typ_cd,
             r.NEW_RSV_AMT AS new_rsv_amt,
             row_number() OVER (PARTITION BY r.CLM_NO, r.RSV_TYP_CD, last_day(r.MVMT_DT)
                                ORDER BY r.MVMT_DT DESC, r.MVMT_SEQ DESC) AS rn
      FROM kmclm01.CLM.RESERVE_MVMT AS r) AS last_in_month
WHERE rn = 1
GROUP BY claim_number, month_end;

-- 5. 사고 단위로 통보된 재보험 회수 예정액(위험별 XoL, 자동차·배상책임 XoL, 적하 비례재보험). 재무 서버에서
--    읽어 6단계에서 기준축으로 이월한다.
CREATE OR REPLACE TEMPORARY VIEW ri_month AS
SELECT TRIM(x.claim_number) AS claim_number, last_day(x.advised_date) AS month_end, SUM(x.recovery_eur) AS ri_in_month
FROM kmfin01.ri.recovery AS x
WHERE x.claim_number IS NOT NULL
GROUP BY TRIM(x.claim_number), last_day(x.advised_date);

-- 6. 기준축을 따라 모두 이월: 누적 지급보험금, 마지막으로 알려진 추산액(null 무시). 7단계에서
--    silver.claim_financial에 MERGE한다.
CREATE OR REPLACE TEMPORARY VIEW claim_financial_build AS
SELECT m.claim_number, m.month_end AS as_of_date,
       CAST(SUM(COALESCE(p.paid_in_month, 0)) OVER w_cum AS DECIMAL(15,2))                  AS paid_to_date,
       CAST(COALESCE(last_value(r.indemnity_reserve, true) OVER w_cum, 0)
          + COALESCE(last_value(r.expense_reserve, true) OVER w_cum, 0) AS DECIMAL(15,2))   AS case_reserve,
       CAST(SUM(COALESCE(x.ri_in_month, 0)) OVER w_cum AS DECIMAL(15,2))                    AS ri_recoverable
FROM claim_month AS m
LEFT JOIN paid_month    AS p ON p.claim_number = m.claim_number AND p.month_end = m.month_end
LEFT JOIN reserve_month AS r ON r.claim_number = m.claim_number AND r.month_end = m.month_end
LEFT JOIN ri_month      AS x ON x.claim_number = m.claim_number AND x.month_end = m.month_end
WINDOW w_cum AS (PARTITION BY m.claim_number ORDER BY m.month_end ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW);

-- 7. 마감된 최근 3개 월말만 다시 산출한다. 그 이전 달은 계리팀이 사용한 뒤로 고정한다. 고정된 달에 늦게
--    입력된 지급은 보상시스템이 기표하는 대로 다음 달 지급보험금에 나타난다.
MERGE INTO silver.claim_financial AS t
USING (SELECT claim_number, as_of_date, paid_to_date, case_reserve,
              paid_to_date + case_reserve AS incurred, ri_recoverable
       FROM claim_financial_build
       WHERE as_of_date >= last_day(add_months(current_date(), -3))) AS s
ON t.claim_number = s.claim_number AND t.as_of_date = s.as_of_date
WHEN MATCHED THEN
  UPDATE SET t.paid_to_date = s.paid_to_date, t.case_reserve = s.case_reserve, t.incurred = s.incurred,
             t.ri_recoverable = s.ri_recoverable
WHEN NOT MATCHED THEN
  INSERT (claim_number, as_of_date, paid_to_date, case_reserve, incurred, ri_recoverable)
  VALUES (s.claim_number, s.as_of_date, s.paid_to_date, s.case_reserve, s.incurred, s.ri_recoverable);
