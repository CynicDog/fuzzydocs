-- =====================================================================================================================
-- 폭풍 페닉(Storm Fennick): 주·팀별 사고 처리 속도, 2025년 6월 30일까지
--
-- 목적      폭풍 페닉 사후검토 자료. 6월 30일까지 다섯 달 동안 주별, 팀별로 얼마나 빨리 보험금을 지급하고
--           종결했는지 본다. 접수부터 최초 지급, 마지막 지급, 종결까지의 일수, 30·60·90일 안에 종결한 비중,
--           6월 30일 현재 미결 건수. Michelle 센터장은 손해사정사가 가장 늦게 들어간 서부(메이요주, 골웨이주,
--           슬라이고주)가 코크주·케리주보다 오래 기다렸는지, 폭풍 전담반이 평상시 팀에 남은 사고보다 빨랐는지를
--           알고 싶어 한다.
-- 작성자    Darren Coughlan, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-07-02
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.CLAIM(사고 기본), CLM.PAYMENT(지급)
-- 적재 대상 없음
--
-- 분석 질문  2025년 6월 30일 현재, 폭풍 페닉 사고는 주·팀별로 얼마나 빨리 지급되고 종결되었는가?
--
-- 규칙
--   - 폭풍 사고: EVENT_CD 'STORM-FENNICK' 중 주택보험과 기업재산보험만. 이 코드가 붙은 자동차 사고는
--     주별 폭풍 보고서에서와 같이 코드 입력 실수로 본다.
--   - 6월 30일 기준: PAY_DT가 그날 이전인 지급만 넣고, CLSD_DT가 그날 이전이면 종결로 본다. 그 뒤에 종결했다가
--     재개한 사고도 6월 30일에 종결 상태였으면 종결로 센다.
--   - 일수는 RPTD_DT부터의 역일 수. 접수일보다 앞선 날짜의 지급(다음 날 입력한 긴급 지급)은 0일로 센다.
--   - 팀: 6월 30일 현재 기록된 TEAM_CD. 전담반(STM)은 4월 30일 해산하면서 미결 사고를 일반팀에 돌려주었으므로
--     6월 30일 STM 미결 건수는 0이어야 한다. 이 값은 검증용이다.
--   - 사고가 20건 미만인 주(폭풍 경로 밖)는 'OTHER'로 묶는다.
--
-- 변경 이력
--   2025-04-30  DC  폭풍 전담반 해산 시점에 최초 작성. 주별 최초 지급까지 일수.
--   2025-06-09  DC  종결까지 일수와 30/60/90일 종결 비중 추가. 팀별 구분.
--   2025-07-02  DC  사후검토용으로 6월 30일에 고정. 기준일 이후 지급 제외. 사고가 적은 주를 묶음.
--
-- 유의사항  손해사정사가 위임받아 지급한 건은 CLM.PAYMENT에 최대 한 달 늦게 들어온다. 그런 사고는 최초
--           지급이 실제보다 늦게 잡힌다.
-- =====================================================================================================================

WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-06-30') FROM SYSIBM.SYSDUMMY1
),
STORM AS (
    SELECT C.CLM_NO, C.LOB_CD, C.TEAM_CD, C.RPTD_DT, C.CNTY_NM,
           CASE WHEN C.CLSD_DT <= X.AS_AT_DT THEN C.CLSD_DT END                          AS CLSD_AT_DT,
           COUNT(*) OVER (PARTITION BY C.CNTY_NM)                                         AS CNTY_CLAIMS
    FROM CLM.CLAIM C
    CROSS JOIN PARM X
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND C.LOB_CD IN ('HHD', 'COM')
      AND C.RPTD_DT <= X.AS_AT_DT
),
PAY AS (
    SELECT P.CLM_NO,
           MIN(P.PAY_DT)  AS FIRST_PAY_DT,
           MAX(P.PAY_DT)  AS LAST_PAY_DT,
           SUM(P.PAY_AMT) AS PAID_AMT,
           COUNT(*)       AS PAYMENTS
    FROM CLM.PAYMENT P
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = P.CLM_NO
    CROSS JOIN PARM X
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND P.PAY_DT <= X.AS_AT_DT
    GROUP BY P.CLM_NO
),
SPEED AS (
    SELECT S.CLM_NO, S.LOB_CD, S.TEAM_CD,
           CASE WHEN S.CNTY_CLAIMS < 20 THEN 'OTHER' ELSE S.CNTY_NM END                   AS COUNTY,
           CASE WHEN P.FIRST_PAY_DT < S.RPTD_DT THEN 0
                ELSE DAYS(P.FIRST_PAY_DT) - DAYS(S.RPTD_DT) END                            AS D_FIRST_PAY,
           DAYS(P.LAST_PAY_DT) - DAYS(S.RPTD_DT)                                           AS D_LAST_PAY,
           DAYS(S.CLSD_AT_DT) - DAYS(S.RPTD_DT)                                            AS D_CLOSE,
           COALESCE(P.PAID_AMT, 0)                                                         AS PAID_AMT,
           COALESCE(P.PAYMENTS, 0)                                                         AS PAYMENTS
    FROM STORM S
    LEFT OUTER JOIN PAY P ON P.CLM_NO = S.CLM_NO
)
SELECT K.COUNTY,
       K.TEAM_CD,
       COUNT(*)                                                                          AS CLAIMS,
       SUM(K.PAID_AMT)                                                                   AS PAID_TO_30_JUNE,
       DECIMAL(AVG(DOUBLE(K.D_FIRST_PAY)), 7, 1)                                         AS AVG_DAYS_FIRST_PAY,
       DECIMAL(AVG(DOUBLE(K.D_LAST_PAY)), 7, 1)                                          AS AVG_DAYS_LAST_PAY,
       DECIMAL(AVG(DOUBLE(K.D_CLOSE)), 7, 1)                                             AS AVG_DAYS_TO_CLOSE,
       DECIMAL(100.0 * SUM(CASE WHEN K.D_CLOSE <= 30 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS PCT_CLOSED_30,
       DECIMAL(100.0 * SUM(CASE WHEN K.D_CLOSE <= 60 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS PCT_CLOSED_60,
       DECIMAL(100.0 * SUM(CASE WHEN K.D_CLOSE <= 90 THEN 1 ELSE 0 END) / COUNT(*), 5, 1) AS PCT_CLOSED_90,
       SUM(CASE WHEN K.D_CLOSE IS NULL THEN 1 ELSE 0 END)                                AS OPEN_AT_30_JUNE,
       DECIMAL(AVG(DOUBLE(K.PAYMENTS)), 5, 1)                                            AS PAYMENTS_PER_CLAIM
FROM SPEED K
-- 주별 소계와 폭풍 전체 합계는 ROLLUP으로 낸다. TEAM_CD가 null인 행이 주 소계다
GROUP BY ROLLUP (K.COUNTY, K.TEAM_CD)
ORDER BY K.COUNTY, K.TEAM_CD
WITH UR;
