-- KMDW01: 레이크하우스(Spark SQL): 원천 사본(bronze), 통합(silver), 계리·재무·감독 보고용(gold)
-- 2025-12-31 데이터베이스 관리팀에서 SHOW CREATE TABLE on each table로 추출. 컬럼 주석은 데이터 사전의 업무 용어.

CREATE SCHEMA IF NOT EXISTS silver;

CREATE TABLE IF NOT EXISTS silver.policy (
    policy_number STRING COMMENT '증권번호',
    term_seq INT COMMENT '보험기간순번',
    source_system STRING COMMENT '원천시스템',
    line_of_business STRING COMMENT '보종코드',
    customer_id STRING COMMENT '고객번호',
    broker_code STRING COMMENT '중개사 ID',
    inception_date DATE COMMENT '보험시기',
    expiry_date DATE COMMENT '보험종기',
    gross_written_premium DECIMAL(15,2) COMMENT '원수보험료',
    county STRING COMMENT '주(카운티)',
    contact_ref STRING COMMENT '이메일주소'
) USING DELTA
COMMENT 'Db2와 Larch에서 통합한 증권';

CREATE TABLE IF NOT EXISTS silver.claim (
    claim_number STRING COMMENT '사고번호',
    policy_number STRING COMMENT '증권번호',
    line_of_business STRING COMMENT '보종코드',
    occurrence_date DATE COMMENT '사고발생일자',
    notification_date DATE COMMENT '사고접수일자',
    closed_date DATE COMMENT '종결일자',
    status STRING COMMENT '사고상태코드',
    cause STRING COMMENT '사고원인코드',
    event_code STRING COMMENT '자연재해사건코드',
    county STRING COMMENT '주(카운티)',
    branch STRING COMMENT '지점코드',
    claims_team STRING COMMENT '보상팀',
    handler_id STRING COMMENT '사원번호',
    term_seq INT COMMENT '보험기간순번'
) USING DELTA
COMMENT '통합 사고';

CREATE TABLE IF NOT EXISTS silver.customer (
    customer_id STRING COMMENT '고객번호',
    source_system STRING COMMENT '원천시스템',
    party_type STRING COMMENT '당사자유형코드',
    county STRING COMMENT '주(카운티)',
    country_code STRING COMMENT '국가코드',
    birth_year INT COMMENT '출생연도',
    customer_since DATE COMMENT '최초거래일자',
    vulnerable_flag BOOLEAN COMMENT '취약 금융소비자 여부',
    marketing_consent BOOLEAN COMMENT '마케팅 수신동의 여부'
) USING DELTA
COMMENT '기존 시스템과 Larch에서 통합한 고객, 고객당 1행';

CREATE TABLE IF NOT EXISTS silver.broker (
    broker_code STRING COMMENT '중개사 ID',
    broker_name STRING COMMENT '중개사명',
    country_code STRING COMMENT '국가코드',
    regulator_ref STRING COMMENT '감독기관 접수번호',
    agreement_start DATE COMMENT '협약개시일자',
    status STRING COMMENT '상태'
) USING DELTA
COMMENT '통합 중개사';

CREATE TABLE IF NOT EXISTS silver.policy_coverage (
    policy_number STRING COMMENT '증권번호',
    term_seq INT COMMENT '보험기간순번',
    cover_code STRING COMMENT '담보코드',
    sum_insured DECIMAL(15,2) COMMENT '보험가입금액',
    excess DECIMAL(11,2) COMMENT '자기부담금',
    limit_of_indemnity DECIMAL(15,2) COMMENT '보상한도액',
    premium DECIMAL(13,2) COMMENT '원수보험료'
) USING DELTA
COMMENT '보험기간별 담보';

CREATE TABLE IF NOT EXISTS silver.property_risk (
    policy_number STRING COMMENT '증권번호',
    term_seq INT COMMENT '보험기간순번',
    risk_seq INT COMMENT '위험순번',
    county STRING COMMENT '주(카운티)',
    eircode_routing_key STRING COMMENT '우편번호',
    nace_code STRING COMMENT '업종코드',
    construction_class STRING COMMENT '건물구조등급',
    buildings_sum_insured DECIMAL(15,2) COMMENT '건물 보험가입금액',
    contents_sum_insured DECIMAL(15,2) COMMENT '가재도구 보험가입금액',
    flood_zone STRING COMMENT '홍수위험구역',
    roof_survey_date DATE COMMENT '지붕조사일자',
    accumulation_zone STRING COMMENT '누적위험구역'
) USING DELTA
COMMENT '보험목적 건물, 우편번호 지역코드 수준의 위치와 구조';

