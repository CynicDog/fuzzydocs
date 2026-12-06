-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 폭풍 페닉. 보더로에서 사고별로 배분한 자연재해 회수액을 보상시스템의 사고별
-- 지급보험금과 대조
--
-- 목적      9월 점검 때 재보험자 측 감사인이 CAT-2025 회수의 근거가 되는 보더로를 지급 사고와 맞춰 달라고
--           요청했다. 회수액이 배분된 폭풍 사고를 모두 뽑아 보상시스템의 지급보험금·잔존물 회수와 나란히
--           두고, 보더로에 있으면 안 되는 사고와 지급보다 회수가 앞선 사고를 표시한다.
-- 작성자    Fergal Dunleavy, 재보험팀장
-- 작성일    2025-11-06
-- 서버      KMFIN01 (SQL Server), 데이터베이스 KMFIN. 보상시스템은 연결된 서버 KMCLM01로 읽는다.
-- 원천      ri.recovery(재보험 회수), KMCLM01.KMCLAIMS.CLM.CLAIM(사고 기본), KMCLM01.KMCLAIMS.CLM.PAYMENT(지급),
--           KMCLM01.KMCLAIMS.CLM.RECOVERY(구상·잔존물 회수)
-- 분석 질문  자연재해 회수의 근거가 되는 사고마다, 배분된 회수액만큼 잔존물 차감 후 지급이 이루어졌는가?
--
-- 특약      자연재해 레이어는 사고별이 아니라 사고(event) 전체 손해에 응한다. 보더로는 레이어별 회수액을 지급
--           손해 비율대로 사고에 배분한다. STORM-FENNICK 코드가 있고 72시간 조항(hours clause) 안에서 일어난
--           사고만 이 사고에 속한다. 이번 폭풍의 72시간은 2025년 2월 3일 00:00부터 잡았으므로 사고일이
--           2월 3일, 4일, 5일인 사고가 대상이다. 회수한 잔존물·구상금(CLM.RECOVERY)은 레이어가 보상하는
--           최종순손해액(ultimate net loss)을 줄인다.
--
-- 표시      E  보상시스템에서 이 사고 코드가 붙어 있지 않음
--           H  사고일이 72시간 조항 밖
--           P  배분된 회수액이 잔존물 차감 후 지급보험금보다 큼: 지급보다 회수가 앞섬
--           R  종결된 사고인데 받지 못한 회수액이 있음
--
-- 변경 이력
--   2025-04-02  FD  4월 4일 회수 청구용 최초 작성. 사고와 지급만.
--   2025-07-08  FD  CLM.RECOVERY의 잔존물 추가. 사고일이 2월 7일인 사고 2건이 발견된 뒤 72시간 조항 표시 추가.
--   2025-11-06  FD  재보험자 감사용: 표시 E, P, R 추가. 보종별 합계.
--
-- 유의사항  연결된 서버 조회에 3분 정도 걸린다. 지급보험금과 잔존물은 보상시스템 쪽에서 먼저 합산한 뒤
--           조인하며, 연결을 건너 행 단위로 조인하지 않는다. 지급 유형 'IN'(보험금)과 'EX'(수수료)를 모두
--           센다. 특약 문언상 손해사정 수수료는 최종순손해액에 들어간다.
-- =====================================================================================================================

SET NOCOUNT ON;

DECLARE @event_code   NVARCHAR(20) = N'STORM-FENNICK';
DECLARE @treaty_id    CHAR(12)     = 'CAT-2025';
DECLARE @clause_start DATE         = DATEFROMPARTS(2025, 2, 3);
DECLARE @clause_end   DATE         = DATEFROMPARTS(2025, 2, 5);
DECLARE @as_at        DATE         = DATEFROMPARTS(2025, 10, 31);

