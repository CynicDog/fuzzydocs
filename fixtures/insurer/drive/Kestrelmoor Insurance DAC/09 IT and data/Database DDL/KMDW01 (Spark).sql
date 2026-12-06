-- KMDW01: The lakehouse (Spark SQL): bronze copies of the sources, silver conformed, gold for actuarial, finance and regulatory use
-- Exported 2025-12-31 by Database Administration with SHOW CREATE TABLE on each table. Business terms as comments, from the data dictionary.

CREATE SCHEMA IF NOT EXISTS silver;

CREATE TABLE IF NOT EXISTS silver.policy (
    policy_number STRING COMMENT 'Policy Number',
    term_seq INT COMMENT 'Policy Term Sequence',
    source_system STRING COMMENT 'Source System',
    line_of_business STRING COMMENT 'Line of Business Code',
    customer_id STRING COMMENT 'Customer Identifier',
    broker_code STRING COMMENT 'Broker Identifier',
    inception_date DATE COMMENT 'Inception Date',
    expiry_date DATE COMMENT 'Expiry Date',
    gross_written_premium DECIMAL(15,2) COMMENT 'Gross Written Premium',
    county STRING COMMENT 'County',
    contact_ref STRING COMMENT 'Email Address'
) USING DELTA
COMMENT 'Policies conformed from Db2 and Larch';

CREATE TABLE IF NOT EXISTS silver.claim (
    claim_number STRING COMMENT 'Claim Number',
    policy_number STRING COMMENT 'Policy Number',
    line_of_business STRING COMMENT 'Line of Business Code',
    occurrence_date DATE COMMENT 'Occurrence Date',
    notification_date DATE COMMENT 'Notification Date',
    closed_date DATE COMMENT 'Closed Date',
    status STRING COMMENT 'Claim Status Code',
    cause STRING COMMENT 'Cause of Loss Code',
    event_code STRING COMMENT 'Catastrophe Event Code',
    county STRING COMMENT 'County',
    branch STRING COMMENT 'Branch Code',
    claims_team STRING COMMENT 'Claims Team',
    handler_id STRING COMMENT 'Employee Identifier',
    term_seq INT COMMENT 'Policy Term Sequence'
) USING DELTA
COMMENT 'Claims conformed';

CREATE TABLE IF NOT EXISTS silver.customer (
    customer_id STRING COMMENT 'Customer Identifier',
    source_system STRING COMMENT 'Source System',
    party_type STRING COMMENT 'Party Type Code',
    county STRING COMMENT 'County',
    country_code STRING COMMENT 'Country Code',
    birth_year INT COMMENT 'Birth Year',
    customer_since DATE COMMENT 'Customer Since Date',
    vulnerable_flag BOOLEAN COMMENT 'Vulnerable Customer Indicator',
    marketing_consent BOOLEAN COMMENT 'Marketing Consent Indicator'
) USING DELTA
COMMENT 'Customers conformed from the legacy system and Larch, one row a customer';

CREATE TABLE IF NOT EXISTS silver.broker (
    broker_code STRING COMMENT 'Broker Identifier',
    broker_name STRING COMMENT 'Broker Name',
    country_code STRING COMMENT 'Country Code',
    regulator_ref STRING COMMENT 'Regulator Reference Number',
    agreement_start DATE COMMENT 'Agreement Start Date',
    status STRING COMMENT 'Status'
) USING DELTA
COMMENT 'Brokers conformed';

CREATE TABLE IF NOT EXISTS silver.policy_coverage (
    policy_number STRING COMMENT 'Policy Number',
    term_seq INT COMMENT 'Policy Term Sequence',
    cover_code STRING COMMENT 'Cover Code',
    sum_insured DECIMAL(15,2) COMMENT 'Sum Insured',
    excess DECIMAL(11,2) COMMENT 'Excess',
    limit_of_indemnity DECIMAL(15,2) COMMENT 'Limit of Indemnity',
    premium DECIMAL(13,2) COMMENT 'Gross Written Premium'
) USING DELTA
COMMENT 'The covers of each policy term';

CREATE TABLE IF NOT EXISTS silver.property_risk (
    policy_number STRING COMMENT 'Policy Number',
    term_seq INT COMMENT 'Policy Term Sequence',
    risk_seq INT COMMENT 'Risk Sequence',
    county STRING COMMENT 'County',
    eircode_routing_key STRING COMMENT 'Postal Code',
    nace_code STRING COMMENT 'Industry Code',
    construction_class STRING COMMENT 'Construction Class',
    buildings_sum_insured DECIMAL(15,2) COMMENT 'Buildings Sum Insured',
    contents_sum_insured DECIMAL(15,2) COMMENT 'Contents Sum Insured',
    flood_zone STRING COMMENT 'Flood Zone',
    roof_survey_date DATE COMMENT 'Roof Survey Date',
    accumulation_zone STRING COMMENT 'Accumulation Zone'
) USING DELTA
COMMENT 'Insured buildings, with their location to the routing key and their construction';

