---
title: IFRS 17 보험계약집합별 IBNR과 개별추산액 비교
path: 03 계리/SQL/지급준비금/IFRS 17 보험계약집합별 IBNR과 개별추산액.sql
original: 03 Actuarial/SQL/Reserving/IBNR by IFRS 17 group against case reserves.md
render: sql
dialect: spark
statement: select
author: Eoin Rafter, 선임 계리분석가
date: 2026-01-20
audience: Dr Padraig Lennon 계리책임자, Deirdre Folan 재무보고팀장
facts:
  - ifrs17.lic.2025
---
-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): IFRS 17 보험계약집합·사고연도별 IBNR과 개별추산액, 2025년 12월 31일
--
-- 목적      gold.ifrs17_lic_input에 배분된 IBNR의 합리성 검토. 보험계약집합(포트폴리오와 연도별 코호트)·
--           사고연도별로 IBNR을 개별추산액, 그 뒤의 미결 사고 건수와 비교하고, 입력 자료의 개별추산액을 사고
--           원장과 대사한다.
-- 작성자    Eoin Rafter, 선임 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2026-01-20
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간
-- 원천      gold.ifrs17_lic_input(평가일 2025-12-31), silver.claim(사고 기본), silver.policy(계약),
--           silver.claim_financial(사고별 손해액)
--
-- 분석 질문  IBNR은 포트폴리오·사고연도 단위로 정하고 코호트에는 발생손해액 비례로 나눈다. 그 결과 자기 사고와
--           동떨어진 IBNR을 가진 집합이 있는가. 미결 사고가 거의 없는 코호트에 큰 IBNR이 붙었거나, 개별추산액이
--           적은 곳에 음수 IBNR이 생긴 경우다. 보험계약집합을 IFRS 17 주석에 공시하기 전에 Deirdre Folan
--           재무보고팀장 쪽에서 요청했다.
--
-- 방법      - 사고의 보험계약집합: KM-, 보종, 해당 보험기간의 책임개시 연도(IFRS 17 문단 22). gold 빌드가 정한
--             방식 그대로다. 입력 자료와는 이 키와 사고연도로 조인한다.
--           - IBNR/개별추산액, 미결 사고 건당 IBNR, 전체 미지급액 중 IBNR 비중. 성숙한 사고연도라면 IBNR은
--             개별추산액의 몇 배 이내여야 한다. 자동차·배상책임 2025년은 대부분 미보고 대인 사고이므로
--             개별추산액을 넘는 것이 정상이다.
--           - 개별추산액 대사: 입력 자료와 사고 원장의 개별추산액 비교. 1유로를 넘는 차이는 불일치로 본다.
--             다만 silver.policy에 보험기간이 없는 사고(사고연도로 대체)는 예외다.
--
-- 변경 이력
--   2025-10-14  ER  2025년 9월 30일 분기 결산용 최초 작성.
--   2026-01-20  ER  연말 결산: 미결 사고 건수, 표시 항목 추가. 코호트를 gold 빌드와 같이 해당 보험기간에서 결정.
--
-- 유의사항  폭풍 페닉(Storm Fennick)의 IBNR은 가계성·기업성 재산보험 2025 사고연도에 들어 있어 발생손해액 비례로
--           2024·2025 코호트에 배분된다. 페닉의 개별추산액은 이제 작으므로 이 집합의 IBNR/개별추산액이 높은
--           것은 진전과 무관한 이유다. 표시만 하고 불일치로 보지 않는다.
-- =====================================================================================================================

