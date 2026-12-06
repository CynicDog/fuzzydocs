-- LARCH01: Larch 프로젝트: Tessellate 계약관리 플랫폼(PostgreSQL). 주택·기업재산은 2025년, 자동차는 2026년 이관
-- 2025-12-31 데이터베이스 관리팀에서 pg_dump --schema-only로 추출. 컬럼 주석은 데이터 사전의 업무 용어.

CREATE SCHEMA IF NOT EXISTS core;

CREATE TABLE core.party (
    party_id BIGINT NOT NULL,
    party_type VARCHAR(12),
    given_name VARCHAR(80),
    family_name VARCHAR(80),
    organisation_name VARCHAR(200),
    date_of_birth DATE,
    national_id VARCHAR(12),
    legal_entity_identifier CHAR(20),
    legacy_customer_no CHAR(10),
    created_at TIMESTAMP,
    PRIMARY KEY (party_id)
);
COMMENT ON TABLE core.party IS '당사자: 고객, 청구인 대리인, 중개사 담당자';
COMMENT ON COLUMN core.party.party_id IS '당사자 ID';
COMMENT ON COLUMN core.party.party_type IS '당사자유형코드';
COMMENT ON COLUMN core.party.given_name IS '이름';
COMMENT ON COLUMN core.party.family_name IS '성';
COMMENT ON COLUMN core.party.organisation_name IS '법인명';
COMMENT ON COLUMN core.party.date_of_birth IS '생년월일';
COMMENT ON COLUMN core.party.national_id IS '개인식별번호(PPSN)';
COMMENT ON COLUMN core.party.legal_entity_identifier IS '법인식별기호(LEI)';
COMMENT ON COLUMN core.party.legacy_customer_no IS '고객번호';
COMMENT ON COLUMN core.party.created_at IS '생성일시';

CREATE TABLE core.party_contact (
    party_contact_id BIGINT NOT NULL,
    party_id BIGINT,
    contact_type VARCHAR(12),
    email_address VARCHAR(200),
    mobile_number VARCHAR(20),
    address_line_1 VARCHAR(120),
    address_line_2 VARCHAR(120),
    town VARCHAR(60),
    county VARCHAR(40),
    postal_code VARCHAR(10),
    country_code CHAR(2),
    valid_from DATE,
    valid_to DATE,
    PRIMARY KEY (party_contact_id)
);
COMMENT ON TABLE core.party_contact IS '당사자 주소와 연락처';
COMMENT ON COLUMN core.party_contact.party_contact_id IS '당사자 연락처 ID';
COMMENT ON COLUMN core.party_contact.party_id IS '당사자 ID';
COMMENT ON COLUMN core.party_contact.contact_type IS '연락처유형';
COMMENT ON COLUMN core.party_contact.email_address IS '이메일주소';
COMMENT ON COLUMN core.party_contact.mobile_number IS '전화번호';
COMMENT ON COLUMN core.party_contact.address_line_1 IS '우편주소';
COMMENT ON COLUMN core.party_contact.address_line_2 IS '우편주소';
COMMENT ON COLUMN core.party_contact.town IS '도시';
COMMENT ON COLUMN core.party_contact.county IS '주(카운티)';
COMMENT ON COLUMN core.party_contact.postal_code IS '우편번호';
COMMENT ON COLUMN core.party_contact.country_code IS '국가코드';
COMMENT ON COLUMN core.party_contact.valid_from IS '효력발생일자';
COMMENT ON COLUMN core.party_contact.valid_to IS '만료일자';

CREATE TABLE core.policy (
    policy_id BIGINT NOT NULL,
    policy_number VARCHAR(20),
    product_code VARCHAR(10),
    line_of_business VARCHAR(4),
    policyholder_party_id BIGINT,
    broker_code VARCHAR(6),
    branch_code CHAR(2),
    status VARCHAR(12),
    PRIMARY KEY (policy_id)
);
COMMENT ON TABLE core.policy IS '증권, 증권당 1행';
COMMENT ON COLUMN core.policy.policy_id IS '증권 ID';
COMMENT ON COLUMN core.policy.policy_number IS '증권번호';
COMMENT ON COLUMN core.policy.product_code IS '상품코드';
COMMENT ON COLUMN core.policy.line_of_business IS '보종코드';
COMMENT ON COLUMN core.policy.policyholder_party_id IS '당사자 ID';
COMMENT ON COLUMN core.policy.broker_code IS '중개사 ID';
COMMENT ON COLUMN core.policy.branch_code IS '지점코드';
COMMENT ON COLUMN core.policy.status IS '증권상태코드';

CREATE TABLE core.policy_version (
    policy_version_id BIGINT NOT NULL,
    policy_id BIGINT,
    version_no INTEGER,
    inception_date DATE,
    expiry_date DATE,
    effective_date DATE,
    gross_written_premium NUMERIC(15,2),
    levy_amount NUMERIC(13,2),
    currency_code CHAR(3),
    transaction_reason VARCHAR(20),
    PRIMARY KEY (policy_version_id)
);
COMMENT ON TABLE core.policy_version IS '증권의 보험기간과 중도 배서, 버전당 1행';
COMMENT ON COLUMN core.policy_version.policy_version_id IS '증권버전 ID';
COMMENT ON COLUMN core.policy_version.policy_id IS '증권 ID';
COMMENT ON COLUMN core.policy_version.version_no IS '증권버전번호';
COMMENT ON COLUMN core.policy_version.inception_date IS '보험시기';
COMMENT ON COLUMN core.policy_version.expiry_date IS '보험종기';
COMMENT ON COLUMN core.policy_version.effective_date IS '효력발생일자';
COMMENT ON COLUMN core.policy_version.gross_written_premium IS '원수보험료';
COMMENT ON COLUMN core.policy_version.levy_amount IS '보험부과금';
COMMENT ON COLUMN core.policy_version.currency_code IS '통화코드';
COMMENT ON COLUMN core.policy_version.transaction_reason IS '거래유형';

