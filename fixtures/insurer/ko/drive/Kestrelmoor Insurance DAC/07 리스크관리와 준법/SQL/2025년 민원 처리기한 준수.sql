-- =====================================================================================================================
-- 2025년 민원 처리기한 준수: 소비자보호규정 기준 접수 확인과 최종 회신
--
-- 목적      2025년에 접수한 모든 민원(CLM.COMPLAINT)을 소비자보호규정(Consumer Protection Code 2012, CPC)이 정한
--           두 기한에 비추어 점검한다. 접수 후 5영업일 안에 서면으로 접수를 확인하고, 40영업일 안에 해결한다
--           (못 하면 민원인에게 사유, 해결 예정 시점, 금융서비스·연금 옴부즈만(FSPO)에 제기할 권리를 알린다).
--           결과는 민원 유형·접수 월별로 내고 기한별 위반 비중을 붙인다. 2026년 준법 점검 계획과 감사위원회용.
-- 작성자    Róisín Kehoe, 준법감시 분석 담당(Eimear Gaskin 준법감시인 요청)
-- 작성일    2025-12-01
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.COMPLAINT(민원). 달력 생성용 SYSIBM.SYSDUMMY1
-- 적재 대상 없음
--
-- 규칙
--   - 영업일: 월~금 중 아일랜드 공휴일이 아닌 날. 성금요일은 공휴일이 아니므로 영업일로 센다(2025년 3월
--     Eimear 준법감시인 결정). 공휴일은 아래에 직접 입력했다. 12월 접수 민원의 40영업일이 2월까지 이어지므로
--     2026년 공휴일도 넣었다.
--   - 기한은 접수 다음 영업일부터 센다. 접수일은 RCVD_DT 당일 또는 그 전 마지막 영업일이므로, 토요일에
--     접수한 민원도 금요일 접수분과 같이 월요일부터 센다.
--   - 위반: 처리일이 기한보다 늦거나, 처리일이 없고 실행일 현재 기한이 지난 경우. 처리일이 없고 기한이
--     아직 남은 민원은 "진행 중"으로 보고 비중 계산에서 뺀다.
--   - 민원 유형은 기록된 그대로. 6월 개인정보 유출 관련 민원은 민원 대장에서 "Data protection: misdirected
--     renewal notice"로 유형을 바꿨으므로 그 이름으로 나온다.
--
-- 변경 이력
--   2025-04-03  RK  1분기용 최초 작성. 영업일이 아닌 역일(5일, 40일) 기준. 철회.
--   2025-04-10  RK  2025년 공휴일을 넣은 재귀 CTE로 영업일 달력 생성.
--   2025-09-15  RK  진행 중 민원을 위반 비중에서 제외. 접수 전 날짜의 접수 확인 표시.
--   2025-12-01  RK  2026년 공휴일 추가. 점검 계획용으로 유형·월별 소계(ROLLUP) 추가.
--
-- 유의사항  ACK_DT는 발송일이 아니라 서신 생성일이다. 전화로 접수를 확인하고 당일 종결한 민원("5일 내 해결"
--           경로)은 ACK_DT = FINAL_RSP_DT이며 두 기한을 모두 충족한다.
-- =====================================================================================================================

