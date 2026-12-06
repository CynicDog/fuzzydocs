-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 개인용 자동차보험 발생손해액 중 대인 비중, 사고연도별 동일 경과 시점 비교
--
-- 목적      자동차보험 사고연도별 발생손해액 가운데 대인 손해가 차지하는 비중을 동일 경과 시점(해당 사고연도
--           11월 30일, 사고연도 시작 후 11개월)과 최근 월말 기준으로 비교한다. 채널별로, 그리고 보험기간을
--           2025년 7월 1일 요율 인상 전후 어느 쪽에 인수했는지로 나눈다. 재무총괄(CFO)과의 준비금 마진 논의용.
-- 작성자    Niamh Cleary, 계리분석가(Dr Padraig Lennon 계리책임자 요청)
-- 작성일    2025-12-01
-- 서버      KMDW01 (Delta 기반 Spark SQL), 계리 작업공간. 대인 기록은 kmclm01 카탈로그를 거쳐 KMCLM01에서
--           읽는다.
-- 원천      silver.claim(사고 기본), silver.policy(계약), silver.claim_financial(사고별 손해액),
--           kmclm01.CLM.CLAIM(SIU 의뢰 표시), kmclm01.CLM.INJURY(대인 청구 여부와 상해배상 가이드라인
--           (Personal Injuries Guidelines) 등급만)
--
-- 분석 질문  2025 사고연도 자동차보험 예정손해율(a priori) 71.5%는 대인 비중이 예년 수준이라고 가정한다. 대인
--           개별추산액은 접수 때 낮게 잡았다가 나중에 올리므로, 11개월 시점에 정상으로 보이는 2025년 대인 비중
--           안에도 이전 연도가 거친 증액이 똑같이 숨어 있을 수 있다. 동일 경과 시점 비중이 2023·2024년의 같은
--           시점보다 높으면 예정손해율이 낮게 잡힌 것이다.
--
-- 방법      - 대인 사고: CLM.INJURY에 행이 하나 이상 있는 사고, 또는 대인 기록이 아직 입력되지 않았지만 원인이
--             TPBI인 사고. 존재 여부와 등급만 읽는다. CLM.INJURY는 GDPR 제9조의 건강정보이므로 상해 내용
--             컬럼은 조회하지도 복사하지도 않는다.
--           - SIU에 의뢰된 사고(SIU_REF_IND = 'Y', Hawthorn 조사 14건 포함)는 제외한다. 면책 처리되어
--             추산액이 환입되었으므로 2025년을 왜곡한다.
--           - 동일 경과 시점: silver.claim_financial의 해당 사고연도 11월 30일 발생손해액. 최근: 2025년
--             11월 30일. 모든 연도에 같은 월말을 써서 접수의 계절성을 맞춘다.
--
-- 변경 이력
--   2025-06-24  NC  최초 작성. 최근 평가 시점만, 원인 TPBI를 대인 표지로 사용.
--   2025-12-01  NC  동일 경과 시점 비교, CLM.INJURY 대인 기록 사용, SIU 의뢰 사고 제외, silver.policy에서
--                   채널과 요율 변경 코호트 추가.
--
-- 유의사항  가이드라인 등급은 진단서를 받은 뒤 입력된다. 2025년 대인 사고 상당수는 아직 등급이 없어
--           'Not banded'로 표시된다. 직판은 중개사 코드가 없는 보험기간이다.
-- =====================================================================================================================

WITH injuries AS (
    SELECT i.CLM_NO,
           COUNT(*)                                                                     AS injuries,
           MAX(i.GUIDELINE_BAND_CD)                                                     AS highest_band
    FROM kmclm01.CLM.INJURY AS i
    GROUP BY i.CLM_NO
),
motor AS (
    SELECT c.claim_number,
           year(c.occurrence_date)                                                      AS accident_year,
           CASE WHEN p.broker_code IS NULL THEN 'Direct' ELSE 'Broker' END              AS channel,
           CASE WHEN p.inception_date >= DATE '2025-07-01' THEN 'Written after 1 July 2025'
                ELSE 'Written before 1 July 2025' END                                   AS rate_cohort,
           CASE WHEN inj.CLM_NO IS NOT NULL OR c.cause = 'TPBI' THEN 'Injury' ELSE 'Damage' END AS claim_type,
           COALESCE(inj.highest_band, 'Not banded')                                     AS highest_band,
           eq.incurred                                                                  AS incurred_equal_age,
           lt.incurred                                                                  AS incurred_latest
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq      = c.term_seq
    JOIN kmclm01.CLM.CLAIM AS src
      ON src.CLM_NO = c.claim_number
    LEFT JOIN injuries AS inj
      ON inj.CLM_NO = c.claim_number
    LEFT JOIN silver.claim_financial AS eq
      ON eq.claim_number = c.claim_number
     AND eq.as_of_date   = make_date(year(c.occurrence_date), 11, 30)
    LEFT JOIN silver.claim_financial AS lt
      ON lt.claim_number = c.claim_number
     AND lt.as_of_date   = DATE '2025-11-30'
    WHERE c.line_of_business = 'MOT'
      AND c.occurrence_date >= DATE '2021-01-01' AND c.occurrence_date <= DATE '2025-11-30'
      AND COALESCE(src.SIU_REF_IND, 'N') <> 'Y'
)
SELECT accident_year,
       channel,
       rate_cohort,
       SUM(CASE WHEN claim_type = 'Injury' THEN 1 ELSE 0 END)                           AS injury_claims,
       COUNT(*)                                                                         AS claims,
       ROUND(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_equal_age ELSE 0 END)
             / NULLIF(SUM(incurred_equal_age), 0), 4)                                   AS injury_share_at_11_months,
       ROUND(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_latest ELSE 0 END)
             / NULLIF(SUM(incurred_latest), 0), 4)                                      AS injury_share_latest,
       ROUND(AVG(CASE WHEN claim_type = 'Injury' THEN incurred_equal_age END), 0)       AS avg_injury_incurred_at_11_months,
       ROUND(AVG(CASE WHEN claim_type = 'Injury' THEN incurred_latest END), 0)          AS avg_injury_incurred_latest,
       -- 동일 경과 시점 평가 이후 대인 발생손해액 증가율: 2025년에 아직 남아 있는 증액분
       ROUND(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_latest END)
             / NULLIF(SUM(CASE WHEN claim_type = 'Injury' THEN incurred_equal_age END), 0), 4) AS injury_development_since_11_months,
       ROUND(AVG(CASE WHEN claim_type = 'Injury' AND highest_band = 'Not banded' THEN 1.0
                      WHEN claim_type = 'Injury' THEN 0.0 END), 4)                      AS injury_share_not_banded
FROM motor
GROUP BY accident_year, channel, rate_cohort
ORDER BY accident_year, channel, rate_cohort;