-- 1. 사고별.
WITH bordereau AS (
    SELECT r.claim_number,
           SUM(r.recovery_eur)              AS recovery_eur,
           SUM(ISNULL(r.collected_eur, 0))  AS collected_eur,
           MIN(r.layer_no)                  AS first_layer,
           MAX(r.layer_no)                  AS last_layer
    FROM ri.recovery AS r
    WHERE r.treaty_id = @treaty_id AND r.event_code = @event_code AND r.advised_date <= @as_at
    GROUP BY r.claim_number
), paid AS (
    SELECT p.CLM_NO,
           SUM(p.PAY_AMT)                                          AS paid_eur,
           SUM(CASE WHEN p.PAY_TYP_CD = 'EX' THEN p.PAY_AMT ELSE 0 END) AS of_which_fees_eur,
           COUNT(*)                                                AS payments,
           MAX(p.PAY_DT)                                           AS last_paid
    FROM KMCLM01.KMCLAIMS.CLM.PAYMENT AS p
    WHERE p.PAY_DT <= @as_at AND p.CCY_CD = 'EUR'
    GROUP BY p.CLM_NO
), salvage AS (
    SELECT s.CLM_NO, SUM(ISNULL(s.RCVD_AMT, 0)) AS salvage_eur
    FROM KMCLM01.KMCLAIMS.CLM.RECOVERY AS s
    WHERE s.RCVD_DT <= @as_at
    GROUP BY s.CLM_NO
)
SELECT b.claim_number, c.LOB_CD, c.CLM_STAT_CD, c.EVENT_CD, c.OCRD_DT, c.CNTY_NM,
       b.first_layer, b.last_layer, b.recovery_eur, b.collected_eur,
       ISNULL(pd.paid_eur, 0)                                         AS paid_eur,
       ISNULL(pd.of_which_fees_eur, 0)                                AS of_which_fees_eur,
       ISNULL(sv.salvage_eur, 0)                                      AS salvage_eur,
       ISNULL(pd.paid_eur, 0) - ISNULL(sv.salvage_eur, 0)             AS net_paid_eur,
       CAST(b.recovery_eur / NULLIF(ISNULL(pd.paid_eur, 0) - ISNULL(sv.salvage_eur, 0), 0) AS DECIMAL(7, 4)) AS recovery_on_net_paid,
       pd.last_paid,
       CONCAT_WS(N' ',
           CASE WHEN c.CLM_NO IS NULL OR ISNULL(c.EVENT_CD, '') <> @event_code THEN N'E' END,
           CASE WHEN c.OCRD_DT NOT BETWEEN @clause_start AND @clause_end THEN N'H' END,
           CASE WHEN b.recovery_eur > ISNULL(pd.paid_eur, 0) - ISNULL(sv.salvage_eur, 0) + 0.01 THEN N'P' END,
           CASE WHEN c.CLM_STAT_CD = 'CL' AND b.collected_eur < b.recovery_eur THEN N'R' END) AS flags
FROM bordereau AS b
LEFT JOIN KMCLM01.KMCLAIMS.CLM.CLAIM AS c ON c.CLM_NO = b.claim_number
LEFT JOIN paid AS pd ON pd.CLM_NO = c.CLM_NO
LEFT JOIN salvage AS sv ON sv.CLM_NO = c.CLM_NO
ORDER BY CASE WHEN c.CLM_NO IS NULL OR ISNULL(c.EVENT_CD, '') <> @event_code THEN 0 ELSE 1 END,
         b.recovery_eur DESC;

-- 2. 보종별 사고 전체: 모든 폭풍 사고의 지급보험금과 그 사고에 배분된 회수액.
WITH event_claims AS (
    SELECT c.CLM_NO, c.LOB_CD, SUM(p.PAY_AMT) AS paid_eur
    FROM KMCLM01.KMCLAIMS.CLM.CLAIM AS c
    JOIN KMCLM01.KMCLAIMS.CLM.PAYMENT AS p ON p.CLM_NO = c.CLM_NO
    WHERE c.EVENT_CD = @event_code AND p.PAY_DT <= @as_at
    GROUP BY c.CLM_NO, c.LOB_CD
)
SELECT ec.LOB_CD,
       COUNT(*)                                                         AS claims_paid,
       SUM(ec.paid_eur)                                                 AS paid_eur,
       COUNT(r.claim_number)                                            AS claims_on_bordereau,
       SUM(CASE WHEN r.claim_number IS NOT NULL THEN ec.paid_eur END)   AS paid_on_bordereau_eur,
       SUM(r.recovery_eur)                                              AS recovery_eur
FROM event_claims AS ec
LEFT JOIN (SELECT x.claim_number, SUM(x.recovery_eur) AS recovery_eur
           FROM ri.recovery AS x
           WHERE x.treaty_id = @treaty_id AND x.event_code = @event_code AND x.advised_date <= @as_at
           GROUP BY x.claim_number) AS r ON r.claim_number = ec.CLM_NO
GROUP BY ROLLUP (ec.LOB_CD)
ORDER BY GROUPING(ec.LOB_CD), ec.LOB_CD;
