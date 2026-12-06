---
title: 가이드라인 등급·IRB 단계별 대인 사고
path: 05 보상/SQL/대인/가이드라인 등급·IRB 단계별 대인 사고.sql
original: 05 Claims/SQL/Injury/Injury claims by guidelines band and IRB stage.md
render: sql
dialect: db2
statement: select
author: Aoibhinn Daly, 소송팀 대인 보상 분석가
date: 2025-09-03
audience: Ronan Tierney 보상총괄(CCO), Dr Padraig Lennon 계리책임자
---
-- =====================================================================================================================
-- 상해배상 가이드라인(Personal Injuries Guidelines) 등급·상해배상위원회(IRB) 단계별 대인 사고(집계)
--
-- 목적      연말 준비금 논의용 대인 사고 현황. 미결 대인 피해자를 주 상해의 상해배상 가이드라인 등급과 상해배상
--           위원회(Injuries Resolution Board, IRB) 진행 단계별로 나누고, 그에 걸린 개별추산액과 변호사 선임 건수를
--           낸다. 계리 쪽 질문은 IRB 경로를 떠나 소송으로 가는 사고가 2024년보다 빨라졌느냐이며, 이 쿼리는 그
--           답을 삼각형이 아니라 사고 파일에서 낸다.
-- 작성자    Aoibhinn Daly, 코크 보상센터 소송팀 대인 보상 분석가
-- 작성일    2025-09-03
-- 서버      KMCLM01 (Db2), 스키마 CLM
-- 원천      CLM.INJURY(상해), CLM.CLAIMANT(피해자), CLM.CLAIM(사고 기본), CLM.RESERVE_MVMT(추산액 변동)
-- 적재 대상 없음
--
-- 분석 질문  미결 대인 사고는 중증도별·IRB 단계별로 어디에 있고, 얼마가 적립되어 있는가.
--
-- 규칙
--   - 건강정보(GDPR 제9조): CLM.INJURY는 민감정보다. 이 쿼리는 건수와 합계만 내며 사고, 피해자, 상해 내용은
--     절대 내지 않는다. 피해자 5명 미만인 셀은 가린다(null로 표시). 출력에 CLM_NO나 INJ_DESC를 넣지 않는다.
--     건별 목록이 필요하면 먼저 Nuala Freyne 개인정보 보호책임자(DPO)에게 묻는다.
--   - 주 상해: 피해자의 INJ_SEQ = 1, 즉 담당자가 처음 기록한 상해. 그 GUIDELINE_BAND_CD를 피해자의 등급으로
--     본다. 아직 등급이 없는(진단서 미접수) 피해자는 'UNBANDED'.
--   - IRB 단계, 순서대로: 'LITIGATION'(LIT팀 사고: IRB 승인서 발급 후 소장 송달), 'IRB - MEDICAL IN'(IRB_REF가
--     있고 MED_RPT_RCVD_DT 기록), 'IRB - AWAITING MEDICAL'(IRB_REF는 있으나 진단서 없음), 'PRE-IRB'(IRB_REF
--     없음).
--   - 미결: 사고 상태 OP 또는 RO. 추산액: 사고별 마지막 보험금 추산액(RSV_TYP_CD 'IN')을 그 사고의 대인
--     피해자 수로 나눈다. 피해자가 둘인 사고를 두 번 세지 않기 위해서다.
--
-- 변경 이력
--   2025-05-19  AD  최초 작성. 가이드라인 등급별 미결 대인 피해자.
--   2025-07-28  AD  IRB 단계 추가. 최고 등급 기준이 중복 집계를 낳아 주 상해 기준(INJ_SEQ 1)으로 교체.
--   2025-09-03  AD  피해자당 추산액. 준법감시팀의 7월 산출물 검토에 따라 소수 셀 가림 추가.
--
-- 유의사항  등급은 담당자가 진단서를 가이드라인에 비추어 읽은 것이지 손해액 평가가 아니다.
-- =====================================================================================================================

WITH INJURED AS (
    -- 미결 사고의 대인 피해자당 한 행, 주 상해 등급 포함
    SELECT CL.CLM_NO, CL.CLMT_SEQ, C.LOB_CD, C.TEAM_CD,
           COALESCE(I.GUIDELINE_BAND_CD, 'UNBANDED')                               AS BAND,
           CASE WHEN C.TEAM_CD = 'LIT'                                    THEN '4 LITIGATION'
                WHEN I.IRB_REF IS NOT NULL AND I.MED_RPT_RCVD_DT IS NOT NULL THEN '3 IRB - MEDICAL IN'
                WHEN I.IRB_REF IS NOT NULL                                THEN '2 IRB - AWAITING MEDICAL'
                ELSE '1 PRE-IRB' END                                               AS IRB_STAGE,
           CASE WHEN CL.REPRESENTATIVE_NM IS NOT NULL THEN 1 ELSE 0 END            AS REPRESENTED,
           CASE WHEN CL.VULN_IND = 'Y' THEN 1 ELSE 0 END                           AS VULNERABLE,
           COUNT(*) OVER (PARTITION BY CL.CLM_NO)                                  AS INJURED_ON_CLAIM
    FROM CLM.INJURY I
    INNER JOIN CLM.CLAIMANT CL ON CL.CLM_NO = I.CLM_NO AND CL.CLMT_SEQ = I.CLMT_SEQ
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = CL.CLM_NO
    WHERE I.INJ_SEQ = 1
      AND C.CLM_STAT_CD IN ('OP', 'RO')
),
LAST_IN AS (
    SELECT R.CLM_NO, R.NEW_RSV_AMT,
           ROW_NUMBER() OVER (PARTITION BY R.CLM_NO ORDER BY R.MVMT_SEQ DESC) AS RN
    FROM CLM.RESERVE_MVMT R
    INNER JOIN CLM.CLAIM C ON C.CLM_NO = R.CLM_NO
    WHERE R.RSV_TYP_CD = 'IN'
      AND C.CLM_STAT_CD IN ('OP', 'RO')
),
CELL AS (
    SELECT J.LOB_CD, J.BAND, J.IRB_STAGE,
           COUNT(*)                                                    AS CLAIMANTS,
           SUM(J.REPRESENTED)                                          AS REPRESENTED,
           SUM(J.VULNERABLE)                                           AS VULNERABLE,
           SUM(COALESCE(L.NEW_RSV_AMT, 0) / J.INJURED_ON_CLAIM)        AS RESERVE
    FROM INJURED J
    LEFT OUTER JOIN LAST_IN L ON L.CLM_NO = J.CLM_NO AND L.RN = 1
    GROUP BY J.LOB_CD, J.BAND, J.IRB_STAGE
)
SELECT K.LOB_CD,
       K.BAND,
       K.IRB_STAGE,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE K.CLAIMANTS END                       AS CLAIMANTS,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE K.REPRESENTED END                     AS REPRESENTED,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE K.VULNERABLE END                      AS VULNERABLE,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL ELSE DECIMAL(K.RESERVE, 15, 0) END         AS CASE_RESERVE,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL
            ELSE DECIMAL(K.RESERVE / K.CLAIMANTS, 15, 0) END                          AS AVG_RESERVE_PER_CLAIMANT,
       CASE WHEN K.CLAIMANTS < 5 THEN NULL
            ELSE DECIMAL(100.0 * K.CLAIMANTS / SUM(K.CLAIMANTS) OVER (PARTITION BY K.LOB_CD, K.BAND), 5, 1)
       END                                                                            AS PCT_OF_BAND
FROM CELL K
ORDER BY K.LOB_CD, K.BAND, K.IRB_STAGE
WITH UR;
