-- =====================================================================================================================
-- 구상·잔존물 회수 진행 현황: 보종·경과기간별 회수 예상액 대비 회수액
--
-- 목적      보상관리위원회와 재무팀(회수 미수금)에 분기마다 내는 회수 진행 현황. 보종·회수 유형별로 회수
--           예상액, 회수액, 미회수액과 그 경과기간, 그리고 이미 종결한 사고에 남아 있는 미회수 건(아무도 챙기지
--           않는 건)을 본다. 재무팀은 실제로 회수한 금액만 장부에 올린다. 미회수액 열은 위원회용이지 원장용이
--           아니다.
-- 작성자    Sinéad Mulcahy, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-10-06
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.RECOVERY(구상·잔존물 회수), CLM.CLAIM(사고 기본), CLM.PAYMENT(지급)
-- 적재 대상 없음
--
-- 분석 질문  회수 예상액 가운데 얼마를 받았고, 나머지는 어디서 오래 묵고 있는가?
--
-- 규칙
--   - 회수 유형 RCVY_TYP_CD: 'SU' 구상(제3자나 그 보험사 상대), 'SV' 잔존물(전손 차량, 훼손 재고 매각).
--     그 밖의 코드는 'OTHER'로 보이며 원래 있어서는 안 된다.
--   - 미회수액: RCVD_DT가 없거나 회수액이 모자라면 EXPCTD_AMT - RCVD_AMT. 일부만 회수한 건은 잔액만큼
--     미회수로 남는다.
--   - 경과기간: 사고 접수 후 개월 수(회수 건은 회수 전까지 자체 날짜가 없다). 구간은 6개월 미만, 6-12,
--     12-24, 24개월 초과. 24개월 초과분은 대손 검토 대상이다.
--   - 사고별 지급보험금: CLM.PAYMENT. 지급한 금액 대비 회수율을 보려고 붙인다.
--   - 로테르담항 컨테이너 화재의 구상(해상, 화주 상대)은 단일 고액 건이라 쿼리 2에서 따로 본다. 함께 두면
--     해상 보종 전체가 이 한 건에 묻힌다.
--
-- 변경 이력
--   2025-04-07  SM  최초 작성. 보종별 회수 예상액과 회수액.
--   2025-07-07  SM  경과기간 구간 추가. 미회수 건이 남은 종결 사고 추가.
--   2025-10-06  SM  회수율 산출용 사고별 지급보험금 추가. 로테르담항 화재(사고번호 KM-MAR-2025-000204) 분리.
--
-- 유의사항  EXPCTD_AMT는 담당자가 당시에 잡은 추정액이며, 제3자가 다투어도 거의 고치지 않는다.
-- =====================================================================================================================

-- 1. 보종·회수 유형·경과기간 구간별 현황
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-09-30') FROM SYSIBM.SYSDUMMY1
),
RCV AS (
    SELECT R.RCVY_ID, R.CLM_NO, C.LOB_CD, C.CLM_STAT_CD, C.RPTD_DT,
           CASE R.RCVY_TYP_CD WHEN 'SU' THEN 'SUBROGATION' WHEN 'SV' THEN 'SALVAGE' ELSE 'OTHER' END     AS RCVY_TYPE,
           COALESCE(R.EXPCTD_AMT, 0)                                                                     AS EXPECTED,
           CASE WHEN R.RCVD_DT <= P.AS_AT_DT THEN COALESCE(R.RCVD_AMT, 0) ELSE 0 END                     AS RECEIVED,
           (YEAR(P.AS_AT_DT) * 12 + MONTH(P.AS_AT_DT)) - (YEAR(C.RPTD_DT) * 12 + MONTH(C.RPTD_DT))       AS AGE_MTHS
    FROM CLM.RECOVERY R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    CROSS JOIN PARM P
    WHERE C.RPTD_DT <= P.AS_AT_DT
      AND R.CLM_NO <> 'KM-MAR-2025-000204'
),
PAID AS (
    SELECT PY.CLM_NO, SUM(PY.PAY_AMT) AS PAID_AMT
    FROM CLM.PAYMENT PY
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = PY.CLM_NO
    WHERE EXISTS (SELECT 1 FROM CLM.RECOVERY R WHERE R.CLM_NO = C.CLM_NO)
    GROUP BY PY.CLM_NO
),
BANDED AS (
    SELECT X.RCVY_ID, X.CLM_NO, X.LOB_CD, X.CLM_STAT_CD, X.RCVY_TYPE, X.EXPECTED, X.RECEIVED,
           CASE WHEN X.EXPECTED > X.RECEIVED THEN X.EXPECTED - X.RECEIVED ELSE 0 END AS OUTSTANDING,
           -- 한 사고에 회수 건이 둘이면(자동차 전손 한 건의 잔존물과 구상) 지급보험금은 한 번만 센다
           ROW_NUMBER() OVER (PARTITION BY X.CLM_NO ORDER BY X.RCVY_ID)               AS RN,
           CASE WHEN X.AGE_MTHS < 6 THEN '1: under 6m'
                WHEN X.AGE_MTHS < 12 THEN '2: 6-12m'
                WHEN X.AGE_MTHS < 24 THEN '3: 12-24m'
                ELSE '4: over 24m' END                                          AS AGE_BAND
    FROM RCV X
)
SELECT B.LOB_CD,
       B.RCVY_TYPE,
       B.AGE_BAND,
       COUNT(*)                                                                AS RECOVERIES,
       SUM(B.EXPECTED)                                                         AS EXPECTED,
       SUM(B.RECEIVED)                                                         AS RECEIVED,
       SUM(B.OUTSTANDING)                                                      AS OUTSTANDING,
       DECIMAL(100.0 * SUM(B.RECEIVED) / NULLIF(SUM(B.EXPECTED), 0), 5, 1)     AS PCT_RECEIVED,
       SUM(CASE WHEN B.CLM_STAT_CD = 'CL' AND B.OUTSTANDING > 0 THEN B.OUTSTANDING ELSE 0 END) AS OUTSTANDING_ON_CLOSED,
       DECIMAL(100.0 * SUM(B.RECEIVED) / NULLIF(SUM(CASE WHEN B.RN = 1 THEN COALESCE(PD.PAID_AMT, 0) ELSE 0 END), 0), 5, 1) AS RECOVERY_RATE_ON_PAID,
       DECIMAL(100.0 * SUM(B.OUTSTANDING) / SUM(SUM(B.OUTSTANDING)) OVER (PARTITION BY B.LOB_CD), 5, 1) AS PCT_OF_LINE_OUTSTANDING
FROM BANDED B
LEFT OUTER JOIN PAID PD ON PD.CLM_NO = B.CLM_NO
GROUP BY B.LOB_CD, B.RCVY_TYPE, B.AGE_BAND
ORDER BY B.LOB_CD, B.RCVY_TYPE, B.AGE_BAND
WITH UR;

-- 2. 로테르담항 컨테이너 화재 구상 건만 따로
SELECT R.CLM_NO, R.RCVY_TYP_CD, R.RCVY_FROM_NM, R.EXPCTD_AMT, R.RCVD_AMT, R.RCVD_DT,
       C.OCRD_DT, C.CLM_STAT_CD, C.EVENT_CD,
       (SELECT SUM(PY.PAY_AMT) FROM CLM.PAYMENT PY WHERE PY.CLM_NO = C.CLM_NO) AS PAID_GROSS
FROM CLM.RECOVERY R
INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
WHERE C.CLM_NO = 'KM-MAR-2025-000204'
WITH UR;
