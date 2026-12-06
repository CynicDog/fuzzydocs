-- =====================================================================================================================
-- 갱신율: 2025년에 만기가 돌아온 2024년 계약, 보종·상품·판매채널별
--
-- 목적      2024년에 시작해 2025년에 만기가 된 보험기간 중 2025년 보험기간으로 갱신된 건수를 보종, 상품, 만기 계약의
--           판매채널별로 보고, 유지한 보험료와 갱신 시 평균 보험료 변동을 함께 본다. Kevin Lally 영업총괄의 2026년
--           영업계획과 이사회 연말 보고자료의 계약유지 부분에 쓴다.
-- 분석 질문  2025년에 고객을 지켰는가, 잃었다면 어디서 잃었는가: 가격(7월 1일 요율 변경 이후의 자동차보험), 채널,
--           아니면 가입한 지 얼마 안 된 고객인가.
-- 작성자    Méabh Corrigan, 영업분석 담당(Kevin Lally 영업총괄 요청)
-- 작성일    2026-01-15
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.POLICY_HDR(계약 기본, 만기 보험기간과 다음 보험기간 두 번 조인), PAS.CUSTOMER(고객)
--
-- 규칙
--   - 갱신 대상: INCPT_DT가 2024년이고 EXPRY_DT가 2025년인 보험기간. 만기 전에 해지된 계약은 갱신 제안을 받지
--     않았으므로 대상에서 빼고 따로 센다.
--   - 갱신: 같은 POL_NO에 TERM_SEQ + 1이 있고 만기 후 30일 이내에 시작한 경우. 그보다 늦게 시작하면 실효 후
--     재견적이며 PAS에는 같은 번호로 남는다. 이 경우는 잃었다가 되찾은 계약(LATE)으로 센다.
--   - 채널은 만기 계약의 채널. 중개사 고객이 직판으로 갱신하면 유지로 보되 채널 전환으로 표시한다.
--   - 법인(CUST_TYP_CD = 'C')은 개인과 나눈다. 기업보험 갱신은 자동갱신이 아니라 다시 인수심사를 거치므로
--     갱신율의 의미가 다르다.
--   - 거래기간은 CUSTOMER.CRT_TS 기준. 만기 시점에 2년 미만이면 "신규 고객"이며, 가격 비교 이탈이 가장 많은
--     층이다.
--
-- 변경 이력
--   2025-07-10  MC  상반기 점검용 최초 작성: 2025년 1월~6월 만기 2024년 계약, 보종별만.
--   2025-10-14  MC  상품과 채널, 지연 갱신(30일 초과) 분리, 채널 전환 추가.
--   2026-01-15  MC  연간 전체, 고객 유형과 거래기간, 갱신 시 보험료 변동, ROLLUP 합계 추가.
--
-- 유의사항  네덜란드 지점 계약(기업보험, 적하보험)도 PAS에 있어 포함되며 BR_CD로 나눌 수 있다. Tessellate(LARCH01)에서
--           갱신된 이관 주택보험 계약은 여기서 미갱신으로 나온다. PAS가 Larch 쪽 보험기간을 보지 못하기 때문이다.
--           주택보험 갱신율을 이탈로 읽기 전에 migration.policy_xref를 확인한다.
-- =====================================================================================================================

