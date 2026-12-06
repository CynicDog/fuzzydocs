-- =====================================================================================================================
-- 성별 임금격차 산출 기초자료, 2025년 6월 30일 기준: 성별·직급별 시간당 임금의 평균과 중위값(집계값)
--
-- 목적      2021년 성별임금격차정보법(Gender Pay Gap Information Act 2021)과 그 시행규칙에 따른 2025년 성별
--           임금격차 보고서의 근거 수치. 직급별·전체 남녀 시간당 임금의 평균과 중위값, 그 격차, 임금 사분위별
--           남녀 비중, 기준일까지 12개월 동안 상여금을 받은 남녀 인원(상여금 격차 자체는 보상팀의 상여금
--           파일로 산출). 보고서는 12월 말까지 공시하며, Gráinne 인사총괄은 9월에 초안을 받기를 원한다.
-- 작성자    Orlaith Breen, 인사 분석 담당(Gráinne Hollis 인사총괄 요청)
-- 작성일    2025-07-28
-- 서버      KMHR01 (SQL Server), 데이터베이스 KMHR, 스키마 hr
-- 원천      hr.POSITION(직위: 기준일의 직급과 FTE), hr.EMPLOYEE(직원: 성별, 고용 기간), hr.PAYROLL_LINE(급여 내역)
-- 적재 대상 없음
--
-- 분석 질문  당사의 남녀 시간당 임금 격차는 평균과 중위값으로 전체와 직급별 각각 얼마인가. 여성은 임금 분포의
--           어디에 몰려 있는가.
--
-- 규칙      - 기준일 2025년 6월 30일(2024년과 같이 회사가 정한 날). 대상 직원: 기준일 재직자.
--           - 시간당 임금: 2025년 6월분 통상임금(BASIC, ALLOWANCE, SHIFT. OVERTIME, BONUS, 회사 부담 비용 제외)
--             ÷ 해당 월 소정근로시간(FTE x 37.5시간 x 52 / 12).
--           - 상여금: 2024년 7월~2025년 6월의 12개 급여기간에 지급한 BONUS 항목.
--           - 격차: (남성 수치 - 여성 수치) ÷ 남성 수치, %. 양수면 여성의 임금이 낮다는 뜻이다.
--           - 법이 정한 보고 대상은 남성과 여성이다. 성별이 X로 기록된 직원은 격차와 사분위에서 빼고, 그
--             인원수는 이 쿼리가 아니라 인사팀이 보고서 본문에 적는다.
--
-- 변경 이력
--   2024-08-05  OB  2024년 보고서용 최초 작성. 기준일 2024년 6월 28일.
--   2025-07-28  OB  2025년 기준일 적용. 직급별 격차 추가. 남성 또는 여성이 5명 미만인 셀 비공개.
--
-- 유의사항  근로시간은 실근로시간이 아니라 소정근로시간이다. KMHR01에 연장근로 시간이 없어 연장근로수당을
--           통상임금에서 뺀다. 급여 공제형 복리후생(salary sacrifice)은 여기서 차감하지 않는다.
--           개인정보: 성별과 임금은 개인정보이며, 이 쿼리는 집계를 위해 사번 단위로 읽고 한 사람에 관한 행은
--           내지 않는다. 남성이나 여성이 5명 미만인 직급은 수치를 표시하지 않아 누구의 임금도 추정할 수 없게
--           한다. 처리 근거: GDPR 제6조 제1항 (c)호(이 법에 따른 법적 의무). 이름 등 다른 개인정보 컬럼은 읽지
--           않는다.
-- =====================================================================================================================

DECLARE @snapshot DATE = '2025-06-30';

