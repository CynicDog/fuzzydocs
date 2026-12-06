-- =====================================================================================================================
-- Larch 프로젝트: 주택보험 계약 이관 대사, 2차 모의 이관
--
-- 목적      Tessellate(LARCH01)에 적재한 주택보험 계약을 이관 도구가 남긴 기존 시스템 대응표와 대사한다. 대사 상태별로
--           이관 건수, 허용오차를 넘는 보험료 차이, 담보 누락을 집계한다. 주간 이관 점검회의용 요약과 데이터
--           정제팀에 넘길 예외 목록.
-- 작성자    Ultan Brereton, 데이터 이관 책임자(Saoirse Quigley 총괄 요청)
-- 작성일    2025-09-19
-- 서버      LARCH01 (PostgreSQL 15), 데이터베이스 tessellate
-- 원천      migration.policy_xref(기존 증권 대응표), core.policy(계약), core.policy_version(계약 버전),
--           core.coverage(담보)
-- 적재 대상 pg_temp.recon_hhd(이 세션의 임시 테이블)
--
-- 규칙
--   - 주택보험만: core.policy.line_of_business = 'HHD'. 자동차보험은 담보 구성이 달라 별도 스크립트로 돌린다.
--   - 이관 버전은 계약의 마지막 version_no. 이관은 현재 보험기간을 버전 하나로 적재하므로, 이관 계약에 버전이
--     둘 이상이면 그 자체가 예외다.
--   - 보험료: 대응표의 premium_difference는 적재 프로그램이 기록한 값(기존 원수보험료 - 적재 원수보험료).
--     여기서는 버전 보험료 - 담보별 보험료 합계로도 다시 계산한다. 계약 단위로는 맞아도 보험료가 엉뚱한 담보에
--     배분된 경우가 있기 때문이다.
--   - 허용오차: 계약당 1.00유로. 요율 정합성 검증의 견적당 허용오차와 같다. 기존 시스템의 부과금(levy) 분할
--     반올림 때문에 몇 센트 차이는 생긴다.
--   - 담보: 모든 주택보험 버전에 배상책임 담보(HH_LIAB)와 건물(HH_BLDG)·가재(HH_CNTS) 중 하나 이상이 있어야 한다.
--     1차 모의 이관에서 가장 흔한 오류는 담보 행이 하나도 없는 버전이었다.
--
-- 변경 이력
--   2025-07-25  UB  1차 모의 이관: recon_status별 건수만 집계.
--   2025-08-29  UB  담보 검증 추가. 재실행 시 중복 적재 대신 갱신되도록 임시 테이블에 ON CONFLICT 적용.
--   2025-09-19  UB  2차 모의 이관: 담보 보험료 차이 재계산, generate_series로 일자별 적재 진행 현황 추가.
--
-- 유의사항  recon_status는 적재 프로그램 자체의 판정('MATCHED', 'TOLERANCE', 'BREAK', 'PENDING', 'REJECTED')이다.
--           이 스크립트는 그 값을 덮어쓰지 않고 검증만 한다. 'MATCHED'인데 예외가 걸리는 행이 나올 수 있으며,
--           그런 행이 바로 이번 점검의 발견 사항이다.
-- =====================================================================================================================

CREATE TEMP TABLE IF NOT EXISTS recon_hhd (
    legacy_policy_no     varchar(16)   NOT NULL,
    legacy_term_seq      smallint      NOT NULL,
    policy_id            bigint,
    recon_status         varchar(12),
    migrated_on          date,
    versions             integer,
    version_premium      numeric(15,2),
    coverage_premium     numeric(15,2),
    xref_difference      numeric(13,2),
    has_liability        boolean,
    has_buildings_or_contents boolean,
    coverage_rows        integer,
    PRIMARY KEY (legacy_policy_no, legacy_term_seq)
);

WITH latest AS (
    SELECT DISTINCT ON (pv.policy_id)
           pv.policy_id, pv.policy_version_id, pv.gross_written_premium,
           count(*) OVER (PARTITION BY pv.policy_id) AS versions
    FROM core.policy_version pv
    ORDER BY pv.policy_id, pv.version_no DESC
),
cover AS (
    SELECT c.policy_version_id,
           count(*)                                                       AS coverage_rows,
           coalesce(sum(c.premium), 0)                                    AS coverage_premium,
           count(*) FILTER (WHERE c.coverage_code = 'HH_LIAB') > 0        AS has_liability,
           count(*) FILTER (WHERE c.coverage_code IN ('HH_BLDG', 'HH_CNTS')) > 0 AS has_bc
    FROM core.coverage c
    GROUP BY c.policy_version_id
)
INSERT INTO recon_hhd
SELECT x.legacy_policy_no, x.legacy_term_seq, x.policy_id, x.recon_status,
       x.migrated_at::date,
       coalesce(l.versions, 0)::integer,
       l.gross_written_premium,
       cv.coverage_premium,
       x.premium_difference,
       coalesce(cv.has_liability, false),
       coalesce(cv.has_bc, false),
       coalesce(cv.coverage_rows, 0)::integer