WITH DUE AS (
    -- 만기가 돌아오는 2024년 보험기간과 만기 시점의 고객 정보
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.PROD_CD, H.CHNL_CD, H.BR_CD, H.EXPRY_DT, H.GWP_AMT,
           H.POL_STAT_CD, H.CNCL_DT,
           C.CUST_TYP_CD,
           CASE WHEN C.CRT_TS IS NULL THEN 'UNKNOWN'
                WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 2 YEARS THEN 'UNDER 2 YEARS'
                WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 5 YEARS THEN '2 TO 5 YEARS'
                ELSE '5 YEARS OR MORE' END                                         AS TENURE_BAND
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
    WHERE H.INCPT_DT BETWEEN DATE('2024-01-01') AND DATE('2024-12-31')
      AND H.EXPRY_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
),
OUTCOME AS (
    SELECT D.*,
           N.INCPT_DT                                                              AS NEXT_INCPT_DT,
           N.GWP_AMT                                                               AS NEXT_GWP_AMT,
           N.CHNL_CD                                                               AS NEXT_CHNL_CD,
           CASE WHEN D.POL_STAT_CD = 'CN' AND D.CNCL_DT < D.EXPRY_DT THEN 'CANCELLED IN TERM'
                WHEN N.POL_NO IS NULL THEN 'LAPSED'
                WHEN DAYS(N.INCPT_DT) - DAYS(D.EXPRY_DT) <= 30 THEN 'RENEWED'
                ELSE 'LATE' END                                                    AS OUTCOME
    FROM DUE D
    LEFT OUTER JOIN PAS.POLICY_HDR N
           ON N.POL_NO = D.POL_NO
          AND N.TERM_SEQ = D.TERM_SEQ + 1
)
-- 1. 보종·상품·채널별 갱신율, 개인과 법인 구분, 합계 포함
SELECT COALESCE(O.LOB_CD, 'ALL')                                                    AS PORTFOLIO,
       COALESCE(O.PROD_CD, 'ALL')                                                   AS PRODUCT,
       COALESCE(O.CHNL_CD, 'ALL')                                                   AS CHANNEL,
       CASE WHEN O.CUST_TYP_CD = 'C' THEN 'COMPANY' ELSE 'INDIVIDUAL' END           AS CUSTOMER_TYPE,
       SUM(CASE WHEN O.OUTCOME <> 'CANCELLED IN TERM' THEN 1 ELSE 0 END)            AS DUE,
       SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN 1 ELSE 0 END)                       AS RENEWED,
       SUM(CASE WHEN O.OUTCOME = 'LATE' THEN 1 ELSE 0 END)                          AS RENEWED_LATE,
       SUM(CASE WHEN O.OUTCOME = 'LAPSED' THEN 1 ELSE 0 END)                        AS LAPSED,
       SUM(CASE WHEN O.OUTCOME = 'CANCELLED IN TERM' THEN 1 ELSE 0 END)             AS CANCELLED_IN_TERM,
       DECIMAL(100.0 * SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN O.OUTCOME <> 'CANCELLED IN TERM' THEN 1 ELSE 0 END), 0), 5, 1)
                                                                                    AS RETENTION_PCT,
       SUM(CASE WHEN O.OUTCOME <> 'CANCELLED IN TERM' THEN O.GWP_AMT ELSE 0 END)    AS EXPIRING_GWP,
       SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN O.NEXT_GWP_AMT ELSE 0 END)          AS RENEWED_GWP,
       -- 갱신된 보험기간끼리만 비교한 보험료 변동
       DECIMAL(100.0 * (SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN O.NEXT_GWP_AMT ELSE 0 END)
                      / NULLIF(SUM(CASE WHEN O.OUTCOME = 'RENEWED' THEN O.GWP_AMT ELSE 0 END), 0) - 1), 6, 1)
                                                                                    AS RENEWAL_PREMIUM_CHANGE_PCT,
       SUM(CASE WHEN O.OUTCOME = 'RENEWED' AND O.NEXT_CHNL_CD <> O.CHNL_CD THEN 1 ELSE 0 END)
                                                                                    AS SWITCHED_CHANNEL
FROM OUTCOME O
GROUP BY ROLLUP (O.LOB_CD, O.PROD_CD, O.CHNL_CD), CASE WHEN O.CUST_TYP_CD = 'C' THEN 'COMPANY' ELSE 'INDIVIDUAL' END
ORDER BY CUSTOMER_TYPE DESC, PORTFOLIO, PRODUCT, CHANNEL
WITH UR;

-- 2. 개인만: 거래기간별·만기 반기별 갱신율. 자동차보험 요율 변경(2025년 7월 1일)과 신규 고객 효과를 나눠 보기
--    위한 것
SELECT H.LOB_CD                                                                     AS PORTFOLIO,
       CASE WHEN H.EXPRY_DT < DATE('2025-07-01') THEN 'H1 2025' ELSE 'H2 2025' END   AS EXPIRY_HALF,
       CASE WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 2 YEARS THEN 'UNDER 2 YEARS' ELSE '2 YEARS OR MORE' END AS TENURE,
       COUNT(*)                                                                     AS DUE,
       COUNT(N.POL_NO)                                                              AS RENEWED_ANY_TIME,
       DECIMAL(100.0 * COUNT(N.POL_NO) / COUNT(*), 5, 1)                            AS RETENTION_PCT,
       DECIMAL(AVG(CASE WHEN N.POL_NO IS NOT NULL AND H.GWP_AMT > 0
                        THEN 100.0 * (N.GWP_AMT / H.GWP_AMT - 1) END), 6, 1)         AS AVG_PREMIUM_CHANGE_PCT
FROM PAS.POLICY_HDR H
INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
LEFT OUTER JOIN PAS.POLICY_HDR N ON N.POL_NO = H.POL_NO AND N.TERM_SEQ = H.TERM_SEQ + 1
WHERE H.INCPT_DT BETWEEN DATE('2024-01-01') AND DATE('2024-12-31')
  AND H.EXPRY_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
  AND NOT (H.POL_STAT_CD = 'CN' AND H.CNCL_DT < H.EXPRY_DT)
  AND C.CUST_TYP_CD <> 'C'
  AND H.LOB_CD IN ('MOT', 'HHD')
GROUP BY H.LOB_CD,
         CASE WHEN H.EXPRY_DT < DATE('2025-07-01') THEN 'H1 2025' ELSE 'H2 2025' END,
         CASE WHEN DATE(C.CRT_TS) > H.EXPRY_DT - 2 YEARS THEN 'UNDER 2 YEARS' ELSE '2 YEARS OR MORE' END
ORDER BY PORTFOLIO, EXPIRY_HALF, TENURE
WITH UR;
