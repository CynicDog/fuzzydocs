-- =====================================================================================================================
-- 폭풍 페닉(Storm Fennick): 기준일 현재 주·팀별 사고
--
-- 목적      폭풍 전담반이 보는 폭풍 페닉(EVENT_CD 'STORM-FENNICK') 현황. PARM의 기준일 현재 주별, 보상팀별 접수
--           건수, 미결 건수, 지급보험금 누계, 최근 개별추산액, 발생손해액. Michelle Kearns 센터장에게 드리는
--           분기말 추정 자료와 재보험팀에 보내는 손해통지(loss advice) 갱신에 쓴다.
-- 작성자    Darren Coughlan, 보상 MI 분석 담당, 코크 보상센터
-- 작성일    2025-03-31
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.CLAIM(사고 기본), CLM.PAYMENT(지급), CLM.RESERVE_MVMT(개별추산액 변동)
-- 적재 대상 없음. 조회 전용이며 운영 보상 DB에 WITH UR로, 07:00~09:00 배치 시간을 피해 돌린다.
--
-- 규칙
--   - 접수: 기준일까지 접수(RPTD_DT)된 사고. 사고 코드는 주택보험(HHD)과 기업재산보험(COM)에만 붙는다.
--     STORM-FENNICK이 붙은 자동차 사고는 코드 입력 실수이므로 뺀다(쿼리 3 참고).
--   - 기준일 현재 미결: 종결되지 않았거나 기준일 뒤에 종결된 사고. 재개 사고(RO)는 미결로 센다.
--   - 지급보험금 누계: PAY_DT가 기준일 이전인 유로화 CLM.PAYMENT. 손해사정사가 위임받아 지급한 건은 한 달
--     늦게 장부에 들어오므로(2월 지급액 대사에서 생긴 차이) 지급보험금이 실제보다 적게 나온다.
--   - 개별추산액: 사고·준비금 유형(보험금 IN, 손해조사비 EX)별로 기준일 이전의 마지막 CLM.RESERVE_MVMT.
--     변동액의 합이 아니다. NEW_RSV_AMT는 변동 후 개별추산액이다.
--   - 발생손해액 = 지급보험금 누계 + 미결사고의 개별추산액. IBNR은 넣지 않는다. 계리팀 몫이다.
--   - 팀: 오늘 현재의 TEAM_CD. 전담반 해산 뒤 STM에서 주택·기업재산 팀으로 돌아가는 사고는 팀이 바뀐다.
--     팀별 구분은 오늘 기준이며, 주별 구분에는 영향이 없다.
--
-- 변경 이력
--   2025-02-14  DC  2월 14일 추정용 최초 작성. 주별 건수와 발생손해액만.
--   2025-02-26  DC  개별추산액을 NEW_RSV_AMT 합계가 아니라 준비금 유형별 마지막 변동으로 변경(이중 계산 해소).
--   2025-03-12  DC  팀별 구분과 중복 접수 확인(같은 증권, 같은 접수일) 추가.
--   2025-03-31  DC  기준일을 파라미터(PARM)로 변경. 전담반이 DGTT 권한 없이 돌릴 수 있도록 작업 테이블을
--                   CTE로 대체. 기준일 뒤에 종결된 사고를 기준일 현재 미결로 계산.
--
-- 유의사항  폭풍 전담반이 병합한 중복 기록 312건은 개별추산액 0으로 종결된 상태로 여기 "접수"에 들어 있다.
--           사고 건수를 인용하기 전에 중복 목록(쿼리 2)으로 빼야 한다.
-- =====================================================================================================================

