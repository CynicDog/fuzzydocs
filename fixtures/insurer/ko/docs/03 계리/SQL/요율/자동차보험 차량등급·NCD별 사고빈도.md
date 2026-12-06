---
title: 자동차보험 차량등급·무사고할인별 사고빈도
path: 03 계리/SQL/요율/자동차보험 차량등급·NCD별 사고빈도.sql
original: 03 Actuarial/SQL/Pricing/Motor frequency by vehicle group and NCD.md
render: sql
dialect: spark
statement: select
author: Tadhg Ó Murchú, 요율 분석 선임
date: 2025-05-20
audience: Dr Yusuf Adeyemi 요율팀장
---
-- =====================================================================================================================
-- Kestrelmoor 레이크하우스(KMDW01): 개인용 자동차보험 차량등급·무사고할인(NCD) 연수별 사고빈도
--
-- 목적      요율 엔진의 두 요소인 차량등급(1~10)과 무사고할인(NCD) 연수의 일원(one-way) 빈도 상대도. 사고연도
--           2023~2025년(2025년은 현재까지)을 대상으로 하는 자동차보험 요율 검토 자료다. 결과는 검토 보고서 부록에
--           RTE의 현행 요율계수와 나란히 싣는다.
-- 작성자    Tadhg Ó Murchú, 요율 분석 선임(Dr Yusuf Adeyemi 요율팀장 요청)
-- 작성일    2025-05-20
-- 서버      KMDW01 (Delta 기반 Spark SQL), 요율 워크스페이스
-- 원천      gold.earned_exposure(월별 경과 익스포저), silver.policy(증권), silver.vehicle(차량), silver.claim(사고 기본)
--
-- 분석 질문  2025년 물적사고 빈도 상승이 모든 차량등급에 고르게 나타났는가, 아니면 보상팀 생각대로 고가 차량인
--           8~10등급에 몰렸는가. 5년 이상 구간에서 NCD 보호를 든 고객이 늘어난 지금도 NCD가 요율계수표의 가정만큼
--           위험을 가르는가.
--
-- 방법      - 계약기간별 월 경과 익스포저를 분모로 한 경과 익스포저 1년당 빈도. 차량등급과 NCD는 보험시기 또는
--             마지막 중도 배서 때 요율을 매긴 계약기간의 값.
--           - 사고는 발생한 계약기간(증권번호와 계약기간 순번)과 경과 월의 사고연도에 연결하므로, 사고와 익스포저가
--             늘 같은 칸에 놓인다.
--           - 물적(자기차량손해, 대물, 유리, 도난, 화재)과 대인은 따로 센다. 대인 빈도는 운전자가, 물적 빈도는 차량이
--             좌우한다.
--           - 같은 사고연도 전체 빈도 대비 상대도로 내어 연도 추세를 상쇄한다. 신뢰도는 제한변동 기준(90% 확률로
--             5% 이내가 되려면 1,082건), Z = sqrt(n/1082), 상한 1. 완전 신뢰도에 못 미치는 칸도 보이지만 현행
--             계수와 가중평균해서 써야 한다.
--
-- 변경 이력
--   2024-06-03  TÓM  2024년 검토용 최초 작성. 차량등급만.
--   2025-05-20  TÓM  NCD 구간, 물적·대인 구분, 신뢰도 가중치 추가. 2025 사고연도는 4월까지.
--
-- 유의사항  원인코드(ACDM 자기차량손해, TPPD 대물, WSCR 유리, THFT 도난, FIRE 화재, TPBI 대인)는 보상시스템의
--           코드이며, 원인이 없는 사고는 합계에만 센다. 2025 사고연도는 4개월분이고 미보고 사고가 더해질 것이므로,
--           연도 간에는 빈도가 아니라 상대도를 비교한다. Hawthorn 조사로 면책된 14건도 아직 여기에 들어 있다.
-- =====================================================================================================================

