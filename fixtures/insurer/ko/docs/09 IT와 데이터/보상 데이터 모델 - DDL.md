---
title: 보상·계약 데이터마트 DDL
path: 09 IT와 데이터/보상 데이터 모델 - DDL.sql
original: 09 IT and data/Claims data model - DDL.md
render: sql
dialect: postgres
author: Shane Mullarkey, 데이터거버넌스 담당
date: 2025-11-14
audience: 데이터 엔지니어
numbers:
  - "15: 금액 컬럼의 전체 자릿수, NUMERIC(15,2). 정수부 13자리와 소수부 2자리, 유로 기준"
  - "20: 고객번호·증권번호·사고번호와 법인식별기호(LEI, ISO 17442)의 길이"
  - "18: LEI에서 검증숫자 2자리 앞까지의 문자 수(ISO 17442)"
  - "17: 차대번호의 길이(ISO 3779)"
  - "34: IBAN의 최대 길이(ISO 13616)"
  - "35: ISO 20022 종단 간 식별번호(end-to-end identification)의 최대 길이(Max35Text)"
  - "70: ISO 20022에서 이름·주소 한 줄의 최대 길이(Max70Text)"
  - "140: ISO 20022에서 송금 메모·설명 텍스트의 최대 길이(Max140Text)"
  - "254: 이메일 주소의 실무상 최대 길이(RFC 5321 경로 한도에서 꺾쇠괄호를 뺀 값)"
  - "11179: 표준 ISO/IEC 11179(메타데이터 레지스트리)의 번호. 수치가 아님"
  - "90: 위도의 범위(남북 각 도 단위)"
  - "180: 경도의 범위(동서 각 도 단위)"
  - "84: 세계측지계 WGS 84 이름의 연도. 수치가 아님"
---
-- =====================================================================================================================
-- Kestrelmoor Insurance DAC: 보상·계약 데이터마트 PostgreSQL DDL
--
-- 목적      보상·계약 데이터마트(스키마 claims_mart)의 물리 모델. 사고 관리대장, 준비금 산출용 손해진전삼각형,
--           Solvency II 기술적준비금 데이터, 민원·영업행위 보고서가 모두 이 정제 계층에서 나온다. 원천은 기존
--           계약관리시스템과 보상시스템이고, 2026년 가동 이후에는 Larch 프로젝트 플랫폼이 더해진다. 이 스크립트는
--           대상 테이블만 만들고, 적재 로직은 파이프라인 저장소에 둔다.
-- 작성자    Shane Mullarkey, 데이터거버넌스 담당
-- 작성일    2025-11-14
-- 상태      데이터 엔지니어링팀 검토본. 2025년 9월 초안을 대체한다.
--
-- 작성 규칙
--   이름      컬럼 이름은 ISO/IEC 11179-5에 따라 객체 클래스 + 속성 + 표현 용어로 짓는다. 약어는 전사 업무
--             용어사전의 동의어 약어를 따르고, 소문자로 쓰며, 단어 사이는 밑줄로 잇는다.
--             클래스 용어: _id 대리키·식별자, _no 업무 번호, _cd 코드, _nm 명칭, _dt 일자, _ts 일시, _amt 금액,
--             _rt 비율, _ind 여부, _yr 연도, _addr 주소, _txt 텍스트.
--   용어      컬럼 주석은 그 컬럼이 구현하는 업무 용어로 시작한다. 전사 업무 용어사전에 있는 용어는 사전 표기
--             그대로 쓴다(Customer Identifier, Currency Code). 보험 용어(Policy, Claim, Case Reserve, Incurred But
--             Not Reported)는 보험 용어사전에 올릴 이름으로 쓴다. 보험 용어사전은 준비 중이며, 이 주석이 그 첫
--             초안이다.
--   개인정보  주석에 [PERSONAL DATA]가 붙은 컬럼은 당사자가 자연인이면 GDPR상 개인정보다. [SPECIAL CATEGORY]는
--             건강 관련 정보(GDPR 제9조) 표시. 이 컬럼은 마스킹 뷰로만 조회한다. 데이터 접근 기준 참조.
--   코드      통화 ISO 4217 알파벳 코드, 국가 ISO 3166-1 alpha-2, IBAN ISO 13616, BIC ISO 9362, LEI ISO 17442,
--             차대번호 ISO 3779, 장소 UN/LOCODE. 일자는 ISO 8601 달력 일자.
--   금액      NUMERIC(15,2), 컬럼의 통화 기준. 부동소수점은 쓰지 않는다. 부호는 준비금과 지급액이 양수이고,
--             변동분은 음수일 수 있다.
--   키        대리키는 identity 컬럼. 업무 번호(증권번호, 사고번호, 고객번호)는 유일하며 재사용하지 않는다.
--             플래그가 붙었다는 이유로 적재에서 빠지는 행은 없고, 플래그가 붙은 행도 플래그와 함께 싣는다
--             (추출 과정에서 주소 불명 고객 레코드가 빠졌던 개인정보 유출 BN-2025-0611의 교훈).
--   이력      계약과 사고는 현재 상태 테이블, 준비금 변동과 지급은 추가 전용(append-only) 테이블.
--   IBNR      미보고발생손해액(IBNR)은 계리 데이터마트에 포트폴리오·사고연도별로 둔다. 사고 단위가 아니므로
--             이 데이터마트에는 개별추산액만 있다.
-- =====================================================================================================================

CREATE SCHEMA IF NOT EXISTS claims_mart;
SET search_path TO claims_mart;