-- 1. 주별 집계. 주마다 팀별 구분과 전체 합계를 붙인다(ROLLUP). CLAIM_POS에서 폭풍 사고마다 기준일 현재
--    상태를 한 행으로 만든 뒤 합산한다.
WITH PARM (AS_AT_DT) AS (
    SELECT DATE('2025-03-31') FROM SYSIBM.SYSDUMMY1
),
STORM AS (
    SELECT C.CLM_NO, C.POL_NO, C.LOB_CD, C.RPTD_DT, C.CLSD_DT, C.CLM_STAT_CD,
           -- 전화 접수 건은 보상시스템에서 주를 비워 둘 수 있다. 빼지 말고 보이게 둔다
           COALESCE(NULLIF(TRIM(C.CNTY_NM), ''), '(not recorded)') AS CNTY_NM,
           COALESCE(C.TEAM_CD, '???') AS TEAM_CD,
           P.AS_AT_DT
    FROM CLM.CLAIM C
    CROSS JOIN PARM P
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND C.LOB_CD IN ('HHD', 'COM')
      AND C.BR_CD = 'IE'
      AND C.RPTD_DT <= P.AS_AT_DT
),
PAID AS (
    SELECT S.CLM_NO, SUM(PY.PAY_AMT) AS PAID_AMT
    FROM STORM S
    INNER JOIN CLM.PAYMENT PY
            ON PY.CLM_NO = S.CLM_NO
           AND PY.PAY_DT <= S.AS_AT_DT
    WHERE PY.CCY_CD = 'EUR'
    GROUP BY S.CLM_NO
),
RSV_LAST AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD
                              ORDER BY R.MVMT_DT DESC, R.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT R
    INNER JOIN STORM S ON S.CLM_NO = R.CLM_NO
    WHERE R.MVMT_DT <= S.AS_AT_DT
      AND R.RSV_TYP_CD IN ('IN', 'EX')
),
RSV AS (
    SELECT L.CLM_NO, SUM(L.NEW_RSV_AMT) AS RSV_AMT
    FROM RSV_LAST L
    WHERE L.RN = 1
    GROUP BY L.CLM_NO
),
CLAIM_POS AS (
    SELECT S.CLM_NO, S.LOB_CD, S.CNTY_NM, S.TEAM_CD,
           CASE WHEN S.CLSD_DT IS NULL OR S.CLSD_DT > S.AS_AT_DT OR S.CLM_STAT_CD = 'RO'
                THEN 1 ELSE 0 END AS OPEN_IND,
           COALESCE(PD.PAID_AMT, 0) AS PAID_AMT,
           -- 종결 변동이 전기되지 않아 종결 사고에 예전 개별추산액이 남아 있을 수 있다. 0으로 본다
           CASE WHEN S.CLSD_DT IS NULL OR S.CLSD_DT > S.AS_AT_DT OR S.CLM_STAT_CD = 'RO'
                THEN COALESCE(RV.RSV_AMT, 0) ELSE 0 END AS RSV_AMT
    FROM STORM S
    LEFT OUTER JOIN PAID PD ON PD.CLM_NO = S.CLM_NO
    LEFT OUTER JOIN RSV RV ON RV.CLM_NO = S.CLM_NO
)
SELECT CASE WHEN GROUPING(F.CNTY_NM) = 1 THEN 'ALL COUNTIES' ELSE F.CNTY_NM END AS COUNTY,
       CASE WHEN GROUPING(F.TEAM_CD) = 1 THEN 'ALL' ELSE F.TEAM_CD END        AS TEAM,
       COUNT(*)                                                                 AS REPORTED,
       SUM(F.OPEN_IND)                                                          AS OPEN_CLAIMS,
       SUM(CASE WHEN F.LOB_CD = 'HHD' THEN 1 ELSE 0 END)                        AS HOUSEHOLD,
       SUM(CASE WHEN F.LOB_CD = 'COM' THEN 1 ELSE 0 END)                        AS COMMERCIAL,
       SUM(F.PAID_AMT)                                                          AS PAID_TO_DATE,
       SUM(F.RSV_AMT)                                                           AS CASE_RESERVE,
       SUM(F.PAID_AMT + F.RSV_AMT)                                              AS INCURRED,
       DECIMAL(SUM(F.PAID_AMT + F.RSV_AMT) / NULLIF(COUNT(*), 0), 15, 2)        AS AVG_INCURRED,
       -- 주별 미결 중 아직 폭풍 전담반에 있는 비중: 전담반 해산 때 평상시 팀으로 넘어갈 몫
       DECIMAL(100.0 * SUM(CASE WHEN F.TEAM_CD = 'STM' AND F.OPEN_IND = 1 THEN 1 ELSE 0 END)
               / NULLIF(SUM(F.OPEN_IND), 0), 5, 1)                              AS PCT_OPEN_ON_STM
