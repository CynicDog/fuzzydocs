-- =====================================================================================================================
-- 2025년 말 보상 데이터 품질 규칙: 사고 원장의 Solvency II 데이터 품질 통제
--
-- 목적      Solvency II 데이터 품질 보고서 중 보상 데이터 부분의 근거가 되는 규칙별 검증. 규칙마다 규칙 ID, 품질 차원,
--           검증 건수, 예외 건수를 내고 UNION으로 한 결과에 모은다. 결과는 데이터 품질 대시보드에 적재하고,
--           계리 기능이 기술적준비금 산출 데이터를 평가할 때 요약해 쓴다(Solvency II 지침(Directive 2009/138/EC)
--           제48조·제82조, Solvency II 위임규정(Delegated Regulation (EU) 2015/35) 제19조).
-- 작성자    Shane Mullarkey, 데이터거버넌스 담당
-- 작성일    2026-01-12
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.CLAIM(사고 기본), CLM.PAYMENT(보험금 지급), CLM.RESERVE_MVMT(개별추산액 변동), CLM.INJURY(대인 상해),
--           CLM.ADJUSTER_APPT(손해사정 위임)
-- 적재 대상 없음(대시보드 적재 작업이 결과를 넣는다. 파이프라인 저장소의 DQ_CLM_DAILY 작업 참조)
--
-- 대상      2025년 12월 31일 현재 사고 원장에 있고 2025년 중 한 번이라도 미결이었던 사고(연말까지 접수되었고
--           2025년 1월 1일 전에 종결되지 않은 사고). 연말 지급준비금 산출에 데이터가 들어가는 모집단이다.
--
-- 규칙 ID   C 완전성, V 유효성, K 일관성, T 적시성. ID는 고정한다. 내용이 바뀐 규칙은 새 번호를 받아 대시보드의
--           시계열을 비교할 수 있게 둔다.
--
-- 변경 이력
--   2025-03-10  SM  폭풍 이후 첫 규칙 세트: C01~C03, V01, V02. 주 1회 실행.
--   2025-06-23  SM  V04 지급 IBAN 형식, K01 지급보험금과 발생손해액 비교, K02 개별추산액 변동 연결(LAG) 추가.
--   2025-10-06  SM  T01·T02 적시성 추가. 모든 규칙이 같은 모집단을 검증하도록 대상을 CTE로 분리.
--   2026-01-12  SM  연말 실행: 기준일을 CURRENT DATE 대신 2025년 12월 31일로 고정, V03 팀 코드에 STM 추가.
--
-- 유의사항  V04는 IBAN의 형식(국가 코드, 검증 숫자 자리, 길이, 문자)만 본다. MOD 97-10 검증 숫자 계산은 지급 파일
--           통제(DQ-10)가 매 실행 전에 한다. 규칙의 예외는 오류가 아니라 들여다볼 건이다. 구상 회수가 있는 사고의
--           K01 예외는 맞는 경우가 많다.
-- =====================================================================================================================

WITH SCOPE AS (
    SELECT C.*
    FROM CLM.CLAIM C
    WHERE C.RPTD_DT <= DATE('2025-12-31')
      AND (C.CLSD_DT IS NULL OR C.CLSD_DT >= DATE('2025-01-01'))
),
PAID AS (
    SELECT P.CLM_NO, SUM(P.PAY_AMT) AS PAID_AMT, MIN(P.PAY_DT) AS FIRST_PAY_DT
    FROM CLM.PAYMENT P
    WHERE P.PAY_DT <= DATE('2025-12-31')
    GROUP BY P.CLM_NO
),
RSV_CHAIN AS (
    -- 변동마다 직전 변동이 남긴 개별추산액을 붙인다. PREV_RSV_AMT가 그 값과 같아야 한다(K02).
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_SEQ, R.MVMT_DT, R.PREV_RSV_AMT, R.NEW_RSV_AMT,
           LAG(R.NEW_RSV_AMT) OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ) AS LAST_NEW_AMT
    FROM CLM.RESERVE_MVMT R
    WHERE R.MVMT_DT <= DATE('2025-12-31')
),
RSV_RAISED AS (
    -- 원장 기준 발생손해액: 개별추산액을 올린 금액의 누계. 지급하면 개별추산액이 차감되므로, 지급 누계가 설정
    -- 누계를 넘으면 개별추산액 없이 지급한 건이다.
    SELECT X.CLM_NO,
           SUM(CASE WHEN X.NEW_RSV_AMT > X.PREV_RSV_AMT THEN X.NEW_RSV_AMT - X.PREV_RSV_AMT ELSE 0 END) AS RAISED_AMT,
           MIN(X.MVMT_DT) AS FIRST_RSV_DT
    FROM RSV_CHAIN X
    GROUP BY X.CLM_NO
)
-- C01 모든 사고의 필수 항목
SELECT 'DQ-CLM-C01' AS RULE_ID, 'Completeness' AS DIMENSION,
       'Policy, line, dates of loss and notification, status, cause and branch present' AS RULE_TXT,
       COUNT(*) AS RECORDS_TESTED,
       SUM(CASE WHEN S.POL_NO IS NULL OR S.LOB_CD IS NULL OR S.OCRD_DT IS NULL OR S.RPTD_DT IS NULL
                  OR S.CLM_STAT_CD IS NULL OR S.CAUSE_CD IS NULL OR S.BR_CD IS NULL THEN 1 ELSE 0 END) AS EXCEPTIONS