WITH term_exposure AS (
    SELECT e.policy_number, e.term_seq, year(e.month) AS accident_year,
           SUM(e.earned_exposure_years) AS earned_exposure_years
    FROM gold.earned_exposure AS e
    WHERE e.line_of_business = 'MOT'
      AND e.month >= DATE '2023-01-01' AND e.month < DATE '2025-05-01'
    GROUP BY e.policy_number, e.term_seq, year(e.month)
),
term_claims AS (
    SELECT c.policy_number, c.term_seq, year(c.occurrence_date) AS accident_year,
           COUNT(*)                                                                              AS claims,
           SUM(CASE WHEN c.cause IN ('ACDM', 'TPPD', 'WSCR', 'THFT', 'FIRE') THEN 1 ELSE 0 END)   AS damage_claims,
           SUM(CASE WHEN c.cause = 'TPBI' THEN 1 ELSE 0 END)                                     AS injury_claims
    FROM silver.claim AS c
    WHERE c.line_of_business = 'MOT'
      AND c.occurrence_date >= DATE '2023-01-01' AND c.occurrence_date < DATE '2025-05-01'
    GROUP BY c.policy_number, c.term_seq, year(c.occurrence_date)
),
cells AS (
    SELECT te.accident_year,
           v.vehicle_group,
           CASE WHEN v.ncd_years = 0 THEN '0'
                WHEN v.ncd_years BETWEEN 1 AND 2 THEN '1-2'
                WHEN v.ncd_years BETWEEN 3 AND 4 THEN '3-4'
                WHEN v.ncd_years BETWEEN 5 AND 8 THEN '5-8'
                ELSE '9+' END                         AS ncd_band,
           SUM(te.earned_exposure_years)               AS earned_exposure_years,
           SUM(COALESCE(tc.claims, 0))                 AS claims,
           SUM(COALESCE(tc.damage_claims, 0))          AS damage_claims,
           SUM(COALESCE(tc.injury_claims, 0))          AS injury_claims,
           -- 최연소 운전자 연령은 NCD와 가장 강하게 얽힌 교란변수라 함께 보인다
           SUM(v.youngest_driver_age * te.earned_exposure_years) / SUM(te.earned_exposure_years) AS mean_youngest_driver_age
    FROM term_exposure AS te
    JOIN silver.policy AS p
      ON p.policy_number = te.policy_number
     AND p.term_seq      = te.term_seq
    JOIN silver.vehicle AS v
      ON v.policy_number = p.policy_number
     AND v.term_seq      = p.term_seq
    LEFT JOIN term_claims AS tc
      ON tc.policy_number = te.policy_number
     AND tc.term_seq      = te.term_seq
     AND tc.accident_year = te.accident_year
    GROUP BY te.accident_year, v.vehicle_group,
             CASE WHEN v.ncd_years = 0 THEN '0' WHEN v.ncd_years BETWEEN 1 AND 2 THEN '1-2'
                  WHEN v.ncd_years BETWEEN 3 AND 4 THEN '3-4' WHEN v.ncd_years BETWEEN 5 AND 8 THEN '5-8' ELSE '9+' END
)
SELECT accident_year,
       vehicle_group,
       ncd_band,
       ROUND(earned_exposure_years, 1)                                          AS earned_exposure_years,
       claims,
       ROUND(1000 * damage_claims / earned_exposure_years, 2)                   AS damage_frequency_per_1000,
       ROUND(1000 * injury_claims / earned_exposure_years, 2)                   AS injury_frequency_per_1000,
       ROUND((claims / earned_exposure_years)
             / (SUM(claims) OVER (PARTITION BY accident_year)
                / SUM(earned_exposure_years) OVER (PARTITION BY accident_year)), 3)        AS frequency_relativity,
       -- 일원 분석표용 차량등급 주변값(NCD 구간 전체)
       ROUND((SUM(claims) OVER (PARTITION BY accident_year, vehicle_group)
              / SUM(earned_exposure_years) OVER (PARTITION BY accident_year, vehicle_group))
             / (SUM(claims) OVER (PARTITION BY accident_year)
                / SUM(earned_exposure_years) OVER (PARTITION BY accident_year)), 3)        AS vehicle_group_relativity,
       ROUND((SUM(claims) OVER (PARTITION BY accident_year, ncd_band)
              / SUM(earned_exposure_years) OVER (PARTITION BY accident_year, ncd_band))
             / (SUM(claims) OVER (PARTITION BY accident_year)
                / SUM(earned_exposure_years) OVER (PARTITION BY accident_year)), 3)        AS ncd_relativity,
       ROUND(LEAST(1.0, sqrt(claims / 1082.0)), 3)                              AS credibility_z,
       ROUND(mean_youngest_driver_age, 1)                                       AS mean_youngest_driver_age
FROM cells
WHERE earned_exposure_years > 0
ORDER BY accident_year, vehicle_group, ncd_band;
