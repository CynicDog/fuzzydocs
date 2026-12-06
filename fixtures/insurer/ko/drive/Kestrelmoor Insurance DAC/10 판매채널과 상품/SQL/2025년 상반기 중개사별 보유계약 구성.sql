-- =====================================================================================================================
-- 2025년 6월 30일 기준 중개사별 보유계약 구성: 중개사·보종별 계약 건수, 보험료, 담보
--
-- 목적      중개사별 유지계약의 반기 현황. 계약 건수, 원수보험료, 주로 판매하는 담보, 그 담보 구성이 보종 전체와
--           얼마나 다른지를 본다. Kevin Lally 영업총괄의 중개사 반기 점검과 상품 감독·관리(POG) 파일의 목표시장
--           점검(보험판매지침(IDD))에 쓴다. 주택보험 계약이 가재 담보뿐인 중개사는 상품 설계 때 상정하지 않은
--           시장에 팔고 있는 것이다.
-- 분석 질문  보종별 최대 중개사는 누구인가, 계약이 그들에게 얼마나 몰려 있는가, 담보 구성이 보종 평균과 많이 달라
--           따로 이야기해 볼 중개사가 있는가.
-- 작성자    Méabh Corrigan, 영업분석 담당(Kevin Lally 영업총괄 요청)
-- 작성일    2025-07-09
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.BROKER(중개사), PAS.POLICY_HDR(계약 기본), PAS.COVER(담보)
--
-- 규칙
--   - 2025년 6월 30일 유지계약: INCPT_DT <= 2025-06-30 < EXPRY_DT이고 그때까지 해지되지 않은 계약. 중개 계약만
--     (BRKR_CD가 있는 계약). 직판은 쿼리 1에서 비교 기준으로만 보인다.
--   - 보험료는 해당 보험기간의 GWP_AMT(연간 원수보험료, 부과금 제외), 유로 기준. 네덜란드 지점 계약도 유로다.
--   - 담보 구성: 보종의 담보별 보험료(COVER.PREM_AMT) 비중. 어느 담보든 중개사의 비중이 보종 비중과 15%p 넘게
--     차이 나고, 그 보종 계약이 50건 이상인 중개사를 표시한다(50건 미만이면 구성비가 잡음에 가깝다).
--   - 거래가 중단된 중개사(BRKR_STAT_CD <> 'A')도 표시해 보여 준다. 그 계약은 갱신 시점에 소멸한다.
--
-- 변경 이력
--   2025-01-15  MC  최초 작성: 2024년 말 중개사별 계약 건수와 보험료.
--   2025-07-09  MC  담보와 보종 대비 담보 구성, 집중도(누적 비중), 거래 중단 중개사 추가.
--
-- 유의사항  Tessellate로 이관한 주택보험 계약도 시스템 오픈 전까지는 PAS 기준으로 여기서 센다.
--           중개수수료는 분기 수수료 스크립트에서 다루며 여기에는 없다.
-- =====================================================================================================================

