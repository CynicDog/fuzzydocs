-- =====================================================================================================================
-- 면책 처리한 사고 중 민원으로 이어진 건과 그 민원의 처리 결과
--
-- 목적      면책은 모두 통지 전에 팀장 검토를 거치는데도 민원 관리대장에서 "Claims: declined"가 꾸준히 일정
--           비중을 차지한다. 11월 3일 새 절차를 시행하기 전에 보종별·면책 사유별로 2025년 면책 중 몇 건이 민원으로
--           이어졌는지, 얼마나 빨리 들어왔는지, 민원이 어떻게 끝났는지, 결국 보험금을 지급했는지를 보려 한다.
--           면책 건 민원이 인용되었다면 면책이 잘못된 것이며, 그 파일은 품질관리팀으로 넘긴다.
-- 작성자    Michelle Kearns, 코크 보상센터장
-- 작성일    2025-10-20
-- 서버      KMCLM01 (Db2), 스키마 CLM. PAS.CUSTOMER는 KMPAS01의 PAS.CUSTOMER를 가리키는 페더레이션 닉네임
-- 원천      CLM.CLAIM(사고 기본), CLM.COMPLAINT(민원), CLM.RESERVE_MVMT(추산액 변동), CLM.PAYMENT(보험금 지급),
--           PAS.CUSTOMER(고객)
-- 적재 대상 없음
--
-- 분석 질문  면책한 사고 중 어떤 건이 민원이 되었는가. 그 면책은 옳았는가.
--
-- 규칙
--   - 면책: 2025년 일자에 RSN_CD 'DCL'(면책에 따른 추산액 환입)인 추산액 변동이 있고, 지금 종결 상태이거나 그
--     당시 종결된 사고. 그 변동일을 면책일로 본다. SIU 사건의 보험사기 면책도 'DCL'이므로 따로 보인다
--     (SIU_REF_IND 'Y'). 그 민원은 품질관리팀이 아니라 SIU로 간다.
--   - 민원: 같은 사고에 대해 면책일 이후 접수된 CLM.COMPLAINT. 처리 결과는 기록된 그대로 'Upheld'(인용),
--     'Partially upheld'(일부 인용), 'Not upheld'(기각). 진행 중이면 null.
--   - 40영업일 이내 최종 답변: 관리대장 자체의 관례대로 56일(역일)로 본다.
--   - 민원 후 지급: 민원 접수일 이후 일자의 양수 보험금 지급이 하나라도 있는 경우.
--   - 취약 금융소비자인 민원인: PAS.CUSTOMER의 계약자 VULN_IND(민원인이 곧 고객).
--
-- 변경 이력
--   2025-07-14  MK  최초 작성. 'Claims: declined' 유형 민원과 해당 사고.
--   2025-09-01  MK  민원 유형이 아니라 면책에서 출발하도록 변경(3분의 1이 'amount offered'로 등록되어 있었음).
--   2025-10-20  MK  민원 후 지급, 취약 금융소비자 민원인, SIU 면책 별도 구분 추가.
--
-- 유의사항  전화로 받고 늦게 등록한 민원은 그 민원 때문에 나간 지급보다 날짜가 뒤일 수 있다. 이런 건은 파일을
--           직접 본다.
-- =====================================================================================================================