FROM SCOPE S
UNION ALL
-- C02 종결 사고에는 종결일, 미결 사고에는 담당 팀과 담당자
SELECT 'DQ-CLM-C02', 'Completeness', 'Closed date on closed claims; team and handler on open claims',
       COUNT(*),
       SUM(CASE WHEN (S.CLM_STAT_CD = 'CL' AND S.CLSD_DT IS NULL)
                  OR (S.CLM_STAT_CD IN ('OP', 'RO') AND (S.TEAM_CD IS NULL OR S.HNDLR_ID IS NULL)) THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- C03 자연재해 사고에는 주(county) 필수. 이벤트 준비금과 Cat XoL 회수액을 주별로 배분하기 때문이다.
SELECT 'DQ-CLM-C03', 'Completeness', 'County present on catastrophe event claims',
       COUNT(*), SUM(CASE WHEN COALESCE(TRIM(S.CNTY_NM), '') = '' THEN 1 ELSE 0 END)
FROM SCOPE S
WHERE S.EVENT_CD IS NOT NULL
UNION ALL
-- C04 진단서를 받은 대인 사고에는 상해배상 가이드라인(Personal Injuries Guidelines) 등급 필수(대인 추산에 필요)
SELECT 'DQ-CLM-C04', 'Completeness', 'Guidelines band on injuries with a medical report',
       COUNT(*), SUM(CASE WHEN I.GUIDELINE_BAND_CD IS NULL THEN 1 ELSE 0 END)
FROM CLM.INJURY I
INNER JOIN SCOPE S ON S.CLM_NO = I.CLM_NO
WHERE I.MED_RPT_RCVD_DT IS NOT NULL
UNION ALL
-- V01 일자 순서: 사고일 <= 접수일 <= 종결일, 미래 일자 없음
SELECT 'DQ-CLM-V01', 'Validity', 'Occurrence <= notification <= closure <= year end',
       COUNT(*),
       SUM(CASE WHEN S.OCRD_DT > S.RPTD_DT OR S.RPTD_DT > COALESCE(S.CLSD_DT, S.RPTD_DT)
                  OR S.CLSD_DT > DATE('2025-12-31') OR S.OCRD_DT < DATE('2000-01-01') THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- V02 보종 코드가 목록 안에 있고 사고번호의 보종과 같을 것(KM-MOT-2025-000123)
SELECT 'DQ-CLM-V02', 'Validity', 'LOB_CD in MOT, HHD, COM, LIA, MAR and equal to the line in the claim number',
       COUNT(*),
       SUM(CASE WHEN S.LOB_CD NOT IN ('MOT', 'HHD', 'COM', 'LIA', 'MAR')
                  OR SUBSTR(S.CLM_NO, 4, 3) <> S.LOB_CD OR LENGTH(TRIM(S.CLM_NO)) <> 18 THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- V03 상태·지점·팀 코드가 목록 안에 있을 것(STM은 2025년 2월~4월 접수 사고에만 유효)
SELECT 'DQ-CLM-V03', 'Validity', 'Status, branch and team codes valid',
       COUNT(*),
       SUM(CASE WHEN S.CLM_STAT_CD NOT IN ('OP', 'CL', 'RO') OR S.BR_CD NOT IN ('IE', 'NL')
                  OR S.TEAM_CD NOT IN ('FST', 'COR', 'CLL', 'LIT', 'STM')
                  OR (S.TEAM_CD = 'STM' AND S.RPTD_DT NOT BETWEEN DATE('2025-02-03') AND DATE('2025-04-30'))
                THEN 1 ELSE 0 END)
FROM SCOPE S
UNION ALL
-- V04 수취인 IBAN 형식: 영문 2자, 숫자 2자, 영숫자, 국가별 길이(IE 22, NL 18)
SELECT 'DQ-CLM-V04', 'Validity', 'Payee IBAN form (ISO 13616) on 2025 payments',
       COUNT(*),
       SUM(CASE WHEN P.PAYEE_IBAN IS NULL
                  OR TRANSLATE(SUBSTR(P.PAYEE_IBAN, 1, 2), '', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') <> ''
                  OR TRANSLATE(SUBSTR(P.PAYEE_IBAN, 3, 2), '', '0123456789') <> ''
                  OR TRANSLATE(P.PAYEE_IBAN, '', '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ') <> ''
                  OR (SUBSTR(P.PAYEE_IBAN, 1, 2) = 'IE' AND LENGTH(P.PAYEE_IBAN) <> 22)
                  OR (SUBSTR(P.PAYEE_IBAN, 1, 2) = 'NL' AND LENGTH(P.PAYEE_IBAN) <> 18)
                  OR LENGTH(P.PAYEE_IBAN) NOT BETWEEN 15 AND 34 THEN 1 ELSE 0 END)
FROM CLM.PAYMENT P
WHERE P.PAY_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
UNION ALL
-- K01 지급 누계가 개별추산액 이력으로 뒷받침되는 발생손해액을 넘지 않을 것
SELECT 'DQ-CLM-K01', 'Consistency', 'Paid to date <= case reserve raised to date',
       COUNT(*), SUM(CASE WHEN PD.PAID_AMT > COALESCE(RR.RAISED_AMT, 0) + 0.01 THEN 1 ELSE 0 END)
FROM SCOPE S
INNER JOIN PAID PD ON PD.CLM_NO = S.CLM_NO
LEFT OUTER JOIN RSV_RAISED RR ON RR.CLM_NO = S.CLM_NO
UNION ALL
-- K02 개별추산액 변동이 끊기지 않을 것: 각 변동은 직전 변동이 남긴 금액에서 시작
SELECT 'DQ-CLM-K02', 'Consistency', 'PREV_RSV_AMT equals the previous movement''s NEW_RSV_AMT',
       COUNT(*), SUM(CASE WHEN X.PREV_RSV_AMT <> X.LAST_NEW_AMT OR X.NEW_RSV_AMT < 0 THEN 1 ELSE 0 END)
FROM RSV_CHAIN X
WHERE X.LAST_NEW_AMT IS NOT NULL
UNION ALL
-- K03 사고일 전 지급 없음, 종결 후 재개되지 않은 사고에 지급 없음
SELECT 'DQ-CLM-K03', 'Consistency', 'Payments dated within the claim''s life',
       COUNT(*),
       SUM(CASE WHEN P.PAY_DT < S.OCRD_DT
                  OR (S.CLM_STAT_CD = 'CL' AND P.PAY_DT > S.CLSD_DT + 30 DAYS) THEN 1 ELSE 0 END)
FROM CLM.PAYMENT P
INNER JOIN SCOPE S ON S.CLM_NO = P.CLM_NO
WHERE P.PAY_DT <= DATE('2025-12-31')
UNION ALL
-- T01 접수 후 2일 이내 개별추산액 설정(보상업무 처리지침의 최초 추산 기준)
SELECT 'DQ-CLM-T01', 'Timeliness', 'First case reserve within 2 days of notification, claims notified in 2025',
       COUNT(*),
       SUM(CASE WHEN RR.FIRST_RSV_DT IS NULL OR DAYS(RR.FIRST_RSV_DT) - DAYS(S.RPTD_DT) > 2 THEN 1 ELSE 0 END)
FROM SCOPE S
LEFT OUTER JOIN RSV_RAISED RR ON RR.CLM_NO = S.CLM_NO
WHERE S.RPTD_DT >= DATE('2025-01-01')
UNION ALL
-- T02 손해사정 위임 후 30일 이내 보고서 접수(미접수 위임은 30일이 지나면 예외로 셈)
SELECT 'DQ-CLM-T02', 'Timeliness', 'Adjuster report within 30 days of appointment',
       COUNT(*),
       SUM(CASE WHEN COALESCE(A.RPT_DT, DATE('2025-12-31')) > A.APPT_DT + 30 DAYS THEN 1 ELSE 0 END)
FROM CLM.ADJUSTER_APPT A
INNER JOIN SCOPE S ON S.CLM_NO = A.CLM_NO
WHERE A.APPT_DT BETWEEN DATE('2025-01-01') AND DATE('2025-11-30')
ORDER BY 1
WITH UR;
