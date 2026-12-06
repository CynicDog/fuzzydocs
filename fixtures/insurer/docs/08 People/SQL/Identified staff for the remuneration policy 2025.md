---
title: Identified staff for the remuneration policy 2025
path: 08 People/SQL/Identified staff for the remuneration policy 2025.sql
render: sql
dialect: tsql
statement: select
author: Orlaith Breen, HR Analyst
date: 2025-11-24
audience: Gráinne Hollis, Chief People Officer; Remuneration and Nomination Committee
---
-- =====================================================================================================================
-- Identified staff under the remuneration policy, 2025 review: by function and grade, pseudonymised
--
-- Purpose   The annual review of the staff the remuneration policy names as identified staff: those who run the
--           company, hold or head a key function, or whose work can move the risk profile materially (Delegated
--           Regulation (EU) 2015/35, Article 275, and the policy's own criteria). The Remuneration and Nomination
--           Committee approves the list each December; this gives it the counts by function and grade, a
--           pseudonymised list, and the people the criteria say should be flagged and are not.
-- Author    Orlaith Breen, HR Analyst, for Gráinne Hollis, Chief People Officer
-- Date      2025-11-24
-- Server    KMHR01 (SQL Server), database KMHR, schema hr
-- Reads     hr.POSITION (IDENTIFIED_STAFF_FLAG, GRADE_CD), hr.EMPLOYEE, hr.ORG_UNIT (function, head of unit)
-- Writes    Nothing
--
-- Question  Who are our identified staff, by function and grade, and does the flag agree with the criteria?
--
-- Rules     - Position in force at @as_at: latest VALID_FROM on or before it; employed at @as_at.
--           - Criteria tested (statement 3): the head of every unit directly under the CEO's office (EXEC01) and
--             of every key function unit (risk management, compliance, internal audit, actuarial) is identified;
--             every grade from EX1 upwards is identified. Material risk takers below that (underwriters with
--             authority above EUR 1m, the investment manager) are named by the policy, not by a rule here.
--           - Pseudonym: the first 16 hex characters of SHA-256 over the employee number and the HR key, so that
--             the Committee's list can be traced back by HR alone. The key is in the HR vault, not in this file.
--
-- Change log
--   2024-11-18  OB  First version: list with names for the Committee pack.
--   2025-06-30  OB  Names removed; pseudonym in their place, at the DPO's request after the June breach review.
--   2025-11-24  OB  Criteria test (statement 3); counts by function and grade for the policy's annex.
--
-- Caveats   Board members who are not employees (the non-executive directors) are not in KMHR01 and are added by
--           the Company Secretary. Grades are compared as text: EX1 to EX3 sort above G01 to G09 by design.
--           Data protection: no names, PPS numbers, pay or contact details are read. The pseudonym is personal data
--           to HR (who hold the key) and is shared only with the Committee secretary. Lawful basis: GDPR Article
--           6(1)(c), the remuneration requirements of Solvency II.
-- =====================================================================================================================

DECLARE @as_at  DATE           = '2025-11-21';
DECLARE @hr_key NVARCHAR(64)   = N'$(HR_PSEUDONYM_KEY)';

-- 1. Identified staff by function and grade
WITH current_position AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.FTE, p.IDENTIFIED_STAFF_FLAG,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT ISNULL(ou.FUNCTION_NAME, 'Unassigned')                                     AS function_name,
       cp.GRADE_CD,
       COUNT(*)                                                                   AS staff_in_grade,
       SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN 1 ELSE 0 END)              AS identified_staff,
       CAST(SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN cp.FTE ELSE 0 END) AS DECIMAL(7, 2)) AS identified_fte,
       CAST(100.0 * SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5, 1))
                                                                                  AS identified_pct
FROM current_position AS cp
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = cp.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
WHERE cp.rn = 1
  AND e.HIRE_DATE <= @as_at
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
GROUP BY ou.FUNCTION_NAME, cp.GRADE_CD
HAVING SUM(CASE WHEN cp.IDENTIFIED_STAFF_FLAG = 1 THEN 1 ELSE 0 END) > 0
ORDER BY function_name, cp.GRADE_CD DESC;

-- 2. The pseudonymised list for the Committee: pseudonym, function, grade, why identified
WITH current_position AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.IDENTIFIED_STAFF_FLAG,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT LEFT(CONVERT(CHAR(64), HASHBYTES('SHA2_256', CONCAT(@hr_key, cp.EMP_NO)), 2), 16)  AS pseudonym,
       ou.FUNCTION_NAME,
       cp.GRADE_CD,
       CASE WHEN headed.ORG_UNIT_CD IS NOT NULL AND headed.PARENT_CD = 'EXEC01' THEN 'Head of function'
            WHEN headed.ORG_UNIT_CD IS NOT NULL THEN 'Head of unit'
            WHEN cp.GRADE_CD LIKE 'EX%' THEN 'Executive grade'
            ELSE 'Named in the policy' END                                         AS basis
FROM current_position AS cp
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = cp.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hr.ORG_UNIT AS headed ON headed.HEAD_EMP_NO = e.EMP_NO
WHERE cp.rn = 1
  AND cp.IDENTIFIED_STAFF_FLAG = 1
  AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
ORDER BY ou.FUNCTION_NAME, cp.GRADE_CD DESC, pseudonym;

-- 3. Exceptions to the criteria: heads of function or key function units, and executive grades, not flagged;
--    and flagged staff who have left (the flag should end with the employment)
WITH current_position AS (
    SELECT p.EMP_NO, p.GRADE_CD, p.IDENTIFIED_STAFF_FLAG,
           ROW_NUMBER() OVER (PARTITION BY p.EMP_NO ORDER BY p.VALID_FROM DESC) AS rn
    FROM hr.POSITION AS p
    WHERE p.VALID_FROM <= @as_at
)
SELECT LEFT(CONVERT(CHAR(64), HASHBYTES('SHA2_256', CONCAT(@hr_key, cp.EMP_NO)), 2), 16)  AS pseudonym,
       ou.FUNCTION_NAME,
       cp.GRADE_CD,
       CASE WHEN e.LEAVE_DATE <= @as_at THEN 'Flagged but left'
            WHEN u.PARENT_CD = 'EXEC01' THEN 'Head of function not flagged'
            WHEN u.ORG_UNIT_CD IS NOT NULL THEN 'Head of key function unit not flagged'
            ELSE 'Executive grade not flagged' END                                AS exception
FROM current_position AS cp
INNER JOIN hr.EMPLOYEE AS e ON e.EMP_NO = cp.EMP_NO
LEFT JOIN hr.ORG_UNIT AS ou ON ou.ORG_UNIT_CD = e.ORG_UNIT_CD
LEFT JOIN hr.ORG_UNIT AS u ON u.HEAD_EMP_NO = cp.EMP_NO
WHERE cp.rn = 1
  AND (   (cp.IDENTIFIED_STAFF_FLAG = 1 AND e.LEAVE_DATE <= @as_at)
       OR (cp.IDENTIFIED_STAFF_FLAG = 0 AND (e.LEAVE_DATE IS NULL OR e.LEAVE_DATE > @as_at)
           AND (u.PARENT_CD = 'EXEC01'
                OR u.FUNCTION_NAME IN ('Risk, compliance and internal audit', 'Actuarial')
                OR cp.GRADE_CD LIKE 'EX%')))
ORDER BY exception, ou.FUNCTION_NAME;
