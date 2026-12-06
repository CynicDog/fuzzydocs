-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 2025년 재보험 프로그램의 특약·레이어별 출재보험료와 복원보험료
--
-- 목적      레이어별 프로그램 비용. 예치보험료(deposit premium)를 ROL(rate on line) × 한도와 비교하고, 회수
--           건마다 발생한 복원보험료(와 특약 문언대로라면 나와야 할 금액), 레이어별로 지금까지 돌려받은 금액을
--           본다. 1분기 재보험 미지급·미수 계상, Aisling 담당의 S.05.01 재보험자 몫 항목, 갱신 때의 burning
--           cost 산출에 쓴다.
-- 작성자    Fergal Dunleavy, 재보험팀장
-- 작성일    2025-05-15
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN, 스키마 ri(원장 확인은 gl)
-- 원천      ri.treaty(특약·레이어), ri.recovery(재보험 회수), gl.journal_line(전표 행), gl.journal_header(전표
--           머리), gl.account(계정과목)
-- 분석 질문  레이어마다 출재보험료와 복원보험료로 얼마가 들고, 회수는 얼마나 했는가?
--
-- 규칙      - XoL 레이어의 예치보험료는 ROL × 한도와 같아야 한다. 차이가 있으면 계약 체결 때 조정한 최저·예치
--             보험료(M&D)이므로 목록으로 보이기만 하고 고치지 않는다.
--           - 자연재해 레이어: 추가보험료 100%로 1회 복원, 금액 비례만 적용(pro rata as to amount only).
--             복원보험료 = 레이어 보험료 × 회수액 / 한도. 한도를 넘는 회수에는 남은 복원이 없으므로 예상
--             금액은 레이어 보험료 1회분을 상한으로 한다.
--           - 해상 쿼터셰어(MQS)는 한도도 ROL도 없다. 보험료는 지점 해상 원수보험료의 출재 몫이며 분기
--             정산서로 정산한다. 보이기만 하고 검증하지 않는다.
--           - 회계: 예치보험료는 보장기간에 걸쳐 손익에 배분하고(5500, 재보험료 배분), 복원보험료는 그것을
--             일으킨 회수를 따라간다.
--
-- 변경 이력
--   2025-01-20  FD  1월 갱신용 최초 작성. 레이어별 예치보험료.
--   2025-05-15  FD  폭풍 페닉 손해통지로 복원보험료 반영. 예상 금액과 원장 확인 추가.
--
-- 유의사항  여기의 회수액은 실행일 현재의 손해통지 금액이며 폭풍 손해가 진전되면서 바뀐다. 복원보험료는
--           레이어 2의 회수액이 1유로 움직일 때마다 그 요율만큼 함께 움직인다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @programme_year INT  = 2025;
DECLARE @as_at          DATE = DATEFROMPARTS(2025, 5, 15);

-- 1. 레이어별
WITH recovered AS (
    SELECT r.treaty_id, r.layer_no,
           COUNT(*)                                     AS advices,
           SUM(r.recovery_eur)                          AS recovery_eur,
           SUM(ISNULL(r.reinstatement_premium_eur, 0))  AS reinstatement_premium_eur,
           SUM(ISNULL(r.collected_eur, 0))              AS collected_eur
    FROM ri.recovery AS r
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id, r.layer_no
)
SELECT t.treaty_id, t.layer_no, t.treaty_type, t.attachment_eur, t.limit_eur, t.rate_on_line,
       t.deposit_premium_eur,
       CAST(t.rate_on_line * t.limit_eur AS DECIMAL(18, 2))                                    AS rol_premium_eur,
       t.deposit_premium_eur - CAST(t.rate_on_line * t.limit_eur AS DECIMAL(18, 2))            AS deposit_difference_eur,
       ISNULL(rc.recovery_eur, 0)                                                              AS recovery_eur,
       ISNULL(rc.reinstatement_premium_eur, 0)                                                 AS reinstatement_premium_eur,
       CASE WHEN t.treaty_id LIKE 'CAT-%' AND t.limit_eur > 0
            THEN CAST(t.deposit_premium_eur
                      * IIF(ISNULL(rc.recovery_eur, 0) > t.limit_eur, t.limit_eur, ISNULL(rc.recovery_eur, 0))
                      / t.limit_eur AS DECIMAL(18, 2)) END                                     AS expected_reinstatement_eur,
       t.deposit_premium_eur + ISNULL(rc.reinstatement_premium_eur, 0)                         AS total_cost_eur,
       ISNULL(rc.recovery_eur, 0) - t.deposit_premium_eur - ISNULL(rc.reinstatement_premium_eur, 0) AS net_benefit_eur,
       CAST(t.limit_eur / NULLIF(t.deposit_premium_eur, 0) AS DECIMAL(9, 1))                   AS payback_years,
       ISNULL(rc.collected_eur, 0)                                                             AS collected_eur
FROM ri.treaty AS t
LEFT JOIN recovered AS rc ON rc.treaty_id = t.treaty_id AND rc.layer_no = t.layer_no
WHERE YEAR(t.inception_date) = @programme_year
ORDER BY t.treaty_id, t.layer_no;

-- 2. 특약 계열별 프로그램 비용을 당해 연도 재보험료 배분액(5500)과 비교.
--    회수는 먼저 레이어 단위로 합산한다. 손해통지가 여러 건인 레이어도 보험료는 한 번만 센다.
WITH recovered AS (
    SELECT r.treaty_id, r.layer_no,
           SUM(ISNULL(r.reinstatement_premium_eur, 0))  AS reinstatement_premium_eur,
           SUM(r.recovery_eur)                          AS recovery_eur
    FROM ri.recovery AS r
    WHERE r.advised_date <= @as_at
    GROUP BY r.treaty_id, r.layer_no
), family AS (
    SELECT LEFT(t.treaty_id, 3) AS family,
           SUM(t.deposit_premium_eur)                    AS deposit_premium_eur,
           SUM(ISNULL(rc.reinstatement_premium_eur, 0))  AS reinstatement_premium_eur,
           SUM(ISNULL(rc.recovery_eur, 0))               AS recovery_eur
    FROM ri.treaty AS t
    LEFT JOIN recovered AS rc ON rc.treaty_id = t.treaty_id AND rc.layer_no = t.layer_no
    WHERE YEAR(t.inception_date) = @programme_year
    GROUP BY LEFT(t.treaty_id, 3)
)
SELECT f.family, f.deposit_premium_eur, f.reinstatement_premium_eur, f.recovery_eur,
       SUM(f.deposit_premium_eur + f.reinstatement_premium_eur) OVER ()                       AS programme_cost_eur,
       (SELECT SUM(jl.debit_amount - jl.credit_amount)
        FROM gl.journal_line AS jl
        JOIN gl.journal_header AS jh ON jh.journal_id = jl.journal_id
        JOIN gl.account AS a ON a.account_code = jl.account_code
        WHERE a.account_code = '5500' AND jh.posting_date <= @as_at
          AND jh.fiscal_period >= CONCAT(@programme_year, '-01'))                             AS allocated_to_date_5500
FROM family AS f
ORDER BY f.family;