-- 1. 직급별·성별 시간당 임금의 평균과 중위값, 격차(직급 'All'은 회사 전체)
WITH position_at AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.FTE,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @snapshot
),
ordinary_pay AS (
    SELECT pl.EMP_NO, SUM(pl.AMOUNT) AS june_pay
    FROM hr.PAYROLL_LINE AS pl
    WHERE pl.PAY_PERIOD = '2025-06'
      AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT')
    GROUP BY pl.EMP_NO
),
relevant AS (
    SELECT e.EMP_NO, e.GENDER_CD, pa.GRADE_CD,
           op.june_pay / (pa.FTE * 37.5 * 52 / 12) AS hourly_pay
    FROM hr.EMPLOYEE AS e
    INNER JOIN position_at AS pa ON pa.EMP_NO = e.EMP_NO AND pa.rn = 1
    INNER JOIN ordinary_pay AS op ON op.EMP_NO = e.EMP_NO
    WHERE e.HIRE_DATE <= @snapshot
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @snapshot)
      AND e.GENDER_CD IN ('F', 'M')
      AND pa.FTE > 0
),
by_grade AS (
    SELECT r.GRADE_CD, r.GENDER_CD, r.hourly_pay,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.hourly_pay) OVER (PARTITION BY r.GRADE_CD, r.GENDER_CD) AS median_pay
    FROM relevant AS r
    UNION ALL
    SELECT 'All', r.GENDER_CD, r.hourly_pay,
           PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.hourly_pay) OVER (PARTITION BY r.GENDER_CD)
    FROM relevant AS r
),
cell AS (
    SELECT g.GRADE_CD,
           SUM(CASE WHEN g.GENDER_CD = 'M' THEN 1 ELSE 0 END)                AS men,
           SUM(CASE WHEN g.GENDER_CD = 'F' THEN 1 ELSE 0 END)                AS women,
           AVG(CASE WHEN g.GENDER_CD = 'M' THEN g.hourly_pay END)            AS mean_men,
           AVG(CASE WHEN g.GENDER_CD = 'F' THEN g.hourly_pay END)            AS mean_women,
           MAX(CASE WHEN g.GENDER_CD = 'M' THEN g.median_pay END)            AS median_men,
           MAX(CASE WHEN g.GENDER_CD = 'F' THEN g.median_pay END)            AS median_women
    FROM by_grade AS g
    GROUP BY g.GRADE_CD
)
SELECT c.GRADE_CD, c.men, c.women,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.mean_men AS DECIMAL(9, 2)) END     AS mean_hourly_men,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.mean_women AS DECIMAL(9, 2)) END   AS mean_hourly_women,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.median_men AS DECIMAL(9, 2)) END   AS median_hourly_men,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL ELSE CAST(c.median_women AS DECIMAL(9, 2)) END AS median_hourly_women,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL
            ELSE CAST(100.0 * (c.mean_men - c.mean_women) / c.mean_men AS DECIMAL(5, 1)) END       AS mean_gap_pct,
       CASE WHEN c.men < 5 OR c.women < 5 THEN NULL
            ELSE CAST(100.0 * (c.median_men - c.median_women) / c.median_men AS DECIMAL(5, 1)) END AS median_gap_pct
FROM cell AS c
ORDER BY CASE WHEN c.GRADE_CD = 'All' THEN 1 ELSE 0 END, c.GRADE_CD;

-- 2. 임금 사분위와 상여금: 시간당 임금 분포의 사분위별 여성·남성 비중, 기준일까지 12개월 동안 상여금을
--    받은 인원
WITH position_at AS (
    SELECT p.EMP_NO, p.FTE,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @snapshot
),
pay AS (
    SELECT pl.EMP_NO,
           SUM(CASE WHEN pl.PAY_PERIOD = '2025-06' AND pl.PAY_ELEMENT IN ('BASIC', 'ALLOWANCE', 'SHIFT')
                    THEN pl.AMOUNT ELSE 0 END)                                AS june_pay,
           SUM(CASE WHEN pl.PAY_ELEMENT = 'BONUS' THEN pl.AMOUNT ELSE 0 END)  AS bonus_12m
    FROM hr.PAYROLL_LINE AS pl
    WHERE pl.PAY_PERIOD BETWEEN '2024-07' AND '2025-06'
    GROUP BY pl.EMP_NO
),
ranked AS (
    SELECT e.GENDER_CD, py.bonus_12m,
           NTILE(4) OVER (ORDER BY py.june_pay / (pa.FTE * 37.5 * 52 / 12)) AS pay_quartile
    FROM hr.EMPLOYEE AS e
    INNER JOIN position_at AS pa ON pa.EMP_NO = e.EMP_NO AND pa.rn = 1
    INNER JOIN pay AS py ON py.EMP_NO = e.EMP_NO
    WHERE e.HIRE_DATE <= @snapshot
      AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @snapshot)
      AND e.GENDER_CD IN ('F', 'M')
      AND pa.FTE > 0 AND py.june_pay > 0
)
SELECT k.pay_quartile,
       COUNT(*)                                                                                 AS employees,
       CAST(100.0 * SUM(CASE WHEN k.GENDER_CD = 'F' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5, 1)) AS women_pct,
       CAST(100.0 * SUM(CASE WHEN k.GENDER_CD = 'M' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5, 1)) AS men_pct,
       SUM(CASE WHEN k.GENDER_CD = 'F' AND k.bonus_12m > 0 THEN 1 ELSE 0 END)                   AS women_with_bonus,
       SUM(CASE WHEN k.GENDER_CD = 'M' AND k.bonus_12m > 0 THEN 1 ELSE 0 END)                   AS men_with_bonus
FROM ranked AS k
GROUP BY k.pay_quartile
ORDER BY k.pay_quartile;
