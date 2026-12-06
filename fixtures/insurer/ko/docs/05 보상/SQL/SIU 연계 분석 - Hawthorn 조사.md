---
title: Hawthorn 조사 - SIU 연계 분석
path: 05 보상/SQL/SIU 연계 분석 - Hawthorn 조사.sql
original: 05 Claims/SQL/SIU link analysis - Operation Hawthorn.md
render: sql
dialect: db2
author: Darragh Loughnane, SIU 분석 담당
date: 2025-04-08
audience: Ciarán Mulready, SIU팀장
---
-- =====================================================================================================================
-- Hawthorn 조사(Operation Hawthorn): 공유 개체로 연결된 자동차보험 사고와 그 군집
--
-- 목적      주소, 정비업체, 변호사, 기기, 차량, 은행 계좌를 사고일 기준 18개월 안의 다른 자동차보험 사고와
--           공유하는 자동차보험 사고를 찾고, 연결된 사고를 군집으로 묶는다(A가 B와, B가 C와 연결되면 셋이 한
--           군집). 군집마다 규모, 청구액(지급보험금 누계 + 현재 개별추산액), 세 종류 이상의 개체를 공유하는
--           사고 수를 본다. 3월 12일 Aisling Brophy의 의뢰(S 법률사무소(Firm S)가 G 정비업체(Garage G)를
--           지목한 서신 두 통)에서 시작했다.
-- 작성자    Darragh Loughnane, SIU 분석 담당
-- 작성일    2025-04-08
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.SIU_LINK(SIU 연계 개체), CLM.CLAIM(사고 기본), CLM.CLAIMANT(청구인), CLM.PAYMENT(지급),
--           CLM.RESERVE_MVMT(개별추산액 변동)
-- 적재 대상 없음
--
-- 규칙
--   - 범위: 2024년 10월 1일~2025년 3월 31일 접수된 자동차보험(LOB_CD 'MOT') 사고. Ciarán 팀장과 합의한 기간.
--   - 개체는 두 곳에서 가져온다. CLM.SIU_LINK(SIU 적재 프로그램이 넣는 정비업체, 변호사, 기기, 차량, 은행
--     계좌)와 청구인 자체 기록(주소는 ADDR_TXT, 변호사는 REPRESENTATIVE_NM). 적재 프로그램은 제3자
--     청구인을 다루지 않기 때문이다. 주소는 대문자로 바꾸고 공백과 쉼표를 지운 뒤 비교한다.
--     "Apt 2, 14 Main St"와 "APT 2 14 MAIN ST"는 같은 주소다.
--   - 두 사고가 개체를 공유하고 사고일 차이가 18개월 이내이면 연결된 것으로 본다.
--   - 허브 개체 제외: 기간 중 25건을 넘는 사고에 나오는 개체는 협력 정비업체, 대형 법률사무소, 공용 사무실
--     주소이며, 넣으면 계약의 절반이 한 군집으로 묶인다.
--   - 군집: 재귀 CTE로 모든 사고에서 연결을 깊이 6까지 따라가고, 닿을 수 있는 가장 작은 사고번호를 군집
--     ID로 삼는다. 지금까지 본 조직에는 깊이 6이면 충분하다. 군집이 중간에 잘린 것 같으면 늘린다.
--
-- 변경 이력
--   2025-03-14  DL  최초 작성. S 법률사무소, G 정비업체와 변호사·정비업체를 공유하는 사고 쌍.
--   2025-03-25  DL  CLM.CLAIMANT의 주소 추가. 공백·쉼표 정규화.
--   2025-04-02  DL  재귀 군집화. 첫 실행에서 사고 900건이 한 군집에 묶여 25건 기준 허브 제외 도입.
--   2025-04-08  DL  연결마다 사고일 18개월 조건 적용. 세 종류 이상 개체 공유 표시.
--
-- 유의사항  결과에 개인 이름은 없지만 쿼리 2의 ENTITY_KEY는 개인정보다(사기 혐의가 붙으면 GDPR 제10조
--           대상). SIU 전용이며 SIU 사건 폴더 밖에 저장하지 않는다. 군집은 조사 단서일 뿐 조사 결론이 아니다.
-- =====================================================================================================================

