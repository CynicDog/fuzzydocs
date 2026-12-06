-- =====================================================================================================================
-- 2025년 12월 31일 기준 고객 360: silver에서 다시 만들어 gold.customer_360과 대사
--
-- 목적      연말 기준 고객당 한 행. 유효 계약 수, 그 계약의 원수보험료, 최근 5년 사고, 최근 2년 민원, 거래 기간(만
--           연수). gold.customer_360에도 같은 지표가 있고 갱신 성향 모형과 취약 금융소비자 점검이 이를 쓴다. 2026년
--           모형 재적합 전에 gold의 연말 스냅숏이 지표별로 silver와 맞는지, 맞지 않는다면 어디서 어긋나는지 확인한다.
-- 작성자    Fionnuala Ward, 고객분석팀장
-- 작성일    2026-01-12
-- 서버      KMDW01 (Delta 기반 Spark SQL), 읽기 전용
-- 원천      silver.customer(고객), silver.policy(계약), silver.claim(사고), silver.complaint(민원),
--           gold.customer_360(고객 360)
--
-- 분석 질문  2025년 12월 31일 기준 gold 고객 뷰가 silver와 같은 결과를 내는가? 어긋나는 고객은 누구이며, 그 고객의
--           보험료는 얼마인가?
--
-- 변경 이력
--   2025-07-09  FW  2025년 6월 30일 기준 최초 작성. 유효 계약 수와 보험료만.
--   2025-10-06  FW  사고(5년, 사고일 기준)와 민원(2년, 접수일 기준) 추가. 거래 기간은 customer_since로 계산.
--   2026-01-12  FW  연말 실행. gold.customer_360과 비교하고 고객별 불일치 구간 부여.
--
-- 유의사항  - 유효 계약: 기준일에 효력이 있는 계약. 개시일이 2025년 12월 31일 이전(당일 포함)이고 만료일이 그
--             이후. 해지된 계약 기간은 silver.policy에서 해지일로 끝나므로 따로 거르지 않아도 빠진다.
--           - 사고는 사고가 접수된 계약 기간을 거쳐 고객에 연결된다. 그 뒤 다른 고객에게 넘어간 계약의 사고는
--             당시 계약 기간을 보유한 고객에게 남는다.
--           - Larch에만 있는 고객은 번호 앞에 L이 붙는다. 이관 고객은 기존 번호를 유지한다(silver_policy 적재 참조).
--           - gold의 거래 기간은 스냅숏 기준일에서 내림한 값이다. 여기서도 내림하므로 1년 차이는 실제 차이다.
-- =====================================================================================================================

