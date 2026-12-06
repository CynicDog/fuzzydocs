// SPDX-License-Identifier: Apache-2.0
// Kestrelmoor's databases: every server, schema, table and column the company runs, each column with the business term
// it holds (its REMARKS, as COMMENT ON COLUMN gives it) and, where it holds personal data, how it is masked. One source
// for the schema file (SYSCAT.COLUMNS rows), the sensitive file (metchurial's sensitive columns) and the SQL written
// against them (fixtures/insurer/WORLD.md, "Databases").
//
// The estate is a real one's, with its history in it:
// - the legacy policy administration system on Db2 (KMPAS01), terse upper-case names from the 1990s;
// - its replacement, Project Larch (Tessellate, PostgreSQL, LARCH01), long snake_case names, part-migrated in 2025;
// - claims on Db2 (KMCLM01); finance, IFRS 17, Solvency II and reinsurance on SQL Server (KMFIN01); HR and payroll on
//   SQL Server (KMHR01); the lakehouse on Spark (KMDW01: bronze, silver, gold).
// And its strays, as any estate has: a policy number wider on Larch than on Db2; a national identifier called
// national_id on Larch and PPSN on Db2; a free-text claim note that holds health details; an email held in a column
// named contact_ref in the lakehouse; a bank account called BANK_ACCT_NO in HR and PAYEE_IBAN in claims.

/* a column: "NAME TYPE(len[,scale])", its business term, its place in the key (0 none), its masking ([enc_type, rule]) */
const col = (spec, term, key = 0, mask = null) => {
  const m = /^(\S+)\s+([A-Za-z ]+?)(?:\((\d+)(?:,(\d+))?\))?$/.exec(spec);
  if (!m) throw new Error("column spec: " + spec);
  return { name: m[1], type: m[2].trim().toUpperCase(), length: m[3] ? Number(m[3]) : "", scale: m[4] ? Number(m[4]) : "", remarks: term, key, mask };
};
const NAME = ["NAME", ""], DOB = ["DOB", "BACK4"], PPSN = ["PPSN", "BACK6"], EMAIL = ["EMAIL", ""], ADDR = ["ADDRESS", ""], IBANM = ["ACCOUNT", "BACK6"], VRN = ["VRN", "BACK4"], LIC = ["LICENSE", "BACK6"], HEALTH = ["HEALTH", "ALL"], PHONE = ["PHONE", "BACK4"], PAY = ["SALARY", "ALL"], FREE = ["FREETEXT", "ALL"];

