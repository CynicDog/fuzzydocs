-- =====================================================================================================================
-- 주간 고액사고 재보험 통지 점검
--
-- 목적      발생손해액이 해당 보종 초과손해액재보험(XoL) 특약 attachment의 50%에 이르렀는데 아직 재보험팀장에게
--           통지되지 않은 사고 목록. 특약상 레이어에 이를 수 있는 손해는 재보험자에게 통지해야 한다. attachment의
--           50%는 Fergal Dunleavy 재보험팀장과 합의한 내부 기준으로, 사고가 레이어에 들어가기 전에 재보험팀이
--           통지할 시간을 벌기 위한 것이다.
--           매주 수요일 아침 실행. 결과는 주간 고액사고 통지와 함께 Fergal 팀장에게 간다.
-- 작성자    Gavin Hehir, 고액·복합팀(CLL) 보상기술 분석가(Ronan Tierney 보상총괄 요청)
-- 작성일    2025-10-01
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.CLAIM(사고 기본), CLM.PAYMENT(보험금 지급), CLM.RESERVE_MVMT(추산액 변동), CLM.RECOVERY(회수),
--           CLM.CLAIM_NOTE(사고 메모)
-- 적재 대상 없음
--
-- 규칙
--   - 2025년 특약, 사고발생 기준: MXL-2025(자동차, MOT), LXL-2025(중소기업 배상책임, LIA), PRX-2025(기업재산
--     위험당, COM). 모두 attachment 100만 유로. 기준 = attachment의 50%.
--   - 가계성 재산보험은 자연재해 XoL 프로그램(CAT-2025)으로만 보호되며 사고가 아니라 이벤트 단위로 통지한다.
--     적하보험은 비례재보험(MQS-2025)으로 모든 사고가 보더로에 실린다. 둘 다 대상이 아니다.
--   - 특약상 발생손해액 = 지급보험금 + 현재 개별추산액(보험금과 비용. MXL과 LXL의 최종 순손해액에는 비용이
--     포함됨) - 실제 수령한 회수액. 예상되지만 아직 받지 못한 회수액은 빼지 않는다.
--   - 통지 완료: 'RI ADVICE'로 시작하는 사고 메모가 있는 사고(2025년 7월부터의 관례), 또는 ADVISED_PRE_JULY에
--     있는 사고. 후자는 이 관례 이전에 재보험팀이 보낸 통지로, Fergal 팀장의 고액사고 관리대장에서 옮겨 입력했다.
--   - 폭풍 페닉(Storm Fennick) 기업재산 사고도 대상이다. 위험당 특약이 자연재해 프로그램보다 먼저 작동한다.
--
-- 변경 이력
--   2025-05-07  GH  최초 작성. 자동차만, WHERE 절에 직접 넣은 기준금액 500,000유로와 비교.
--   2025-07-02  GH  특약 표 추가. 배상책임·기업재산 추가, 'RI ADVICE' 사고 메모 관례 반영.
--   2025-08-27  GH  수령한 회수액 차감(자동차 전손 2건의 잔존물로 발생손해액이 과대 계상되었음).
--   2025-10-01  GH  전주 대비 열 추가: 지난 수요일 이후 기준을 넘은 사고를 맨 앞에 보인다.
--
-- 유의사항  추산액은 마지막 변동 기준이다. 증액이 승인되었지만 아직 입력되지 않은 추산액은 빠진다.
--           피해자가 여럿인 사고(자동차 대인)도 특약상으로는 손해 하나다. 피해자별로 나누지 않는다.
-- =====================================================================================================================

