-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 위험별 초과손해액재보험(Per Risk XoL) 대비 기업재산보험 위험 분포
--
-- 목적      2025년 11월 30일 유효 기업재산보험 위험 중 총 보험가입금액(건물, 동산, 기업휴지) 상위 위험을 위험별
--           특약 PRX-2025(100만 유로 초과 400만 유로)에 비추어 구간으로 나누고, 위험마다 2021년 이후 사고를 붙인다.
--           2026년 갱신에서 재보험자가 요율을 매기는 위험 분포표이자, 보험가입금액이 특약 상한을 넘는 위험 목록이다.
-- 작성자    Rachel Dempsey, 리스크 분석 선임(Fergal Dunleavy 재보험팀장 요청)
-- 작성일    2025-11-25
-- 서버      KMDW01 (Delta 기반 Spark SQL), 리스크 워크스페이스
-- 원천      silver.property_risk(소재지별 재산 위험), silver.policy(증권), silver.policy_coverage(담보),
--           silver.claim(사고 기본), silver.claim_financial(사고별 금액)
--
-- 분석 질문  100만 유로 보유액을 넘는 손해가 날 수 있는 위험은 몇 건인가. 특약이 끝나는 500만 유로를 넘어, 임의재보험을
--           따로 사지 않았다면 당사가 홀로 떠안는 위험은 몇 건인가. 2021년 이후 보유액을 넘은 사고가 있었는가, 나머지
--           위험은 얼마나 가까이 갔는가.
--
-- 방법      - 위험 = 소재지 하나(property_risk 한 행). 보험가입금액 = 건물 + 동산 + 해당 계약기간의 기업휴지 담보
--             (담보코드 BINT). 기업휴지는 계약기간 안의 소재지에 건물 보험가입금액 비율로 나눈다. 위험별 특약의
--             위험 정의도 같다.
--           - 보험가입금액 전액을 최대가능손해로 보고, 추정최대손해(EML)로 줄이지 않는다. 레이크하우스에 EML 조사
--             자료가 없기 때문이다. 스프링클러 설비 위험은 익스포저가 과대평가되지만 보수적인 쪽이다.
--           - 보유액의 배수로 구간 구분: 100만 유로 이하(보유), 100만~500만 유로(특약 담보), 500만 유로 초과(특약 상한
--             초과). 상위 50개 위험은 사고와 함께 나열하고, 구간표는 전체 위험을 포괄한다.
--           - 사고는 증권번호로만 연결하므로 2021년 이후 모든 계약기간이 잡힌다(갱신해도 증권번호는 그대로). 사고에는
--             위험 순번이 없어, 소재지가 여럿인 계약기간의 사고는 각 소재지에 모두 붙이고 표시를 단다.
--
-- 변경 이력
--   2024-11-20  RD  2025년 갱신용 최초 작성. 건물 보험가입금액만.
--   2025-11-25  RD  동산과 기업휴지 추가, 10월 월말 기준 2021년 이후 사고, 구간 추가.
--
-- 유의사항  네덜란드 지점 기업 위험은 유로 보험가입금액으로 포함. 계약기간의 제1차위험 보상한도(BLDG 담보의
--           limit_of_indemnity)는 여기서 반영하지 않는다. 한도가 있으면 실제 익스포저는 그 한도이며, 해당 목록은
--           언더라이팅팀이 관리한다.
-- =====================================================================================================================