/** server → { dialect, about, schemas: { schema: { table: { about, columns } } } } */
export const SERVERS = {
  KMPAS01: {
    dialect: "Db2", about: "Legacy policy administration (Db2 LUW), being replaced by Project Larch; the system of record for motor until migration",
    schemas: {
      PAS: {
        CUSTOMER: { about: "Policyholders, one row a party", columns: [
          col("CUST_NO CHAR(10)", "Customer Identifier", 1), col("CUST_TYP_CD CHAR(1)", "Party Type Code"), col("TTL_CD VARCHAR(6)", "Title"), col("FRST_NM VARCHAR(40)", "Given Name", 0, NAME), col("LAST_NM VARCHAR(60)", "Family Name", 0, NAME), col("CO_NM VARCHAR(120)", "Organization Name"),
          col("BRTH_DT DATE", "Birth Date", 0, DOB), col("PPSN CHAR(9)", "National Identifier", 0, PPSN), col("EMAIL_ADDR VARCHAR(120)", "Email Address", 0, EMAIL), col("MBL_NO VARCHAR(20)", "Telephone Number", 0, PHONE),
          col("ADDR_LN1 VARCHAR(80)", "Postal Address", 0, ADDR), col("ADDR_LN2 VARCHAR(80)", "Postal Address", 0, ADDR), col("CNTY_NM VARCHAR(30)", "County"), col("EIRCODE CHAR(8)", "Postal Code", 0, ADDR), col("CTRY_CD CHAR(2)", "Country Code"),
          col("VULN_IND CHAR(1)", "Vulnerable Customer Indicator"), col("MKTG_CNSNT_IND CHAR(1)", "Marketing Consent Indicator"), col("CRT_TS TIMESTAMP", "Created Timestamp")] },
        BROKER: { about: "Intermediaries under a terms of business agreement", columns: [
          col("BRKR_CD CHAR(6)", "Broker Identifier", 1), col("BRKR_NM VARCHAR(120)", "Broker Name"), col("CBI_REF VARCHAR(12)", "Regulator Reference Number"), col("CTRY_CD CHAR(2)", "Country Code"), col("TOBA_DT DATE", "Agreement Start Date"), col("BRKR_STAT_CD CHAR(1)", "Status")] },
        POLICY_HDR: { about: "A policy's header, one row a policy term", columns: [
          col("POL_NO VARCHAR(16)", "Policy Number", 1), col("TERM_SEQ SMALLINT", "Policy Term Sequence", 2), col("PROD_CD CHAR(4)", "Product Code"), col("LOB_CD CHAR(3)", "Line of Business Code"), col("CUST_NO CHAR(10)", "Customer Identifier"), col("BRKR_CD CHAR(6)", "Broker Identifier"),
          col("CHNL_CD CHAR(2)", "Sales Channel"), col("INCPT_DT DATE", "Inception Date"), col("EXPRY_DT DATE", "Expiry Date"), col("POL_STAT_CD CHAR(2)", "Policy Status Code"), col("CNCL_DT DATE", "Cancellation Date"), col("CNCL_RSN_CD CHAR(3)", "Cancellation Reason Code"),
          col("GWP_AMT DECIMAL(15,2)", "Gross Written Premium"), col("LEVY_AMT DECIMAL(13,2)", "Insurance Levy"), col("ICF_AMT DECIMAL(13,2)", "Insurance Compensation Fund Contribution"), col("CCY_CD CHAR(3)", "Currency Code"), col("BR_CD CHAR(2)", "Branch Code")] },
        COVER: { about: "The covers a policy term carries", columns: [
          col("POL_NO VARCHAR(16)", "Policy Number", 1), col("TERM_SEQ SMALLINT", "Policy Term Sequence", 2), col("CVR_CD CHAR(4)", "Cover Code", 3), col("SI_AMT DECIMAL(15,2)", "Sum Insured"), col("XS_AMT DECIMAL(11,2)", "Excess"), col("LMT_AMT DECIMAL(15,2)", "Limit of Indemnity"), col("PREM_AMT DECIMAL(13,2)", "Gross Written Premium")] },
        MOTOR_RISK: { about: "The vehicle a motor policy insures", columns: [
          col("POL_NO VARCHAR(16)", "Policy Number", 1), col("TERM_SEQ SMALLINT", "Policy Term Sequence", 2), col("VEH_REG_NO VARCHAR(10)", "Vehicle Registration Number", 0, VRN), col("VIN CHAR(17)", "Vehicle Identification Number"), col("MAKE_NM VARCHAR(30)", "Vehicle Make"), col("MODEL_NM VARCHAR(40)", "Vehicle Model"),
          col("YR_OF_MFR SMALLINT", "Year of Manufacture"), col("VEH_GRP_CD CHAR(2)", "Vehicle Group"), col("NCD_YRS SMALLINT", "No Claims Discount Years"), col("CVR_TYP_CD CHAR(3)", "Motor Cover Type"), col("GARAGE_EIRCODE CHAR(8)", "Postal Code", 0, ADDR)] },
        MOTOR_DRIVER: { about: "Drivers named on a motor policy", columns: [
          col("POL_NO VARCHAR(16)", "Policy Number", 1), col("TERM_SEQ SMALLINT", "Policy Term Sequence", 2), col("DRVR_SEQ SMALLINT", "Driver Sequence", 3), col("DRVR_NM VARCHAR(100)", "Person Name", 0, NAME), col("BRTH_DT DATE", "Birth Date", 0, DOB), col("LIC_NO VARCHAR(12)", "Driving Licence Number", 0, LIC), col("LIC_TYP_CD CHAR(2)", "Driving Licence Type"), col("PNLTY_PTS SMALLINT", "Penalty Points")] },
        PROPERTY_RISK: { about: "A building insured by a household or commercial property policy", columns: [
          col("POL_NO VARCHAR(16)", "Policy Number", 1), col("TERM_SEQ SMALLINT", "Policy Term Sequence", 2), col("RISK_SEQ SMALLINT", "Risk Sequence", 3), col("RISK_ADDR VARCHAR(160)", "Postal Address", 0, ADDR), col("EIRCODE CHAR(8)", "Postal Code", 0, ADDR), col("CNTY_NM VARCHAR(30)", "County"),
          col("NACE_CD CHAR(5)", "Industry Code"), col("CNSTR_CD CHAR(2)", "Construction Class"), col("BLDG_SI_AMT DECIMAL(15,2)", "Buildings Sum Insured"), col("CNTS_SI_AMT DECIMAL(15,2)", "Contents Sum Insured"), col("BI_SI_AMT DECIMAL(15,2)", "Business Interruption Sum Insured"), col("FLOOD_ZN_CD CHAR(2)", "Flood Zone"), col("ROOF_SRVY_DT DATE", "Roof Survey Date")] },
        PREMIUM_TXN: { about: "Premium transactions: new business, renewal, adjustment, cancellation", columns: [
          col("TXN_ID BIGINT", "Premium Transaction Identifier", 1), col("POL_NO VARCHAR(16)", "Policy Number"), col("TERM_SEQ SMALLINT", "Policy Term Sequence"), col("TXN_TYP_CD CHAR(2)", "Transaction Type"), col("TXN_DT DATE", "Transaction Date"), col("EFF_DT DATE", "Effective Date"),
          col("GWP_AMT DECIMAL(15,2)", "Gross Written Premium"), col("LEVY_AMT DECIMAL(13,2)", "Insurance Levy"), col("ICF_AMT DECIMAL(13,2)", "Insurance Compensation Fund Contribution"), col("COMM_AMT DECIMAL(13,2)", "Commission Amount"), col("CCY_CD CHAR(3)", "Currency Code")] },
      },
      RTE: {
        RATE_FACTOR: { about: "Rating engine factors, by version", columns: [
          col("RT_VER_NO INTEGER", "Rating Version", 1), col("FCTR_CD VARCHAR(20)", "Rating Factor", 2), col("FCTR_LVL VARCHAR(20)", "Rating Factor Level", 3), col("RLTVTY DECIMAL(9,6)", "Relativity"), col("EFF_DT DATE", "Effective Date")] },
      },
    },
  },
  LARCH01: {
    dialect: "PostgreSQL", about: "Project Larch: the Tessellate policy administration platform (PostgreSQL); household and commercial migrated in 2025, motor in 2026",
    schemas: {
      core: {
        party: { about: "Parties: customers, claimants' representatives, brokers' contacts", columns: [
          col("party_id BIGINT", "Party Identifier", 1), col("party_type VARCHAR(12)", "Party Type Code"), col("given_name VARCHAR(80)", "Given Name", 0, NAME), col("family_name VARCHAR(80)", "Family Name", 0, NAME), col("organisation_name VARCHAR(200)", "Organization Name"),
          col("date_of_birth DATE", "Birth Date", 0, DOB), col("national_id VARCHAR(12)", "National Identifier", 0, PPSN), col("legal_entity_identifier CHAR(20)", "Legal Entity Identifier"), col("legacy_customer_no CHAR(10)", "Customer Identifier"), col("created_at TIMESTAMP", "Created Timestamp")] },
        party_contact: { about: "A party's addresses and contact points", columns: [
          col("party_contact_id BIGINT", "Party Contact Identifier", 1), col("party_id BIGINT", "Party Identifier"), col("contact_type VARCHAR(12)", "Contact Type"), col("email_address VARCHAR(200)", "Email Address", 0, EMAIL), col("mobile_number VARCHAR(20)", "Telephone Number", 0, PHONE),
          col("address_line_1 VARCHAR(120)", "Postal Address", 0, ADDR), col("address_line_2 VARCHAR(120)", "Postal Address", 0, ADDR), col("town VARCHAR(60)", "City"), col("county VARCHAR(40)", "County"), col("postal_code VARCHAR(10)", "Postal Code", 0, ADDR), col("country_code CHAR(2)", "Country Code"), col("valid_from DATE", "Effective Date"), col("valid_to DATE", "Expiration Date")] },
        policy: { about: "Policies, one row a policy", columns: [
          col("policy_id BIGINT", "Policy Identifier", 1), col("policy_number VARCHAR(20)", "Policy Number"), col("product_code VARCHAR(10)", "Product Code"), col("line_of_business VARCHAR(4)", "Line of Business Code"), col("policyholder_party_id BIGINT", "Party Identifier"), col("broker_code VARCHAR(6)", "Broker Identifier"), col("branch_code CHAR(2)", "Branch Code"), col("status VARCHAR(12)", "Policy Status Code")] },
        policy_version: { about: "A policy's terms and mid-term changes, one row a version", columns: [
          col("policy_version_id BIGINT", "Policy Version Identifier", 1), col("policy_id BIGINT", "Policy Identifier"), col("version_no INTEGER", "Policy Version Number"), col("inception_date DATE", "Inception Date"), col("expiry_date DATE", "Expiry Date"), col("effective_date DATE", "Effective Date"),
          col("gross_written_premium NUMERIC(15,2)", "Gross Written Premium"), col("levy_amount NUMERIC(13,2)", "Insurance Levy"), col("currency_code CHAR(3)", "Currency Code"), col("transaction_reason VARCHAR(20)", "Transaction Type")] },
        coverage: { about: "The covers of a policy version", columns: [
          col("coverage_id BIGINT", "Coverage Identifier", 1), col("policy_version_id BIGINT", "Policy Version Identifier"), col("coverage_code VARCHAR(10)", "Cover Code"), col("sum_insured NUMERIC(15,2)", "Sum Insured"), col("excess_amount NUMERIC(11,2)", "Excess"), col("limit_amount NUMERIC(15,2)", "Limit of Indemnity"), col("premium NUMERIC(13,2)", "Gross Written Premium")] },
        insured_property: { about: "Buildings insured", columns: [
          col("insured_property_id BIGINT", "Insured Object Identifier", 1), col("policy_version_id BIGINT", "Policy Version Identifier"), col("address_line_1 VARCHAR(120)", "Postal Address", 0, ADDR), col("postal_code VARCHAR(10)", "Postal Code", 0, ADDR), col("county VARCHAR(40)", "County"), col("nace_code VARCHAR(6)", "Industry Code"),
          col("construction_class VARCHAR(4)", "Construction Class"), col("buildings_sum_insured NUMERIC(15,2)", "Buildings Sum Insured"), col("contents_sum_insured NUMERIC(15,2)", "Contents Sum Insured"), col("flood_zone VARCHAR(4)", "Flood Zone"), col("roof_survey_date DATE", "Roof Survey Date"), col("latitude NUMERIC(9,6)", "Latitude"), col("longitude NUMERIC(9,6)", "Longitude")] },
      },
      billing: {
        direct_debit_mandate: { about: "SEPA direct debit mandates for instalment premiums", columns: [
          col("mandate_reference VARCHAR(35)", "Mandate Reference", 1), col("party_id BIGINT", "Party Identifier"), col("debtor_iban VARCHAR(34)", "Bank Account Number", 0, IBANM), col("debtor_bic VARCHAR(11)", "Bank Identifier Code"), col("signed_date DATE", "Agreement Start Date"), col("status VARCHAR(10)", "Status")] },
      },
      migration: {
        policy_xref: { about: "Legacy policy numbers to Larch policies, and each one's reconciliation", columns: [
          col("legacy_policy_no VARCHAR(16)", "Policy Number", 1), col("legacy_term_seq SMALLINT", "Policy Term Sequence", 2), col("policy_id BIGINT", "Policy Identifier"), col("migrated_at TIMESTAMP", "Migration Timestamp"), col("recon_status VARCHAR(12)", "Reconciliation Status"), col("premium_difference NUMERIC(13,2)", "Amount")] },
      },
    },
  },
  KMCLM01: {
    dialect: "Db2", about: "Claims (Db2 LUW): notification to settlement, reserves, payments, recoveries, investigations, complaints",
    schemas: {
      CLM: {
        CLAIM: { about: "A claim, one row a claim", columns: [
          col("CLM_NO CHAR(18)", "Claim Number", 1), col("POL_NO VARCHAR(16)", "Policy Number"), col("LOB_CD CHAR(3)", "Line of Business Code"), col("OCRD_DT DATE", "Occurrence Date"), col("RPTD_DT DATE", "Notification Date"), col("CLSD_DT DATE", "Closed Date"), col("CLM_STAT_CD CHAR(2)", "Claim Status Code"),
          col("CAUSE_CD CHAR(4)", "Cause of Loss Code"), col("EVENT_CD VARCHAR(20)", "Catastrophe Event Code"), col("CNTY_NM VARCHAR(30)", "County"), col("BR_CD CHAR(2)", "Branch Code"), col("TEAM_CD CHAR(3)", "Claims Team"), col("HNDLR_ID CHAR(8)", "Employee Identifier"), col("SIU_REF_IND CHAR(1)", "Fraud Referral Indicator")] },
        CLAIMANT: { about: "The people and firms claiming under a claim", columns: [
          col("CLM_NO CHAR(18)", "Claim Number", 1), col("CLMT_SEQ SMALLINT", "Claimant Sequence", 2), col("CLMT_ROLE_CD CHAR(2)", "Claimant Role"), col("CLMT_NM VARCHAR(120)", "Person Name", 0, NAME), col("BRTH_DT DATE", "Birth Date", 0, DOB), col("PPSN CHAR(9)", "National Identifier", 0, PPSN),
          col("ADDR_TXT VARCHAR(200)", "Postal Address", 0, ADDR), col("EMAIL_ADDR VARCHAR(120)", "Email Address", 0, EMAIL), col("REPRESENTATIVE_NM VARCHAR(120)", "Legal Representative Name"), col("VULN_IND CHAR(1)", "Vulnerable Customer Indicator")] },
        INJURY: { about: "Injuries claimed: health data (GDPR Article 9)", columns: [
          col("CLM_NO CHAR(18)", "Claim Number", 1), col("CLMT_SEQ SMALLINT", "Claimant Sequence", 2), col("INJ_SEQ SMALLINT", "Injury Sequence", 3), col("INJ_TYP_CD CHAR(4)", "Injury Type", 0, HEALTH), col("INJ_DESC VARCHAR(400)", "Injury Description", 0, HEALTH), col("MED_RPT_RCVD_DT DATE", "Medical Report Date", 0, HEALTH), col("IRB_REF VARCHAR(20)", "Injuries Resolution Board Reference"), col("GUIDELINE_BAND_CD CHAR(3)", "Personal Injuries Guidelines Band", 0, HEALTH)] },
        RESERVE_MVMT: { about: "Every change to a claim's case reserve", columns: [
          col("CLM_NO CHAR(18)", "Claim Number", 1), col("MVMT_SEQ INTEGER", "Reserve Movement Sequence", 2), col("MVMT_DT DATE", "Transaction Date"), col("RSV_TYP_CD CHAR(2)", "Reserve Type"), col("PREV_RSV_AMT DECIMAL(15,2)", "Case Reserve"), col("NEW_RSV_AMT DECIMAL(15,2)", "Case Reserve"), col("RSN_CD CHAR(3)", "Reserve Change Reason"), col("AUTH_BY CHAR(8)", "Employee Identifier")] },
        PAYMENT: { about: "Claim payments, by SEPA credit transfer", columns: [
          col("PAY_ID BIGINT", "Claim Payment Identifier", 1), col("CLM_NO CHAR(18)", "Claim Number"), col("PAY_DT DATE", "Payment Date"), col("PAYEE_NM VARCHAR(140)", "Payee Name", 0, NAME), col("PAYEE_IBAN VARCHAR(34)", "Bank Account Number", 0, IBANM), col("PAYEE_BIC VARCHAR(11)", "Bank Identifier Code"),
          col("PAY_AMT DECIMAL(15,2)", "Claim Payment Amount"), col("CCY_CD CHAR(3)", "Currency Code"), col("PAY_TYP_CD CHAR(2)", "Payment Type"), col("E2E_ID VARCHAR(35)", "End-to-End Identifier"), col("PAY_RUN_ID VARCHAR(35)", "Payment Run Identifier")] },
        RECOVERY: { about: "Subrogation and salvage recoveries", columns: [
          col("RCVY_ID BIGINT", "Recovery Identifier", 1), col("CLM_NO CHAR(18)", "Claim Number"), col("RCVY_TYP_CD CHAR(2)", "Recovery Type"), col("RCVY_FROM_NM VARCHAR(140)", "Organization Name"), col("EXPCTD_AMT DECIMAL(15,2)", "Amount"), col("RCVD_AMT DECIMAL(15,2)", "Amount"), col("RCVD_DT DATE", "Payment Date")] },
        CLAIM_NOTE: { about: "Handlers' free-text notes on a claim", columns: [
          col("CLM_NO CHAR(18)", "Claim Number", 1), col("NOTE_SEQ INTEGER", "Note Sequence", 2), col("NOTE_TS TIMESTAMP", "Created Timestamp"), col("AUTHOR_ID CHAR(8)", "Employee Identifier"), col("NOTE_TXT VARCHAR(4000)", "Claim Note", 0, FREE)] },
        ADJUSTER_APPT: { about: "Loss adjusters and surveyors appointed", columns: [
          col("APPT_ID BIGINT", "Appointment Identifier", 1), col("CLM_NO CHAR(18)", "Claim Number"), col("FIRM_NM VARCHAR(120)", "Supplier Name"), col("APPT_DT DATE", "Appointment Date"), col("RPT_DT DATE", "Report Date"), col("FEE_AMT DECIMAL(11,2)", "Fee Amount")] },
        SIU_CASE: { about: "Special Investigations Unit cases", columns: [
          col("SIU_CASE_ID CHAR(12)", "Investigation Case Identifier", 1), col("OPENED_DT DATE", "Effective Date"), col("CLOSED_DT DATE", "Expiration Date"), col("CASE_NM VARCHAR(60)", "Case Name"), col("OUTCOME_CD CHAR(3)", "Investigation Outcome"), col("GARDA_REF_DT DATE", "Law Enforcement Referral Date")] },
        SIU_LINK: { about: "Claims and the entities they share (address, vehicle, garage, solicitor, device)", columns: [
          col("SIU_CASE_ID CHAR(12)", "Investigation Case Identifier", 1), col("CLM_NO CHAR(18)", "Claim Number", 2), col("ENTITY_TYP_CD CHAR(3)", "Linked Entity Type", 3), col("ENTITY_KEY VARCHAR(120)", "Linked Entity Key", 4, FREE)] },
        COMPLAINT: { about: "Complaints under the Consumer Protection Code", columns: [
          col("CMPLT_REF CHAR(15)", "Complaint Reference", 1), col("RCVD_DT DATE", "Received Date"), col("CATEGORY VARCHAR(60)", "Complaint Category"), col("LOB_CD CHAR(3)", "Line of Business Code"), col("CHNL_CD VARCHAR(10)", "Contact Channel"), col("ACK_DT DATE", "Acknowledgement Date"), col("FINAL_RSP_DT DATE", "Final Response Date"), col("OUTCOME_CD VARCHAR(20)", "Complaint Outcome"), col("CLM_NO CHAR(18)", "Claim Number"), col("CUST_NO CHAR(10)", "Customer Identifier")] },
      },
    },
  },
  KMFIN01: {
    dialect: "T-SQL", about: "Finance (SQL Server): general ledger, IFRS 17, Solvency II reporting, reinsurance, investments",
    schemas: {
      gl: {
        account: { about: "Chart of accounts", columns: [col("account_code CHAR(4)", "Account Number", 1), col("account_name NVARCHAR(120)", "Account Name"), col("account_class NVARCHAR(20)", "Account Class"), col("ifrs_line NVARCHAR(80)", "Financial Statement Line")] },
        journal_header: { about: "Journals", columns: [col("journal_id BIGINT", "Journal Identifier", 1), col("posting_date DATE", "Posting Date"), col("fiscal_period CHAR(7)", "Fiscal Period"), col("source_system NVARCHAR(10)", "Source System"), col("description NVARCHAR(200)", "Description")] },
        journal_line: { about: "Journal lines", columns: [col("journal_id BIGINT", "Journal Identifier", 1), col("line_no INT", "Line Number", 2), col("account_code CHAR(4)", "Account Number"), col("portfolio_code CHAR(3)", "Line of Business Code"), col("debit_amount DECIMAL(18,2)", "Debit Amount"), col("credit_amount DECIMAL(18,2)", "Credit Amount"), col("currency_code CHAR(3)", "Currency Code")] },
      },
      ifrs17: {
        contract_group: { about: "IFRS 17 groups of insurance contracts (portfolio, annual cohort, profitability)", columns: [col("group_id CHAR(12)", "Group of Contracts Identifier", 1), col("portfolio_code CHAR(3)", "Line of Business Code"), col("cohort_year SMALLINT", "Annual Cohort"), col("measurement_model CHAR(3)", "Measurement Model"), col("onerous_flag BIT", "Onerous Contract Indicator")] },
        lic_balance: { about: "Liability for incurred claims by group and quarter", columns: [col("group_id CHAR(12)", "Group of Contracts Identifier", 1), col("valuation_date DATE", "Valuation Date", 2), col("accident_year SMALLINT", "Accident Year", 3), col("pv_future_cash_flows DECIMAL(18,2)", "Present Value of Future Cash Flows"), col("risk_adjustment DECIMAL(18,2)", "Risk Adjustment"), col("discount_rate DECIMAL(7,5)", "Discount Rate")] },
        lrc_balance: { about: "Liability for remaining coverage by group and quarter", columns: [col("group_id CHAR(12)", "Group of Contracts Identifier", 1), col("valuation_date DATE", "Valuation Date", 2), col("lrc_excl_loss_component DECIMAL(18,2)", "Liability for Remaining Coverage"), col("loss_component DECIMAL(18,2)", "Loss Component"), col("deferred_acquisition DECIMAL(18,2)", "Insurance Acquisition Cash Flows")] },
      },
      sii: {
        qrt_s0501: { about: "Feed of S.05.01.02, by line of business and row code", columns: [col("reporting_date DATE", "Valuation Date", 1), col("row_code CHAR(5)", "Template Row Code", 2), col("column_code CHAR(5)", "Template Column Code", 3), col("amount_eur_k DECIMAL(18,0)", "Amount")] },
        qrt_s0201: { about: "Feed of S.02.01.02", columns: [col("reporting_date DATE", "Valuation Date", 1), col("row_code CHAR(5)", "Template Row Code", 2), col("solvency_ii_value_eur_k DECIMAL(18,0)", "Amount")] },
      },
      ri: {
        reinsurer: { about: "Reinsurers on the panel", columns: [col("reinsurer_id INT", "Reinsurer Identifier", 1), col("reinsurer_name NVARCHAR(120)", "Organization Name"), col("lei CHAR(20)", "Legal Entity Identifier"), col("credit_quality_step TINYINT", "Credit Quality Step"), col("country_code CHAR(2)", "Country Code")] },
        treaty: { about: "Treaties and layers", columns: [col("treaty_id CHAR(12)", "Treaty Identifier", 1), col("layer_no TINYINT", "Layer Number", 2), col("treaty_type NVARCHAR(30)", "Treaty Type"), col("inception_date DATE", "Inception Date"), col("attachment_eur DECIMAL(18,2)", "Attachment Point"), col("limit_eur DECIMAL(18,2)", "Limit of Indemnity"), col("rate_on_line DECIMAL(7,5)", "Rate on Line"), col("deposit_premium_eur DECIMAL(18,2)", "Reinsurance Premium")] },
        treaty_share: { about: "Each reinsurer's share of a treaty", columns: [col("treaty_id CHAR(12)", "Treaty Identifier", 1), col("reinsurer_id INT", "Reinsurer Identifier", 2), col("share DECIMAL(5,4)", "Reinsurer Share")] },
        recovery: { about: "Recoveries claimed and collected under treaties", columns: [col("recovery_id BIGINT", "Recovery Identifier", 1), col("treaty_id CHAR(12)", "Treaty Identifier"), col("layer_no TINYINT", "Layer Number"), col("event_code NVARCHAR(20)", "Catastrophe Event Code"), col("claim_number CHAR(18)", "Claim Number"), col("advised_date DATE", "Notification Date"), col("recovery_eur DECIMAL(18,2)", "Reinsurance Recovery"), col("reinstatement_premium_eur DECIMAL(18,2)", "Reinstatement Premium"), col("collected_eur DECIMAL(18,2)", "Amount")] },
      },
      inv: {
        holding: { about: "Investment holdings at month end", columns: [col("valuation_date DATE", "Valuation Date", 1), col("isin CHAR(12)", "Security Identifier", 2), col("issuer_lei CHAR(20)", "Legal Entity Identifier"), col("asset_class NVARCHAR(20)", "Asset Class"), col("market_value_eur DECIMAL(18,2)", "Market Value"), col("modified_duration DECIMAL(7,3)", "Duration"), col("credit_quality_step TINYINT", "Credit Quality Step")] },
      },
    },
  },
  KMHR01: {
    dialect: "T-SQL", about: "HR and payroll (SQL Server)",
    schemas: {
      hr: {
        EMPLOYEE: { about: "Employees", columns: [
          col("EMP_NO CHAR(8)", "Employee Identifier", 1), col("FIRST_NAME NVARCHAR(40)", "Given Name", 0, NAME), col("SURNAME NVARCHAR(60)", "Family Name", 0, NAME), col("DOB DATE", "Birth Date", 0, DOB), col("PPS_NUMBER CHAR(9)", "National Identifier", 0, PPSN), col("GENDER_CD CHAR(1)", "Gender Code", 0, ["GENDER", "ALL"]),
          col("HOME_ADDRESS NVARCHAR(200)", "Postal Address", 0, ADDR), col("PERSONAL_EMAIL NVARCHAR(120)", "Email Address", 0, EMAIL), col("BANK_ACCT_NO NVARCHAR(34)", "Bank Account Number", 0, IBANM), col("HIRE_DATE DATE", "Hire Date"), col("LEAVE_DATE DATE", "Termination Date"), col("LOCATION_CD CHAR(3)", "Location Code"), col("ORG_UNIT_CD CHAR(6)", "Department Code")] },
        POSITION: { about: "Positions held", columns: [col("EMP_NO CHAR(8)", "Employee Identifier", 1), col("VALID_FROM DATE", "Effective Date", 2), col("JOB_TITLE NVARCHAR(80)", "Job Title"), col("GRADE_CD CHAR(3)", "Pay Grade"), col("FTE DECIMAL(4,3)", "Full-Time Equivalent"), col("ANNUAL_SALARY DECIMAL(12,2)", "Base Salary", 0, PAY), col("MANAGER_EMP_NO CHAR(8)", "Employee Identifier"), col("IDENTIFIED_STAFF_FLAG BIT", "Identified Staff Indicator")] },
        ABSENCE: { about: "Absences, sick leave with its reason (health data)", columns: [col("EMP_NO CHAR(8)", "Employee Identifier", 1), col("START_DATE DATE", "Start Date", 2), col("END_DATE DATE", "End Date"), col("ABSENCE_TYPE NVARCHAR(20)", "Absence Type"), col("SICK_REASON NVARCHAR(200)", "Absence Reason", 0, HEALTH)] },
        PAYROLL_LINE: { about: "Payroll by employee and period", columns: [col("PAY_PERIOD CHAR(7)", "Fiscal Period", 1), col("EMP_NO CHAR(8)", "Employee Identifier", 2), col("PAY_ELEMENT NVARCHAR(20)", "Pay Element", 3), col("AMOUNT DECIMAL(12,2)", "Amount", 0, PAY)] },
        ORG_UNIT: { about: "Organisation units", columns: [col("ORG_UNIT_CD CHAR(6)", "Department Code", 1), col("ORG_UNIT_NAME NVARCHAR(80)", "Department Name"), col("FUNCTION_NAME NVARCHAR(60)", "Business Function"), col("PARENT_CD CHAR(6)", "Department Code"), col("HEAD_EMP_NO CHAR(8)", "Employee Identifier")] },
      },
    },
  },
  KMDW01: {
    dialect: "Spark", about: "The lakehouse (Spark SQL): bronze copies of the sources, silver conformed, gold for actuarial, finance and regulatory use",
    schemas: {
      silver: {
        policy: { about: "Policies conformed from Db2 and Larch", columns: [col("policy_number STRING", "Policy Number", 1), col("term_seq INT", "Policy Term Sequence", 2), col("source_system STRING", "Source System"), col("line_of_business STRING", "Line of Business Code"), col("customer_id STRING", "Customer Identifier"), col("broker_code STRING", "Broker Identifier"), col("inception_date DATE", "Inception Date"), col("expiry_date DATE", "Expiry Date"), col("gross_written_premium DECIMAL(15,2)", "Gross Written Premium"), col("county STRING", "County"), col("contact_ref STRING", "Email Address", 0, EMAIL)] },
        claim: { about: "Claims conformed", columns: [col("claim_number STRING", "Claim Number", 1), col("policy_number STRING", "Policy Number"), col("line_of_business STRING", "Line of Business Code"), col("occurrence_date DATE", "Occurrence Date"), col("notification_date DATE", "Notification Date"), col("closed_date DATE", "Closed Date"), col("status STRING", "Claim Status Code"), col("cause STRING", "Cause of Loss Code"), col("event_code STRING", "Catastrophe Event Code"), col("county STRING", "County"), col("branch STRING", "Branch Code")] },
        claim_financial: { about: "A claim's paid and case reserve at each month end", columns: [col("claim_number STRING", "Claim Number", 1), col("as_of_date DATE", "Valuation Date", 2), col("paid_to_date DECIMAL(15,2)", "Paid to Date"), col("case_reserve DECIMAL(15,2)", "Case Reserve"), col("incurred DECIMAL(15,2)", "Incurred Claims"), col("ri_recoverable DECIMAL(15,2)", "Reinsurance Recovery")] },
      },
      gold: {
        claim_triangle: { about: "Cumulative paid and incurred by portfolio, accident year and development year", columns: [col("portfolio STRING", "Line of Business Code", 1), col("basis STRING", "Triangle Basis", 2), col("accident_year INT", "Accident Year", 3), col("development_year INT", "Development Year", 4), col("cumulative_amount DECIMAL(18,2)", "Amount"), col("excludes_event STRING", "Catastrophe Event Code")] },
        large_claims: { about: "Claims with gross incurred of EUR 250,000 or more", columns: [col("claim_number STRING", "Claim Number", 1), col("portfolio STRING", "Line of Business Code"), col("occurrence_date DATE", "Occurrence Date"), col("incurred DECIMAL(15,2)", "Incurred Claims"), col("ri_recoverable DECIMAL(15,2)", "Reinsurance Recovery"), col("status STRING", "Claim Status Code")] },
        storm_event_claims: { about: "Claims of a catastrophe event, by county and date", columns: [col("event_code STRING", "Catastrophe Event Code", 1), col("county STRING", "County", 2), col("as_of_date DATE", "Valuation Date", 3), col("claims_reported INT", "Claim Count"), col("gross_incurred DECIMAL(18,2)", "Incurred Claims")] },
        complaints_sla: { about: "Complaints against the Code's timelines", columns: [col("complaint_reference STRING", "Complaint Reference", 1), col("received_date DATE", "Received Date"), col("category STRING", "Complaint Category"), col("days_to_resolve INT", "Days to Resolve"), col("breached_40_days BOOLEAN", "Timeline Breach Indicator")] },
        ifrs17_lic_input: { about: "Undiscounted outstanding claims by group, the actuarial input to IFRS 17", columns: [col("group_id STRING", "Group of Contracts Identifier", 1), col("valuation_date DATE", "Valuation Date", 2), col("accident_year INT", "Accident Year", 3), col("case_reserve DECIMAL(18,2)", "Case Reserve"), col("ibnr DECIMAL(18,2)", "Incurred But Not Reported Reserve"), col("ri_share DECIMAL(18,2)", "Reinsurance Recovery")] },
      },
    },
  },
};

