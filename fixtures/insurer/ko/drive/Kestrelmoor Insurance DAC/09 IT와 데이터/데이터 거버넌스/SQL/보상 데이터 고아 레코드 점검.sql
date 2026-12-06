-- =====================================================================================================================
-- 보상 데이터 전반의 고아 레코드: 부모 없는 자식 레코드, KMCLM01과 기존 계약관리시스템
--
-- 목적      보상 데이터베이스와 그 데이터베이스가 참조하는 시스템 사이의 참조 무결성 점검. Db2에는 CLM 테이블 사이의
--           외래키가 없고(2016년 전환 때 적재 속도를 이유로 삭제), 서버를 건너는 외래키는 애초에 만들 수 없다. 그래서
--           이 쿼리가 통제 역할을 한다. 보상 데이터에 정의된 관계마다 부모가 없는 자식 행을 찾는다. 데이터 품질
--           대시보드(규칙 DQ-REF-nn)에는 검사 하나당 결과 한 행을 올리고, 계리팀이 가장 신경 쓰는 첫 번째 검사는
--           상세 목록을 따로 낸다.
-- 작성자    Shane Mullarkey, 데이터거버넌스 담당
-- 작성일    2025-11-10
-- 서버      KMCLM01 (Db2), 스키마 CLM. PAS.POLICY_HDR와 PAS.CUSTOMER는 KMPAS01의 페더레이션 닉네임, HR.EMPLOYEE는
--           KMHR01(hr)의 닉네임이며 모두 CLMFED 서버 정의에 속함
-- 원천      CLM.CLAIM(사고 기본), CLM.CLAIMANT(청구인), CLM.INJURY(상해), CLM.PAYMENT(보험금 지급),
--           CLM.RESERVE_MVMT(추산액 변동), CLM.RECOVERY(구상·회수), CLM.CLAIM_NOTE(사고 메모),
--           CLM.ADJUSTER_APPT(손해사정 위임), CLM.SIU_LINK, CLM.SIU_CASE(SIU 조사), CLM.COMPLAINT(민원);
--           PAS.POLICY_HDR(계약 기본), PAS.CUSTOMER(고객); HR.EMPLOYEE(직원)
-- 적재 대상 없음
--
-- 분석 질문  어느 사고가 계약 기간을 가리키지 않는가? 어느 지급·청구인·기타 레코드가 사고를 가리키지 않는가? 각각
--           몇 건인가?
--
-- 규칙      - DQ-REF-01: 사고의 계약 기간은 그 POL_NO의 PAS.POLICY_HDR 행 중 개시일과 만료일 사이(양 끝 포함)에
--             사고일이 드는 행이다. 상세 목록에서는 "Policy unknown"(증권 자체가 없음)과 "no term covers the date"
--             (사고일을 포함하는 계약 기간 없음)를 나누어 센다. 뒤의 것은 대개 키 오류가 아니라 중도 해지이기 때문이다.
--           - Larch로 이관한 계약(2025년, 주택·기업)의 사고도 기존 POL_NO를 그대로 갖고 있고 기존 계약 기간도 PAS에
--             남아 있으므로 같은 방식으로 검사한다.
--           - 나머지 검사: 자식 키가 부모에 없으면 고아. null 키도 고아로 세되, 사고와 무관한 민원은
--             CLM.COMPLAINT.CLM_NO가 null이므로 예외로 한다.
--
-- 변경 이력
--   2025-03-24  SM  최초 작성. 폭풍 사고 적재 이후 DQ-REF-01~03(계약 기간, 지급, 청구인).
--   2025-08-04  SM  상해 → 청구인(키 컬럼 두 개 모두), SIU 연결, 민원 → PAS 고객 추가.
--   2025-11-10  SM  담당자 → HR 검사, 청구인 없는 사고(역방향 검사), DQ-REF-01 상세 목록 추가.
--
-- 유의사항  닉네임은 KMPAS01과 KMHR01을 실시간으로 읽는다. PAS 배치 시간(01:00~04:30)을 피해서 돌린다.
--           개인정보 보호: 키(사고번호, 증권번호, 고객번호, 사번)만 읽고 이름, 주소, 상해 내용은 읽지 않는다. 상세
--           목록에는 사고번호와 증권번호만 나온다. 처리 근거: GDPR 제6조 제1항 (c)호·(f)호, Solvency II의 데이터
--           품질 의무와 정확성 원칙(제5조 제1항 (d)호).
-- =====================================================================================================================

-- 1. 검사 하나당 한 행
SELECT 'DQ-REF-01' AS RULE_ID, 'CLM.CLAIM -> PAS.POLICY_HDR (term at occurrence)' AS RELATIONSHIP,
       COUNT(*) AS CHILD_ROWS, SUM(CASE WHEN H.POL_NO IS NULL THEN 1 ELSE 0 END) AS ORPHANS
FROM CLM.CLAIM C
LEFT OUTER JOIN PAS.POLICY_HDR H
       ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
