-- =====================================================================================================================
-- 개인정보 유출 BN-2025-0611: 갱신 안내문이 다른 주소로 발송된 고객
--
-- 목적      6월 갱신 배치의 3차 인쇄분을 Lettergrove가 메일 머지에 쓴 순서대로 다시 만들고, 안내문마다 실제로
--           어느 주소로 나갔는지 보인다. Lettergrove의 머지는 갱신 파일과 당사 주소 파일을 행 위치로
--           맞붙였는데, 당사 주소 추출본에서 수취인 불명 반송 기록 하나가 빠져 그 기록부터 모든 안내문이 다음
--           고객의 주소를 가져갔다(아래 LEAD). 이 목록은 Nuala 책임자의 GDPR 제33조 신고와 보종별 제34조
--           통지 여부 판단에 쓴다.
-- 작성자    Cathal Rooney, 개인정보보호 분석 담당, 개인정보 보호책임자실
-- 작성일    2025-06-12
-- 서버      KMPAS01 (Db2), 스키마 PAS
-- 원천      PAS.PREMIUM_TXN(보험료 거래), PAS.POLICY_HDR(증권 기본), PAS.CUSTOMER(고객), PAS.MOTOR_RISK(자동차 위험)
-- 적재 대상 없음. 결과에 이름과 주소가 있으므로 접근이 제한된 BN-2025-0611 폴더에만 저장한다.
--
-- 인쇄분 재구성 방법
--   - 6월 배치: 2025년 5월 26일~28일 배치 기간에 생성된 갱신 거래(TXN_TYP_CD 'RN'). 7월 갱신 계약, 아일랜드
--     본점, 자동차·주택종합·기업재산.
--   - 순서: 갱신 추출 작업(RNWEXT)은 Eircode 라우팅 키, 전체 Eircode, 증권번호 순으로 정렬한다. Lettergrove가
--     인쇄한 우편 구분 순서가 이것이다. 아래 행 번호는 그 파일의 행 번호다.
--   - 3차 인쇄분은 6월 2일 Lettergrove 작업 로그에 따라 파일의 RUN_FROM~RUN_TO 행이다. 반송 기록은
--     Lettergrove가 6월 11일 17:30에 알려 온 증권이다. 둘 다 PARM에 있으며, 바꿀 때는 PARM에서만 바꾼다.
--   - 영향 대상: 3차 인쇄분 중 반송 기록부터의 모든 안내문. 단 마지막 안내문은 가져갈 주소가 남지 않아 우편
--     구분 소프트웨어에서 반려되었으므로(발송되지 않음) 뺀다.
--
-- 변경 이력
--   2025-06-11  CR  Lettergrove 확인 전 16:00에 최초 작성. 3차 인쇄분 전체, 모든 행에 LEAD.
--   2025-06-12  CR  시작 행을 Lettergrove 작업 로그로 확정. 반려된 마지막 안내문 제외. 보종·고객 유형별 요약 추가.
--                   소비자보호규정의 안내 기간 확인용으로 갱신일 7월 14일 이전 건 표시.
--
-- 유의사항  오늘 현재의 PAS.CUSTOMER 주소를 쓴다. 5월 28일 뒤에 이사한 고객은 인쇄된 주소가 아니라 새 주소로
--           보인다. 무엇이 인쇄되었는지는 Lettergrove 작업 로그가 기준이다. 전체 파일이 도착하면 3차 인쇄분의
--           경계를 로그와 다시 대조한다(1·2차 인쇄분의 안내문 40건 표본 확인은 별도).
-- =====================================================================================================================

-- 1. 영향받은 안내문당 한 행: 누구의 안내문이었고 누구의 주소로 갔는가
WITH PARM (WIN_FROM, WIN_TO, RUN_FROM, RUN_TO, GONE_AWAY_POL_NO) AS (
    SELECT DATE('2025-05-26'), DATE('2025-05-28'), 6825, 10236, 'KM-HHD-22-03187' FROM SYSIBM.SYSDUMMY1
),
BATCH AS (
    SELECT T.TXN_ID, T.POL_NO, T.TERM_SEQ, T.EFF_DT AS RENEWAL_DT, T.GWP_AMT,
           H.LOB_CD, H.CUST_NO,
           C.CUST_TYP_CD, C.TTL_CD, C.FRST_NM, C.LAST_NM, C.CO_NM,
           C.ADDR_LN1, C.ADDR_LN2, C.CNTY_NM, C.EIRCODE, C.VULN_IND,
           ROW_NUMBER() OVER (ORDER BY SUBSTR(C.EIRCODE, 1, 3), C.EIRCODE, T.POL_NO) AS FILE_ROW
    FROM PAS.PREMIUM_TXN T
    CROSS JOIN PARM P
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
    WHERE T.TXN_TYP_CD = 'RN'
      AND T.TXN_DT BETWEEN P.WIN_FROM AND P.WIN_TO
      AND T.EFF_DT BETWEEN DATE('2025-07-01') AND DATE('2025-07-31')
      AND H.LOB_CD IN ('MOT', 'HHD', 'COM')
      AND H.BR_CD = 'IE'
),
RUN3 AS (
    SELECT B.*,
           -- 안내문이 실제로 발송된 주소: 인쇄분에서 다음 고객의 주소
           LEAD(B.CUST_NO)  OVER (ORDER BY B.FILE_ROW) AS RECIPIENT_CUST_NO,
           LEAD(B.ADDR_LN1) OVER (ORDER BY B.FILE_ROW) AS POSTED_ADDR_LN1,
           LEAD(B.ADDR_LN2) OVER (ORDER BY B.FILE_ROW) AS POSTED_ADDR_LN2,
           LEAD(B.EIRCODE)  OVER (ORDER BY B.FILE_ROW) AS POSTED_EIRCODE
    FROM BATCH B, PARM P
    WHERE B.FILE_ROW BETWEEN P.RUN_FROM AND P.RUN_TO
),
START_ROW AS (
    SELECT R.FILE_ROW AS FIRST_SHIFTED
    FROM RUN3 R, PARM P
    WHERE R.POL_NO = P.GONE_AWAY_POL_NO
)
SELECT R.FILE_ROW, R.POL_NO, R.LOB_CD, R.CUST_NO, R.CUST_TYP_CD,
       COALESCE(R.CO_NM, TRIM(COALESCE(R.FRST_NM, '') || ' ' || COALESCE(R.LAST_NM, ''))) AS CUSTOMER_NAME,
       R.ADDR_LN1 AS OWN_ADDR_LN1, R.EIRCODE AS OWN_EIRCODE,
       R.RECIPIENT_CUST_NO, R.POSTED_ADDR_LN1, R.POSTED_ADDR_LN2, R.POSTED_EIRCODE,
       R.RENEWAL_DT, R.GWP_AMT AS RENEWAL_PREMIUM,
       M.VEH_REG_NO                                   AS REG_DISCLOSED,   -- 자동차보험 안내문에는 차량번호가 찍혀 있었다
       R.VULN_IND,
       CASE WHEN SUBSTR(R.POSTED_EIRCODE, 1, 3) = SUBSTR(R.EIRCODE, 1, 3)
            THEN 'SAME ROUTING AREA' ELSE 'OTHER AREA' END AS RECIPIENT_PROXIMITY