WITH register AS (
    SELECT c.line_of_business                                                       AS portfolio,
           COALESCE(year(p.inception_date), year(c.occurrence_date))                AS cohort_year,
           year(c.occurrence_date)                                                  AS accident_year,
           SUM(CASE WHEN c.status IN ('OP', 'RO') THEN 1 ELSE 0 END)                AS open_claims,
           SUM(f.case_reserve)                                                      AS register_case_reserve,
           SUM(f.incurred)                                                          AS register_incurred,
           SUM(CASE WHEN c.event_code = 'STORM-FENNICK' THEN f.case_reserve ELSE 0 END) AS storm_case_reserve
    FROM silver.claim AS c
    LEFT JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-12-31'
    GROUP BY c.line_of_business, COALESCE(year(p.inception_date), year(c.occurrence_date)), year(c.occurrence_date)
)
SELECT l.group_id,
       l.accident_year,
       COALESCE(r.open_claims, 0)                                                   AS open_claims,
       ROUND(l.case_reserve, 0)                                                     AS case_reserve,
       ROUND(l.ibnr, 0)                                                             AS ibnr,
       ROUND(l.case_reserve + l.ibnr, 0)                                            AS outstanding,
       ROUND(l.ibnr / NULLIF(l.case_reserve, 0), 3)                                 AS ibnr_to_case,
       ROUND(l.ibnr / NULLIF(l.case_reserve + l.ibnr, 0), 4)                        AS ibnr_share_of_outstanding,
       ROUND(l.ibnr / NULLIF(r.open_claims, 0), 0)                                  AS ibnr_per_open_claim,
       ROUND(l.ri_share / NULLIF(l.case_reserve + l.ibnr, 0), 4)                    AS reinsurers_share,
       -- 같은 사고연도 전 코호트를 합친 포트폴리오의 IBNR/개별추산액. 이 값과 크게 다른 집합은 발생손해액 비례
       -- 배분으로 사고가 없는 곳에 IBNR이 간 것이다.
       ROUND(SUM(l.ibnr) OVER (PARTITION BY substr(l.group_id, 4, 3), l.accident_year)
             / NULLIF(SUM(l.case_reserve) OVER (PARTITION BY substr(l.group_id, 4, 3), l.accident_year), 0), 3)
                                                                                    AS portfolio_ibnr_to_case,
       ROUND(l.case_reserve - COALESCE(r.register_case_reserve, 0), 2)              AS case_reserve_difference,
       CASE WHEN abs(l.case_reserve - COALESCE(r.register_case_reserve, 0)) > 1 THEN 'Case reserve break'
            WHEN l.ibnr < 0 THEN 'Negative IBNR'
            WHEN COALESCE(r.storm_case_reserve, 0) > 0 THEN 'Includes Storm Fennick'
            WHEN l.ibnr > 0 AND COALESCE(r.open_claims, 0) = 0 THEN 'IBNR with no open claims'
            WHEN l.ibnr > 5 * l.case_reserve AND l.accident_year < 2024 THEN 'High IBNR for a mature year'
            ELSE '' END                                                             AS flag
FROM gold.ifrs17_lic_input AS l
LEFT JOIN register AS r
  ON l.group_id      = concat('KM-', r.portfolio, '-', CAST(r.cohort_year AS STRING))
 AND l.accident_year = r.accident_year
WHERE l.valuation_date = DATE '2025-12-31'
ORDER BY l.group_id, l.accident_year;

-- 승인 메모용 완전성 확인: 사고 원장의 모든 개별추산액은 입력 자료의 어느 집합엔가 들어 있어야 한다.
-- 완전 외부 조인으로 집합이 없는 원장 셀(빌드가 만들지 않은 코호트)과 뒤에 사고가 없는 집합을 함께 본다.
SELECT COALESCE(substr(l.group_id, 4, 3), r.portfolio)                              AS portfolio,
       ROUND(SUM(l.case_reserve), 0)                                                AS input_case_reserve,
       ROUND(SUM(r.register_case_reserve), 0)                                       AS register_case_reserve,
       ROUND(SUM(l.ibnr), 0)                                                        AS input_ibnr,
       SUM(CASE WHEN l.group_id IS NULL THEN 1 ELSE 0 END)                          AS register_cells_without_group,
       SUM(CASE WHEN r.portfolio IS NULL THEN 1 ELSE 0 END)                         AS groups_without_claims
FROM (SELECT * FROM gold.ifrs17_lic_input WHERE valuation_date = DATE '2025-12-31') AS l
FULL OUTER JOIN (
      SELECT c.line_of_business AS portfolio,
             COALESCE(year(p.inception_date), year(c.occurrence_date)) AS cohort_year,
             year(c.occurrence_date) AS accident_year,
             SUM(f.case_reserve) AS register_case_reserve
      FROM silver.claim AS c
      LEFT JOIN silver.policy AS p
        ON p.policy_number = c.policy_number AND p.term_seq = c.term_seq
      JOIN silver.claim_financial AS f
        ON f.claim_number = c.claim_number AND f.as_of_date = DATE '2025-12-31'
      WHERE f.case_reserve <> 0
      GROUP BY c.line_of_business, COALESCE(year(p.inception_date), year(c.occurrence_date)), year(c.occurrence_date)
     ) AS r
  ON l.group_id      = concat('KM-', r.portfolio, '-', CAST(r.cohort_year AS STRING))
 AND l.accident_year = r.accident_year
GROUP BY COALESCE(substr(l.group_id, 4, 3), r.portfolio)
ORDER BY portfolio;
