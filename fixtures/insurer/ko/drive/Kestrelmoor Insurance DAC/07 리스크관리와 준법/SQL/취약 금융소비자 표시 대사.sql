-- =====================================================================================================================
-- 취약 금융소비자: 고객, 청구인, 레이크하우스 세 곳의 표시 비교
--
-- 목적      소비자보호규정(CPC)은 취약 금융소비자를 식별하고 그에 맞게 응대할 것을 요구한다. 당사는 이 사실을 서로
--           연동되지 않는 세 곳에 기록한다. PAS.CUSTOMER.VULN_IND(판매·갱신 때 고객서비스팀이 입력),
--           CLM.CLAIMANT.VULN_IND(최초 사고접수 때 보상 담당자가 입력), 레이크하우스의
--           silver.customer.vulnerable_flag(매일 밤 PAS와 Larch에서 표준화해 적재, 민원·소비자 보호 성과 보고에
--           사용). 사고를 접수한 계약자를 대상으로 세 값을 비교해, 한 곳에서 취약 금융소비자로 확인된 고객이
--           다른 곳에서도 같게 응대받도록 한다.
-- 작성자    Róisín Kehoe, 준법감시 담당(Eimear Gaskin 준법감시인 요청)
-- 작성일    2025-10-27
-- 서버      KMCLM01 (Db2), 스키마 CLM. PAS.POLICY_HDR와 PAS.CUSTOMER는 KMPAS01의 닉네임, SILVER.CUSTOMER는
--           레이크하우스 KMDW01의 닉네임(Spark Thrift 서버에 붙는 ODBC 래퍼, BOOLEAN은 SMALLINT 1 또는 0으로
--           넘어옴)
-- 원천      CLM.CLAIMANT(청구인), CLM.CLAIM(사고 기본), PAS.POLICY_HDR(계약 기본), PAS.CUSTOMER(고객),
--           SILVER.CUSTOMER(레이크하우스 고객)
-- 적재 대상 없음
--
-- 분석 질문  2024년 이후 사고를 접수한 계약자에 대해 고객 기록, 청구인 기록, 레이크하우스가 취약 여부를 똑같이
--           보고 있는가? 서로 다르다면 그 사고는 아직 미결인가?
--
-- 규칙      - 계약자 청구인: CLMT_ROLE_CD 'PH'. 제3자 청구인('TP')은 고객 기록이 없으므로 1번 쿼리에서 규모 파악용으로만
--             센다.
--           - 사고의 고객: 사고의 POL_NO에 해당하는 PAS.POLICY_HDR 계약 기간 중 사고일이 보험기간 안에 드는 것을 찾고,
--             그 CUST_NO를 쓴다. 해당 계약 기간이 없는 사고는 제외(고아 레코드 검사 참조).
--           - 표시 값: 입력되어 있으면 'Y', N으로 입력되어 있으면 'N', null이거나 기록이 없으면 '?'.
--           - 2024년 1월 1일 이후 접수된 사고.
--
-- 변경 이력
--   2025-05-26  RK  최초 작성. 고객과 청구인만 비교.
--   2025-10-27  RK  SILVER 닉네임으로 레이크하우스 표시 추가. 보상 팀장용 미결 사고 목록 추가.
--
-- 유의사항  Larch 고객(2025년에 이관한 주택·기업 계약)은 표시를 core.party에 두는데 이 쿼리는 그 테이블을 읽지 않는다.
--           이 고객은 PAS.CUSTOMER가 최신이 아닐 수 있으므로 레이크하우스 표시를 기준으로 본다.
--           개인정보 보호: 취약 표시는 건강 상태나 개인 사정을 드러낼 수 있으므로 결과에는 사고번호, 고객번호와 세
--           표시 값만 담고 이름, 연락처, 사유는 담지 않는다. 목록은 보상 팀장에게 보내 기록을 바로잡게 한다.
--           처리 근거: GDPR 제6조 제1항 (c)호(취약 금융소비자에 관한 소비자보호규정의 요구). 건강 정보가 반영된
--           표시는 처리활동 기록에 적은 대로 제9조 제2항 (g)호와 2018년 개인정보보호법(Data Protection Act 2018)
--           제51조.
-- =====================================================================================================================