WITH PARM (AS_AT_DT, PRIOR_DT) AS (
    SELECT CURRENT DATE, CURRENT DATE - 7 DAYS FROM SYSIBM.SYSDUMMY1
),
TREATY (LOB_CD, TREATY_ID, ATTACH_AMT) AS (
    SELECT 'MOT', 'MXL-2025', DECIMAL(1000000, 15, 2) FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'LIA', 'LXL-2025', DECIMAL(1000000, 15, 2) FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'COM', 'PRX-2025', DECIMAL(1000000, 15, 2) FROM SYSIBM.SYSDUMMY1
),
ADVISED_PRE_JULY (CLM_NO, ADVISED_DT) AS (
    SELECT 'KM-COM-2025-000132', DATE('2025-03-05') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'KM-COM-2025-000168', DATE('2025-03-05') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'KM-MOT-2025-001207', DATE('2025-04-16') FROM SYSIBM.SYSDUMMY1
    UNION ALL
    SELECT 'KM-LIA-2025-000044', DATE('2025-06-11') FROM SYSIBM.SYSDUMMY1
),
ADVISED AS (
    SELECT N.CLM_NO, MIN(DATE(N.NOTE_TS)) AS ADVISED_DT
    FROM CLM.CLAIM_NOTE N
    WHERE N.NOTE_TXT LIKE 'RI ADVICE%'
    GROUP BY N.CLM_NO
    UNION ALL
    SELECT A.CLM_NO, A.ADVISED_DT
    FROM ADVISED_PRE_JULY A
),
CANDIDATE AS (
    SELECT C.CLM_NO, C.LOB_CD, C.OCRD_DT, C.RPTD_DT, C.CLM_STAT_CD, C.TEAM_CD, C.HNDLR_ID, C.EVENT_CD,
           T.TREATY_ID, T.ATTACH_AMT
    FROM CLM.CLAIM C
    INNER JOIN TREATY T ON T.LOB_CD = C.LOB_CD
    WHERE C.OCRD_DT BETWEEN DATE('2025-01-01') AND DATE('2025-12-31')   -- 2025년 중 발생한 사고
      AND C.BR_CD = 'IE'
),
PAID AS (
    SELECT PY.CLM_NO,
           SUM(PY.PAY_AMT) AS PAID_NOW,
           SUM(CASE WHEN PY.PAY_DT <= P.PRIOR_DT THEN PY.PAY_AMT ELSE 0 END) AS PAID_PRIOR
    FROM CLM.PAYMENT PY
    INNER JOIN CANDIDATE K ON K.CLM_NO = PY.CLM_NO
    CROSS JOIN PARM P
    GROUP BY PY.CLM_NO
),
RSV_RANK AS (
    SELECT R.CLM_NO, R.RSV_TYP_CD, R.MVMT_DT, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD ORDER BY R.MVMT_SEQ DESC) AS RN_NOW,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO, R.RSV_TYP_CD
                              ORDER BY CASE WHEN R.MVMT_DT <= P.PRIOR_DT THEN 0 ELSE 1 END, R.MVMT_SEQ DESC) AS RN_PRIOR
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CANDIDATE K ON K.CLM_NO = R.CLM_NO
    CROSS JOIN PARM P
),
RSV AS (
    SELECT X.CLM_NO,
           SUM(CASE WHEN X.RN_NOW = 1 THEN X.NEW_RSV_AMT ELSE 0 END) AS RSV_NOW,
           SUM(CASE WHEN X.RN_PRIOR = 1 AND X.MVMT_DT <= P.PRIOR_DT THEN X.NEW_RSV_AMT ELSE 0 END) AS RSV_PRIOR
    FROM RSV_RANK X
    CROSS JOIN PARM P
    GROUP BY X.CLM_NO
),
RCVY AS (
    SELECT RC.CLM_NO, SUM(COALESCE(RC.RCVD_AMT, 0)) AS RCVD_AMT
    FROM CLM.RECOVERY RC
    WHERE RC.RCVD_DT IS NOT NULL
    GROUP BY RC.CLM_NO
),
POSITION AS (
    SELECT K.*,
           COALESCE(PD.PAID_NOW, 0) + COALESCE(RV.RSV_NOW, 0) - COALESCE(RY.RCVD_AMT, 0)   AS INCURRED_NOW,
           COALESCE(PD.PAID_PRIOR, 0) + COALESCE(RV.RSV_PRIOR, 0) - COALESCE(RY.RCVD_AMT, 0) AS INCURRED_PRIOR
    FROM CANDIDATE K
    LEFT OUTER JOIN PAID PD ON PD.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN RSV RV ON RV.CLM_NO = K.CLM_NO
    LEFT OUTER JOIN RCVY RY ON RY.CLM_NO = K.CLM_NO
)
SELECT P.CLM_NO,
       P.LOB_CD,
       P.TREATY_ID,
       P.OCRD_DT,
       P.CLM_STAT_CD,
       P.TEAM_CD,
       P.HNDLR_ID,
       COALESCE(P.EVENT_CD, '')                                       AS EVENT_CD,
       P.INCURRED_NOW,
       P.INCURRED_PRIOR,
       P.ATTACH_AMT,
       DECIMAL(100.0 * P.INCURRED_NOW / P.ATTACH_AMT, 7, 1)           AS PCT_OF_ATTACHMENT,
       CASE WHEN P.INCURRED_PRIOR < 0.5 * P.ATTACH_AMT
            THEN 'NEW THIS WEEK' ELSE 'OUTSTANDING' END              AS TRIGGER_STATUS,
       CASE WHEN P.INCURRED_NOW >= P.ATTACH_AMT
            THEN 'IN THE LAYER: ADVISE TODAY' ELSE '' END            AS URGENT
FROM POSITION P
WHERE P.INCURRED_NOW >= 0.5 * P.ATTACH_AMT
  -- 통지 건과 left anti-join: 한 번 통지한 사고는 이 보고서로 다시 통지하지 않는다. 통지한 사고의 후속 상황은
  -- 재보험팀이 자체 관리대장으로 재보험자에게 알린다.
  AND NOT EXISTS (SELECT 1 FROM ADVISED A WHERE A.CLM_NO = P.CLM_NO)
ORDER BY CASE WHEN P.INCURRED_NOW >= P.ATTACH_AMT THEN 0 ELSE 1 END,
         CASE WHEN P.INCURRED_PRIOR < 0.5 * P.ATTACH_AMT THEN 0 ELSE 1 END,
         P.INCURRED_NOW DESC
WITH UR;