FROM migration.policy_xref x
LEFT JOIN core.policy p   ON p.policy_id = x.policy_id
LEFT JOIN latest l        ON l.policy_id = x.policy_id
LEFT JOIN cover cv        ON cv.policy_version_id = l.policy_version_id
WHERE x.legacy_policy_no LIKE 'KM-HHD-%'
  AND (p.policy_id IS NULL OR p.line_of_business = 'HHD')
ON CONFLICT (legacy_policy_no, legacy_term_seq) DO UPDATE
   SET policy_id = EXCLUDED.policy_id, recon_status = EXCLUDED.recon_status, migrated_on = EXCLUDED.migrated_on,
       versions = EXCLUDED.versions, version_premium = EXCLUDED.version_premium,
       coverage_premium = EXCLUDED.coverage_premium, xref_difference = EXCLUDED.xref_difference,
       has_liability = EXCLUDED.has_liability, has_buildings_or_contents = EXCLUDED.has_buildings_or_contents,
       coverage_rows = EXCLUDED.coverage_rows;

-- 1. 적재 프로그램의 대사 상태별 요약
SELECT coalesce(r.recon_status, '(none)')                                         AS recon_status,
       count(*)                                                                    AS policies,
       count(*) FILTER (WHERE r.policy_id IS NOT NULL)                             AS migrated,
       count(*) FILTER (WHERE abs(coalesce(r.xref_difference, 0)) > 1.00)          AS premium_diff_over_tolerance,
       sum(r.xref_difference) FILTER (WHERE abs(coalesce(r.xref_difference, 0)) > 1.00) AS premium_diff_total,
       count(*) FILTER (WHERE abs(r.version_premium - r.coverage_premium) > 1.00)  AS cover_split_breaks,
       count(*) FILTER (WHERE r.coverage_rows = 0 AND r.policy_id IS NOT NULL)     AS no_coverages,
       count(*) FILTER (WHERE r.coverage_rows > 0 AND NOT (r.has_liability AND r.has_buildings_or_contents))
                                                                                   AS missing_coverages,
       count(*) FILTER (WHERE r.versions > 1)                                      AS extra_versions,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1)::numeric(5,1)            AS pct_of_book
FROM recon_hhd r
GROUP BY ROLLUP (r.recon_status)
ORDER BY r.recon_status NULLS LAST;

-- 2. 모의 이관 기간의 일자별 적재 진행 현황(적재가 없던 날 포함)
SELECT d::date                                                   AS load_day,
       count(r.legacy_policy_no)                                 AS loaded,
       sum(count(r.legacy_policy_no)) OVER (ORDER BY d)          AS cumulative
FROM generate_series('2025-09-08'::date, '2025-09-18'::date, interval '1 day') AS d
LEFT JOIN recon_hhd r ON r.migrated_on = d::date
GROUP BY d
ORDER BY d;

-- 3. 데이터 정제팀용 예외 목록, 심각한 건부터
SELECT r.legacy_policy_no, r.legacy_term_seq, r.policy_id, r.recon_status,
       r.version_premium, r.coverage_premium, r.xref_difference,
       concat_ws('; ',
           CASE WHEN r.policy_id IS NULL THEN 'not loaded' END,
           CASE WHEN abs(coalesce(r.xref_difference, 0)) > 1.00 THEN 'premium differs from legacy' END,
           CASE WHEN abs(r.version_premium - r.coverage_premium) > 1.00 THEN 'cover premiums do not add up' END,
           CASE WHEN r.policy_id IS NOT NULL AND r.coverage_rows = 0 THEN 'no coverages' END,
           CASE WHEN r.coverage_rows > 0 AND NOT r.has_liability THEN 'liability cover missing' END,
           CASE WHEN r.coverage_rows > 0 AND NOT r.has_buildings_or_contents THEN 'no buildings or contents' END,
           CASE WHEN r.versions > 1 THEN 'more than one version' END,
           CASE WHEN r.recon_status = 'MATCHED' THEN 'loader says MATCHED' END) AS findings
FROM recon_hhd r
WHERE r.policy_id IS NULL
   OR abs(coalesce(r.xref_difference, 0)) > 1.00
   OR abs(r.version_premium - r.coverage_premium) > 1.00
   OR r.coverage_rows = 0
   OR NOT (r.has_liability AND r.has_buildings_or_contents)
   OR r.versions > 1
ORDER BY (r.policy_id IS NULL) DESC, abs(coalesce(r.xref_difference, 0)) DESC, r.legacy_policy_no
LIMIT 2000;