-- ---------------------------------------------------------------------------------------------------------------------
-- party: 당사가 거래하는 모든 개인과 법인. 계약자, 보험금 청구인, 보험금 수령인, 중개사, 재보험자
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE party (
    pty_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pty_typ_cd        CHAR(1)      NOT NULL CHECK (pty_typ_cd IN ('P', 'O')),
    cust_no           VARCHAR(20)  UNIQUE,
    gvn_nm            VARCHAR(70),
    fam_nm            VARCHAR(70),
    org_nm            VARCHAR(140),
    birth_dt          DATE         CHECK (birth_dt >= DATE '1900-01-01'),
    lei_cd            CHAR(20)     UNIQUE CHECK (lei_cd ~ '^[A-Z0-9]{18}[0-9]{2}$'),
    brn               VARCHAR(12),
    email_addr        VARCHAR(254) CHECK (email_addr ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
    pstl_addr_ln1     VARCHAR(70),
    pstl_addr_ln2     VARCHAR(70),
    city_nm           VARCHAR(70),
    rgn_nm            VARCHAR(70),
    pstl_cd           VARCHAR(10),
    ctry_cd           CHAR(2)      NOT NULL CHECK (ctry_cd ~ '^[A-Z]{2}$'),
    gone_away_ind     BOOLEAN      NOT NULL DEFAULT FALSE,
    crt_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    upd_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT party_name_ck CHECK (
        (pty_typ_cd = 'P' AND fam_nm IS NOT NULL AND org_nm IS NULL)
     OR (pty_typ_cd = 'O' AND org_nm IS NOT NULL AND gvn_nm IS NULL AND fam_nm IS NULL AND birth_dt IS NULL)),
    CONSTRAINT party_eircode_ck CHECK (
        ctry_cd <> 'IE' OR pstl_cd IS NULL
     OR pstl_cd ~ '^([AC-FHKNPRTV-Y][0-9]{2}|D6W) ?[0-9AC-FHKNPRTV-Y]{4}$'),
    CONSTRAINT party_nl_postcode_ck CHECK (
        ctry_cd <> 'NL' OR pstl_cd IS NULL OR pstl_cd ~ '^[1-9][0-9]{3} ?[A-Z]{2}$')
);

COMMENT ON TABLE party IS 'Party. A person or organisation with which Kestrelmoor has a relationship in any role: policyholder, claimant, third party, payee, broker or reinsurer. One row per party, whatever its roles.';
COMMENT ON COLUMN party.pty_id IS 'Party (its Identifier). Surrogate key, meaningless and never reused.';
COMMENT ON COLUMN party.pty_typ_cd IS 'Code: party type. P for a Person (natural person), O for an Organization.';
COMMENT ON COLUMN party.cust_no IS 'Customer Identifier. The customer number shown to the customer; null for parties that are not customers.';
COMMENT ON COLUMN party.gvn_nm IS 'Given Name. [PERSONAL DATA]';
COMMENT ON COLUMN party.fam_nm IS 'Family Name. [PERSONAL DATA]';
COMMENT ON COLUMN party.org_nm IS 'Organization Name. The registered legal name; for a sole trader the trading name is kept here and the person''s names in gvn_nm and fam_nm are not used. [PERSONAL DATA] where the organisation is a sole trader.';
COMMENT ON COLUMN party.birth_dt IS 'Birth Date. Used for motor rating and identity verification. [PERSONAL DATA]';
COMMENT ON COLUMN party.lei_cd IS 'Legal Entity Identifier. ISO 17442, eighteen characters and two check digits; required for reinsurers and brokers, optional otherwise.';
COMMENT ON COLUMN party.brn IS 'Business Registration Number. Companies Registration Office number in Ireland, KvK number in the Netherlands.';
COMMENT ON COLUMN party.email_addr IS 'Email Address. Contact address for policy documents and claims correspondence. [PERSONAL DATA]';
COMMENT ON COLUMN party.pstl_addr_ln1 IS 'Postal Address, first line. Correspondence address. [PERSONAL DATA]';
COMMENT ON COLUMN party.pstl_addr_ln2 IS 'Postal Address, second line. [PERSONAL DATA]';
COMMENT ON COLUMN party.city_nm IS 'City. Town or city of the correspondence address. [PERSONAL DATA] in combination with the address lines.';
COMMENT ON COLUMN party.rgn_nm IS 'Region. County in Ireland, province in the Netherlands.';
COMMENT ON COLUMN party.pstl_cd IS 'Postal Code. Eircode in Ireland, postcode in the Netherlands; checked by format only. [PERSONAL DATA]';
COMMENT ON COLUMN party.ctry_cd IS 'Country Code. ISO 3166-1 alpha-2 of the correspondence address.';
COMMENT ON COLUMN party.gone_away_ind IS 'Indicator: gone away. True when mail to the address has been returned undelivered. Extracts carry the flag; they never drop the row.';
COMMENT ON COLUMN party.crt_ts IS 'Timestamp: row created in the mart.';
COMMENT ON COLUMN party.upd_ts IS 'Timestamp: row last updated in the mart.';

-- ---------------------------------------------------------------------------------------------------------------------
-- broker: 계약을 모집·중개하는 보험중개사
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE broker (
    brkr_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pty_id            BIGINT       NOT NULL UNIQUE REFERENCES party (pty_id),
    brkr_cd           VARCHAR(12)  NOT NULL UNIQUE,
    rgltr_ref_no      VARCHAR(20)  NOT NULL,
    ctry_cd           CHAR(2)      NOT NULL CHECK (ctry_cd IN ('IE', 'NL')),
    comm_rt           NUMERIC(5,4) NOT NULL CHECK (comm_rt >= 0 AND comm_rt < 1),
    agcy_stat_cd      VARCHAR(12)  NOT NULL CHECK (agcy_stat_cd IN ('ACTIVE', 'SUSPENDED', 'TERMINATED')),
    eff_dt            DATE         NOT NULL,
    exp_dt            DATE,
    CONSTRAINT broker_dates_ck CHECK (exp_dt IS NULL OR exp_dt > eff_dt)
);

COMMENT ON TABLE broker IS 'Broker. An insurance intermediary holding an agency agreement with Kestrelmoor, through which policies are placed and serviced.';
COMMENT ON COLUMN broker.brkr_id IS 'Broker (its Identifier). Surrogate key.';
COMMENT ON COLUMN broker.pty_id IS 'Party. The broker as a party, for its name, Legal Entity Identifier and address.';
COMMENT ON COLUMN broker.brkr_cd IS 'Code: broker agency code, as printed on commission statements.';
COMMENT ON COLUMN broker.rgltr_ref_no IS 'Document Number: the broker''s reference on the regulator''s register (Central Bank of Ireland, or the Netherlands Authority for the Financial Markets).';
COMMENT ON COLUMN broker.ctry_cd IS 'Country Code. Where the broker is authorised.';
COMMENT ON COLUMN broker.comm_rt IS 'Commission Rate. The default rate in the agency agreement, as a decimal fraction of premium; policy-level overrides are on the policy.';
COMMENT ON COLUMN broker.agcy_stat_cd IS 'Status: of the agency agreement.';
COMMENT ON COLUMN broker.eff_dt IS 'Effective Date. Start of the agency agreement.';
COMMENT ON COLUMN broker.exp_dt IS 'Expiration Date. End of the agency agreement; null while open-ended.';

-- ---------------------------------------------------------------------------------------------------------------------
-- policy: 보험기간마다 1행(갱신하면 새 행을 만들어 직전 보험기간과 연결)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE policy (
    pol_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pol_no            VARCHAR(20)  NOT NULL CHECK (pol_no ~ '^KM-(MOT|HHD|COM|LIA|MAR)-[0-9]{4}-[0-9]{6}$'),
    pol_eff_dt        DATE         NOT NULL,
    pol_exp_dt        DATE         NOT NULL,
    orig_incp_dt      DATE         NOT NULL,
    cust_pty_id       BIGINT       NOT NULL REFERENCES party (pty_id),
    brkr_id           BIGINT       REFERENCES broker (brkr_id),
    sls_chnl_cd       CHAR(3)      NOT NULL CHECK (sls_chnl_cd IN ('DIR', 'BRK')),
    pfl_cd            CHAR(3)      NOT NULL CHECK (pfl_cd IN ('MOT', 'HHD', 'COM', 'LIA', 'MAR')),
    sii_lob_cd        SMALLINT     NOT NULL CHECK (sii_lob_cd IN (4, 5, 6, 7, 8)),
    pol_stat_cd       VARCHAR(12)  NOT NULL CHECK (pol_stat_cd IN ('QUOTED', 'IN_FORCE', 'LAPSED', 'CANCELLED', 'EXPIRED')),
    gwp_amt           NUMERIC(15,2) NOT NULL CHECK (gwp_amt >= 0),
    lvy_amt           NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (lvy_amt >= 0),
    comm_rt           NUMERIC(5,4) CHECK (comm_rt >= 0 AND comm_rt < 1),
    ccy_cd            CHAR(3)      NOT NULL DEFAULT 'EUR' CHECK (ccy_cd ~ '^[A-Z]{3}$'),
    renw_ntc_dt       DATE,
    prev_pol_id       BIGINT       REFERENCES policy (pol_id),
    canc_dt           DATE,
    src_sys_cd        VARCHAR(12)  NOT NULL CHECK (src_sys_cd IN ('LEGACY_PAS', 'LARCH')),
    crt_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    upd_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT policy_no_period_uq UNIQUE (pol_no, pol_eff_dt),
    CONSTRAINT policy_dates_ck CHECK (pol_exp_dt > pol_eff_dt AND orig_incp_dt <= pol_eff_dt),
    CONSTRAINT policy_channel_ck CHECK ((sls_chnl_cd = 'BRK') = (brkr_id IS NOT NULL)),
    CONSTRAINT policy_lob_ck CHECK (
        (pfl_cd = 'MOT' AND sii_lob_cd IN (4, 5)) OR (pfl_cd IN ('HHD', 'COM') AND sii_lob_cd = 7)
     OR (pfl_cd = 'LIA' AND sii_lob_cd = 8) OR (pfl_cd = 'MAR' AND sii_lob_cd = 6)),
    CONSTRAINT policy_cancel_ck CHECK (canc_dt IS NULL OR (canc_dt >= pol_eff_dt AND canc_dt <= pol_exp_dt))
);

COMMENT ON TABLE policy IS 'Policy. An insurance contract for one period of cover, usually a year; each renewal is a new row whose prev_pol_id points to the period before.';
COMMENT ON COLUMN policy.pol_id IS 'Policy (its Identifier). Surrogate key of the policy period.';
COMMENT ON COLUMN policy.pol_no IS 'Policy Number. The number printed on the schedule; a kind of Contract Number. KM-, the portfolio, the year of first inception and a sequence; stable across renewals.';
COMMENT ON COLUMN policy.pol_eff_dt IS 'Effective Date. First day of cover of this policy period.';
COMMENT ON COLUMN policy.pol_exp_dt IS 'Expiration Date. Day after the last day of cover of this policy period.';
COMMENT ON COLUMN policy.orig_incp_dt IS 'Original Inception Date. First day of cover of the first period of this policy number.';
COMMENT ON COLUMN policy.cust_pty_id IS 'Customer. The policyholder, as a party; its Customer Identifier is party.cust_no.';
COMMENT ON COLUMN policy.brkr_id IS 'Broker. The intermediary that placed the policy; null for direct business.';
COMMENT ON COLUMN policy.sls_chnl_cd IS 'Sales Channel. DIR direct (web and phone), BRK broker.';
COMMENT ON COLUMN policy.pfl_cd IS 'Portfolio. The IFRS 17 portfolio: MOT private motor, HHD household, COM commercial property, LIA SME liability, MAR marine cargo.';
COMMENT ON COLUMN policy.sii_lob_cd IS 'Solvency II Line of Business. Annex I of Delegated Regulation (EU) 2015/35: 4 motor vehicle liability, 5 other motor, 6 marine, aviation and transport, 7 fire and other damage to property, 8 general liability. A motor policy is recorded under 4 and its coverages split by line in policy_coverage.';
COMMENT ON COLUMN policy.pol_stat_cd IS 'Status: of the policy period.';
COMMENT ON COLUMN policy.gwp_amt IS 'Gross Written Premium. Premium for the period before reinsurance, excluding levies and taxes; the sum of the coverages'' premiums.';
COMMENT ON COLUMN policy.lvy_amt IS 'Tax Amount. Levies and premium taxes charged with the premium (Irish non-life levy, Dutch insurance premium tax); excluded from Gross Written Premium.';
COMMENT ON COLUMN policy.comm_rt IS 'Commission Rate. The broker''s rate on this policy where it differs from the agency default; null for direct business.';
COMMENT ON COLUMN policy.ccy_cd IS 'Currency Code. ISO 4217 currency of the premium.';
COMMENT ON COLUMN policy.renw_ntc_dt IS 'Document Date: of the renewal notice for the next period. Used to test the Consumer Protection Code''s notice period before renewal.';
COMMENT ON COLUMN policy.prev_pol_id IS 'Policy: the previous policy period of the same policy number; null for the first period.';
COMMENT ON COLUMN policy.canc_dt IS 'Cancellation Date. Day the policy period was cancelled; null if not cancelled.';
COMMENT ON COLUMN policy.src_sys_cd IS 'Code: source system. LEGACY_PAS until a policy migrates to the Project Larch platform, LARCH after.';
COMMENT ON COLUMN policy.crt_ts IS 'Timestamp: row created in the mart.';
COMMENT ON COLUMN policy.upd_ts IS 'Timestamp: row last updated in the mart.';

-- ---------------------------------------------------------------------------------------------------------------------
-- vehicle: 개인용 자동차보험에 가입한 차량
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE vehicle (
    vhcl_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    vhcl_reg_no       VARCHAR(10)  NOT NULL,
    vin               CHAR(17)     CHECK (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
    brand_nm          VARCHAR(70)  NOT NULL,
    prod_nm           VARCHAR(70)  NOT NULL,
    first_reg_dt      DATE         NOT NULL,
    reg_ctry_cd       CHAR(2)      NOT NULL DEFAULT 'IE' CHECK (reg_ctry_cd ~ '^[A-Z]{2}$'),
    CONSTRAINT vehicle_reg_ie_ck CHECK (
        reg_ctry_cd <> 'IE' OR vhcl_reg_no ~ '^[0-9]{2,3}-[A-Z]{1,2}-[0-9]{1,6}$')
);

COMMENT ON TABLE vehicle IS 'Vehicle. A motor vehicle that is the insured risk of a private motor coverage.';
COMMENT ON COLUMN vehicle.vhcl_id IS 'Vehicle (its Identifier). Surrogate key.';
COMMENT ON COLUMN vehicle.vhcl_reg_no IS 'Vehicle Registration Number. As on the registration certificate, Irish format year-county-sequence. [PERSONAL DATA] when the policyholder is a natural person: it links a person to a vehicle and an address.';
COMMENT ON COLUMN vehicle.vin IS 'Vehicle Identification Number. ISO 3779; a kind of Serial Number. Optional in legacy data, required by the Project Larch platform.';
COMMENT ON COLUMN vehicle.brand_nm IS 'Brand. The vehicle make.';
COMMENT ON COLUMN vehicle.prod_nm IS 'Product Name. The vehicle model.';
COMMENT ON COLUMN vehicle.first_reg_dt IS 'First Registration Date. Date the vehicle was first registered anywhere; used for its age in rating.';
COMMENT ON COLUMN vehicle.reg_ctry_cd IS 'Country Code. Country of registration.';

-- ---------------------------------------------------------------------------------------------------------------------
-- property_risk: 주택보험과 기업재산보험에 가입한 건물과 사업장
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE property_risk (
    prop_risk_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    risk_addr_ln1     VARCHAR(70)  NOT NULL,
    risk_addr_ln2     VARCHAR(70),
    city_nm           VARCHAR(70)  NOT NULL,
    rgn_nm            VARCHAR(70)  NOT NULL,
    pstl_cd           VARCHAR(10),
    ctry_cd           CHAR(2)      NOT NULL CHECK (ctry_cd IN ('IE', 'NL')),
    lat               NUMERIC(9,6) CHECK (lat BETWEEN -90 AND 90),
    lon               NUMERIC(9,6) CHECK (lon BETWEEN -180 AND 180),
    constr_typ_cd     VARCHAR(12)  NOT NULL CHECK (constr_typ_cd IN ('STANDARD', 'TIMBER', 'COMPOSITE', 'OTHER')),
    ocpy_ind_cd       VARCHAR(12),
    acml_zn_cd        VARCHAR(12)  NOT NULL
);

COMMENT ON TABLE property_risk IS 'Property Risk. A building or premises that is the insured risk of a household or commercial property coverage.';
COMMENT ON COLUMN property_risk.prop_risk_id IS 'Property Risk (its Identifier). Surrogate key.';
COMMENT ON COLUMN property_risk.risk_addr_ln1 IS 'Postal Address, first line, of the insured premises. [PERSONAL DATA] for household risks: it is usually the policyholder''s home.';
COMMENT ON COLUMN property_risk.risk_addr_ln2 IS 'Postal Address, second line, of the insured premises. [PERSONAL DATA] for household risks.';
COMMENT ON COLUMN property_risk.city_nm IS 'City. Town or city of the insured premises.';
COMMENT ON COLUMN property_risk.rgn_nm IS 'Region. County in Ireland, province in the Netherlands; the basis of catastrophe reporting by county.';
COMMENT ON COLUMN property_risk.pstl_cd IS 'Postal Code. Eircode or Dutch postcode of the insured premises. [PERSONAL DATA] for household risks.';
COMMENT ON COLUMN property_risk.ctry_cd IS 'Country Code. Country of the insured premises.';
COMMENT ON COLUMN property_risk.lat IS 'Latitude. Of the premises, decimal degrees (WGS 84), from geocoding the address. [PERSONAL DATA] for household risks.';
COMMENT ON COLUMN property_risk.lon IS 'Longitude. Of the premises, decimal degrees (WGS 84). [PERSONAL DATA] for household risks.';
COMMENT ON COLUMN property_risk.constr_typ_cd IS 'Code: construction type, as in the commercial property underwriting guidelines.';
COMMENT ON COLUMN property_risk.ocpy_ind_cd IS 'Industry Code. NACE code of the occupier''s trade for commercial premises; null for private dwellings.';
COMMENT ON COLUMN property_risk.acml_zn_cd IS 'Accumulation Zone. Zone code used to aggregate sums insured for catastrophe exposure.';

-- ---------------------------------------------------------------------------------------------------------------------
-- policy_coverage: 보험기간 안의 담보. 담보마다 보험목적은 최대 1개
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE policy_coverage (
    pol_cvg_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pol_id            BIGINT       NOT NULL REFERENCES policy (pol_id),
    cvg_cd            VARCHAR(12)  NOT NULL CHECK (cvg_cd IN ('MOT_TPL', 'MOT_OD', 'HHD_BLDG', 'HHD_CNTS',
                                                              'COM_BLDG', 'COM_STOCK', 'COM_BI', 'LIA_PL',
                                                              'LIA_EL', 'LIA_PRD', 'MAR_CARGO')),
    sii_lob_cd        SMALLINT     NOT NULL CHECK (sii_lob_cd IN (4, 5, 6, 7, 8)),
    vhcl_id           BIGINT       REFERENCES vehicle (vhcl_id),
    prop_risk_id      BIGINT       REFERENCES property_risk (prop_risk_id),
    sum_insd_amt      NUMERIC(15,2) CHECK (sum_insd_amt > 0),
    xs_amt            NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (xs_amt >= 0),
    gwp_amt           NUMERIC(15,2) NOT NULL CHECK (gwp_amt >= 0),
    ccy_cd            CHAR(3)      NOT NULL DEFAULT 'EUR' CHECK (ccy_cd ~ '^[A-Z]{3}$'),
    eff_dt            DATE         NOT NULL,
    exp_dt            DATE         NOT NULL,
    CONSTRAINT policy_coverage_risk_ck CHECK (num_nonnulls(vhcl_id, prop_risk_id) <= 1),
    CONSTRAINT policy_coverage_motor_ck CHECK (cvg_cd NOT LIKE 'MOT%' OR vhcl_id IS NOT NULL),
    CONSTRAINT policy_coverage_property_ck CHECK (cvg_cd NOT IN ('HHD_BLDG', 'HHD_CNTS', 'COM_BLDG', 'COM_STOCK', 'COM_BI') OR prop_risk_id IS NOT NULL),
    CONSTRAINT policy_coverage_unlimited_ck CHECK (sum_insd_amt IS NOT NULL OR cvg_cd = 'MOT_TPL'),
    CONSTRAINT policy_coverage_dates_ck CHECK (exp_dt > eff_dt)
);

COMMENT ON TABLE policy_coverage IS 'Coverage. One cover granted by a policy period, on one vehicle, one property risk, or (for liability and cargo) the policy as a whole.';
COMMENT ON COLUMN policy_coverage.pol_cvg_id IS 'Coverage (its Identifier). Surrogate key.';
COMMENT ON COLUMN policy_coverage.pol_id IS 'Policy. The policy period that grants the cover.';
COMMENT ON COLUMN policy_coverage.cvg_cd IS 'Coverage Code. The cover: third-party liability, own damage, buildings, contents, stock, business interruption, public, employers'' and products liability, cargo.';
COMMENT ON COLUMN policy_coverage.sii_lob_cd IS 'Solvency II Line of Business of this cover: MOT_TPL is 4, MOT_OD is 5.';
COMMENT ON COLUMN policy_coverage.vhcl_id IS 'Vehicle. The insured vehicle, for motor covers.';
COMMENT ON COLUMN policy_coverage.prop_risk_id IS 'Property Risk. The insured premises, for property covers.';
COMMENT ON COLUMN policy_coverage.sum_insd_amt IS 'Sum Insured. The maximum the cover pays; null only for motor third-party liability, where injury cover is unlimited.';
COMMENT ON COLUMN policy_coverage.xs_amt IS 'Excess. The amount of each claim the policyholder bears.';
COMMENT ON COLUMN policy_coverage.gwp_amt IS 'Gross Written Premium. The cover''s share of the policy period''s premium.';
COMMENT ON COLUMN policy_coverage.ccy_cd IS 'Currency Code. ISO 4217 currency of the sum insured, excess and premium.';
COMMENT ON COLUMN policy_coverage.eff_dt IS 'Effective Date. First day of the cover; later than the policy''s where the cover was added mid-term.';
COMMENT ON COLUMN policy_coverage.exp_dt IS 'Expiration Date. Day after the last day of the cover.';

-- ---------------------------------------------------------------------------------------------------------------------
-- claim: 사고 1건당 1행, 현재 상태 기준
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE claim (
    clm_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clm_no            VARCHAR(20)  NOT NULL UNIQUE CHECK (clm_no ~ '^KM-(MOT|HHD|COM|LIA|MAR)-[0-9]{4}-[0-9]{6}$'),
    pol_id            BIGINT       NOT NULL REFERENCES policy (pol_id),
    pol_cvg_id        BIGINT       NOT NULL REFERENCES policy_coverage (pol_cvg_id),
    clmnt_pty_id      BIGINT       REFERENCES party (pty_id),
    clm_ocrd_dt       DATE         NOT NULL,
    clm_ntfd_dt       DATE         NOT NULL,
    acdnt_yr          SMALLINT     GENERATED ALWAYS AS (EXTRACT(YEAR FROM clm_ocrd_dt)::smallint) STORED,
    peril_cd          VARCHAR(12)  NOT NULL CHECK (peril_cd IN ('STORM', 'FLOOD', 'FIRE', 'ESC_WATER', 'THEFT',
                                                                'ACC_DMG', 'COLLISION', 'INJURY', 'LIABILITY',
                                                                'CARGO_DMG', 'OTHER')),
    cat_evt_cd        VARCHAR(12),
    loss_ctry_cd      CHAR(2)      NOT NULL CHECK (loss_ctry_cd ~ '^[A-Z]{2}$'),
    loss_rgn_nm       VARCHAR(70),
    loss_desc_txt     VARCHAR(140),
    clm_stat_cd       VARCHAR(12)  NOT NULL CHECK (clm_stat_cd IN ('OPEN', 'CLOSED', 'REOPENED', 'DECLINED', 'WITHDRAWN')),
    clm_cls_dt        DATE,
    hndl_team_cd      VARCHAR(12)  NOT NULL CHECK (hndl_team_cd IN ('FAST_TRACK', 'CORE', 'COMPLEX', 'LITIGATION',
                                                                    'ROTTERDAM', 'DUBLIN', 'LEGACY')),
    hndl_emp_id       VARCHAR(12)  NOT NULL,
    injury_ind        BOOLEAN      NOT NULL DEFAULT FALSE,
    siu_rfrl_ind      BOOLEAN      NOT NULL DEFAULT FALSE,
    dup_of_clm_id     BIGINT       REFERENCES claim (clm_id),
    ccy_cd            CHAR(3)      NOT NULL DEFAULT 'EUR' CHECK (ccy_cd ~ '^[A-Z]{3}$'),
    crt_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    upd_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT claim_dates_ck CHECK (clm_ntfd_dt >= clm_ocrd_dt AND (clm_cls_dt IS NULL OR clm_cls_dt >= clm_ntfd_dt)),
    CONSTRAINT claim_closed_ck CHECK ((clm_stat_cd IN ('CLOSED', 'DECLINED', 'WITHDRAWN')) = (clm_cls_dt IS NOT NULL)),
    CONSTRAINT claim_duplicate_ck CHECK (dup_of_clm_id IS NULL OR (dup_of_clm_id <> clm_id AND clm_stat_cd = 'WITHDRAWN'))
);

COMMENT ON TABLE claim IS 'Claim. A demand for payment under a coverage arising from one occurrence, from notification to closure.';
COMMENT ON COLUMN claim.clm_id IS 'Claim (its Identifier). Surrogate key.';
COMMENT ON COLUMN claim.clm_no IS 'Claim Number. KM-, the portfolio, the accident year and a sequence within them.';
COMMENT ON COLUMN claim.pol_id IS 'Policy. The policy period on risk at the date of loss.';
COMMENT ON COLUMN claim.pol_cvg_id IS 'Coverage. The cover the claim is made under; its line of business is the claim''s.';
COMMENT ON COLUMN claim.clmnt_pty_id IS 'Party Role: claimant. The person or organisation claiming, where not the policyholder (third-party claims); null when the policyholder claims.';
COMMENT ON COLUMN claim.clm_ocrd_dt IS 'Date of Loss. Day the event giving rise to the claim occurred; the basis of the accident year.';
COMMENT ON COLUMN claim.clm_ntfd_dt IS 'Notification Date. Day the claim was first reported to Kestrelmoor or its broker.';
COMMENT ON COLUMN claim.acdnt_yr IS 'Accident Year. Calendar year of the date of loss; the row dimension of the reserving triangles.';
COMMENT ON COLUMN claim.peril_cd IS 'Peril. The cause of loss.';
COMMENT ON COLUMN claim.cat_evt_cd IS 'Catastrophe Event Code. The declared event the claim belongs to, such as FENNICK-2025; null otherwise. Claims with a code are excluded from the attritional triangles and reported by event.';
COMMENT ON COLUMN claim.loss_ctry_cd IS 'Country Code. Where the loss occurred.';
COMMENT ON COLUMN claim.loss_rgn_nm IS 'Region. County or province where the loss occurred.';
COMMENT ON COLUMN claim.loss_desc_txt IS 'Description. A short description of the loss, without names or health details. [PERSONAL DATA] if handlers breach that rule; screened monthly.';
COMMENT ON COLUMN claim.clm_stat_cd IS 'Status: of the claim.';
COMMENT ON COLUMN claim.clm_cls_dt IS 'Date: claim closed, declined or withdrawn; null while open.';
COMMENT ON COLUMN claim.hndl_team_cd IS 'Department Code. The handling team: the four Cork teams from 3 November 2025 (Fast track, Core claims, Complex and large loss, Litigation), Rotterdam and Dublin; LEGACY for claims closed before the restructuring.';
COMMENT ON COLUMN claim.hndl_emp_id IS 'Employee Identifier. The handler responsible for the claim. [PERSONAL DATA] of the employee.';
COMMENT ON COLUMN claim.injury_ind IS 'Indicator: bodily injury. True when the claim includes injury to a person. [SPECIAL CATEGORY] in combination with the claimant: it reveals data concerning health.';
COMMENT ON COLUMN claim.siu_rfrl_ind IS 'Indicator: referred to the Special Investigations Unit. [PERSONAL DATA]: it may suggest suspected fraud by an identifiable person; restricted to the SIU and claims management views.';
COMMENT ON COLUMN claim.dup_of_clm_id IS 'Claim: the claim this notification duplicates, when two notifications of the same incident were opened as two claims (as during Storm Fennick). The duplicate is withdrawn and its reserves moved to the surviving claim.';
COMMENT ON COLUMN claim.ccy_cd IS 'Currency Code. ISO 4217 currency in which the claim is reserved and paid.';
COMMENT ON COLUMN claim.crt_ts IS 'Timestamp: row created in the mart.';
COMMENT ON COLUMN claim.upd_ts IS 'Timestamp: row last updated in the mart.';

-- ---------------------------------------------------------------------------------------------------------------------
-- claim_reserve_movement: 사고별 개별추산액의 모든 변동, 추가 전용
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE claim_reserve_movement (
    rsrv_mvmt_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clm_id            BIGINT       NOT NULL REFERENCES claim (clm_id),
    mvmt_dt           DATE         NOT NULL,
    rsrv_typ_cd       CHAR(4)      NOT NULL CHECK (rsrv_typ_cd IN ('INDM', 'EXPN')),
    mvmt_amt          NUMERIC(15,2) NOT NULL CHECK (mvmt_amt <> 0),
    rsrv_bal_amt      NUMERIC(15,2) NOT NULL CHECK (rsrv_bal_amt >= 0),
    ccy_cd            CHAR(3)      NOT NULL DEFAULT 'EUR' CHECK (ccy_cd ~ '^[A-Z]{3}$'),
    rsn_cd            VARCHAR(12)  NOT NULL CHECK (rsn_cd IN ('INITIAL', 'REVIEW', 'PAYMENT', 'DUPLICATE', 'CLOSE', 'REOPEN')),
    entd_by_emp_id    VARCHAR(12)  NOT NULL,
    apprd_by_emp_id   VARCHAR(12),
    crt_ts            TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT claim_reserve_movement_approver_ck CHECK (apprd_by_emp_id IS NULL OR apprd_by_emp_id <> entd_by_emp_id)
);

COMMENT ON TABLE claim_reserve_movement IS 'Case Reserve movement. A change to the estimate of the amount still to be paid on a claim, as set by the handler. Incurred But Not Reported reserves are not held here.';
COMMENT ON COLUMN claim_reserve_movement.rsrv_mvmt_id IS 'Identifier. Surrogate key of the movement.';
COMMENT ON COLUMN claim_reserve_movement.clm_id IS 'Claim. The claim whose reserve moves.';
COMMENT ON COLUMN claim_reserve_movement.mvmt_dt IS 'Date: the movement takes effect, for the development period of the triangles.';
COMMENT ON COLUMN claim_reserve_movement.rsrv_typ_cd IS 'Code: reserve type. INDM indemnity, EXPN expenses (adjusters, legal and other external costs of the claim).';
COMMENT ON COLUMN claim_reserve_movement.mvmt_amt IS 'Transaction Amount. The change in the Case Reserve, positive for an increase, negative for a decrease.';
COMMENT ON COLUMN claim_reserve_movement.rsrv_bal_amt IS 'Case Reserve. The reserve of this type on the claim after the movement.';
COMMENT ON COLUMN claim_reserve_movement.ccy_cd IS 'Currency Code. ISO 4217 currency of the amounts.';
COMMENT ON COLUMN claim_reserve_movement.rsn_cd IS 'Code: reason for the movement. DUPLICATE marks the transfer of a duplicate claim''s reserve.';
COMMENT ON COLUMN claim_reserve_movement.entd_by_emp_id IS 'Employee Identifier. Who entered the movement. [PERSONAL DATA] of the employee.';
COMMENT ON COLUMN claim_reserve_movement.apprd_by_emp_id IS 'Approver. Employee Identifier of the second approver where the movement exceeds the handler''s authority; must differ from the person who entered it. [PERSONAL DATA] of the employee.';
COMMENT ON COLUMN claim_reserve_movement.crt_ts IS 'Timestamp: row created in the mart.';

-- ---------------------------------------------------------------------------------------------------------------------
-- claim_payment: 사고별 모든 보험금 지급, 추가 전용. 지급은 SEPA 계좌이체(ISO 20022 pain.001)
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE claim_payment (
    clm_pmt_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clm_id            BIGINT       NOT NULL REFERENCES claim (clm_id),
    pmt_dt            DATE         NOT NULL,
    pmt_amt           NUMERIC(15,2) NOT NULL CHECK (pmt_amt > 0),
    ccy_cd            CHAR(3)      NOT NULL DEFAULT 'EUR' CHECK (ccy_cd = 'EUR'),
    pmt_typ_cd        CHAR(4)      NOT NULL CHECK (pmt_typ_cd IN ('INDM', 'EXPN')),
    pmt_mthd_cd       VARCHAR(12)  NOT NULL DEFAULT 'SEPA_CT' CHECK (pmt_mthd_cd IN ('SEPA_CT')),
    payee_pty_id      BIGINT       NOT NULL REFERENCES party (pty_id),
    cdtr_iban         VARCHAR(34)  NOT NULL CHECK (cdtr_iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
    cdtr_bic          VARCHAR(11)  CHECK (cdtr_bic ~ '^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$'),
    pmt_run_no        VARCHAR(20)  NOT NULL,
    e2e_id            VARCHAR(35)  NOT NULL UNIQUE,
    apprd_by_emp_id   VARCHAR(12)  NOT NULL,
    crt_ts            TIMESTAMPTZ  NOT NULL DEFAULT now()
);

COMMENT ON TABLE claim_payment IS 'Claim Payment. An amount paid on a claim to a claimant, repairer, adjuster or other payee.';
COMMENT ON COLUMN claim_payment.clm_pmt_id IS 'Identifier. Surrogate key of the payment.';
COMMENT ON COLUMN claim_payment.clm_id IS 'Claim. The claim the payment is made on.';
COMMENT ON COLUMN claim_payment.pmt_dt IS 'Payment Date. Requested execution date of the credit transfer.';
COMMENT ON COLUMN claim_payment.pmt_amt IS 'Payment Amount. Amount paid; a recovery from a third party is not a negative payment and is held in the recoveries mart.';
COMMENT ON COLUMN claim_payment.ccy_cd IS 'Currency Code. Always EUR: SEPA credit transfers are in euro.';
COMMENT ON COLUMN claim_payment.pmt_typ_cd IS 'Code: payment type. INDM indemnity, EXPN claim expenses.';
COMMENT ON COLUMN claim_payment.pmt_mthd_cd IS 'Payment Method. SEPA_CT, SEPA credit transfer.';
COMMENT ON COLUMN claim_payment.payee_pty_id IS 'Party Role: payee. The party paid. [PERSONAL DATA] when a natural person.';
COMMENT ON COLUMN claim_payment.cdtr_iban IS 'IBAN. The payee''s account (ISO 13616), as sent in the creditor account of the pain.001 file. Check digits are validated in the pipeline, the pattern here. [PERSONAL DATA] when the payee is a natural person.';
COMMENT ON COLUMN claim_payment.cdtr_bic IS 'BIC. The payee''s bank (ISO 9362); optional for SEPA transfers.';
COMMENT ON COLUMN claim_payment.pmt_run_no IS 'Document Number: the payment run that carried the payment, as KM-PAY-20251215-001.';
COMMENT ON COLUMN claim_payment.e2e_id IS 'Identifier: end-to-end identification in the pain.001 file, returned by the bank in its status reports.';
COMMENT ON COLUMN claim_payment.apprd_by_emp_id IS 'Approver. Employee Identifier of the person who released the payment. [PERSONAL DATA] of the employee.';
COMMENT ON COLUMN claim_payment.crt_ts IS 'Timestamp: row created in the mart.';

-- ---------------------------------------------------------------------------------------------------------------------
-- reinsurance_recovery: 재보험자에게서 회수할 금액. 사고 단위(위험별 XoL, 자동차, 배상책임, 쿼터셰어) 또는
-- 자연재해 사고 단위(재산 Cat XoL)로 잡는다
-- ---------------------------------------------------------------------------------------------------------------------
CREATE TABLE reinsurance_recovery (
    ri_rcvy_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clm_id            BIGINT       REFERENCES claim (clm_id),
    cat_evt_cd        VARCHAR(12),
    trty_cd           VARCHAR(12)  NOT NULL CHECK (trty_cd IN ('CAT_XL', 'RISK_XL', 'MOTOR_XL', 'LIAB_XL', 'MARINE_QS')),
    uwy               SMALLINT     NOT NULL CHECK (uwy BETWEEN 2021 AND 2099),
    lyr_no            SMALLINT     CHECK (lyr_no BETWEEN 1 AND 9),
    rinsr_pty_id      BIGINT       NOT NULL REFERENCES party (pty_id),
    rinsr_shr_rt      NUMERIC(5,4) NOT NULL CHECK (rinsr_shr_rt > 0 AND rinsr_shr_rt <= 1),
    rcvy_amt          NUMERIC(15,2) NOT NULL CHECK (rcvy_amt >= 0),
    ccy_cd            CHAR(3)      NOT NULL DEFAULT 'EUR' CHECK (ccy_cd ~ '^[A-Z]{3}$'),
    rcvy_stat_cd      VARCHAR(12)  NOT NULL CHECK (rcvy_stat_cd IN ('ADVISED', 'BILLED', 'RECEIVED', 'DISPUTED')),
    bill_dt           DATE,
    rcvd_dt           DATE,
    CONSTRAINT reinsurance_recovery_basis_ck CHECK (
        (trty_cd = 'CAT_XL' AND cat_evt_cd IS NOT NULL AND clm_id IS NULL)
     OR (trty_cd <> 'CAT_XL' AND clm_id IS NOT NULL)),
    CONSTRAINT reinsurance_recovery_layer_ck CHECK ((trty_cd = 'MARINE_QS') = (lyr_no IS NULL)),
    CONSTRAINT reinsurance_recovery_received_ck CHECK ((rcvy_stat_cd = 'RECEIVED') = (rcvd_dt IS NOT NULL))
);

COMMENT ON TABLE reinsurance_recovery IS 'Reinsurance Recovery. An amount due to Kestrelmoor from one reinsurer under one treaty layer, for one claim or, under the catastrophe programme, for one event.';
COMMENT ON COLUMN reinsurance_recovery.ri_rcvy_id IS 'Identifier. Surrogate key of the recovery.';
COMMENT ON COLUMN reinsurance_recovery.clm_id IS 'Claim. The claim recovered on, for per-risk, motor, liability and quota share treaties; null for catastrophe recoveries.';
COMMENT ON COLUMN reinsurance_recovery.cat_evt_cd IS 'Catastrophe Event Code. The event recovered on under the catastrophe excess of loss, such as FENNICK-2025.';
COMMENT ON COLUMN reinsurance_recovery.trty_cd IS 'Treaty. The reinsurance treaty: property catastrophe excess of loss, property per-risk excess of loss, motor and liability excess of loss, marine cargo quota share.';
COMMENT ON COLUMN reinsurance_recovery.uwy IS 'Year: the treaty year (underwriting year of the reinsurance contract), usually the calendar year from 1 January.';
COMMENT ON COLUMN reinsurance_recovery.lyr_no IS 'Layer. The layer of an excess of loss treaty; null for the quota share.';
COMMENT ON COLUMN reinsurance_recovery.rinsr_pty_id IS 'Reinsurer. The reinsurer as a party; its Legal Entity Identifier is required.';
COMMENT ON COLUMN reinsurance_recovery.rinsr_shr_rt IS 'Reinsurer Share. The reinsurer''s written share of the layer, as a decimal fraction.';
COMMENT ON COLUMN reinsurance_recovery.rcvy_amt IS 'Reinsurance Recovery. The reinsurer''s share of the recoverable amount.';
COMMENT ON COLUMN reinsurance_recovery.ccy_cd IS 'Currency Code. ISO 4217 currency of the recovery.';
COMMENT ON COLUMN reinsurance_recovery.rcvy_stat_cd IS 'Status: of the recovery.';
COMMENT ON COLUMN reinsurance_recovery.bill_dt IS 'Invoice Date. Date the recovery was billed to the reinsurer.';
COMMENT ON COLUMN reinsurance_recovery.rcvd_dt IS 'Payment Date. Date the reinsurer''s payment was received.';

-- ---------------------------------------------------------------------------------------------------------------------
-- 인덱스: 이 데이터마트에서 가장 많이 쓰는 조인과 보고 차원용
-- ---------------------------------------------------------------------------------------------------------------------
CREATE INDEX policy_cust_ix ON policy (cust_pty_id);
CREATE INDEX policy_coverage_pol_ix ON policy_coverage (pol_id);
CREATE INDEX claim_pol_ix ON claim (pol_id);
CREATE INDEX claim_acdnt_yr_ix ON claim (acdnt_yr, pol_cvg_id);
CREATE INDEX claim_cat_evt_ix ON claim (cat_evt_cd) WHERE cat_evt_cd IS NOT NULL;
CREATE INDEX claim_reserve_movement_clm_ix ON claim_reserve_movement (clm_id, mvmt_dt);
CREATE INDEX claim_payment_clm_ix ON claim_payment (clm_id, pmt_dt);
CREATE INDEX reinsurance_recovery_clm_ix ON reinsurance_recovery (clm_id);