CREATE TABLE IF NOT EXISTS silver.vehicle (
    policy_number STRING COMMENT 'Policy Number',
    term_seq INT COMMENT 'Policy Term Sequence',
    vehicle_group STRING COMMENT 'Vehicle Group',
    year_of_manufacture INT COMMENT 'Year of Manufacture',
    make STRING COMMENT 'Vehicle Make',
    cover_type STRING COMMENT 'Motor Cover Type',
    ncd_years INT COMMENT 'No Claims Discount Years',
    youngest_driver_age INT COMMENT 'Driver Age'
) USING DELTA
COMMENT 'Insured vehicles, rating attributes only';

CREATE TABLE IF NOT EXISTS silver.premium_transaction (
    transaction_id STRING COMMENT 'Premium Transaction Identifier',
    policy_number STRING COMMENT 'Policy Number',
    term_seq INT COMMENT 'Policy Term Sequence',
    transaction_type STRING COMMENT 'Transaction Type',
    transaction_date DATE COMMENT 'Transaction Date',
    effective_date DATE COMMENT 'Effective Date',
    gross_written_premium DECIMAL(15,2) COMMENT 'Gross Written Premium',
    levy DECIMAL(13,2) COMMENT 'Insurance Levy',
    commission DECIMAL(13,2) COMMENT 'Commission Amount',
    broker_code STRING COMMENT 'Broker Identifier'
) USING DELTA
COMMENT 'Premium transactions conformed';

CREATE TABLE IF NOT EXISTS silver.claim_payment (
    payment_id STRING COMMENT 'Claim Payment Identifier',
    claim_number STRING COMMENT 'Claim Number',
    payment_date DATE COMMENT 'Payment Date',
    amount DECIMAL(15,2) COMMENT 'Claim Payment Amount',
    payment_type STRING COMMENT 'Payment Type',
    payment_run_id STRING COMMENT 'Payment Run Identifier'
) USING DELTA
COMMENT 'Claim payments conformed, without payee details';

CREATE TABLE IF NOT EXISTS silver.claim_reserve_movement (
    claim_number STRING COMMENT 'Claim Number',
    movement_seq INT COMMENT 'Reserve Movement Sequence',
    movement_date DATE COMMENT 'Transaction Date',
    reserve_type STRING COMMENT 'Reserve Type',
    previous_reserve DECIMAL(15,2) COMMENT 'Case Reserve',
    new_reserve DECIMAL(15,2) COMMENT 'Case Reserve',
    reason_code STRING COMMENT 'Reserve Change Reason',
    authorised_by STRING COMMENT 'Employee Identifier'
) USING DELTA
COMMENT 'Case reserve movements conformed';

CREATE TABLE IF NOT EXISTS silver.complaint (
    complaint_reference STRING COMMENT 'Complaint Reference',
    received_date DATE COMMENT 'Received Date',
    category STRING COMMENT 'Complaint Category',
    line_of_business STRING COMMENT 'Line of Business Code',
    channel STRING COMMENT 'Contact Channel',
    acknowledged_date DATE COMMENT 'Acknowledgement Date',
    final_response_date DATE COMMENT 'Final Response Date',
    outcome STRING COMMENT 'Complaint Outcome',
    claim_number STRING COMMENT 'Claim Number',
    customer_id STRING COMMENT 'Customer Identifier'
) USING DELTA
COMMENT 'Complaints conformed';

CREATE TABLE IF NOT EXISTS silver.ri_recovery (
    recovery_id STRING COMMENT 'Recovery Identifier',
    treaty_id STRING COMMENT 'Treaty Identifier',
    layer_no INT COMMENT 'Layer Number',
    claim_number STRING COMMENT 'Claim Number',
    event_code STRING COMMENT 'Catastrophe Event Code',
    advised_date DATE COMMENT 'Notification Date',
    recovery_eur DECIMAL(18,2) COMMENT 'Reinsurance Recovery',
    collected_eur DECIMAL(18,2) COMMENT 'Amount'
) USING DELTA
COMMENT 'Reinsurance recoveries conformed';

CREATE TABLE IF NOT EXISTS silver.employee (
    employee_id STRING COMMENT 'Employee Identifier',
    business_function STRING COMMENT 'Business Function',
    location_code STRING COMMENT 'Location Code',
    department_code STRING COMMENT 'Department Code',
    hire_date DATE COMMENT 'Hire Date',
    termination_date DATE COMMENT 'Termination Date',
    grade STRING COMMENT 'Pay Grade'
) USING DELTA
COMMENT 'Employees pseudonymised for analysis: function, location and team, no names';

CREATE TABLE IF NOT EXISTS silver.claim_financial (
    claim_number STRING COMMENT 'Claim Number',
    as_of_date DATE COMMENT 'Valuation Date',
    paid_to_date DECIMAL(15,2) COMMENT 'Paid to Date',
    case_reserve DECIMAL(15,2) COMMENT 'Case Reserve',
    incurred DECIMAL(15,2) COMMENT 'Incurred Claims',
    ri_recoverable DECIMAL(15,2) COMMENT 'Reinsurance Recovery'
) USING DELTA
COMMENT 'A claim''s paid and case reserve at each month end';