FROM RUN3 R
CROSS JOIN START_ROW S
LEFT OUTER JOIN PAS.MOTOR_RISK M ON M.POL_NO = R.POL_NO AND M.TERM_SEQ = R.TERM_SEQ
WHERE R.FILE_ROW >= S.FIRST_SHIFTED
  AND R.RECIPIENT_CUST_NO IS NOT NULL              -- 마지막 안내문: 우편 구분에서 반려, 발송되지 않음
ORDER BY R.FILE_ROW;

-- 2. GDPR 제33조·제34조 판단용 보종·고객 유형별 영향 고객. 법인 정보는 개인정보가 아니지만, 기업재산
--    계약의 개인사업자와 개인 임대인은 개인정보 주체다.
WITH PARM (WIN_FROM, WIN_TO, RUN_FROM, RUN_TO, GONE_AWAY_POL_NO) AS (
    SELECT DATE('2025-05-26'), DATE('2025-05-28'), 6825, 10236, 'KM-HHD-22-03187' FROM SYSIBM.SYSDUMMY1
),
BATCH AS (
    SELECT T.POL_NO, T.EFF_DT AS RENEWAL_DT, H.LOB_CD, C.CUST_TYP_CD, C.VULN_IND,
           ROW_NUMBER() OVER (ORDER BY SUBSTR(C.EIRCODE, 1, 3), C.EIRCODE, T.POL_NO) AS FILE_ROW
    FROM PAS.PREMIUM_TXN T
    CROSS JOIN PARM P
    INNER JOIN PAS.POLICY_HDR H ON H.POL_NO = T.POL_NO AND H.TERM_SEQ = T.TERM_SEQ
    INNER JOIN PAS.CUSTOMER C ON C.CUST_NO = H.CUST_NO
    WHERE T.TXN_TYP_CD = 'RN'
      AND T.TXN_DT BETWEEN P.WIN_FROM AND P.WIN_TO
      AND T.EFF_DT BETWEEN DATE('2025-07-01') AND DATE('2025-07-31')
      AND H.LOB_CD IN ('MOT', 'HHD', 'COM')
      AND H.BR_CD = 'IE'
),
AFFECTED AS (
    SELECT B.*
    FROM BATCH B, PARM P
    WHERE B.FILE_ROW >= (SELECT X.FILE_ROW FROM BATCH X WHERE X.POL_NO = P.GONE_AWAY_POL_NO)
      AND B.FILE_ROW < P.RUN_TO                     -- 인쇄분의 마지막 행은 반려되어 발송되지 않았다
      AND B.FILE_ROW >= P.RUN_FROM
)
SELECT CASE WHEN GROUPING(A.LOB_CD) = 1 THEN 'ALL' ELSE A.LOB_CD END                AS PORTFOLIO,
       CASE WHEN GROUPING(A.CUST_TYP_CD) = 1 THEN 'ALL'
            WHEN A.CUST_TYP_CD = 'C' THEN 'COMPANY' ELSE 'INDIVIDUAL' END          AS PARTY,
       COUNT(*)                                                                   AS NOTICES_MISDIRECTED,
       SUM(CASE WHEN A.RENEWAL_DT <= DATE('2025-07-14') THEN 1 ELSE 0 END)        AS RENEWING_BY_14_JULY,
       SUM(CASE WHEN A.VULN_IND = 'Y' THEN 1 ELSE 0 END)                          AS VULNERABLE,
       CASE WHEN GROUPING(A.CUST_TYP_CD) = 0 AND A.CUST_TYP_CD = 'C' THEN 'NOT PERSONAL DATA: INFORM VIA BROKER'
            WHEN GROUPING(A.LOB_CD) = 0 AND A.LOB_CD = 'COM' THEN 'ASSESS: BUSINESS PREMISES'
            WHEN GROUPING(A.LOB_CD) = 0 THEN 'ARTICLE 34 CANDIDATE'
            ELSE '' END                                                           AS DPO_NOTE
FROM AFFECTED A
GROUP BY ROLLUP (A.LOB_CD, A.CUST_TYP_CD)
ORDER BY GROUPING(A.LOB_CD), A.LOB_CD, GROUPING(A.CUST_TYP_CD), A.CUST_TYP_CD;