CREATE TABLE IF NOT EXISTS silver.vehicle (
    policy_number STRING COMMENT '증권번호',
    term_seq INT COMMENT '보험기간순번',
    vehicle_group STRING COMMENT '차량등급',
    year_of_manufacture INT COMMENT '제작연도',
    make STRING COMMENT '제조사',
    cover_type STRING COMMENT '자동차 담보유형',
    ncd_years INT COMMENT '무사고할인(NCD) 연수',
    youngest_driver_age INT COMMENT '운전자연령'
) USING DELTA
COMMENT '피보험자동차, 요율 속성만';

CREATE TABLE IF NOT EXISTS silver.premium_transaction (
    transaction_id STRING COMMENT '보험료거래 ID',
    policy_number STRING COMMENT '증권번호',
    term_seq INT COMMENT '보험기간순번',
    transaction_type STRING COMMENT '거래유형',
    transaction_date DATE COMMENT '거래일자',
    effective_date DATE COMMENT '효력발생일자',
    gross_written_premium DECIMAL(15,2) COMMENT '원수보험료',
    levy DECIMAL(13,2) COMMENT '보험부과금',
    commission DECIMAL(13,2) COMMENT '수수료금액',
    broker_code STRING COMMENT '중개사 ID'
) USING DELTA
COMMENT '통합 보험료 거래';

CREATE TABLE IF NOT EXISTS silver.claim_payment (
    payment_id STRING COMMENT '보험금지급 ID',
    claim_number STRING COMMENT '사고번호',
    payment_date DATE COMMENT '지급일자',
    amount DECIMAL(15,2) COMMENT '지급보험금',
    payment_type STRING COMMENT '지급유형',
    payment_run_id STRING COMMENT '일괄지급번호'
) USING DELTA
COMMENT '통합 보험금 지급, 수령인 정보 제외';

CREATE TABLE IF NOT EXISTS silver.claim_reserve_movement (
    claim_number STRING COMMENT '사고번호',
    movement_seq INT COMMENT '추산액 변동순번',
    movement_date DATE COMMENT '거래일자',
    reserve_type STRING COMMENT '추산액유형',
    previous_reserve DECIMAL(15,2) COMMENT '개별추산액',
    new_reserve DECIMAL(15,2) COMMENT '개별추산액',
    reason_code STRING COMMENT '추산액 변동사유',
    authorised_by STRING COMMENT '사원번호'
) USING DELTA
COMMENT '통합 개별추산액 변동';

CREATE TABLE IF NOT EXISTS silver.complaint (
    complaint_reference STRING COMMENT '민원번호',
    received_date DATE COMMENT '접수일자',
    category STRING COMMENT '민원유형',
    line_of_business STRING COMMENT '보종코드',
    channel STRING COMMENT '연락채널',
    acknowledged_date DATE COMMENT '접수확인일자',
    final_response_date DATE COMMENT '최종회신일자',
    outcome STRING COMMENT '민원처리결과',
    claim_number STRING COMMENT '사고번호',
    customer_id STRING COMMENT '고객번호'
) USING DELTA
COMMENT '통합 민원';

CREATE TABLE IF NOT EXISTS silver.ri_recovery (
    recovery_id STRING COMMENT '회수 ID',
    treaty_id STRING COMMENT '특약 ID',
    layer_no INT COMMENT '레이어번호',
    claim_number STRING COMMENT '사고번호',
    event_code STRING COMMENT '자연재해사건코드',
    advised_date DATE COMMENT '사고접수일자',
    recovery_eur DECIMAL(18,2) COMMENT '재보험금 회수액',
    collected_eur DECIMAL(18,2) COMMENT '금액'
) USING DELTA
COMMENT '통합 재보험금 회수';

CREATE TABLE IF NOT EXISTS silver.employee (
    employee_id STRING COMMENT '사원번호',
    business_function STRING COMMENT '업무기능',
    location_code STRING COMMENT '근무지코드',
    department_code STRING COMMENT '부서코드',
    hire_date DATE COMMENT '입사일자',
    termination_date DATE COMMENT '퇴직일자',
    grade STRING COMMENT '직급'
) USING DELTA
COMMENT '분석용 가명처리 임직원: 기능, 근무지, 팀, 성명 제외';

CREATE TABLE IF NOT EXISTS silver.claim_financial (
    claim_number STRING COMMENT '사고번호',
    as_of_date DATE COMMENT '평가기준일',
    paid_to_date DECIMAL(15,2) COMMENT '누적 지급보험금',
    case_reserve DECIMAL(15,2) COMMENT '개별추산액',
    incurred DECIMAL(15,2) COMMENT '발생손해액',
    ri_recoverable DECIMAL(15,2) COMMENT '재보험금 회수액'
) USING DELTA
COMMENT '사고별 월말 누적 지급보험금과 개별추산액';

