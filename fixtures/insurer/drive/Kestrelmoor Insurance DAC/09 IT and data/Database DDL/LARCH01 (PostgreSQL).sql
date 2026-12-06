-- LARCH01: Project Larch: the Tessellate policy administration platform (PostgreSQL); household and commercial migrated in 2025, motor in 2026
-- Exported 2025-12-31 by Database Administration with pg_dump --schema-only. Business terms as comments, from the data dictionary.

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
COMMENT ON TABLE core.party IS 'Parties: customers, claimants'' representatives, brokers'' contacts';
COMMENT ON COLUMN core.party.party_id IS 'Party Identifier';
COMMENT ON COLUMN core.party.party_type IS 'Party Type Code';
COMMENT ON COLUMN core.party.given_name IS 'Given Name';
COMMENT ON COLUMN core.party.family_name IS 'Family Name';
COMMENT ON COLUMN core.party.organisation_name IS 'Organization Name';
COMMENT ON COLUMN core.party.date_of_birth IS 'Birth Date';
COMMENT ON COLUMN core.party.national_id IS 'National Identifier';
COMMENT ON COLUMN core.party.legal_entity_identifier IS 'Legal Entity Identifier';
COMMENT ON COLUMN core.party.legacy_customer_no IS 'Customer Identifier';
COMMENT ON COLUMN core.party.created_at IS 'Created Timestamp';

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
COMMENT ON TABLE core.party_contact IS 'A party''s addresses and contact points';
COMMENT ON COLUMN core.party_contact.party_contact_id IS 'Party Contact Identifier';
COMMENT ON COLUMN core.party_contact.party_id IS 'Party Identifier';
COMMENT ON COLUMN core.party_contact.contact_type IS 'Contact Type';
COMMENT ON COLUMN core.party_contact.email_address IS 'Email Address';
COMMENT ON COLUMN core.party_contact.mobile_number IS 'Telephone Number';
COMMENT ON COLUMN core.party_contact.address_line_1 IS 'Postal Address';
COMMENT ON COLUMN core.party_contact.address_line_2 IS 'Postal Address';
COMMENT ON COLUMN core.party_contact.town IS 'City';
COMMENT ON COLUMN core.party_contact.county IS 'County';
COMMENT ON COLUMN core.party_contact.postal_code IS 'Postal Code';
COMMENT ON COLUMN core.party_contact.country_code IS 'Country Code';
COMMENT ON COLUMN core.party_contact.valid_from IS 'Effective Date';
COMMENT ON COLUMN core.party_contact.valid_to IS 'Expiration Date';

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
COMMENT ON TABLE core.policy IS 'Policies, one row a policy';
COMMENT ON COLUMN core.policy.policy_id IS 'Policy Identifier';
COMMENT ON COLUMN core.policy.policy_number IS 'Policy Number';
COMMENT ON COLUMN core.policy.product_code IS 'Product Code';
COMMENT ON COLUMN core.policy.line_of_business IS 'Line of Business Code';
COMMENT ON COLUMN core.policy.policyholder_party_id IS 'Party Identifier';
COMMENT ON COLUMN core.policy.broker_code IS 'Broker Identifier';
COMMENT ON COLUMN core.policy.branch_code IS 'Branch Code';
COMMENT ON COLUMN core.policy.status IS 'Policy Status Code';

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
COMMENT ON TABLE core.policy_version IS 'A policy''s terms and mid-term changes, one row a version';
COMMENT ON COLUMN core.policy_version.policy_version_id IS 'Policy Version Identifier';
COMMENT ON COLUMN core.policy_version.policy_id IS 'Policy Identifier';
COMMENT ON COLUMN core.policy_version.version_no IS 'Policy Version Number';
COMMENT ON COLUMN core.policy_version.inception_date IS 'Inception Date';
COMMENT ON COLUMN core.policy_version.expiry_date IS 'Expiry Date';
COMMENT ON COLUMN core.policy_version.effective_date IS 'Effective Date';
COMMENT ON COLUMN core.policy_version.gross_written_premium IS 'Gross Written Premium';
COMMENT ON COLUMN core.policy_version.levy_amount IS 'Insurance Levy';
COMMENT ON COLUMN core.policy_version.currency_code IS 'Currency Code';
COMMENT ON COLUMN core.policy_version.transaction_reason IS 'Transaction Type';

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
COMMENT ON TABLE core.coverage IS 'The covers of a policy version';
COMMENT ON COLUMN core.coverage.coverage_id IS 'Coverage Identifier';
COMMENT ON COLUMN core.coverage.policy_version_id IS 'Policy Version Identifier';
COMMENT ON COLUMN core.coverage.coverage_code IS 'Cover Code';
COMMENT ON COLUMN core.coverage.sum_insured IS 'Sum Insured';
COMMENT ON COLUMN core.coverage.excess_amount IS 'Excess';
COMMENT ON COLUMN core.coverage.limit_amount IS 'Limit of Indemnity';
COMMENT ON COLUMN core.coverage.premium IS 'Gross Written Premium';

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
COMMENT ON TABLE core.insured_property IS 'Buildings insured';
COMMENT ON COLUMN core.insured_property.insured_property_id IS 'Insured Object Identifier';
COMMENT ON COLUMN core.insured_property.policy_version_id IS 'Policy Version Identifier';
COMMENT ON COLUMN core.insured_property.address_line_1 IS 'Postal Address';
COMMENT ON COLUMN core.insured_property.postal_code IS 'Postal Code';
COMMENT ON COLUMN core.insured_property.county IS 'County';
COMMENT ON COLUMN core.insured_property.nace_code IS 'Industry Code';
COMMENT ON COLUMN core.insured_property.construction_class IS 'Construction Class';
COMMENT ON COLUMN core.insured_property.buildings_sum_insured IS 'Buildings Sum Insured';
COMMENT ON COLUMN core.insured_property.contents_sum_insured IS 'Contents Sum Insured';
COMMENT ON COLUMN core.insured_property.flood_zone IS 'Flood Zone';
COMMENT ON COLUMN core.insured_property.roof_survey_date IS 'Roof Survey Date';
COMMENT ON COLUMN core.insured_property.latitude IS 'Latitude';
COMMENT ON COLUMN core.insured_property.longitude IS 'Longitude';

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
COMMENT ON TABLE billing.direct_debit_mandate IS 'SEPA direct debit mandates for instalment premiums';
COMMENT ON COLUMN billing.direct_debit_mandate.mandate_reference IS 'Mandate Reference';
COMMENT ON COLUMN billing.direct_debit_mandate.party_id IS 'Party Identifier';
COMMENT ON COLUMN billing.direct_debit_mandate.debtor_iban IS 'Bank Account Number';
COMMENT ON COLUMN billing.direct_debit_mandate.debtor_bic IS 'Bank Identifier Code';
COMMENT ON COLUMN billing.direct_debit_mandate.signed_date IS 'Agreement Start Date';
COMMENT ON COLUMN billing.direct_debit_mandate.status IS 'Status';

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
COMMENT ON TABLE migration.policy_xref IS 'Legacy policy numbers to Larch policies, and each one''s reconciliation';
COMMENT ON COLUMN migration.policy_xref.legacy_policy_no IS 'Policy Number';
COMMENT ON COLUMN migration.policy_xref.legacy_term_seq IS 'Policy Term Sequence';
COMMENT ON COLUMN migration.policy_xref.policy_id IS 'Policy Identifier';
COMMENT ON COLUMN migration.policy_xref.migrated_at IS 'Migration Timestamp';
COMMENT ON COLUMN migration.policy_xref.recon_status IS 'Reconciliation Status';
COMMENT ON COLUMN migration.policy_xref.premium_difference IS 'Amount';