/** The schema as SYSCAT.COLUMNS rows, the form metchurial and the page read. */
export function syscatRows() {
  const rows = [["SERVER", "TABSCHEMA", "TABNAME", "COLNAME", "TYPENAME", "LENGTH", "SCALE", "REMARKS", "KEYSEQ"]];
  for (const [server, s] of Object.entries(SERVERS)) for (const [schema, tables] of Object.entries(s.schemas)) for (const [table, t] of Object.entries(tables)) for (const c of t.columns) rows.push([server, schema, table, c.name, c.type, c.length, c.scale, c.remarks, c.key || ""]);
  return rows;
}
/** The schema as JSON, one object a table, with its columns' types, remarks and keys. */
export function schemaJson() {
  const out = [];
  for (const [server, s] of Object.entries(SERVERS)) for (const [schema, tables] of Object.entries(s.schemas)) for (const [table, t] of Object.entries(tables)) out.push({ server, schema, table, description: t.about, columns: t.columns.map((c) => ({ name: c.name, type: c.type, ...(c.length !== "" ? { length: c.length } : {}), ...(c.scale !== "" ? { scale: c.scale } : {}), remarks: c.remarks, ...(c.key ? { keyseq: c.key } : {}) })) });
  return out;
}
/** The sensitive columns: server, schema, table, column, enc_type, rule. */
export function sensitiveRows() {
  const out = [];
  for (const [server, s] of Object.entries(SERVERS)) for (const [schema, tables] of Object.entries(s.schemas)) for (const [table, t] of Object.entries(tables)) for (const c of t.columns) if (c.mask) out.push({ server, catalog: "", schema, table, column: c.name, enc_type: c.mask[0], rule: c.mask[1] });
  return out;
}
/** The servers, for documents and SQL writers: dialect and purpose. */
export const serverList = () => Object.entries(SERVERS).map(([name, s]) => ({ server: name, dialect: s.dialect, about: s.about, tables: Object.values(s.schemas).reduce((n, t) => n + Object.keys(t).length, 0) }));