-- 1. 연결된 자동차보험 사고의 군집, 큰 것부터
WITH SCOPE AS (
    SELECT C.CLM_NO, C.OCRD_DT, C.RPTD_DT, C.POL_NO, C.CLM_STAT_CD
    FROM CLM.CLAIM C
    WHERE C.LOB_CD = 'MOT'
      AND C.RPTD_DT BETWEEN DATE('2024-10-01') AND DATE('2025-03-31')
),
ENTITY AS (
    -- SIU 적재 프로그램이 넣은 개체: GAR 정비업체, SOL 변호사, DEV 기기, VEH 차량, IBN 은행 계좌
    SELECT L.CLM_NO, L.ENTITY_TYP_CD AS ETYP, UPPER(TRIM(L.ENTITY_KEY)) AS EKEY
    FROM CLM.SIU_LINK L
    INNER JOIN SCOPE S ON S.CLM_NO = L.CLM_NO
    WHERE L.ENTITY_TYP_CD IN ('GAR', 'SOL', 'DEV', 'VEH', 'IBN', 'ADR')
    UNION
    -- 청구인 주소(정규화). 빈 값과 "c/o 변호사" 주소는 본인 주소가 아니므로 뺀다
    SELECT CL.CLM_NO, 'ADR', UPPER(REPLACE(REPLACE(TRIM(CL.ADDR_TXT), ' ', ''), ',', ''))
    FROM CLM.CLAIMANT CL
    INNER JOIN SCOPE S ON S.CLM_NO = CL.CLM_NO
    WHERE CL.ADDR_TXT IS NOT NULL
      AND UPPER(CL.ADDR_TXT) NOT LIKE 'C/O%'
    UNION
    SELECT CL.CLM_NO, 'SOL', UPPER(TRIM(CL.REPRESENTATIVE_NM))
    FROM CLM.CLAIMANT CL
    INNER JOIN SCOPE S ON S.CLM_NO = CL.CLM_NO
    WHERE CL.REPRESENTATIVE_NM IS NOT NULL
),
HUB AS (
    SELECT E.ETYP, E.EKEY
    FROM ENTITY E
    GROUP BY E.ETYP, E.EKEY
    HAVING COUNT(DISTINCT E.CLM_NO) > 25
),
EDGE AS (
    SELECT A.CLM_NO AS FROM_CLM, B.CLM_NO AS TO_CLM, A.ETYP
    FROM ENTITY A
    INNER JOIN ENTITY B ON B.ETYP = A.ETYP AND B.EKEY = A.EKEY AND B.CLM_NO <> A.CLM_NO
    INNER JOIN SCOPE SA ON SA.CLM_NO = A.CLM_NO
    INNER JOIN SCOPE SB ON SB.CLM_NO = B.CLM_NO
    WHERE SB.OCRD_DT BETWEEN SA.OCRD_DT - 18 MONTHS AND SA.OCRD_DT + 18 MONTHS
      AND NOT EXISTS (SELECT 1 FROM HUB H WHERE H.ETYP = A.ETYP AND H.EKEY = A.EKEY)
),
PAIR AS (
    SELECT E.FROM_CLM, E.TO_CLM, COUNT(DISTINCT E.ETYP) AS N_TYPES
    FROM EDGE E
    GROUP BY E.FROM_CLM, E.TO_CLM
),
-- Db2 재귀 CTE: 연결된 사고마다 자기 자신에서 출발해 쌍을 따라간다. 순환에 빠지지 않도록 깊이로 제한
REACH (ROOT_CLM, CLM_NO, DEPTH) AS (
    SELECT P.FROM_CLM, P.FROM_CLM, 0
    FROM PAIR P
    UNION ALL
    SELECT R.ROOT_CLM, P.TO_CLM, R.DEPTH + 1
    FROM REACH R, PAIR P
    WHERE P.FROM_CLM = R.CLM_NO
      AND R.DEPTH < 6
),
CLUSTER_OF AS (
    SELECT R.ROOT_CLM AS CLM_NO, MIN(R.CLM_NO) AS CLUSTER_ID
    FROM REACH R
    GROUP BY R.ROOT_CLM
),
PAID AS (
    SELECT PY.CLM_NO, SUM(PY.PAY_AMT) AS PAID_AMT
    FROM CLM.PAYMENT PY
    INNER JOIN CLUSTER_OF K ON K.CLM_NO = PY.CLM_NO
    GROUP BY PY.CLM_NO
),
RSV_LAST AS (
    SELECT RM.CLM_NO, RM.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY RM.CLM_NO, RM.RSV_TYP_CD ORDER BY RM.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT RM
    INNER JOIN CLUSTER_OF K ON K.CLM_NO = RM.CLM_NO
),
CLAIM_VALUE AS (
    SELECT K.CLUSTER_ID, K.CLM_NO,
           COALESCE((SELECT P.PAID_AMT FROM PAID P WHERE P.CLM_NO = K.CLM_NO), 0)
         + COALESCE((SELECT SUM(V.NEW_RSV_AMT) FROM RSV_LAST V WHERE V.CLM_NO = K.CLM_NO AND V.RN = 1), 0) AS CLAIMED_AMT,
           COALESCE((SELECT MAX(P.N_TYPES) FROM PAIR P WHERE P.FROM_CLM = K.CLM_NO), 0) AS MAX_SHARED_TYPES
    FROM CLUSTER_OF K
)
SELECT V.CLUSTER_ID,
       COUNT(*)                                                     AS CLUSTER_SIZE,
       SUM(V.CLAIMED_AMT)                                           AS TOTAL_CLAIMED,
       SUM(CASE WHEN V.MAX_SHARED_TYPES >= 3 THEN 1 ELSE 0 END)    AS CLAIMS_3PLUS_SHARED,
       MIN(S.OCRD_DT)                                               AS FIRST_LOSS,
       MAX(S.OCRD_DT)                                               AS LAST_LOSS,
       COUNT(DISTINCT S.POL_NO)                                     AS POLICIES,
       SUM(CASE WHEN S.CLM_STAT_CD = 'OP' THEN 1 ELSE 0 END)        AS STILL_OPEN,
       CASE WHEN COUNT(*) >= 5 AND SUM(CASE WHEN V.MAX_SHARED_TYPES >= 3 THEN 1 ELSE 0 END) >= 2
            THEN 'REFER TO HEAD OF SIU' ELSE 'MONITOR' END          AS ACTION
