-- =====================================================================================================================
-- 레이크하우스 고아 레코드: 부모 없는 silver 행, KMDW01
--
-- 목적      Delta 테이블에는 외래키가 없다. silver.customer에 들어오지 않은 고객을 silver.policy가 적재하거나,
--           계약 적재에서 빠진 계약 기간을 silver.claim이 가리켜도 막을 장치가 없다. 이 쿼리는 silver 계층의 야간
--           참조 무결성 점검이다. 데이터 품질 대시보드(규칙 DQ-LH-nn)에 관계 하나당 한 행을 올리고, 가장 자주
--           깨지는 관계인 계약 기간 없는 사고는 상세를 따로 낸다.
-- 작성자    Shane Mullarkey, 데이터거버넌스 담당
-- 작성일    2025-12-15
-- 서버      KMDW01 (Delta 기반 Spark SQL), 카탈로그 kmdw01. 원천 미러는 kmclm01, kmpas01 카탈로그로 읽음
-- 원천      silver.policy(계약), silver.customer(고객), silver.broker(중개사), silver.claim(사고),
--           silver.employee(직원), silver.claim_financial(사고별 손해액), silver.claim_payment(보험금 지급),
--           silver.complaint(민원), silver.policy_coverage(담보), silver.premium_transaction(보험료 거래),
--           gold.large_claims(고액사고); kmclm01.CLM.CLAIM, kmpas01.PAS.CUSTOMER(원천의 bronze 미러)
-- 적재 대상 없음
--
-- 분석 질문  부모를 잃은 silver 행은 어느 것이며, 부모가 사라진 곳은 silver 안인가, 복사해 온 원천인가?
--
-- 규칙      - 부모 없음: 키가 부모 테이블에 없는 경우. null 키도 고아로 센다. 단, silver.policy의 broker_code는
--             직급 계약이면 null이므로 예외.
--           - silver.claim → silver.policy는 policy_number와 term_seq 두 컬럼으로 연결한다. 사고는 증권만이 아니라
--             사고가 난 계약 기간을 찾아야 한다.
--           - DQ-LH-11과 12는 반대 방향, 곧 원천을 본다. bronze 미러에 더 이상 없는 silver 사고·고객은 원천에서
--             삭제되었거나 번호가 바뀐 것이어서 다시는 갱신되지 않는다.
--
-- 변경 이력
--   2025-05-12  SM  최초 작성. 계약 → 고객·중개사, 사고 → 계약.
--   2025-09-08  SM  사고 하위 테이블(손해액, 지급, 민원)과 담당자 → silver.employee 추가.
--   2025-12-15  SM  bronze 카탈로그를 이용한 원천 쪽 검사 추가. Larch 주택 계약 적재분이 term_seq를 1부터 다시
--                   매겨 들어오기 시작해, 계약 기간 없는 사고의 상세를 원인별로 나눔.
--
-- 유의사항  02:30 silver 적재가 끝난 뒤(오케스트레이터의 dq_silver 태스크) 실행. gold.large_claims 건수에는 gold
--           생성 이후 종결된 사고도 들어 있다.
--           개인정보 보호: 키만 읽는다. silver.customer와 silver.employee는 이미 가명처리되어 있고, 연락처 컬럼
--           (silver.policy.contact_ref)은 읽지 않는다. 처리 근거: GDPR 제6조 제1항 (c)호·(f)호, Solvency II 보고를
--           위한 데이터 품질.
-- =====================================================================================================================

-- 1. 관계 하나당 한 행
SELECT 'DQ-LH-01' AS rule_id, 'silver.policy -> silver.customer' AS relationship,
       count(*) AS child_rows, count_if(cu.customer_id IS NULL) AS orphans