CREATE SCHEMA IF NOT EXISTS gold;

CREATE TABLE IF NOT EXISTS gold.claim_triangle (
    portfolio STRING COMMENT 'Line of Business Code',
    basis STRING COMMENT 'Triangle Basis',
    accident_year INT COMMENT 'Accident Year',
    development_year INT COMMENT 'Development Year',
    cumulative_amount DECIMAL(18,2) COMMENT 'Amount',
    excludes_event STRING COMMENT 'Catastrophe Event Code'
) USING DELTA
COMMENT 'Cumulative paid and incurred by portfolio, accident year and development year';

CREATE TABLE IF NOT EXISTS gold.large_claims (
    claim_number STRING COMMENT 'Claim Number',
    portfolio STRING COMMENT 'Line of Business Code',
    occurrence_date DATE COMMENT 'Occurrence Date',
    incurred DECIMAL(15,2) COMMENT 'Incurred Claims',
    ri_recoverable DECIMAL(15,2) COMMENT 'Reinsurance Recovery',
    status STRING COMMENT 'Claim Status Code'
) USING DELTA
COMMENT 'Claims with gross incurred of EUR 250,000 or more';

CREATE TABLE IF NOT EXISTS gold.storm_event_claims (
    event_code STRING COMMENT 'Catastrophe Event Code',
    county STRING COMMENT 'County',
    as_of_date DATE COMMENT 'Valuation Date',
    claims_reported INT COMMENT 'Claim Count',
    gross_incurred DECIMAL(18,2) COMMENT 'Incurred Claims'
) USING DELTA
COMMENT 'Claims of a catastrophe event, by county and date';

CREATE TABLE IF NOT EXISTS gold.complaints_sla (
    complaint_reference STRING COMMENT 'Complaint Reference',
    received_date DATE COMMENT 'Received Date',
    category STRING COMMENT 'Complaint Category',
    days_to_resolve INT COMMENT 'Days to Resolve',
    breached_40_days BOOLEAN COMMENT 'Timeline Breach Indicator'
) USING DELTA
COMMENT 'Complaints against the Code''s timelines';

CREATE TABLE IF NOT EXISTS gold.earned_exposure (
    policy_number STRING COMMENT 'Policy Number',
    term_seq INT COMMENT 'Policy Term Sequence',
    month DATE COMMENT 'Fiscal Period',
    line_of_business STRING COMMENT 'Line of Business Code',
    county STRING COMMENT 'County',
    earned_premium DECIMAL(15,2) COMMENT 'Earned Premium',
    earned_exposure_years DECIMAL(9,6) COMMENT 'Earned Exposure'
) USING DELTA
COMMENT 'Earned premium and exposure by policy term and month';

CREATE TABLE IF NOT EXISTS gold.broker_performance (
    broker_code STRING COMMENT 'Broker Identifier',
    year INT COMMENT 'Fiscal Year',
    line_of_business STRING COMMENT 'Line of Business Code',
    gross_written_premium DECIMAL(18,2) COMMENT 'Gross Written Premium',
    earned_premium DECIMAL(18,2) COMMENT 'Earned Premium',
    incurred DECIMAL(18,2) COMMENT 'Incurred Claims',
    commission DECIMAL(18,2) COMMENT 'Commission Amount',
    policies INT COMMENT 'Policy Count'
) USING DELTA
COMMENT 'Each broker''s year by portfolio: written, earned, incurred, commission';

CREATE TABLE IF NOT EXISTS gold.customer_360 (
    customer_id STRING COMMENT 'Customer Identifier',
    as_of_date DATE COMMENT 'Valuation Date',
    live_policies INT COMMENT 'Policy Count',
    gross_written_premium DECIMAL(15,2) COMMENT 'Gross Written Premium',
    claims_5y INT COMMENT 'Claim Count',
    complaints_2y INT COMMENT 'Complaint Count',
    tenure_years INT COMMENT 'Customer Tenure'
) USING DELTA
COMMENT 'One row a customer: live policies, premium, claims, complaints, tenure';

CREATE TABLE IF NOT EXISTS gold.ifrs17_lic_input (
    group_id STRING COMMENT 'Group of Contracts Identifier',
    valuation_date DATE COMMENT 'Valuation Date',
    accident_year INT COMMENT 'Accident Year',
    case_reserve DECIMAL(18,2) COMMENT 'Case Reserve',
    ibnr DECIMAL(18,2) COMMENT 'Incurred But Not Reported Reserve',
    ri_share DECIMAL(18,2) COMMENT 'Reinsurance Recovery'
) USING DELTA
COMMENT 'Undiscounted outstanding claims by group, the actuarial input to IFRS 17';