FROM CLAIM_VALUE V
INNER JOIN SCOPE S ON S.CLM_NO = V.CLM_NO
GROUP BY V.CLUSTER_ID
HAVING COUNT(*) >= 3
ORDER BY CLAIMS_3PLUS_SHARED DESC, CLUSTER_SIZE DESC, TOTAL_CLAIMED DESC
FETCH FIRST 50 ROWS ONLY
WITH UR;

-- 2. 세 종류 이상의 개체를 공유하는 사고 쌍과 공유 개체(SIU만 열람)
SELECT A.CLM_NO                                            AS CLAIM_A,
       B.CLM_NO                                            AS CLAIM_B,
       A.ENTITY_TYP_CD,
       A.ENTITY_KEY,
       CA.OCRD_DT                                          AS LOSS_A,
       CB.OCRD_DT                                          AS LOSS_B,
       DAYS(CB.OCRD_DT) - DAYS(CA.OCRD_DT)                 AS DAYS_APART
FROM CLM.SIU_LINK A
INNER JOIN CLM.SIU_LINK B
        ON B.ENTITY_TYP_CD = A.ENTITY_TYP_CD
       AND UPPER(TRIM(B.ENTITY_KEY)) = UPPER(TRIM(A.ENTITY_KEY))
       AND B.CLM_NO > A.CLM_NO
INNER JOIN CLM.CLAIM CA ON CA.CLM_NO = A.CLM_NO AND CA.LOB_CD = 'MOT'
INNER JOIN CLM.CLAIM CB ON CB.CLM_NO = B.CLM_NO AND CB.LOB_CD = 'MOT'
WHERE CA.RPTD_DT >= DATE('2024-10-01')
  AND CB.OCRD_DT BETWEEN CA.OCRD_DT - 18 MONTHS AND CA.OCRD_DT + 18 MONTHS
  AND (A.CLM_NO, B.CLM_NO) IN (
        SELECT X.CLM_NO, Y.CLM_NO
        FROM CLM.SIU_LINK X
        INNER JOIN CLM.SIU_LINK Y
                ON Y.ENTITY_TYP_CD = X.ENTITY_TYP_CD
               AND UPPER(TRIM(Y.ENTITY_KEY)) = UPPER(TRIM(X.ENTITY_KEY))
               AND Y.CLM_NO > X.CLM_NO
        GROUP BY X.CLM_NO, Y.CLM_NO
        HAVING COUNT(DISTINCT X.ENTITY_TYP_CD) >= 3)
ORDER BY A.CLM_NO, B.CLM_NO, A.ENTITY_TYP_CD
WITH UR;