WITH as_at AS (
    SELECT DATE'2025-12-31' AS as_of_date
),
-- 고객별 유효 계약 기간과 그 보험료
live AS (
    SELECT p.customer_id,
           COUNT(*)                                     AS live_policies,
           SUM(p.gross_written_premium)                 AS live_gwp,
           COUNT(DISTINCT p.line_of_business)           AS live_lines
    FROM silver.policy AS p
    CROSS JOIN as_at AS a
    WHERE p.inception_date <= a.as_of_date
      AND p.expiry_date > a.as_of_date
    GROUP BY p.customer_id
),
-- 고객이 보유했던 모든 계약 기간의 사고 중 기준일 이전 5년 안에 발생한 것
claims AS (
    SELECT p.customer_id,
           COUNT(DISTINCT c.claim_number)                                   AS claims_5y,
           SUM(CASE WHEN c.status IN ('OPEN', 'REOPENED') THEN 1 ELSE 0 END) AS open_claims
    FROM silver.claim AS c
    JOIN silver.policy AS p
      ON p.policy_number = c.policy_number
     AND p.term_seq = c.term_seq
    CROSS JOIN as_at AS a
    WHERE c.occurrence_date > add_months(a.as_of_date, -60)
      AND c.occurrence_date <= a.as_of_date
    GROUP BY p.customer_id
),
-- 기준일 이전 2년 안에 접수된 민원, 민원에 기록된 고객 기준
complaints AS (
    SELECT k.customer_id,
           COUNT(*)                                                         AS complaints_2y,
           SUM(CASE WHEN k.outcome IN ('UPHELD', 'PARTLY_UPHELD') THEN 1 ELSE 0 END) AS upheld_2y
    FROM silver.complaint AS k
    JOIN silver.customer AS cu
      ON cu.customer_id = k.customer_id
    CROSS JOIN as_at AS a
    WHERE k.received_date > add_months(a.as_of_date, -24)
      AND k.received_date <= a.as_of_date
    GROUP BY k.customer_id
),
rebuilt AS (
    SELECT cu.customer_id,
           cu.party_type,
           cu.county,
           cu.vulnerable_flag,
           COALESCE(l.live_policies, 0)                                     AS live_policies,
           CAST(COALESCE(l.live_gwp, 0) AS DECIMAL(15,2))                   AS gross_written_premium,
           COALESCE(l.live_lines, 0)                                        AS live_lines,
           COALESCE(c.claims_5y, 0)                                         AS claims_5y,
           COALESCE(c.open_claims, 0)                                       AS open_claims,
           COALESCE(k.complaints_2y, 0)                                     AS complaints_2y,
           COALESCE(k.upheld_2y, 0)                                         AS upheld_2y,
           CAST(floor(months_between(a.as_of_date, cu.customer_since) / 12) AS INT) AS tenure_years
    FROM silver.customer AS cu
    CROSS JOIN as_at AS a
    LEFT JOIN live AS l        ON l.customer_id = cu.customer_id
    LEFT JOIN claims AS c      ON c.customer_id = cu.customer_id
    LEFT JOIN complaints AS k  ON k.customer_id = cu.customer_id
),
-- 고객별 silver와 gold 비교, 처음 어긋나는 지표를 표시
compared AS (
    SELECT r.customer_id, r.party_type, r.county, r.vulnerable_flag,
           r.live_policies,          g.live_policies          AS gold_live_policies,
           r.gross_written_premium,  g.gross_written_premium  AS gold_gwp,
           r.claims_5y,              g.claims_5y              AS gold_claims_5y,
           r.complaints_2y,          g.complaints_2y          AS gold_complaints_2y,
           r.tenure_years,           g.tenure_years           AS gold_tenure_years,
           CASE WHEN g.customer_id IS NULL                                 THEN 'MISSING FROM GOLD'
                WHEN r.live_policies <> g.live_policies                    THEN 'LIVE POLICIES'
                WHEN abs(r.gross_written_premium - g.gross_written_premium) > 1 THEN 'PREMIUM'
                WHEN r.claims_5y <> g.claims_5y                            THEN 'CLAIMS'
                WHEN r.complaints_2y <> g.complaints_2y                    THEN 'COMPLAINTS'
                WHEN r.tenure_years <> g.tenure_years                      THEN 'TENURE'
                ELSE 'AGREES' END                                          AS disagreement
    FROM rebuilt AS r
    LEFT JOIN gold.customer_360 AS g
      ON g.customer_id = r.customer_id
     AND g.as_of_date = DATE'2025-12-31'
    WHERE r.live_policies > 0
)
-- 고객별 행에 소속 불일치 구간의 규모를 붙인다. 재적합 메모에 두 가지를 한 번의 실행 결과로 인용하기 위해서다:
-- 구간별 고객 수와 유효 보험료, 전체 유효 보험료에서 그 구간이 차지하는 비중
SELECT x.*,
       COUNT(*)                     OVER (PARTITION BY x.disagreement)                         AS customers_in_band,
       SUM(x.gross_written_premium) OVER (PARTITION BY x.disagreement)                         AS band_live_gwp,
       round(100 * SUM(x.gross_written_premium) OVER (PARTITION BY x.disagreement)
                 / SUM(x.gross_written_premium) OVER (), 1)                                    AS band_pct_of_live_gwp,
       SUM(CASE WHEN x.vulnerable_flag THEN 1 ELSE 0 END) OVER (PARTITION BY x.disagreement)   AS vulnerable_in_band,
       -- 구간 안의 보험료 순위. 점검은 보험료가 큰 고객부터 한다
       row_number() OVER (PARTITION BY x.disagreement ORDER BY x.gross_written_premium DESC)   AS rank_in_band
FROM compared AS x
ORDER BY CASE WHEN x.disagreement = 'AGREES' THEN 1 ELSE 0 END, x.disagreement, x.gross_written_premium DESC;
