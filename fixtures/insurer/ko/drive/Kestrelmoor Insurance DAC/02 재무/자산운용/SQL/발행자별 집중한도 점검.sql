-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 투자정책의 발행자 한도 대비 발행자별 보유 현황(전월 대비)과, 재보험자를 겸하는
-- 발행자의 재보험 회수 예정액
--
-- 목적      투자위원회에 매월 올리는 발행자 한도 모니터링. 월말 기준 발행자별 포트폴리오 비중과 한도, 전월 비중을
--           나란히 두고 신규·악화 한도 초과를 맨 위에 올린다. 재보험자를 겸하는 발행자는 당사에 줄 회수 예정액을
--           보유액에 더한다.
-- 작성자    Lorcan Ahearne, 투자분석 담당, 재무팀(Brian Treacy 재무관리팀장 보고)
-- 작성일    2025-11-20
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      inv.holding(보유 종목, 당월·전월), ri.reinsurer(재보험자), ri.treaty_share(특약별 인수 비율),
--           ri.recovery(재보험 회수)
-- 분석 질문  이번 달 한도를 넘었거나 한도에 근접한 발행자는 어디이고 그중 새로 생긴 것은 무엇인가, 채권도 보유하고
--           있는 재보험자에 대한 전체 익스포저는 얼마인가?
--
-- 한도      투자정책(2025년 6월 이사회 승인): 단일 발행자 한도는 포트폴리오 대비 신용등급 단계 0·1이 5%, 2단계 3%,
--           3단계 1.5%, 그 아래는 0. 무등급은 1%. EEA 국가 국채는 한도 적용 제외. 한도의 80%에서 관찰 대상.
--           Solvency II 시장위험의 집중위험 하위모듈은 단계 0~2는 자산의 3%, 단계 3~6은 1.5%를 넘는 초과
--           익스포저에 자본을 부과하고(Solvency II 위임규정(Delegated Regulation (EU) 2015/35) 제184조), EEA
--           정부 익스포저는 제외한다. 당사 투자정책 한도는 이 기준과 같거나 그 안쪽이라 하위모듈 요구자본은 0이다.
--           재보험 회수 예정액은 Solvency II에서 시장 집중위험이 아니라 거래상대방 신용위험이다. 그래도 한 회사가
--           부도나면 양쪽에 동시에 손실이 나므로 위원회는 합산 금액을 본다.
--
-- 변경 이력
--   2025-02-18  LA  최초 작성. 한 달 기준 발행자 비중과 한도.
--   2025-06-17  LA  같은 종목의 전월 행으로 전월 비중을 나란히 표시. 신규 초과를 맨 위로.
--   2025-11-20  LA  10월 위험관리위원회 이후 재보험 회수 예정액을 LEI로 연결해 추가.
--
-- 유의사항  발행자 한도는 그 발행자 보유 종목 중 가장 낮은 단계로 정한다. inv.holding에 모회사 LEI가 없어 발행자를
--           기업집단으로 묶지 않는다. 발행 법인이 둘인 그룹은 두 줄로 나온다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 10, 31);
DECLARE @watch_level    DECIMAL(5, 4) = 0.8000;

WITH issuer_month AS (
    SELECT h.issuer_lei,
           MAX(ISNULL(h.credit_quality_step, 9))                                   AS worst_cqs,
           MAX(CASE WHEN h.asset_class = N'Government bond' THEN 1 ELSE 0 END)     AS government,
           COUNT(*)                                                                AS holdings,
           SUM(h.market_value_eur)                                                 AS market_value_eur,
           SUM(ISNULL(p.market_value_eur, 0))                                      AS prior_market_value_eur,
           SUM(CASE WHEN p.isin IS NULL THEN h.market_value_eur ELSE 0 END)        AS bought_in_month_eur
    FROM inv.holding AS h
    LEFT JOIN inv.holding AS p ON p.isin = h.isin AND p.valuation_date = EOMONTH(h.valuation_date, -1)
    WHERE h.valuation_date = @valuation_date
    GROUP BY h.issuer_lei
), book AS (
    SELECT SUM(h.market_value_eur) AS total_eur,
           (SELECT SUM(p.market_value_eur) FROM inv.holding AS p
            WHERE p.valuation_date = EOMONTH(@valuation_date, -1)) AS prior_total_eur
    FROM inv.holding AS h
    WHERE h.valuation_date = @valuation_date
), ri_due AS (
    SELECT ts.reinsurer_id,
           SUM((r.recovery_eur - ISNULL(r.reinstatement_premium_eur, 0) - ISNULL(r.collected_eur, 0)) * ts.share) AS recoveries_due_eur
    FROM ri.recovery AS r
    JOIN ri.treaty_share AS ts ON ts.treaty_id = r.treaty_id
    WHERE r.advised_date <= @valuation_date
    GROUP BY ts.reinsurer_id
), scored AS (
    SELECT i.issuer_lei, i.worst_cqs, i.government, i.holdings, i.market_value_eur, i.prior_market_value_eur,
           i.bought_in_month_eur, b.total_eur, b.prior_total_eur,
           CAST(i.market_value_eur / NULLIF(b.total_eur, 0) AS DECIMAL(7, 5))             AS share_of_book,
           CAST(i.prior_market_value_eur / NULLIF(b.prior_total_eur, 0) AS DECIMAL(7, 5)) AS prior_share_of_book,
           CASE WHEN i.government = 1 THEN NULL
                WHEN i.worst_cqs <= 1 THEN 0.05000
                WHEN i.worst_cqs = 2  THEN 0.03000
                WHEN i.worst_cqs = 3  THEN 0.01500
                WHEN i.worst_cqs = 9  THEN 0.01000
                ELSE 0 END                                                                AS issuer_limit
    FROM issuer_month AS i
    CROSS JOIN book AS b
)
SELECT s.issuer_lei, rs.reinsurer_name, s.worst_cqs, s.government, s.holdings,
       s.market_value_eur, s.share_of_book, s.prior_share_of_book, s.issuer_limit,
       CAST(s.share_of_book / NULLIF(s.issuer_limit, 0) AS DECIMAL(7, 4))                AS limit_used,
       s.bought_in_month_eur,
       ISNULL(d.recoveries_due_eur, 0)                                                   AS ri_recoveries_due_eur,
       s.market_value_eur + ISNULL(d.recoveries_due_eur, 0)                              AS combined_exposure_eur,
       CASE WHEN s.issuer_limit IS NULL THEN N'Exempt: EEA government'
            WHEN s.share_of_book > s.issuer_limit AND ISNULL(s.prior_share_of_book, 0) <= s.issuer_limit THEN N'New breach'
            WHEN s.share_of_book > s.issuer_limit AND s.share_of_book > s.prior_share_of_book THEN N'Breach, worsening'
            WHEN s.share_of_book > s.issuer_limit THEN N'Breach, reducing'
            WHEN s.share_of_book > s.issuer_limit * @watch_level THEN N'Watch'
            ELSE N'Within limit' END                                                     AS status
FROM scored AS s
LEFT JOIN ri.reinsurer AS rs ON rs.lei = s.issuer_lei
LEFT JOIN ri_due AS d ON d.reinsurer_id = rs.reinsurer_id
ORDER BY CASE WHEN s.share_of_book > s.issuer_limit THEN 0
              WHEN s.share_of_book > s.issuer_limit * @watch_level THEN 1
              WHEN rs.reinsurer_id IS NOT NULL THEN 2 ELSE 3 END,
         s.share_of_book DESC;