WITH IN_FORCE AS (
    SELECT H.POL_NO, H.TERM_SEQ, H.LOB_CD, H.BR_CD, H.GWP_AMT,
           COALESCE(H.BRKR_CD, 'DIRECT')                                                    AS BRKR_CD
    FROM PAS.POLICY_HDR H
    WHERE H.INCPT_DT <= DATE('2025-06-30')
      AND H.EXPRY_DT > DATE('2025-06-30')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-06-30'))
),
TERM_COVERS AS (
    SELECT F.POL_NO, F.TERM_SEQ, COUNT(C.CVR_CD)                                            AS COVERS
    FROM IN_FORCE F
    LEFT OUTER JOIN PAS.COVER C ON C.POL_NO = F.POL_NO AND C.TERM_SEQ = F.TERM_SEQ
    GROUP BY F.POL_NO, F.TERM_SEQ
),
BOOK AS (
    SELECT F.BRKR_CD, F.LOB_CD, F.BR_CD,
           COUNT(*)                                                                         AS POLICIES,
           SUM(F.GWP_AMT)                                                                   AS GWP,
           SUM(T.COVERS)                                                                    AS COVERS
    FROM IN_FORCE F
    INNER JOIN TERM_COVERS T ON T.POL_NO = F.POL_NO AND T.TERM_SEQ = F.TERM_SEQ
    GROUP BY F.BRKR_CD, F.LOB_CD, F.BR_CD
)
-- 1. 중개사별·보종별 보유계약, 보종 내 비중, 순위, 누적 비중(집중도 곡선)
SELECT B.LOB_CD, B.BR_CD, B.BRKR_CD,
       COALESCE(K.BRKR_NM, '(direct)')                                                      AS BROKER,
       K.BRKR_STAT_CD,
       B.POLICIES, B.GWP, B.COVERS,
       DECIMAL(1.0 * B.COVERS / NULLIF(B.POLICIES, 0), 5, 2)                                AS COVERS_PER_POLICY,
       DECIMAL(B.GWP / NULLIF(B.POLICIES, 0), 11, 2)                                        AS AVG_PREMIUM,
       DECIMAL(100.0 * B.GWP / SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD), 5, 1)       AS SHARE_OF_LINE_PCT,
       RANK() OVER (PARTITION BY B.LOB_CD, B.BR_CD ORDER BY B.GWP DESC)                     AS RANK_IN_LINE,
       DECIMAL(100.0 * SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD ORDER BY B.GWP DESC
                                        ROWS UNBOUNDED PRECEDING)
               / SUM(B.GWP) OVER (PARTITION BY B.LOB_CD, B.BR_CD), 5, 1)                    AS CUMULATIVE_SHARE_PCT,
       CASE WHEN K.BRKR_CD IS NOT NULL AND K.BRKR_STAT_CD <> 'A' THEN 'NOT ACTIVE: RUN-OFF'
            WHEN K.BRKR_CD IS NOT NULL AND K.TOBA_DT > DATE('2025-06-30') THEN 'TOBA DATED AFTER'
            ELSE '' END                                                                     AS NOTE
FROM BOOK B
LEFT OUTER JOIN PAS.BROKER K ON K.BRKR_CD = B.BRKR_CD
ORDER BY B.LOB_CD, B.BR_CD, RANK_IN_LINE
WITH UR;

-- 2. 담보 구성: 중개사의 담보별 보험료 비중과 보종 비중 비교, 기준을 벗어난 건만
SELECT M.LOB_CD, M.BRKR_CD, K.BRKR_NM, M.CVR_CD, M.POLICIES,
       DECIMAL(100.0 * M.BROKER_SHARE, 5, 1)                                                AS BROKER_SHARE_PCT,
       DECIMAL(100.0 * M.LINE_SHARE, 5, 1)                                                  AS LINE_SHARE_PCT,
       DECIMAL(100.0 * (M.BROKER_SHARE - M.LINE_SHARE), 6, 1)                               AS DIFF_PTS
FROM (
    SELECT H.LOB_CD, H.BRKR_CD, C.CVR_CD,
           COUNT(DISTINCT H.POL_NO)                                                         AS POLICIES,
           SUM(C.PREM_AMT) / SUM(SUM(C.PREM_AMT)) OVER (PARTITION BY H.LOB_CD, H.BRKR_CD)   AS BROKER_SHARE,
           SUM(SUM(C.PREM_AMT)) OVER (PARTITION BY H.LOB_CD, C.CVR_CD)
             / SUM(SUM(C.PREM_AMT)) OVER (PARTITION BY H.LOB_CD)                            AS LINE_SHARE
    FROM PAS.POLICY_HDR H
    INNER JOIN PAS.COVER C ON C.POL_NO = H.POL_NO AND C.TERM_SEQ = H.TERM_SEQ
    WHERE H.INCPT_DT <= DATE('2025-06-30')
      AND H.EXPRY_DT > DATE('2025-06-30')
      AND (H.CNCL_DT IS NULL OR H.CNCL_DT > DATE('2025-06-30'))
      AND H.BRKR_CD IS NOT NULL
    GROUP BY H.LOB_CD, H.BRKR_CD, C.CVR_CD
) M
INNER JOIN PAS.BROKER K ON K.BRKR_CD = M.BRKR_CD
WHERE ABS(M.BROKER_SHARE - M.LINE_SHARE) > 0.15
  AND M.BRKR_CD IN (SELECT H2.BRKR_CD FROM PAS.POLICY_HDR H2
                     WHERE H2.LOB_CD = M.LOB_CD AND H2.EXPRY_DT > DATE('2025-06-30')
                       AND H2.INCPT_DT <= DATE('2025-06-30')
                     GROUP BY H2.BRKR_CD HAVING COUNT(*) >= 50)
ORDER BY M.LOB_CD, ABS(M.BROKER_SHARE - M.LINE_SHARE) DESC
WITH UR;