CREATE TABLE core.coverage (
    coverage_id BIGINT NOT NULL,
    policy_version_id BIGINT,
    coverage_code VARCHAR(10),
    sum_insured NUMERIC(15,2),
    excess_amount NUMERIC(11,2),
    limit_amount NUMERIC(15,2),
    premium NUMERIC(13,2),
    PRIMARY KEY (coverage_id)
);
COMMENT ON TABLE core.coverage IS '증권 버전별 담보';
COMMENT ON COLUMN core.coverage.coverage_id IS '담보 ID';
COMMENT ON COLUMN core.coverage.policy_version_id IS '증권버전 ID';
COMMENT ON COLUMN core.coverage.coverage_code IS '담보코드';
COMMENT ON COLUMN core.coverage.sum_insured IS '보험가입금액';
COMMENT ON COLUMN core.coverage.excess_amount IS '자기부담금';
COMMENT ON COLUMN core.coverage.limit_amount IS '보상한도액';
COMMENT ON COLUMN core.coverage.premium IS '원수보험료';

CREATE TABLE core.insured_property (
    insured_property_id BIGINT NOT NULL,
    policy_version_id BIGINT,
    address_line_1 VARCHAR(120),
    postal_code VARCHAR(10),
    county VARCHAR(40),
    nace_code VARCHAR(6),
    construction_class VARCHAR(4),
    buildings_sum_insured NUMERIC(15,2),
    contents_sum_insured NUMERIC(15,2),
    flood_zone VARCHAR(4),
    roof_survey_date DATE,
    latitude NUMERIC(9,6),
    longitude NUMERIC(9,6),
    PRIMARY KEY (insured_property_id)
);
COMMENT ON TABLE core.insured_property IS '보험목적 건물';
COMMENT ON COLUMN core.insured_property.insured_property_id IS '보험목적 ID';
COMMENT ON COLUMN core.insured_property.policy_version_id IS '증권버전 ID';
COMMENT ON COLUMN core.insured_property.address_line_1 IS '우편주소';
COMMENT ON COLUMN core.insured_property.postal_code IS '우편번호';
COMMENT ON COLUMN core.insured_property.county IS '주(카운티)';
COMMENT ON COLUMN core.insured_property.nace_code IS '업종코드';
COMMENT ON COLUMN core.insured_property.construction_class IS '건물구조등급';
COMMENT ON COLUMN core.insured_property.buildings_sum_insured IS '건물 보험가입금액';
COMMENT ON COLUMN core.insured_property.contents_sum_insured IS '가재도구 보험가입금액';
COMMENT ON COLUMN core.insured_property.flood_zone IS '홍수위험구역';
COMMENT ON COLUMN core.insured_property.roof_survey_date IS '지붕조사일자';
COMMENT ON COLUMN core.insured_property.latitude IS '위도';
COMMENT ON COLUMN core.insured_property.longitude IS '경도';

CREATE SCHEMA IF NOT EXISTS billing;

CREATE TABLE billing.direct_debit_mandate (
    mandate_reference VARCHAR(35) NOT NULL,
    party_id BIGINT,
    debtor_iban VARCHAR(34),
    debtor_bic VARCHAR(11),
    signed_date DATE,
    status VARCHAR(10),
    PRIMARY KEY (mandate_reference)
);
COMMENT ON TABLE billing.direct_debit_mandate IS '분할납입 보험료의 SEPA 자동이체 동의';
COMMENT ON COLUMN billing.direct_debit_mandate.mandate_reference IS '자동이체 동의번호';
COMMENT ON COLUMN billing.direct_debit_mandate.party_id IS '당사자 ID';
COMMENT ON COLUMN billing.direct_debit_mandate.debtor_iban IS '은행계좌번호';
COMMENT ON COLUMN billing.direct_debit_mandate.debtor_bic IS '은행식별코드(BIC)';
COMMENT ON COLUMN billing.direct_debit_mandate.signed_date IS '협약개시일자';
COMMENT ON COLUMN billing.direct_debit_mandate.status IS '상태';

CREATE SCHEMA IF NOT EXISTS migration;

CREATE TABLE migration.policy_xref (
    legacy_policy_no VARCHAR(16) NOT NULL,
    legacy_term_seq SMALLINT NOT NULL,
    policy_id BIGINT,
    migrated_at TIMESTAMP,
    recon_status VARCHAR(12),
    premium_difference NUMERIC(13,2),
    PRIMARY KEY (legacy_policy_no, legacy_term_seq)
);
COMMENT ON TABLE migration.policy_xref IS '기존 증권번호와 Larch 증권의 대응 및 건별 대사 결과';
COMMENT ON COLUMN migration.policy_xref.legacy_policy_no IS '증권번호';
COMMENT ON COLUMN migration.policy_xref.legacy_term_seq IS '보험기간순번';
COMMENT ON COLUMN migration.policy_xref.policy_id IS '증권 ID';
COMMENT ON COLUMN migration.policy_xref.migrated_at IS '이관일시';
COMMENT ON COLUMN migration.policy_xref.recon_status IS '대사상태';
COMMENT ON COLUMN migration.policy_xref.premium_difference IS '금액';

