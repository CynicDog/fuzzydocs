-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025년 12월 31일 고액사고, 연말 준비금 검토용
--
-- 목적      2025년 12월 31일 현재 원수 발생손해액이 250,000유로 이상인 모든 사고. 그날과 1년 전 시점의 지급보험금,
--           개별추산액, 발생손해액, 그리고 해당 사고의 재보험 회수 예정액을 낸다. 계리의 대형사고 조정용
--           (고액사고는 건별로 추정하고 일반 손해 삼각형에서 뺀다). Hannah Brophy 계리분석가가 준비금 자료용으로
--           요청했다.
-- 작성자    Darren Coughlan, 코크 보상센터 보상 MI 분석가
-- 작성일    2026-01-08
-- 서버      KMMART01 (PostgreSQL), 스키마 claims_mart
-- 원천      claims_mart.claim(사고), claims_mart.policy(포트폴리오), claims_mart.claim_reserve_movement(추산액 변동),
--           claims_mart.claim_payment(보험금 지급), claims_mart.reinsurance_recovery(재보험 회수)
-- 적재 대상 없음. 결과는 CSV로 내보내 계리팀에 보낸다.
--
-- 규칙      - 특정일 개별추산액: 추산액 유형(INDM, EXPN)별로 그날 이전 마지막 변동의 rsrv_bal_amt(변동 후 잔액).
--             지급보험금: 그날 이전 일자의 지급. 발생손해액 = 지급보험금 + 개별추산액(두 유형 모두), 재보험
--             회수 전.
--           - 중복 사고는 뺀다. dup_of_clm_id가 있는 사고는 같은 사고의 두 번째 접수(폭풍 페닉 때 많았음)로,
--             철회되었고 추산액은 남은 사고로 옮겨졌다.
--           - 재보험: 그날까지 청구 또는 통지된 사고 단위 회수(위험당 XoL, 자동차·배상책임 XoL, 적하 비례재보험).
--             분쟁 중인 금액은 따로 보인다. FENNICK-2025의 자연재해 XoL 회수는 사고가 아니라 이벤트 단위로
--             관리하므로 폭풍 사고에는 원수 금액만 나온다.
--             아직 청구되지 않은 통지는 마트에 날짜가 없으므로 2026년 1월에 생긴 통지도 들어간다. 이 쿼리를
--             돌린 시점에 자동차·배상책임 고액사고에는 그런 통지가 없었다.
--           - 기준금액은 2025년 12월 31일 원수 발생손해액에 적용한다. 1년 전에는 기준을 넘었지만 지금은 밑도는
--             사고는 목록에 없다(2024년에 계리팀이 그 목록을 따로 요청했다가 쓸모가 없다고 판단함).
--
-- 변경 이력
--   2025-01-09  DC  2024년 말 결산용 최초 작성, Db2 보상시스템 기준.
--   2025-11-20  DC  11월 14일 DDL 이후 보상 마트(KMMART01)로 옮김. 중복 사고 제외.
--   2026-01-08  DC  2025년 말 결산: 변동 확인용으로 1년 전 발생손해액 추가. 분쟁 중인 회수액 별도 구분.
--
-- 유의사항  마트는 매일 밤 적재된다. 12월 31일 적재분을 보상 운영(Michelle Kearns)이 승인한 뒤에 돌린다.
--           올해는 1월 7일에 승인되었다. 금액은 유로이며 마트에 다른 통화는 없다.
-- =====================================================================================================================

SET search_path TO claims_mart;