FROM silver.policy AS p
LEFT JOIN silver.customer AS cu ON cu.customer_id = p.customer_id
UNION ALL
SELECT 'DQ-LH-02', 'silver.policy -> silver.broker (broker business)', count(*), count_if(b.broker_code IS NULL)
FROM silver.policy AS p
LEFT JOIN silver.broker AS b ON b.broker_code = p.broker_code
WHERE p.broker_code IS NOT NULL
UNION ALL
SELECT 'DQ-LH-03', 'silver.claim -> silver.policy (term)', count(*), count_if(p.policy_number IS NULL)
FROM silver.claim AS c
LEFT JOIN silver.policy AS p ON p.policy_number = c.policy_number AND p.term_seq = c.term_seq
UNION ALL
SELECT 'DQ-LH-04', 'silver.claim -> silver.employee (handler)', count(*), count_if(e.employee_id IS NULL)
FROM silver.claim AS c
LEFT JOIN silver.employee AS e ON e.employee_id = c.handler_id
WHERE c.status IN ('OP', 'RO')
UNION ALL
SELECT 'DQ-LH-05', 'silver.claim_financial -> silver.claim', count(*), count_if(c.claim_number IS NULL)
FROM silver.claim_financial AS f
LEFT JOIN silver.claim AS c ON c.claim_number = f.claim_number
UNION ALL
SELECT 'DQ-LH-06', 'silver.claim_payment -> silver.claim', count(*), count_if(c.claim_number IS NULL)
FROM silver.claim_payment AS cp
LEFT JOIN silver.claim AS c ON c.claim_number = cp.claim_number
UNION ALL
SELECT 'DQ-LH-07', 'silver.complaint -> silver.claim (where named)', count(*), count_if(c.claim_number IS NULL)
FROM silver.complaint AS k
LEFT JOIN silver.claim AS c ON c.claim_number = k.claim_number
WHERE k.claim_number IS NOT NULL
UNION ALL
SELECT 'DQ-LH-08', 'silver.complaint -> silver.customer', count(*), count_if(cu.customer_id IS NULL)
FROM silver.complaint AS k
LEFT JOIN silver.customer AS cu ON cu.customer_id = k.customer_id
UNION ALL
SELECT 'DQ-LH-09', 'silver.policy_coverage -> silver.policy', count(*), count_if(p.policy_number IS NULL)
FROM silver.policy_coverage AS pc
LEFT JOIN silver.policy AS p ON p.policy_number = pc.policy_number AND p.term_seq = pc.term_seq
UNION ALL
SELECT 'DQ-LH-10', 'silver.premium_transaction -> silver.policy', count(*), count_if(p.policy_number IS NULL)
FROM silver.premium_transaction AS t
LEFT JOIN silver.policy AS p ON p.policy_number = t.policy_number AND p.term_seq = t.term_seq
UNION ALL
SELECT 'DQ-LH-11', 'silver.claim -> kmclm01.CLM.CLAIM (source)', count(*), count_if(src.CLM_NO IS NULL)
FROM silver.claim AS c
LEFT JOIN kmclm01.CLM.CLAIM AS src ON src.CLM_NO = c.claim_number
UNION ALL
SELECT 'DQ-LH-12', 'silver.customer -> kmpas01.PAS.CUSTOMER (legacy source)', count(*), count_if(src.CUST_NO IS NULL)
FROM silver.customer AS cu
LEFT JOIN kmpas01.PAS.CUSTOMER AS src ON src.CUST_NO = cu.customer_id
WHERE cu.source_system = 'PAS'
UNION ALL
SELECT 'DQ-LH-13', 'gold.large_claims -> silver.claim', count(*), count_if(c.claim_number IS NULL)
FROM gold.large_claims AS lc
LEFT JOIN silver.claim AS c ON c.claim_number = lc.claim_number
ORDER BY rule_id;

-- 2. DQ-LH-03 상세: 계약 기간 없는 사고를 원인, 보종, 계약의 원천 시스템별로
WITH orphan AS (
    SELECT c.claim_number, c.policy_number, c.term_seq, c.line_of_business, c.occurrence_date
    FROM silver.claim AS c
    LEFT ANTI JOIN silver.policy AS p ON p.policy_number = c.policy_number AND p.term_seq = c.term_seq
),
terms AS (
    -- 증권당 한 행. 이관 계약은 PAS 계약 기간과 LARCH 계약 기간을 함께 가지며 LARCH로 집계
    SELECT p.policy_number,
           max(CASE WHEN p.source_system = 'LARCH' THEN 1 ELSE 0 END)                    AS has_larch_term,
           CASE WHEN max(CASE WHEN p.source_system = 'LARCH' THEN 1 ELSE 0 END) = 1 THEN 'LARCH'
                ELSE max(p.source_system) END                                            AS source_system,
           max(p.term_seq)                                                               AS last_term
    FROM silver.policy AS p
    GROUP BY p.policy_number
)
SELECT o.line_of_business,
       coalesce(t.source_system, '(none)')                                          AS policy_source,
       CASE WHEN t.policy_number IS NULL THEN 'policy not in silver'
            WHEN t.has_larch_term = 1 AND o.term_seq > t.last_term THEN 'term_seq beyond Larch terms (restarted at 1)'
            WHEN o.term_seq IS NULL THEN 'claim has no term_seq'
            ELSE 'term missing from the policy load' END                           AS cause,
       count(*)                                                                    AS claims,
       min(o.occurrence_date)                                                      AS earliest_occurrence,
       max(o.occurrence_date)                                                      AS latest_occurrence
FROM orphan AS o
LEFT JOIN terms AS t ON t.policy_number = o.policy_number
GROUP BY o.line_of_business, coalesce(t.source_system, '(none)'),
         CASE WHEN t.policy_number IS NULL THEN 'policy not in silver'
              WHEN t.has_larch_term = 1 AND o.term_seq > t.last_term THEN 'term_seq beyond Larch terms (restarted at 1)'
              WHEN o.term_seq IS NULL THEN 'claim has no term_seq'
              ELSE 'term missing from the policy load' END
ORDER BY claims DESC;