UNION ALL
SELECT 'DQ-REF-02', 'CLM.PAYMENT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.PAYMENT P
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
UNION ALL
SELECT 'DQ-REF-03', 'CLM.CLAIMANT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIMANT K
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = K.CLM_NO
UNION ALL
SELECT 'DQ-REF-04', 'CLM.INJURY -> CLM.CLAIMANT', COUNT(*), SUM(CASE WHEN K.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.INJURY I
LEFT OUTER JOIN CLM.CLAIMANT K ON K.CLM_NO = I.CLM_NO AND K.CLMT_SEQ = I.CLMT_SEQ
UNION ALL
SELECT 'DQ-REF-05', 'CLM.RESERVE_MVMT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.RESERVE_MVMT R
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
UNION ALL
SELECT 'DQ-REF-06', 'CLM.RECOVERY -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.RECOVERY V
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = V.CLM_NO
UNION ALL
SELECT 'DQ-REF-07', 'CLM.CLAIM_NOTE -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIM_NOTE N
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = N.CLM_NO
UNION ALL
SELECT 'DQ-REF-08', 'CLM.ADJUSTER_APPT -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.ADJUSTER_APPT A
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = A.CLM_NO
UNION ALL
SELECT 'DQ-REF-09', 'CLM.SIU_LINK -> CLM.SIU_CASE', COUNT(*), SUM(CASE WHEN S.SIU_CASE_ID IS NULL THEN 1 ELSE 0 END)
FROM CLM.SIU_LINK L
LEFT OUTER JOIN CLM.SIU_CASE S ON S.SIU_CASE_ID = L.SIU_CASE_ID
UNION ALL
SELECT 'DQ-REF-10', 'CLM.SIU_LINK -> CLM.CLAIM', COUNT(*), SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.SIU_LINK L
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = L.CLM_NO
UNION ALL
SELECT 'DQ-REF-11', 'CLM.COMPLAINT -> CLM.CLAIM (where a claim is named)', COUNT(*),
       SUM(CASE WHEN C.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.COMPLAINT M
LEFT OUTER JOIN CLM.CLAIM C ON C.CLM_NO = M.CLM_NO
WHERE M.CLM_NO IS NOT NULL
UNION ALL
SELECT 'DQ-REF-12', 'CLM.COMPLAINT -> PAS.CUSTOMER', COUNT(*), SUM(CASE WHEN U.CUST_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.COMPLAINT M
LEFT OUTER JOIN PAS.CUSTOMER U ON U.CUST_NO = M.CUST_NO
UNION ALL
SELECT 'DQ-REF-13', 'CLM.CLAIM -> HR.EMPLOYEE (handler)', COUNT(*), SUM(CASE WHEN E.EMP_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIM C
LEFT OUTER JOIN HR.EMPLOYEE E ON E.EMP_NO = C.HNDLR_ID
WHERE C.HNDLR_ID IS NOT NULL
UNION ALL
-- 역방향 검사: 청구인이 하나도 없는 사고는 청구인 단위로 지급하거나 추산액을 잡을 수 없다
SELECT 'DQ-REF-14', 'CLM.CLAIM with no CLM.CLAIMANT', COUNT(*), SUM(CASE WHEN K.CLM_NO IS NULL THEN 1 ELSE 0 END)
FROM CLM.CLAIM C
LEFT OUTER JOIN (SELECT DISTINCT CLM_NO FROM CLM.CLAIMANT) K ON K.CLM_NO = C.CLM_NO
ORDER BY 1
WITH UR;

-- 2. DQ-REF-01 상세: 사고일에 해당하는 계약 기간이 없는 사고와, 증권 자체가 PAS에 있는지 여부
SELECT C.CLM_NO, C.POL_NO, C.LOB_CD, C.OCRD_DT, C.RPTD_DT, C.CLM_STAT_CD, C.TEAM_CD,
       CASE WHEN ANY_TERM.POL_NO IS NULL THEN 'Policy unknown in PAS'
            ELSE 'No term covers the occurrence date' END                    AS PROBLEM,
       ANY_TERM.FIRST_INCPT_DT, ANY_TERM.LAST_EXPRY_DT, ANY_TERM.LAST_CNCL_DT
FROM CLM.CLAIM C
LEFT OUTER JOIN PAS.POLICY_HDR H
       ON H.POL_NO = C.POL_NO AND C.OCRD_DT BETWEEN H.INCPT_DT AND H.EXPRY_DT
LEFT OUTER JOIN (SELECT T.POL_NO, MIN(T.INCPT_DT) AS FIRST_INCPT_DT, MAX(T.EXPRY_DT) AS LAST_EXPRY_DT,
                        MAX(T.CNCL_DT) AS LAST_CNCL_DT
                 FROM PAS.POLICY_HDR T
                 GROUP BY T.POL_NO) ANY_TERM
       ON ANY_TERM.POL_NO = C.POL_NO
WHERE H.POL_NO IS NULL
ORDER BY PROBLEM, C.LOB_CD, C.RPTD_DT DESC
WITH UR;