/* the claims and policy mart (KMMART01, PostgreSQL): its definition is the Data Governance Lead's DDL, a document of
   the corpus (09 IT and data/Claims data model - DDL), read here so that the schema and the DDL cannot disagree: each
   CREATE TABLE's columns and types, the primary key, each COMMENT ON COLUMN's first sentence as the business term, and
   the comment's [PERSONAL DATA] and [SPECIAL CATEGORY] marks as the column's masking */
const MART_MASK = [[/iban/i, IBANM], [/birth|dob/i, DOB], [/email/i, EMAIL], [/addr|pstl|city|lat$|lon$/i, ADDR], [/gvn_nm|fam_nm|org_nm|_nm$/i, NAME], [/reg_no/i, VRN], [/injury|health/i, HEALTH], [/txt$|desc/i, FREE], [/.*/, ["IDENTIFIER", "BACK4"]]];
export function loadMart(ddl) {
  const tables = {};
  const body = ddl.replace(/--[^\n]*/g, "");
  for (const m of body.matchAll(/CREATE TABLE\s+(?:claims_mart\.)?(\w+)\s*\(([\s\S]*?)\n\);/g)) {
    const [, table, inner] = m, columns = [], pk = [];
    for (const raw of inner.split("\n")) {
      const line = raw.trim().replace(/,$/, "");
      const tpk = /^(?:CONSTRAINT\s+\w+\s+)?PRIMARY KEY\s*\(([^)]+)\)/i.exec(line);
      if (tpk) { pk.push(...tpk[1].split(",").map((s) => s.trim())); continue; }
      const c = /^([a-z_][a-z0-9_]*)\s+([A-Za-z]+(?:\s+PRECISION)?)(?:\((\d+)(?:,\s*(\d+))?\))?/.exec(line);
      if (!c || /^(CONSTRAINT|PRIMARY|FOREIGN|UNIQUE|CHECK)$/i.test(c[1])) continue;
      if (/PRIMARY KEY/i.test(line)) pk.push(c[1]);
      columns.push({ name: c[1], type: c[2].toUpperCase(), length: c[3] ? Number(c[3]) : "", scale: c[4] ? Number(c[4]) : "", remarks: "", key: 0, mask: null });
    }
    for (const c of columns) c.key = pk.indexOf(c.name) + 1;
    const about = (new RegExp(`COMMENT ON TABLE\\s+(?:claims_mart\\.)?${table}\\s+IS\\s+'((?:[^']|'')*)'`).exec(body) || [])[1] || "";
    tables[table] = { about: about.replace(/''/g, "'"), columns };
  }
  for (const m of body.matchAll(/COMMENT ON COLUMN\s+(?:claims_mart\.)?(\w+)\.(\w+)\s+IS\s+'((?:[^']|'')*)'/g)) {
    const c = tables[m[1]]?.columns.find((x) => x.name === m[2]);
    if (!c) continue;
    const text = m[3].replace(/''/g, "'");
    c.remarks = text.split(/\.\s/)[0].replace(/\.$/, "").trim();
    if (/\[(PERSONAL DATA|SPECIAL CATEGORY)/.test(text)) c.mask = /SPECIAL CATEGORY/.test(text) ? HEALTH : MART_MASK.find(([re]) => re.test(c.name))[1];
  }
  SERVERS.KMMART01 = { dialect: "PostgreSQL", about: "The claims and policy data mart (PostgreSQL), loaded nightly from the lakehouse's silver layer, for claims MI and the actuarial team", schemas: { claims_mart: tables } };
  return tables;
}