-- 1. 세 표시의 일치 여부(계약자 청구인과 제3자 청구인)
WITH CLAIMED AS (
    SELECT K.CLM_NO, K.CLMT_SEQ, K.CLMT_ROLE_CD, C.CLM_STAT_CD, H.CUST_NO,
           COALESCE(K.VULN_IND, '?')                                            AS CLAIMANT_FLAG,
           COALESCE(U.VULN_IND, '?')                                            AS CUSTOMER_FLAG,
           CASE WHEN S.VULNERABLE_FLAG = 1 THEN 'Y' WHEN S.VULNERABLE_FLAG = 0 THEN 'N' ELSE '?' END AS LAKEHOUSE_FLAG
    FROM CLM.CLAIMANT K
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN PAS.POLICY_HDR H
           ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
    LEFT OUTER JOIN PAS.CUSTOMER U ON U.CUST_NO = H.CUST_NO AND K.CLMT_ROLE_CD = 'PH'
    LEFT OUTER JOIN SILVER.CUSTOMER S ON S.CUSTOMER_ID = U.CUST_NO
    WHERE C.RPTD_DT >= DATE('2024-01-01')
)
SELECT CASE WHEN D.CLMT_ROLE_CD = 'PH' THEN 'Policyholder' ELSE 'Third party' END AS CLAIMANT_TYPE,
       D.CUSTOMER_FLAG, D.CLAIMANT_FLAG, D.LAKEHOUSE_FLAG,
       CASE WHEN D.CLMT_ROLE_CD <> 'PH' THEN 'n/a'
            WHEN D.CUSTOMER_FLAG = D.CLAIMANT_FLAG AND D.CLAIMANT_FLAG = D.LAKEHOUSE_FLAG THEN 'agree'
            WHEN 'Y' IN (D.CUSTOMER_FLAG, D.CLAIMANT_FLAG, D.LAKEHOUSE_FLAG) THEN 'disagree: vulnerable somewhere'
            ELSE 'disagree: unknown somewhere' END                                AS AGREEMENT,
       COUNT(*)                                                                    AS CLAIMANTS,
       SUM(CASE WHEN D.CLM_STAT_CD IN ('OP', 'RO') THEN 1 ELSE 0 END)              AS ON_OPEN_CLAIMS,
       COUNT(DISTINCT D.CUST_NO)                                                   AS CUSTOMERS
FROM CLAIMED D
GROUP BY D.CLMT_ROLE_CD, D.CUSTOMER_FLAG, D.CLAIMANT_FLAG, D.LAKEHOUSE_FLAG
ORDER BY CLAIMANT_TYPE, AGREEMENT, CLAIMANTS DESC
WITH UR;

-- 2. 계약자가 한 기록에서는 취약, 다른 기록에서는 아닌 미결 사고: 보상 팀장 전달용
SELECT C.CLM_NO, C.TEAM_CD, C.LOB_CD, C.RPTD_DT, H.CUST_NO,
       COALESCE(U.VULN_IND, '?')                                                   AS CUSTOMER_FLAG,
       COALESCE(K.VULN_IND, '?')                                                   AS CLAIMANT_FLAG,
       CASE WHEN S.VULNERABLE_FLAG = 1 THEN 'Y' WHEN S.VULNERABLE_FLAG = 0 THEN 'N' ELSE '?' END AS LAKEHOUSE_FLAG,
       S.SOURCE_SYSTEM                                                             AS LAKEHOUSE_SOURCE,
       CASE WHEN COALESCE(K.VULN_IND, '?') <> 'Y' THEN 'Set the claimant flag and review contact plan'
            ELSE 'Tell customer service: customer record not flagged' END          AS ACTION
FROM CLM.CLAIMANT K
INNER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
INNER JOIN PAS.POLICY_HDR H
        ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
INNER JOIN PAS.CUSTOMER U ON U.CUST_NO = H.CUST_NO
LEFT OUTER JOIN SILVER.CUSTOMER S ON S.CUSTOMER_ID = U.CUST_NO
WHERE K.CLMT_ROLE_CD = 'PH'
  AND C.CLM_STAT_CD IN ('OP', 'RO')
  AND (COALESCE(U.VULN_IND, 'N') = 'Y' OR COALESCE(K.VULN_IND, 'N') = 'Y' OR S.VULNERABLE_FLAG = 1)
  AND NOT (COALESCE(U.VULN_IND, 'N') = 'Y' AND COALESCE(K.VULN_IND, 'N') = 'Y' AND S.VULNERABLE_FLAG = 1)
ORDER BY C.TEAM_CD, C.RPTD_DT
WITH UR;