WITH params AS (
    SELECT DATE '2025-12-31' AS val_dt, DATE '2024-12-31' AS prior_dt, 250000::numeric AS threshold
),
-- 평가일과 전년 말 시점의 사고·추산액 유형별 마지막 추산액 잔액
reserve_now AS (
    SELECT DISTINCT ON (m.clm_id, m.rsrv_typ_cd) m.clm_id, m.rsrv_typ_cd, m.rsrv_bal_amt
    FROM claims_mart.claim_reserve_movement AS m
    CROSS JOIN params AS pr
    WHERE m.mvmt_dt <= pr.val_dt
    ORDER BY m.clm_id, m.rsrv_typ_cd, m.mvmt_dt DESC, m.rsrv_mvmt_id DESC
),
reserve_prior AS (
    SELECT DISTINCT ON (m.clm_id, m.rsrv_typ_cd) m.clm_id, m.rsrv_typ_cd, m.rsrv_bal_amt
    FROM claims_mart.claim_reserve_movement AS m
    CROSS JOIN params AS pr
    WHERE m.mvmt_dt <= pr.prior_dt
    ORDER BY m.clm_id, m.rsrv_typ_cd, m.mvmt_dt DESC, m.rsrv_mvmt_id DESC
),
reserve AS (
    SELECT clm_id, SUM(rsrv_bal_amt) AS case_reserve, 0::numeric AS case_reserve_prior FROM reserve_now GROUP BY clm_id
    UNION ALL
    SELECT clm_id, 0::numeric, SUM(rsrv_bal_amt) FROM reserve_prior GROUP BY clm_id
),
paid AS (
    SELECT p.clm_id,
           SUM(p.pmt_amt) FILTER (WHERE p.pmt_dt <= pr.val_dt)                              AS paid,
           SUM(p.pmt_amt) FILTER (WHERE p.pmt_dt <= pr.val_dt AND p.pmt_typ_cd = 'EXPN')    AS paid_expenses,
           SUM(p.pmt_amt) FILTER (WHERE p.pmt_dt <= pr.prior_dt)                            AS paid_prior
    FROM claims_mart.claim_payment AS p
    CROSS JOIN params AS pr
    GROUP BY p.clm_id
),
ri AS (
    SELECT r.clm_id,
           SUM(r.rcvy_amt) FILTER (WHERE r.rcvy_stat_cd IN ('ADVISED', 'BILLED', 'RECEIVED')) AS ri_recoverable,
           SUM(r.rcvy_amt) FILTER (WHERE r.rcvy_stat_cd = 'RECEIVED')                         AS ri_received,
           SUM(r.rcvy_amt) FILTER (WHERE r.rcvy_stat_cd = 'DISPUTED')                         AS ri_disputed,
           string_agg(DISTINCT r.trty_cd || COALESCE(' L' || r.lyr_no::text, ''), ', ')       AS treaties
    FROM claims_mart.reinsurance_recovery AS r
    CROSS JOIN params AS pr
    WHERE r.clm_id IS NOT NULL
      AND (r.bill_dt IS NULL OR r.bill_dt <= pr.val_dt)   -- 미청구 통지: 마트에 통지일이 없음
    GROUP BY r.clm_id
),
incurred AS (
    SELECT c.clm_id, c.clm_no, pol.pfl_cd, c.acdnt_yr, c.clm_ocrd_dt, c.clm_ntfd_dt, c.peril_cd, c.cat_evt_cd,
           c.clm_stat_cd, c.hndl_team_cd, c.injury_ind, c.siu_rfrl_ind,
           COALESCE(pd.paid, 0)                                         AS paid,
           COALESCE(pd.paid_expenses, 0)                                AS paid_expenses,
           COALESCE(rs.case_reserve, 0)                                 AS case_reserve,
           COALESCE(pd.paid, 0) + COALESCE(rs.case_reserve, 0)          AS incurred,
           CASE WHEN c.clm_ntfd_dt <= pr.prior_dt
                THEN COALESCE(pd.paid_prior, 0) + COALESCE(rs.case_reserve_prior, 0) END AS incurred_prior
    FROM claims_mart.claim AS c
    JOIN claims_mart.policy AS pol ON pol.pol_id = c.pol_id
    CROSS JOIN params AS pr
    LEFT JOIN paid AS pd ON pd.clm_id = c.clm_id
    LEFT JOIN (SELECT clm_id, SUM(case_reserve) AS case_reserve, SUM(case_reserve_prior) AS case_reserve_prior
               FROM reserve GROUP BY clm_id) AS rs ON rs.clm_id = c.clm_id
    WHERE c.dup_of_clm_id IS NULL
      AND c.clm_ntfd_dt <= pr.val_dt
      AND c.ccy_cd = 'EUR'
)
SELECT i.clm_no, i.pfl_cd AS portfolio, i.acdnt_yr, i.clm_ocrd_dt, i.clm_ntfd_dt, i.peril_cd, i.cat_evt_cd,
       i.clm_stat_cd, i.hndl_team_cd, i.injury_ind, i.siu_rfrl_ind,
       i.paid, i.paid_expenses, i.case_reserve, i.incurred, i.incurred_prior,
       i.incurred - COALESCE(i.incurred_prior, 0)                     AS incurred_movement_2025,
       COALESCE(ri.ri_recoverable, 0)                                 AS ri_recoverable,
       COALESCE(ri.ri_received, 0)                                    AS ri_received,
       COALESCE(ri.ri_disputed, 0)                                    AS ri_disputed,
       ri.treaties,
       i.incurred - COALESCE(ri.ri_recoverable, 0)                    AS net_incurred,
       rank() OVER (PARTITION BY i.pfl_cd ORDER BY i.incurred DESC)   AS rank_in_portfolio,
       round(100.0 * i.incurred / SUM(i.incurred) OVER (PARTITION BY i.pfl_cd), 1) AS pct_of_portfolio_large
FROM incurred AS i
CROSS JOIN params AS pr
LEFT JOIN ri ON ri.clm_id = i.clm_id
WHERE i.incurred >= pr.threshold
ORDER BY i.pfl_cd, i.incurred DESC;