/* a server's DDL as its DBA exports it (db2look, pg_dump --schema-only, SSMS "Script as CREATE", SHOW CREATE TABLE), in
   its own dialect, the business terms as its comments: what the corpus keeps in 09 IT and data/Database DDL */
const typeOf = (c) => `${c.type}${c.length !== "" ? `(${c.length}${c.scale !== "" ? `,${c.scale}` : ""})` : ""}`;
const sq = (s) => `'${String(s).replace(/'/g, "''")}'`;
export function serverDdl(server, who = "Database Administration", when = "2025-12-31") {
  const s = SERVERS[server], out = [];
  const head = (tool) => [`-- ${server}: ${s.about}`, `-- Exported ${when} by ${who} with ${tool}. Business terms as comments, from the data dictionary.`, ""];
  if (s.dialect === "Db2" || s.dialect === "PostgreSQL") {
    out.push(...head(s.dialect === "Db2" ? "db2look -d " + server + " -e" : "pg_dump --schema-only"));
    if (s.dialect === "Db2") out.push(`CONNECT TO ${server};`, "");
    for (const [schema, tables] of Object.entries(s.schemas)) {
      out.push(s.dialect === "Db2" ? `CREATE SCHEMA ${schema};` : `CREATE SCHEMA IF NOT EXISTS ${schema};`, "");
      for (const [table, t] of Object.entries(tables)) {
        const pk = t.columns.filter((c) => c.key).sort((a, b) => a.key - b.key).map((c) => c.name);
        out.push(`CREATE TABLE ${schema}.${table} (`, t.columns.map((c) => `    ${c.name} ${typeOf(c)}${c.key ? " NOT NULL" : ""}`).join(",\n") + (pk.length ? `,\n    PRIMARY KEY (${pk.join(", ")})` : ""), ");");
        out.push(`COMMENT ON TABLE ${schema}.${table} IS ${sq(t.about)};`);
        for (const c of t.columns) out.push(`COMMENT ON COLUMN ${schema}.${table}.${c.name} IS ${sq(c.remarks)};`);
        out.push("");
      }
    }
    if (s.dialect === "Db2") out.push("COMMIT WORK;", "CONNECT RESET;", "TERMINATE;");
  } else if (s.dialect === "T-SQL") {
    /* as SSMS scripts it: bracketed names, a batch separator after each object */
    out.push(...head("SQL Server Management Studio, Script Table as CREATE"));
    for (const [schema, tables] of Object.entries(s.schemas)) {
      out.push(`CREATE SCHEMA [${schema}];`, "GO", "");
      for (const [table, t] of Object.entries(tables)) {
        const pk = t.columns.filter((c) => c.key).sort((a, b) => a.key - b.key).map((c) => `[${c.name}]`);
        out.push(`CREATE TABLE [${schema}].[${table}] (`, t.columns.map((c) => `    [${c.name}] ${typeOf(c)}${c.key ? " NOT NULL" : " NULL"}`).join(",\n") + (pk.length ? `,\n    CONSTRAINT [PK_${schema}_${table}] PRIMARY KEY (${pk.join(", ")})` : ""), ");", "GO");
        for (const c of t.columns) out.push(`EXEC sys.sp_addextendedproperty @name = N'MS_Description', @value = N${sq(c.remarks)}, @level0type = N'SCHEMA', @level0name = N'${schema}', @level1type = N'TABLE', @level1name = N'${table}', @level2type = N'COLUMN', @level2name = N'${c.name}';`);
        out.push("GO", "");
      }
    }
  } else {
    out.push(...head("SHOW CREATE TABLE on each table"));
    for (const [schema, tables] of Object.entries(s.schemas)) {
      out.push(`CREATE SCHEMA IF NOT EXISTS ${schema};`, "");
      for (const [table, t] of Object.entries(tables)) out.push(`CREATE TABLE IF NOT EXISTS ${schema}.${table} (`, t.columns.map((c) => `    ${c.name} ${typeOf(c)} COMMENT ${sq(c.remarks)}`).join(",\n"), `) USING DELTA`, `COMMENT ${sq(t.about)};`, "");
    }
  }
  return out.join("\n");
}
export const DIALECT_OF = { Db2: "db2", PostgreSQL: "postgres", "T-SQL": "tsql", Spark: "spark" };
