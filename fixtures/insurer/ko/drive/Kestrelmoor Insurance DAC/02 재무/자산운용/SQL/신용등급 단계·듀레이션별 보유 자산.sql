-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025년 12월 31일 운용자산의 신용등급 단계·수정듀레이션 구간별 분포와, 재보험자이면서
-- 발행자인 회사의 보유 채권
--
-- 목적      1월 투자위원회에 올리는 신용·듀레이션 매트릭스. 신용등급 단계와 듀레이션 구간별 시가, 단계별 가중평균
--           듀레이션, 당사가 출재하는 재보험자가 발행한 보유 종목. 마지막 항목은 폭풍 페닉(Storm Fennick) 이후
--           자연재해 회수액이 커져 재보험자 신용이 재무상태표의 중심 문제가 되면서 위험관리책임자가 요청한
--           집중도 점검이다.
-- 작성자    Lorcan Ahearne, 투자분석 담당, 재무팀(Brian Treacy 재무관리팀장 보고)
-- 작성일    2026-01-12
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN
-- 원천      inv.holding(보유 종목), ri.reinsurer(재보험자)
-- 분석 질문  포트폴리오가 신용등급과 듀레이션에 어떻게 분포하는가, 그중 당사 재보험자이기도 한 회사에 투자한 금액은
--           얼마인가?
--
-- 규칙      - 수탁기관 파일의 월말 보유 종목, 시가(공정가치) 평가. 채권은 기타포괄손익-공정가치(FVOCI, 계정 1100),
--             펀드는 당기손익-공정가치(FVTPL, 1150). 은행 예금(1000)은 보유 종목이 아니다.
--           - 신용등급 단계는 Solvency II가 외부신용평가기관(ECAI) 등급에 대응시키는 단계(0이 가장 우량, 6이 가장
--             열위). 펀드는 단계가 없어 'n/a'로 표시하고, 등급이 없는 종목도 'n/a'(스프레드위험 모듈에서는
--             무등급으로 처리).
--           - 수정듀레이션 구간: 1 미만, 1~3, 3~5, 5~7, 7 이상. 부채 듀레이션이 짧으므로(자동차 약 1.9년, 배상책임
--             약 3.1년, 재산 1년 미만) 투자정책은 채권 포트폴리오의 가중평균 듀레이션을 2~4로 유지한다.
--           - 발행자와 재보험자는 이름이 아닌 법인식별기호(LEI)로 맞춘다. 수탁기관은 회사 이름을 자기 방식대로 적는다.
--
-- 변경 이력
--   2025-04-08  LA  4월 투자위원회용 최초 작성. 매트릭스만.
--   2025-10-07  LA  재보험자 발행 종목 목록 추가, 두 신용등급 단계 비교.
--   2026-01-12  LA  연말 기준. 단계별 가중평균 듀레이션 추가, 펀드 별도 표시.
--
-- 유의사항  변동금리채의 듀레이션은 수탁기관이 다음 금리 재설정일까지로 계산하므로 단기 구간이 실제보다 좋아 보인다.
--           재보험자의 모회사나 계열사가 자기 LEI로 발행한 종목은 잡히지 않는다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @valuation_date DATE = DATEFROMPARTS(2025, 12, 31);

-- 1. 매트릭스: 신용등급 단계 × 듀레이션 구간, 셀별 비중과 단계별 가중평균 듀레이션.
WITH book AS (
    SELECT h.isin, h.asset_class, h.market_value_eur, h.modified_duration,
           ISNULL(CAST(h.credit_quality_step AS VARCHAR(3)), 'n/a') AS cqs,
           CASE WHEN h.modified_duration IS NULL THEN N'n/a'
                WHEN h.modified_duration < 1 THEN N'0-1'
                WHEN h.modified_duration < 3 THEN N'1-3'
                WHEN h.modified_duration < 5 THEN N'3-5'
                WHEN h.modified_duration < 7 THEN N'5-7'
                ELSE N'7+' END AS duration_bucket
    FROM inv.holding AS h
    WHERE h.valuation_date = @valuation_date
)
SELECT cqs,
       SUM(CASE WHEN duration_bucket = N'0-1' THEN market_value_eur ELSE 0 END)   AS dur_0_1,
       SUM(CASE WHEN duration_bucket = N'1-3' THEN market_value_eur ELSE 0 END)   AS dur_1_3,
       SUM(CASE WHEN duration_bucket = N'3-5' THEN market_value_eur ELSE 0 END)   AS dur_3_5,
       SUM(CASE WHEN duration_bucket = N'5-7' THEN market_value_eur ELSE 0 END)   AS dur_5_7,
       SUM(CASE WHEN duration_bucket = N'7+'  THEN market_value_eur ELSE 0 END)   AS dur_7_plus,
       SUM(CASE WHEN duration_bucket = N'n/a' THEN market_value_eur ELSE 0 END)   AS no_duration,
       SUM(market_value_eur)                                                     AS market_value_eur,
       CAST(SUM(market_value_eur) / NULLIF((SELECT SUM(x.market_value_eur) FROM inv.holding AS x
                                            WHERE x.valuation_date = @valuation_date), 0) AS DECIMAL(6, 4)) AS share_of_book,
       CAST(SUM(market_value_eur * modified_duration)
            / NULLIF(SUM(CASE WHEN modified_duration IS NOT NULL THEN market_value_eur END), 0) AS DECIMAL(7, 3)) AS weighted_duration,
       COUNT(*)                                                                  AS holdings
FROM book
GROUP BY ROLLUP (cqs)
ORDER BY GROUPING(cqs), cqs;

-- 2. 자산군별 시가와 가중평균 듀레이션. 채권 포트폴리오가 투자정책의 듀레이션 범위 안에 있는지 확인.
SELECT h.asset_class,
       SUM(h.market_value_eur)                                                                      AS market_value_eur,
       CAST(SUM(h.market_value_eur * h.modified_duration) / NULLIF(SUM(h.market_value_eur), 0) AS DECIMAL(7, 3)) AS weighted_duration,
       CASE WHEN h.asset_class LIKE N'%bond%'
                 AND SUM(h.market_value_eur * h.modified_duration) / NULLIF(SUM(h.market_value_eur), 0) NOT BETWEEN 2 AND 4
            THEN N'Outside policy range' ELSE N'' END                                               AS policy_check
FROM inv.holding AS h
WHERE h.valuation_date = @valuation_date
GROUP BY h.asset_class
ORDER BY market_value_eur DESC;

-- 3. 재보험자가 발행한 보유 종목: 집중도 점검. 재보험자와 종목의 신용등급 단계를 나란히 둔다.
SELECT rs.reinsurer_name, rs.lei, rs.country_code,
       rs.credit_quality_step                                     AS reinsurer_cqs,
       h.isin, h.asset_class, h.credit_quality_step               AS holding_cqs,
       h.market_value_eur, h.modified_duration,
       SUM(h.market_value_eur) OVER (PARTITION BY rs.reinsurer_id) AS issuer_total_eur,
       CASE WHEN h.credit_quality_step <> rs.credit_quality_step
            THEN N'Steps differ: senior debt and financial strength rated apart, or a stale rating' ELSE N'' END AS note
FROM inv.holding AS h
JOIN ri.reinsurer AS rs ON rs.lei = h.issuer_lei
WHERE h.valuation_date = @valuation_date
ORDER BY issuer_total_eur DESC, rs.reinsurer_name, h.market_value_eur DESC;