FROM CLAIM_POS F
GROUP BY ROLLUP (F.CNTY_NM, F.TEAM_CD)
ORDER BY GROUPING(F.CNTY_NM), F.CNTY_NM, GROUPING(F.TEAM_CD) DESC, F.TEAM_CD
WITH UR;

-- 2. 중복 접수 확인: 같은 증권이 같은 날 두 번 이상 접수된 건. 폭풍 전담반은 처음 몇 주 동안 전화, 중개사
--    메일, 손해사정 보고서마다 사고를 하나씩 열었고, 사본마다 사고 기본 개별추산액이 잡혀 있을 수 있다.
--    전담반이 병합하도록 목록으로 내며, 개별추산액이 두 건 이상에 잡힌 경우를 먼저 보인다.
WITH RSV_NOW AS (
    SELECT R.CLM_NO, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD
                              ORDER BY R.MVMT_DT DESC, R.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT R
    WHERE R.MVMT_DT <= DATE('2025-03-31')
),
STORM_RSV AS (
    SELECT C.CLM_NO, C.POL_NO, C.RPTD_DT, C.CLM_STAT_CD,
           COALESCE(SUM(N.NEW_RSV_AMT), 0) AS RSV_AMT
    FROM CLM.CLAIM C
    LEFT OUTER JOIN RSV_NOW N ON N.CLM_NO = C.CLM_NO AND N.RN = 1
    WHERE C.EVENT_CD = 'STORM-FENNICK'
      AND C.POL_NO IS NOT NULL
      AND C.RPTD_DT <= DATE('2025-03-31')
    GROUP BY C.CLM_NO, C.POL_NO, C.RPTD_DT, C.CLM_STAT_CD
)
SELECT D.POL_NO, D.RPTD_DT,
       COUNT(*)                                            AS N_CLAIMS,
       SUM(CASE WHEN D.RSV_AMT > 0 THEN 1 ELSE 0 END)      AS N_WITH_RESERVE,
       MIN(D.CLM_NO)                                       AS FIRST_CLM_NO,
       MAX(D.CLM_NO)                                       AS LAST_CLM_NO,
       LISTAGG(D.CLM_STAT_CD, '/')                         AS STATUSES,
       -- 남겨야 할 사고 한 건 위에 중복 건이 더 얹은 개별추산액
       SUM(D.RSV_AMT) - MAX(D.RSV_AMT)                     AS RSV_ON_COPIES
FROM STORM_RSV D
GROUP BY D.POL_NO, D.RPTD_DT
HAVING COUNT(*) > 1
ORDER BY CASE WHEN SUM(CASE WHEN D.RSV_AMT > 0 THEN 1 ELSE 0 END) > 1 THEN 0 ELSE 1 END,
         SUM(D.RSV_AMT) - MAX(D.RSV_AMT) DESC, D.POL_NO
FETCH FIRST 500 ROWS ONLY;

-- 3. 코드 확인: 재물보험 밖에서 사고 코드가 붙었거나 폭풍 이틀 밖에 일어난 사고
SELECT C.CLM_NO, C.LOB_CD, C.OCRD_DT, C.RPTD_DT, C.TEAM_CD, C.CLM_STAT_CD
FROM CLM.CLAIM C
WHERE C.EVENT_CD = 'STORM-FENNICK'
  AND (C.LOB_CD NOT IN ('HHD', 'COM')
       OR C.OCRD_DT NOT BETWEEN DATE('2025-02-03') AND DATE('2025-02-04'))
ORDER BY C.RPTD_DT, C.CLM_NO
WITH UR;