CREATE SCHEMA IF NOT EXISTS gold;

CREATE TABLE IF NOT EXISTS gold.claim_triangle (
    portfolio STRING COMMENT '보종코드',
    basis STRING COMMENT '삼각형 기준(지급·발생)',
    accident_year INT COMMENT '사고연도',
    development_year INT COMMENT '진전연도',
    cumulative_amount DECIMAL(18,2) COMMENT '금액',
    excludes_event STRING COMMENT '자연재해사건코드'
) USING DELTA
COMMENT '포트폴리오·사고연도·진전연도별 누적 지급보험금과 발생손해액';

CREATE TABLE IF NOT EXISTS gold.large_claims (
    claim_number STRING COMMENT '사고번호',
    portfolio STRING COMMENT '보종코드',
    occurrence_date DATE COMMENT '사고발생일자',
    incurred DECIMAL(15,2) COMMENT '발생손해액',
    ri_recoverable DECIMAL(15,2) COMMENT '재보험금 회수액',
    status STRING COMMENT '사고상태코드'
) USING DELTA
COMMENT '원수 발생손해액 25만 유로 이상 사고';

CREATE TABLE IF NOT EXISTS gold.storm_event_claims (
    event_code STRING COMMENT '자연재해사건코드',
    county STRING COMMENT '주(카운티)',
    as_of_date DATE COMMENT '평가기준일',
    claims_reported INT COMMENT '사고건수',
    gross_incurred DECIMAL(18,2) COMMENT '발생손해액'
) USING DELTA
COMMENT '자연재해 사건별 사고, 주·일자별';

CREATE TABLE IF NOT EXISTS gold.complaints_sla (
    complaint_reference STRING COMMENT '민원번호',
    received_date DATE COMMENT '접수일자',
    category STRING COMMENT '민원유형',
    days_to_resolve INT COMMENT '처리소요일수',
    breached_40_days BOOLEAN COMMENT '처리기한 위반 여부'
) USING DELTA
COMMENT '소비자보호규정 처리기한 대비 민원';

CREATE TABLE IF NOT EXISTS gold.earned_exposure (
    policy_number STRING COMMENT '증권번호',
    term_seq INT COMMENT '보험기간순번',
    month DATE COMMENT '회계기간',
    line_of_business STRING COMMENT '보종코드',
    county STRING COMMENT '주(카운티)',
    earned_premium DECIMAL(15,2) COMMENT '경과보험료',
    earned_exposure_years DECIMAL(9,6) COMMENT '경과익스포저'
) USING DELTA
COMMENT '보험기간·월별 경과보험료와 익스포저';

CREATE TABLE IF NOT EXISTS gold.broker_performance (
    broker_code STRING COMMENT '중개사 ID',
    year INT COMMENT '회계연도',
    line_of_business STRING COMMENT '보종코드',
    gross_written_premium DECIMAL(18,2) COMMENT '원수보험료',
    earned_premium DECIMAL(18,2) COMMENT '경과보험료',
    incurred DECIMAL(18,2) COMMENT '발생손해액',
    commission DECIMAL(18,2) COMMENT '수수료금액',
    policies INT COMMENT '증권건수'
) USING DELTA
COMMENT '중개사별 연간 실적, 포트폴리오별: 원수보험료, 경과보험료, 발생손해액, 수수료';

CREATE TABLE IF NOT EXISTS gold.customer_360 (
    customer_id STRING COMMENT '고객번호',
    as_of_date DATE COMMENT '평가기준일',
    live_policies INT COMMENT '증권건수',
    gross_written_premium DECIMAL(15,2) COMMENT '원수보험료',
    claims_5y INT COMMENT '사고건수',
    complaints_2y INT COMMENT '민원건수',
    tenure_years INT COMMENT '거래기간'
) USING DELTA
COMMENT '고객당 1행: 유효 증권, 보험료, 사고, 민원, 거래기간';

CREATE TABLE IF NOT EXISTS gold.ifrs17_lic_input (
    group_id STRING COMMENT '보험계약집합 ID',
    valuation_date DATE COMMENT '평가기준일',
    accident_year INT COMMENT '사고연도',
    case_reserve DECIMAL(18,2) COMMENT '개별추산액',
    ibnr DECIMAL(18,2) COMMENT '미보고발생손해액(IBNR)',
    ri_share DECIMAL(18,2) COMMENT '재보험금 회수액'
) USING DELTA
COMMENT '보험계약집합별 할인 전 미지급 사고 추정액, IFRS 17 산출용 계리 입력값';