WITH CAL (D) AS (
    -- 2025년 1월 1일~2026년 3월 31일, 하루 한 행(Db2 재귀 CTE)
    SELECT DATE('2025-01-01') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT C.D + 1 DAY FROM CAL C WHERE C.D < DATE('2026-03-31')
),
HOLIDAY (D, HOLIDAY_NM) AS (
    SELECT DATE('2025-01-01'), 'New Year''s Day'  FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-02-03'), 'St Brigid''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-03-17'), 'St Patrick''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-04-21'), 'Easter Monday'    FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-05-05'), 'May bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-06-02'), 'June bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-08-04'), 'August bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-10-27'), 'October bank holiday' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-12-25'), 'Christmas Day'    FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2025-12-26'), 'St Stephen''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2026-01-01'), 'New Year''s Day'  FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2026-02-02'), 'St Brigid''s Day' FROM SYSIBM.SYSDUMMY1 UNION ALL
    SELECT DATE('2026-03-17'), 'St Patrick''s Day' FROM SYSIBM.SYSDUMMY1
),
BDAY AS (
    -- 영업일에 순번을 매긴다. 기한 = 접수일 순번 + 5(또는 + 40)
    SELECT C.D, ROW_NUMBER() OVER (ORDER BY C.D) AS BD_NO
    FROM CAL C
    WHERE DAYOFWEEK_ISO(C.D) <= 5
      AND NOT EXISTS (SELECT 1 FROM HOLIDAY H WHERE H.D = C.D)
),
CMP AS (
    SELECT K.CMPLT_REF, K.RCVD_DT, K.ACK_DT, K.FINAL_RSP_DT, K.LOB_CD,
           COALESCE(NULLIF(TRIM(K.CATEGORY), ''), '(uncategorised)') AS CATEGORY,
           VARCHAR_FORMAT(K.RCVD_DT, 'YYYY-MM') AS RCVD_MTH,
           -- 접수일: 접수 당일 또는 그 전 마지막 영업일(주말 접수는 금요일 순번을 받으므로 1영업일째는
           -- 다음 월요일)
           (SELECT MAX(B.BD_NO) FROM BDAY B WHERE B.D <= K.RCVD_DT) AS START_BD
    FROM CLM.COMPLAINT K
    WHERE K.RCVD_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')
),
DUE AS (
    SELECT M.*,
           (SELECT B.D FROM BDAY B WHERE B.BD_NO = M.START_BD + 5)  AS ACK_DUE_DT,
           (SELECT B.D FROM BDAY B WHERE B.BD_NO = M.START_BD + 40) AS FINAL_DUE_DT
    FROM CMP M
),
TESTED AS (
    SELECT U.*,
           CASE WHEN U.ACK_DT IS NOT NULL AND U.ACK_DT > U.ACK_DUE_DT THEN 'BREACH'
                WHEN U.ACK_DT IS NULL AND U.ACK_DUE_DT < CURRENT DATE THEN 'BREACH'
                WHEN U.ACK_DT IS NULL THEN 'PENDING'
                ELSE 'MET' END AS ACK_RESULT,
           CASE WHEN U.FINAL_RSP_DT IS NOT NULL AND U.FINAL_RSP_DT > U.FINAL_DUE_DT THEN 'BREACH'
                WHEN U.FINAL_RSP_DT IS NULL AND U.FINAL_DUE_DT < CURRENT DATE THEN 'BREACH'
                WHEN U.FINAL_RSP_DT IS NULL THEN 'PENDING'
                ELSE 'MET' END AS FINAL_RESULT,
           -- 데이터 품질: 접수 전 날짜의 접수 확인, 또는 접수 확인 전 날짜의 최종 회신
           CASE WHEN U.ACK_DT < U.RCVD_DT OR U.FINAL_RSP_DT < U.ACK_DT THEN 1 ELSE 0 END AS DQ_FLAG
    FROM DUE U
)
SELECT CASE WHEN GROUPING(T.CATEGORY) = 1 THEN 'ALL CATEGORIES' ELSE T.CATEGORY END   AS CATEGORY,
       CASE WHEN GROUPING(T.RCVD_MTH) = 1 THEN 'YEAR' ELSE T.RCVD_MTH END             AS MONTH_RECEIVED,
       COUNT(*)                                                                      AS RECEIVED,
       SUM(CASE WHEN T.ACK_RESULT <> 'PENDING' THEN 1 ELSE 0 END)                    AS ACK_TESTED,
       SUM(CASE WHEN T.ACK_RESULT = 'BREACH' THEN 1 ELSE 0 END)                      AS ACK_BREACHES,
       DECIMAL(100.0 * SUM(CASE WHEN T.ACK_RESULT = 'BREACH' THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN T.ACK_RESULT <> 'PENDING' THEN 1 ELSE 0 END), 0), 5, 1) AS ACK_BREACH_PCT,
       SUM(CASE WHEN T.FINAL_RESULT <> 'PENDING' THEN 1 ELSE 0 END)                  AS FINAL_TESTED,
       SUM(CASE WHEN T.FINAL_RESULT = 'BREACH' THEN 1 ELSE 0 END)                    AS FINAL_BREACHES,
       DECIMAL(100.0 * SUM(CASE WHEN T.FINAL_RESULT = 'BREACH' THEN 1 ELSE 0 END)
               / NULLIF(SUM(CASE WHEN T.FINAL_RESULT <> 'PENDING' THEN 1 ELSE 0 END), 0), 5, 1) AS FINAL_BREACH_PCT,
       SUM(CASE WHEN T.FINAL_RESULT = 'PENDING' THEN 1 ELSE 0 END)                   AS STILL_OPEN,
       SUM(T.DQ_FLAG)                                                                AS DATE_ERRORS
FROM TESTED T
GROUP BY ROLLUP (T.CATEGORY, T.RCVD_MTH)
ORDER BY GROUPING(T.CATEGORY), T.CATEGORY, GROUPING(T.RCVD_MTH), T.RCVD_MTH
WITH UR;