WITH risks AS (
    SELECT pr.policy_number, pr.term_seq, pr.risk_seq, pr.county, pr.nace_code, pr.construction_class,
           pr.buildings_sum_insured, pr.contents_sum_insured,
           COUNT(*) OVER (PARTITION BY pr.policy_number, pr.term_seq)                       AS locations_on_term,
           pr.buildings_sum_insured
             / NULLIF(SUM(pr.buildings_sum_insured) OVER (PARTITION BY pr.policy_number, pr.term_seq), 0) AS bi_share
    FROM silver.property_risk AS pr
    JOIN silver.policy AS p
      ON p.policy_number = pr.policy_number
     AND p.term_seq      = pr.term_seq
    WHERE p.line_of_business = 'COM'
      AND p.inception_date <= DATE '2025-11-30'
      AND p.expiry_date    >  DATE '2025-11-30'
),
bi AS (
    SELECT pc.policy_number, pc.term_seq, SUM(pc.sum_insured) AS bi_sum_insured
    FROM silver.policy_coverage AS pc
    JOIN silver.policy AS p
      ON p.policy_number = pc.policy_number
     AND p.term_seq      = pc.term_seq
    WHERE pc.cover_code = 'BINT' AND p.line_of_business = 'COM'
    GROUP BY pc.policy_number, pc.term_seq
),
risk_si AS (
    SELECT r.*,
           r.buildings_sum_insured + r.contents_sum_insured
             + COALESCE(b.bi_sum_insured * r.bi_share, 0)                                   AS total_sum_insured,
           dense_rank() OVER (ORDER BY r.buildings_sum_insured + r.contents_sum_insured
                                       + COALESCE(b.bi_sum_insured * r.bi_share, 0) DESC)    AS si_rank
    FROM risks AS r
    LEFT JOIN bi AS b
      ON b.policy_number = r.policy_number
     AND b.term_seq      = r.term_seq
),
claims AS (
    SELECT c.policy_number,
           COUNT(*)                                                                         AS claims_since_2021,
           MAX(f.incurred)                                                                  AS largest_claim_incurred,
           SUM(CASE WHEN f.incurred > 1000000 THEN 1 ELSE 0 END)                            AS claims_above_retention,
           SUM(greatest(f.incurred - 1000000, 0))                                           AS incurred_above_retention
    FROM silver.claim AS c
    JOIN silver.claim_financial AS f
      ON f.claim_number = c.claim_number
     AND f.as_of_date   = DATE '2025-10-31'
    WHERE c.line_of_business = 'COM' AND c.occurrence_date >= DATE '2021-01-01'
    GROUP BY c.policy_number
),
banded AS (
    SELECT x.*,
           CASE WHEN x.total_sum_insured <= 1000000 THEN '1. Up to 1m (retained)'
                WHEN x.total_sum_insured <= 5000000 THEN '2. 1m to 5m (in PRX-2025)'
                ELSE '3. Over 5m (above the treaty)' END                                    AS band
    FROM risk_si AS x
)
-- 상위 50개 위험과 사고 실적. 각 행에 해당 구간의 합계를 함께 싣는다. 구간표는 이 결과에서 (band, band_risks,
-- band_sum_insured_m, ...)의 중복을 제거한 것이며, 갱신 자료에서 피벗해 쓴다.
SELECT * FROM (
    SELECT k.si_rank,
           k.policy_number,
           k.risk_seq,
           k.county,
           k.nace_code,
           k.construction_class,
           ROUND(k.total_sum_insured, 0)                                                    AS total_sum_insured,
           k.band,
           ROUND(greatest(least(k.total_sum_insured, 5000000) - 1000000, 0), 0)             AS sum_insured_in_layer,
           ROUND(greatest(k.total_sum_insured - 5000000, 0), 0)                             AS sum_insured_above_layer,
           COALESCE(cl.claims_since_2021, 0)                                                AS claims_since_2021,
           ROUND(cl.largest_claim_incurred, 0)                                              AS largest_claim_incurred,
           ROUND(cl.largest_claim_incurred / k.total_sum_insured, 4)                        AS largest_claim_to_sum_insured,
           COALESCE(cl.claims_above_retention, 0)                                           AS claims_above_retention,
           CASE WHEN k.locations_on_term > 1 THEN 'Claims are the whole term''s' ELSE '' END AS claims_note,
           COUNT(*) OVER (PARTITION BY k.band)                                              AS band_risks,
           ROUND(SUM(k.total_sum_insured) OVER (PARTITION BY k.band) / 1e6, 1)              AS band_sum_insured_m,
           ROUND(SUM(greatest(k.total_sum_insured - 5000000, 0)) OVER (PARTITION BY k.band) / 1e6, 1)
                                                                                            AS band_above_layer_m
    FROM banded AS k
    LEFT JOIN claims AS cl
      ON cl.policy_number = k.policy_number
) AS t
WHERE t.si_rank <= 50
ORDER BY t.si_rank, t.policy_number, t.risk_seq;