WITH DECLINED AS (
    SELECT C.CLM_NO, MIN(R.MVMT_DT) AS DCL_DT
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE R.RSN_CD = 'DCL'
      AND R.MVMT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-09-30')
    GROUP BY C.CLM_NO
),
COMPLAINED AS (
    SELECT D.CLM_NO, D.DCL_DT, K.CMPLT_REF, K.RCVD_DT, K.FINAL_RSP_DT, K.OUTCOME_CD, K.CATEGORY, K.CUST_NO,
           ROW_NUMBER() OVER (PARTITION BY D.CLM_NO ORDER BY K.RCVD_DT) AS RN
    FROM DECLINED D
    INNER JOIN CLM.COMPLAINT K ON K.CLM_NO = D.CLM_NO
    WHERE K.RCVD_DT >= D.DCL_DT
),
PAID_AFTER AS (
    SELECT Q.CLM_NO, SUM(P.PAY_AMT) AS PAID_AFTER_AMT
    FROM COMPLAINED Q
    INNER JOIN CLM.PAYMENT P ON P.CLM_NO = Q.CLM_NO
    WHERE Q.RN = 1
      AND P.PAY_DT > Q.RCVD_DT
      AND P.PAY_TYP_CD = 'IN'
      AND P.PAY_AMT > 0
    GROUP BY Q.CLM_NO
),
CASES AS (
    SELECT C.CLM_NO, C.LOB_CD,
           CASE WHEN C.SIU_REF_IND = 'Y' THEN 'SIU' ELSE 'COVER' END                       AS DCL_GROUND,
           D.DCL_DT, Q.CMPLT_REF, Q.RCVD_DT, Q.FINAL_RSP_DT,
           COALESCE(Q.OUTCOME_CD, CASE WHEN Q.CMPLT_REF IS NOT NULL THEN 'Open' END)        AS OUTCOME,
           CASE WHEN Q.CMPLT_REF IS NOT NULL THEN DAYS(Q.RCVD_DT) - DAYS(D.DCL_DT) END     AS DAYS_TO_COMPLAIN,
           CASE WHEN Q.FINAL_RSP_DT IS NOT NULL
                THEN DAYS(Q.FINAL_RSP_DT) - DAYS(Q.RCVD_DT) END                           AS DAYS_TO_RESPOND,
           COALESCE(PA.PAID_AFTER_AMT, 0)                                                  AS PAID_AFTER_AMT,
           CASE WHEN CU.VULN_IND = 'Y' THEN 1 ELSE 0 END                                   AS VULNERABLE
    FROM DECLINED D
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = D.CLM_NO
    LEFT OUTER JOIN COMPLAINED Q ON Q.CLM_NO = D.CLM_NO AND Q.RN = 1
    LEFT OUTER JOIN PAS.CUSTOMER CU ON CU.CUST_NO = Q.CUST_NO
    LEFT OUTER JOIN PAID_AFTER PA ON PA.CLM_NO = D.CLM_NO
)
SELECT X.LOB_CD,
       X.DCL_GROUND,
       COUNT(*)                                                                         AS DECLINATURES,
       COUNT(X.CMPLT_REF)                                                               AS COMPLAINTS,
       DECIMAL(100.0 * COUNT(X.CMPLT_REF) / COUNT(*), 5, 1)                             AS PCT_COMPLAINED,
       SUM(CASE WHEN X.OUTCOME = 'Upheld' THEN 1 ELSE 0 END)                            AS UPHELD,
       SUM(CASE WHEN X.OUTCOME = 'Partially upheld' THEN 1 ELSE 0 END)                  AS PARTLY_UPHELD,
       SUM(CASE WHEN X.OUTCOME = 'Not upheld' THEN 1 ELSE 0 END)                        AS NOT_UPHELD,
       SUM(CASE WHEN X.OUTCOME = 'Open' THEN 1 ELSE 0 END)                              AS STILL_OPEN,
       DECIMAL(AVG(DOUBLE(X.DAYS_TO_COMPLAIN)), 7, 1)                                   AS AVG_DAYS_TO_COMPLAIN,
       SUM(CASE WHEN X.DAYS_TO_RESPOND > 56 THEN 1 ELSE 0 END)                          AS RESPONSE_OVER_40_BUS_DAYS,
       SUM(CASE WHEN X.PAID_AFTER_AMT > 0 THEN 1 ELSE 0 END)                            AS PAID_AFTER_COMPLAINT,
       SUM(X.PAID_AFTER_AMT)                                                            AS PAID_AFTER_AMT,
       SUM(CASE WHEN X.CMPLT_REF IS NOT NULL THEN X.VULNERABLE ELSE 0 END)              AS VULNERABLE_COMPLAINANTS
FROM CASES X
GROUP BY X.LOB_CD, X.DCL_GROUND
ORDER BY X.DCL_GROUND, X.LOB_CD
WITH UR;
