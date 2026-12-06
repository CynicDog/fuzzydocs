// SPDX-License-Identifier: Apache-2.0
// The built-in insurance dictionary: an English non-life insurance business dictionary, for an insurer's corpus beside
// the enterprise dictionary (enterprise.js), which it extends rather than repeats.
// - Subject areas (the first level) follow the work of a non-life insurer: policy and cover, underwriting and pricing,
//   claims, reserving, reinsurance, IFRS 17 accounting, Solvency II capital, distribution and conduct, catastrophe
//   exposure. Subjects (the second) group the terms within each.
// - Terms are the concepts an insurer's documents and databases carry: every insurance or company-specific business
//   term that the registry of the fictional Kestrelmoor Insurance DAC (fixtures/insurer/world/registry/schema.json)
//   names in a column's remarks, named as the remark, and the core concepts its documents use without a column.
// - A concept the enterprise dictionary already has (Contract, Revenue, Customer Retention Rate...) is not repeated:
//   a note here refers to it, and no name, Korean name or synonym is shared with it.
// - Definitions are written for this page, under its licence, by ISO/IEC 11179-4 and ISO 704:2000, as the enterprise
//   dictionary's are: one sentence, the broader concept first, then what sets this one apart; examples, typical members
//   and conventions go in the note.
// - No data type: a column's type and whether it is personal data are the IT meta's (스키마), not the dictionary's.
// - Formulas, for metrics, use this dictionary's terms and the enterprise dictionary's; the convention used is said in
//   the definition or the note where sources differ.
// - References name the standards and laws a term agrees with (IFRS 17 paragraphs, Directive 2009/138/EC, Delegated
//   Regulation (EU) 2015/35...): names only, no text taken from them.
// insuranceReadme() writes the sources as the dictionary's README, which its README tab shows.

import { newDictionary, putRecord } from "../../domain/glossary/index.js";

/** The dictionary's shape: the enterprise dictionary's, two levels with the term under the second; its fields in English. */
export const INSURANCE_SHAPE = {
  levels: [{ key: "area", name: "Subject area", type: "object", fields: [] }, { key: "subject", name: "Subject", type: "object", fields: [] }],
  top: [],
  termAt: 1,
  termLabel: "Term",
  fields: [
    { key: "about", name: "Definition", type: "string", role: "about" },
    { key: "note", name: "Note", type: "string", role: "" },
    { key: "synonyms", name: "Synonyms", type: "array", role: "synonyms" },
    { key: "formula", name: "Formula", type: "string", role: "formula" },
    { key: "korean", name: "Korean name", type: "string", role: "korean" },
    { key: "reference", name: "Reference", type: "string", role: "" },
  ],
};

/*
 * Subject area › subject › terms. A term is [name, Korean name, synonyms ("; " between), definition, formula,
 * reference, note]. The note holds what ISO 704:2000 (6.5) keeps out of a definition: examples, typical members, the
 * convention other sources use, and the enterprise term a concept builds on.
 */
export const INSURANCE_TERMS = [
  ["Policy and cover", [
    ["Policy", [
      ["Policy Count", "계약 건수", "number of policies; pol_cnt; policies in force count", "A count of the policies, in force at a date or written in a period, that meet stated criteria.", "", "", "Counted by policy term unless stated otherwise; a renewal is a new term."],
      ["Insurance Contract", "보험계약", "contract of insurance; insurance policy; policy", "A contract by which an insurer takes on significant insurance risk from a policyholder, in return for a premium, and promises compensation should an uncertain future event cause the policyholder loss.", "", "IFRS 17 Appendix A; Consumer Insurance Contracts Act 2019", "Contract, in the enterprise dictionary, is the broader concept."],
      ["Policyholder", "보험계약자", "policy holder; assured; policyholder_party_id; policyholder party", "The party who holds an insurance contract with an insurer and owes its premium.", "", "IFRS 17 Appendix A; Consumer Insurance Contracts Act 2019", "Usually a customer, in the enterprise dictionary's sense."],
      ["Policy Number", "보험계약번호", "pol_no; policy no; policy ref; policy reference; polno; 증권번호", "An identifier that distinguishes one insurance contract from all others the insurer has issued, kept across its renewals.", "", "ACORD", "Often made of a prefix, the line of business, the year of first inception and a sequence."],
      ["Policy Term Sequence", "보험기간 회차", "term_seq; term number; policy term number; renewal sequence", "A number that orders the successive periods of insurance of one policy from its first inception.", "", "", "1 is the first period of insurance; each renewal adds one."],
      ["Policy Version Number", "계약 변경 차수", "version_no; policy version; endorsement sequence", "A number that orders the successive states of one period of insurance, each made by an endorsement or other change.", "", "ACORD"],
      ["Policy Status Code", "계약 상태 코드", "pol_stat_cd; policy status; policy state", "A code for whether a policy is in force, lapsed or cancelled.", "", "", "Live, lapsed and cancelled are common policy statuses."],
      ["Line of Business Code", "보험종목 코드", "lob_cd; lob code; class of business; portfolio_code; portfolio code; business line code", "A code for the class of insurance to which a policy, claim or balance belongs.", "", "Delegated Regulation (EU) 2015/35 Annex I", "Private motor, household, commercial property, liability and marine cargo are common classes; an insurer maps its own codes to the Solvency II lines of business. In the enterprise dictionary, 'line of business' and 'lob' are synonyms of Business Unit."],
      ["Branch Code", "지점 코드", "br_cd; branch_code; branch", "A code for the establishment of the insurer through which a policy is written or a claim handled.", "", "Directive 2009/138/EC Article 145", "The head office and each branch in another Member State have one."],
    ]],
    ["Policy lifecycle", [
      ["Inception Date", "보험개시일", "incpt_dt; inception; inception_date; cover start date; policy start date", "The date from which a policy or a reinsurance treaty gives cover.", "", "ACORD", "For a policy renewed each year, the inception date of each period of insurance; the year of first inception often appears in the policy number."],
      ["Expiry Date", "보험만기일", "expry_dt; expiry; expiry_date; cover end date; policy end date", "The last date on which a policy or a reinsurance treaty gives cover.", "", "ACORD"],
      ["Renewal", "갱신", "policy renewal; renewed policy; rn", "The making of a further period of insurance for a policy on the expiry of the one before, at terms the insurer offers and the policyholder accepts.", "", "Central Bank of Ireland Consumer Protection Code"],
      ["Endorsement", "배서", "mid-term adjustment; mta; policy amendment; policy alteration", "A change to the terms of a policy made during its period of insurance and recorded in writing.", "", "ACORD", "A change of vehicle, address or sum insured is a common endorsement; it may carry an additional or return premium."],
      ["Cancellation", "해지", "policy cancellation; cancelled policy; early termination", "The ending of a policy before its expiry date by the policyholder or the insurer.", "", "Consumer Insurance Contracts Act 2019", "The premium for the unexpired period is usually returned in proportion."],
      ["Cancellation Date", "해지일", "cncl_dt; cancel date; date cancelled", "The date from which a policy ended before its expiry date stops giving cover.", "", ""],
      ["Cancellation Reason Code", "해지 사유 코드", "cncl_rsn_cd; cancellation reason; cancel reason", "A code for why a policy was ended before its expiry date.", "", "", "Sale of the vehicle, non-payment and the policyholder's request are common reasons."],
      ["Cooling-off Period", "청약철회 기간", "cooling off period; withdrawal period; right of withdrawal", "A period after a consumer insurance contract is made during which the consumer may withdraw from it without penalty.", "", "Consumer Insurance Contracts Act 2019; Central Bank of Ireland Consumer Protection Code", "Its length is set by law and depends on the kind of contract and how it was sold."],
    ]],
    ["Cover", [
      ["Cover", "담보", "coverage; policy section; cvr", "A part of an insurance contract that insures a stated set of risks under its own limit, excess and premium.", "", "ACORD", "Buildings, contents, third-party liability and business interruption are common covers."],
      ["Cover Code", "담보 코드", "cvr_cd; coverage_code; coverage code", "A code that identifies a kind of cover within the insurer's product range.", "", ""],
      ["Motor Cover Type", "자동차보험 담보 유형", "cvr_typ_cd; level of cover; motor cover level", "A code for the extent of the protection a motor policy gives.", "", "", "Comprehensive; third party, fire and theft; and third party only are the usual types."],
      ["Insured Object Identifier", "보험목적물 식별자", "insured_property_id; insured object id; insured property id", "An identifier that distinguishes one insured object from all others in the insurer's records.", "", ""],
      ["Institute Cargo Clauses", "협회적하약관", "icc; cargo clauses; institute clauses", "A set of standard clauses, in three forms of widening scope, that define what a marine cargo policy insures.", "", "Institute Cargo Clauses 2009; Incoterms 2020", "Clauses A insure all risks subject to exclusions; B and C insure named perils. Whether the seller or the buyer insures the goods follows the Incoterms rule of the sale."],
    ]],
    ["Sum insured and limits", [
      ["Sum Insured", "보험가입금액", "si; si_amt; insured value; amount insured; insured amount", "The amount for which a property or interest is insured, which sets the most the insurer pays for its loss.", "", "", "The condition of average may reduce a payment when it is less than the value at risk."],
      ["Buildings Sum Insured", "건물 보험가입금액", "bldg_si_amt; buildings si; rebuild sum insured", "The sum insured on the structure of a building and its permanent fixtures.", "", "", "Normally the full cost of rebuilding, which may differ from the market value."],
      ["Contents Sum Insured", "동산 보험가입금액", "cnts_si_amt; contents si", "The sum insured on the movable property kept in a building.", "", ""],
      ["Business Interruption Sum Insured", "기업휴지 보험가입금액", "bi_si_amt; bi sum insured; loss of profits sum insured; gross profit sum insured", "The sum insured on the gross profit or income lost when damage to insured property interrupts a business.", "", ""],
      ["Limit of Indemnity", "보상한도액", "limit; lmt_amt; limit_amount; limit_eur; indemnity limit; liability limit", "The most an insurer or reinsurer pays under a cover or a layer for one claim, one event or one period.", "", "", "Irish motor third-party injury cover has no limit."],
      ["Excess", "자기부담금", "deductible; xs_amt; excess_amount; voluntary excess; compulsory excess", "The part of each loss that the insured bears before the insurer pays.", "", "", "Called a deductible in American usage and in reinsurance."],
    ]],
  ]],
  ["Underwriting and pricing", [
    ["Underwriting and rating", [
      ["Underwriting", "언더라이팅", "risk selection; uw; risk acceptance", "The assessment of a risk proposed for insurance and the decision whether, and on what terms, to accept it.", "", "", "Personal lines are often underwritten by rules in a rating engine; commercial lines by underwriters."],
      ["New Business", "신계약", "nb; new policies; new business policies", "Policies written for policyholders the insurer did not insure in the period of insurance before.", "", "", "A premium transaction is new business, renewal, mid-term adjustment or cancellation."],
      ["Rating Factor", "요율 요소", "fctr_cd; rating variable; risk factor", "A characteristic of a risk by which the rating of a policy varies its premium.", "", "", "Driver age, vehicle group, no claims discount years and flood zone are common rating factors."],
      ["Rating Factor Level", "요율 요소 수준", "fctr_lvl; factor level; rating band", "One value or band of a rating factor, with its own relativity.", "", ""],
      ["Relativity", "요율 상대도", "rltvty; rating relativity; rate relativity", "A multiplier applied to a base rate for one level of a rating factor.", "", "", "1.00 is the base level."],
      ["Rating Version", "요율 버전", "rt_ver_no; rate version; tariff version", "An identifier of the set of base rates and relativities used for policies quoted from a given date.", "", ""],
    ]],
    ["Motor risk", [
      ["Driver Age", "운전자 연령", "age of driver; youngest driver age; drv_age", "The age in completed years of a person named to drive an insured vehicle, as a rating factor.", "", "", "The youngest named driver's age is the usual rating basis; young drivers are those under 25."],
      ["Vehicle Registration Number", "차량등록번호", "veh_reg_no; registration number; reg no; number plate; licence plate; vrn", "The identifier a licensing authority gives a road vehicle and shows on its number plates.", "", ""],
      ["Vehicle Identification Number", "차대번호", "vin; chassis number; vin_no", "A 17-character code a manufacturer gives one road vehicle.", "", "ISO 3779"],
      ["Vehicle Make", "차량 제조사", "make; make_nm; vehicle manufacturer", "The manufacturer of a road vehicle as its registration records it.", "", ""],
      ["Vehicle Model", "차량 모델", "model; model_nm; vehicle model name", "The name a manufacturer gives a design of road vehicle.", "", ""],
      ["Year of Manufacture", "제작연도", "yr_of_mfr; manufacture year; model year", "The year in which a vehicle was built.", "", ""],
      ["Vehicle Group", "차량 등급", "veh_grp_cd; insurance group; car group", "A rating band that places together vehicles of similar repair cost, performance and security.", "", ""],
      ["Driving Licence Number", "운전면허번호", "lic_no; licence number; driver licence number; driver's license number", "The identifier a licensing authority gives a person's driving licence.", "", ""],
      ["Driving Licence Type", "운전면허 종류", "lic_typ_cd; licence type; driver licence type", "A code for the kind of driving licence a driver holds.", "", "", "Full, learner permit and foreign licence are common types."],
      ["Penalty Points", "벌점", "pnlty_pts; licence points; driving penalty points", "The number of points recorded against a driver's licence for road traffic offences.", "", ""],
      ["No Claims Discount Years", "무사고 연수", "ncd_yrs; ncd years; no claims bonus years; claim-free years", "The number of consecutive years a motor policyholder has been insured without a claim against them.", "", ""],
    ]],
    ["Property risk", [
      ["Construction Class", "건물 구조 등급", "cnstr_cd; construction type; construction_class", "A code for the materials of which a building's walls and roof are made.", "", "", "Standard construction is brick or stone walls under a slate or tile roof."],
      ["Roof Survey Date", "지붕 점검일", "roof_srvy_dt; roof inspection date", "The date on which a building's roof was last surveyed for the insurer.", "", "", "Asked for on commercial property after windstorm losses."],
      ["Flood Zone", "홍수 위험 구역", "flood_zn_cd; flood risk zone; flood band", "A code for the flood hazard of the area in which a property lies.", "", ""],
    ]],
    ["Premium", [
      ["Premium", "보험료", "insurance premium; prem; prem_amt; premium amount", "The amount a policyholder pays an insurer for an insurance contract.", "", "IFRS 17 Appendix A"],
      ["Gross Written Premium", "원수보험료", "gwp; gwp_amt; written premium; gross premiums written; gross premium written", "The premiums of policies written in a period, before deducting reinsurance and without levies or taxes.", "", "Implementing Regulation (EU) 2023/895 S.05.01.02", "Solvency II's written premium leaves out premium taxes and levies, as here."],
      ["Net Written Premium", "보유보험료", "nwp; net premiums written; net premium written", "Gross written premium less the reinsurance premium ceded on it.", "[Gross Written Premium] - [Reinsurance Premium]", "Implementing Regulation (EU) 2023/895 S.05.01.02"],
      ["Earned Premium", "경과보험료", "gross earned premium; premium earned; earned premiums; gep", "The part of written premium that relates to the cover provided in a period.", "[Gross Written Premium] - [Change in Unearned Premium]", "Implementing Regulation (EU) 2023/895 S.05.01.02", "Gross of reinsurance unless called net. Under the premium allocation approach it is close to insurance revenue."],
      ["Unearned Premium", "미경과보험료", "upr; unearned premium reserve; unexpired premium; provision for unearned premiums", "The part of written premium that relates to cover still to be provided after a stated date.", "", "", "Usually spread evenly over the period of insurance."],
      ["Change in Unearned Premium", "미경과보험료 증감", "movement in unearned premium; change in upr; upr movement", "Unearned premium at the end of a period less unearned premium at its start.", "", ""],
      ["Insurance Levy", "보험료 부담금", "levy; levy_amt; levy_amount; stamp duty levy; non-life levy", "A stamp duty charged on the gross premiums of certain non-life insurance on Irish risks and paid through the insurer.", "", "Stamp Duties Consolidation Act 1999, section 125", "3% of the premium; reinsurance and marine, aviation and transit insurance are among the contracts it does not apply to. Kept apart from premium in the books. The Netherlands charges a premium tax, assurantiebelasting, at 21% instead; Tax Amount, in the enterprise dictionary, is the broader concept."],
      ["Insurance Compensation Fund Contribution", "보험보상기금 출연금", "icf; icf_amt; icf contribution; icf levy; insurance compensation fund levy", "A contribution charged on the premiums of non-life insurance on Irish risks that funds payments to policyholders of insolvent insurers.", "", "Insurance Act 1964, section 6", "2% of gross premiums up to 31 December 2025 and 1% in 2026. Collected with the insurance levy and kept apart from premium in the books."],
    ]],
    ["Underwriting performance", [
      ["Underwriting Expenses", "사업비", "underwriting expense; acquisition and administrative expenses; management expenses; expenses incurred", "The acquisition and administrative costs an insurer incurs in a period in writing and keeping insurance business.", "", "Implementing Regulation (EU) 2023/895 S.05.01.02", "Commission is the largest acquisition cost of broker business. Expense, in the enterprise dictionary, is the broader concept."],
      ["Loss Ratio", "손해율", "claims ratio; lr; loss_ratio", "Ultimate loss as a percentage of earned premium for the same accident year or period.", "[Ultimate Loss] ÷ [Earned Premium] × 100", "", "Measured here on accident years; a calendar-year loss ratio uses the claims paid in the period plus the change in claims reserves. Some sources add loss adjustment expense to the claims."],
      ["Expense Ratio", "사업비율", "expense_ratio; cost ratio; underwriting expense ratio", "Underwriting expenses as a percentage of earned premium.", "[Underwriting Expenses] ÷ [Earned Premium] × 100", "", "Some sources divide by written premium instead."],
      ["Combined Ratio", "합산비율", "cor; combined operating ratio; combined_ratio", "The sum of the loss ratio and the expense ratio.", "[Loss Ratio] + [Expense Ratio]", "", "Below 100 means an underwriting profit."],
      ["Underwriting Result", "보험영업손익", "underwriting profit; technical result; uw result", "Earned premium less ultimate loss and underwriting expenses for a period.", "[Earned Premium] - [Ultimate Loss] - [Underwriting Expenses]", ""],
    ]],
  ]],
  ["Claims", [
    ["Claim", [
      ["Claim", "보험금 청구", "insurance claim; clm; claim file", "A demand made to an insurer for payment under an insurance contract on account of an event said to be insured.", "", "ACORD"],
      ["Claim Number", "사고접수번호", "clm_no; claim no; claim ref; claim reference; claim id", "An identifier the insurer gives a claim when it is notified, distinguishing it from all others.", "", "ACORD", "Often made of a prefix, the line of business, the year and a sequence."],
      ["Claim Status Code", "사고 상태 코드", "clm_stat_cd; claim status; claim state", "A code for whether a claim is open, closed or reopened.", "", "", "Open, closed and reopened are the usual claim statuses."],
      ["Occurrence Date", "사고일", "ocrd_dt; occurrence_date; date of loss; loss date; accident date; dol", "The date on which the event giving rise to a claim happened.", "", "ACORD", "It places a claim in its accident year."],
      ["Notification Date", "사고접수일", "rptd_dt; reported date; date reported; advised date; notification_date; fnol date", "The date on which a claim, or a loss under reinsurance, was first reported to the insurer or the reinsurer.", "", "", "The first notification of loss opens the claim."],
      ["Closed Date", "종결일", "clsd_dt; closed_date; close date; date closed; claim closed date", "The date on which a claim was closed, with nothing further expected to be paid or recovered on it.", "", ""],
      ["Cause of Loss Code", "사고 원인 코드", "cause_cd; cause of loss; loss cause; peril code", "A code for the peril or event that caused a loss.", "", "ACORD", "Storm, fire, escape of water, theft and collision are common causes."],
      ["Claimant", "청구인", "clmt; claimant party; claiming party", "A party who makes a claim, as policyholder, insured or third party.", "", ""],
      ["Claimant Role", "청구인 역할", "clmt_role_cd; claimant type; claimant role code", "A code for the capacity in which a claimant claims.", "", "", "Policyholder, third-party driver, passenger and injured employee are common roles."],
    ]],
    ["Claim handling", [
      ["Claims Team", "보상팀", "team_cd; claims handling team; claims unit", "A code for the team that handles a claim, chosen by the claim's complexity or kind.", "", "", "Fast track, core, complex and large loss, litigation and a storm desk are common teams."],
      ["Claim Note", "사고 메모", "note_txt; file note; claim diary note; diary entry", "A dated entry in a claim file that records what a handler did, learned or decided.", "", ""],
      ["Claim Payment Identifier", "보험금 지급 번호", "pay_id; claim payment id; claim payment number", "An identifier that distinguishes one payment on a claim from all others.", "", ""],
      ["Claim Payment Amount", "보험금 지급액", "pay_amt; claim payment; indemnity payment", "The amount paid on a claim in one payment.", "", "", "Payment Amount, in the enterprise dictionary, is the broader concept."],
    ]],
    ["Claim financials", [
      ["Case Reserve", "개별추산액", "outstanding; os reserve; case estimate; case_reserve; new_rsv_amt; prev_rsv_amt; outstanding claim amount", "The amount a claims handler estimates is still to be paid on one reported claim.", "", "", "Held separately for indemnity and for expenses."],
      ["Reserve Type", "준비금 유형", "rsv_typ_cd; reserve category; reserve type code", "A code for the part of a claim's cost that a case reserve or a payment is for.", "", "", "Indemnity and expenses are the usual reserve types."],
      ["Reserve Change Reason", "준비금 변경 사유", "rsn_cd; reserve movement reason; reserve reason", "A code for why a case reserve was raised or lowered.", "", ""],
      ["Paid to Date", "누적 지급액", "paid_to_date; claims paid; cumulative paid; paid losses", "The total paid on a claim from its notification up to a stated date.", "", ""],
      ["Incurred Claims", "발생손해액", "claims incurred; incurred; reported incurred; case incurred; gross incurred; gross_incurred; incurred loss", "The claims paid together with the case reserves held on them at a stated date.", "[Paid to Date] + [Case Reserve]", "", "Leaves out incurred but not reported claims; with them it is the ultimate loss."],
      ["Loss Adjustment Expense", "손해조사비", "lae; claims handling expense; claims handling costs", "The cost of investigating, handling and settling claims.", "", "Delegated Regulation (EU) 2015/35 Article 31", "Split into allocated expenses, charged to a claim, and unallocated expenses, such as the claims department's running costs."],
    ]],
    ["Recoveries", [
      ["Recovery Type", "회수 유형", "rcvy_typ_cd; recovery type code", "A code for the source from which money is recovered on a claim.", "", "", "Subrogation, salvage and a third party's insurer are common sources; reinsurance recoveries are kept apart."],
      ["Subrogation", "대위", "subrogation recovery; subrogated recovery", "The right of an insurer that has paid a claim to take the insured's place in pursuing a third party responsible for the loss.", "", ""],
      ["Salvage", "잔존물", "salvage recovery; salvage value", "Damaged property that passes to the insurer on payment of a claim and is sold to reduce the cost of the claim.", "", "", "A written-off vehicle is the most common salvage."],
    ]],
    ["Injury claims", [
      ["Injury Type", "상해 유형", "inj_typ_cd; injury code; injury category", "A code for the kind of bodily injury a claimant suffered.", "", ""],
      ["Personal Injuries Guidelines Band", "인신사고 가이드라인 등급", "guideline_band_cd; guidelines band; injury band", "A bracket of general damages that Ireland's Personal Injuries Guidelines set for an injury of a given kind and severity.", "", "Personal Injuries Guidelines; Judicial Council Act 2019", "The guidelines replaced the Book of Quantum in 2021."],
      ["Injuries Resolution Board Reference", "상해해결위원회 접수번호", "irb_ref; irb reference; piab reference; piab number", "The reference the Injuries Resolution Board gives a personal injury claim made to it for assessment.", "", "Personal Injuries Assessment Board Act 2003; Personal Injuries Resolution Board Act 2022", "The Board was formerly the Personal Injuries Assessment Board."],
      ["Medical Report Date", "의료 소견서 접수일", "med_rpt_rcvd_dt; medical report received date", "The date on which the insurer received a medical report on a claimant's injury.", "", ""],
      ["Legal Representative Name", "법률대리인명", "representative_nm; solicitor name; claimant solicitor", "The name of the solicitor or firm acting for a claimant.", "", ""],
    ]],
    ["Fraud", [
      ["Special Investigations Unit", "보험사기 조사팀", "siu; fraud unit; counter-fraud team", "A unit of an insurer that investigates suspected insurance fraud.", "", ""],
      ["Fraud Referral Indicator", "보험사기 의뢰 여부", "siu_ref_ind; siu referral; fraud flag", "An indicator of whether a claim has been referred to the special investigations unit.", "", ""],
      ["Investigation Case Identifier", "조사 사건 번호", "siu_case_id; siu case number; investigation id", "An identifier that distinguishes one fraud investigation from all others.", "", "", "One investigation may link several claims, policies and parties."],
      ["Investigation Outcome", "조사 결과", "siu outcome; investigation result", "A code for how a fraud investigation ended.", "", "", "Fraud proven, not proven and closed without finding are common outcomes."],
      ["Law Enforcement Referral Date", "수사 의뢰일", "garda_ref_dt; garda referral date; police referral date", "The date on which the insurer reported a suspected fraud to the police.", "", "", "In Ireland, to An Garda Síochána."],
    ]],
    ["Claims metrics", [
      ["Claim Count", "사고 건수", "claims reported; number of claims; claim_cnt", "The number of claims reported in a period or arising from one event.", "COUNT([Claim Number])", ""],
      ["Earned Exposure", "경과 익스포저", "exposure years; earned car years; vehicle years; policy years", "The years of cover provided in a period, summed over the policies in force during it.", "", "", "A policy in force for half the period contributes half a year."],
      ["Claim Frequency", "사고 빈도", "frequency; claims frequency", "The number of claims per year of earned exposure in a period.", "[Claim Count] ÷ [Earned Exposure]", ""],
      ["Claim Severity", "사고 심도", "average cost per claim; average claim cost; acpc; claims severity", "The average incurred claims per claim in a period.", "[Incurred Claims] ÷ [Claim Count]", ""],
    ]],
  ]],
  ["Reserving and actuarial", [
    ["Reserves", [
      ["Claims Reserve", "지급준비금", "outstanding claims reserve; loss reserve; provision for outstanding claims; outstanding claims", "The amount set aside at a stated date for claims that have occurred but are not yet settled.", "[Case Reserve] + [Incurred But Not Reported Reserve]", "", "Under IFRS 17 it is measured within the liability for incurred claims; under Solvency II, the claims provision."],
      ["Incurred But Not Reported Reserve", "미보고발생손해액(IBNR)", "ibnr; ibnr reserve; ibnr_amt", "A reserve for claims that have occurred by the valuation date but are not yet reported, together with any shortfall in the case reserves of claims that are.", "", "", "Some separate the shortfall on reported claims as IBNER; here it is part of IBNR."],
      ["Ultimate Loss", "최종손해액", "ultimate claims; ultimate incurred; ultimate", "The total expected to be paid on the claims of an accident year or group once all are settled.", "[Incurred Claims] + [Incurred But Not Reported Reserve]", ""],
      ["Valuation Date", "평가기준일", "valuation_date; reporting date; as at date; balance date", "The date as at which reserves, provisions or other balances are measured.", "", "", "Usually the end of a quarter or a year."],
      ["Prior-Year Development", "전기 손해 변동", "prior year development; pyd; prior-year reserve development; run-off result", "The change in a period in the ultimate loss estimated for accident years before the current one.", "", "", "A fall is a reserve release; a rise, reserve strengthening."],
    ]],
    ["Development and methods", [
      ["Accident Year", "사고연도", "accident_year; ay; loss year; occurrence year", "The year in which the events giving rise to a set of claims occurred.", "", ""],
      ["Underwriting Year", "인수연도", "uw year; uwy; year of account; policy year basis", "The year in which the policies or treaties giving rise to a set of claims incepted.", "", ""],
      ["Development Year", "경과연도", "development_year; development period; dev year; lag", "The number of years from an accident year to the year in which its claims are measured.", "", "", "Some count the accident year itself as development year 0, others as 1."],
      ["Claims Development Triangle", "손해 진전 삼각형", "loss triangle; claims triangle; run-off triangle; development triangle", "A table of claims amounts by accident year and development year.", "", "Implementing Regulation (EU) 2023/895 S.19.01"],
      ["Triangle Basis", "삼각형 기준", "triangle type; triangle measure", "A code for the claims amount a claims development triangle holds.", "", "", "Paid, incurred and claim count are the usual bases."],
      ["Development Factor", "진전계수", "link ratio; age-to-age factor; ldf; loss development factor", "The ratio of cumulative claims at one development year to those at the year before.", "", "", "Taken for one accident year or averaged over several."],
      ["Chain Ladder", "체인래더법", "chain-ladder method; basic chain ladder; development method", "A reserving method that projects each accident year's cumulative claims to ultimate by development factors drawn from past years.", "", ""],
      ["Bornhuetter-Ferguson", "BF법", "bf method; bornhuetter ferguson method; bf", "A reserving method that estimates the claims still to be reported as the ultimate loss implied by a loss ratio expected in advance, times the share of that loss expected to emerge later.", "", "", "Steadier than the chain ladder for recent accident years."],
    ]],
  ]],
  ["Reinsurance", [
    ["Reinsurance contract", [
      ["Reinsurance", "재보험", "ri; outward reinsurance; reinsurance ceded", "Insurance that one insurer buys from another to transfer part of the risks it has written.", "", "Directive 2009/138/EC Article 13"],
      ["Reinsurer", "재보험자", "reinsurance undertaking; reinsurance company; reinsurer_nm", "An undertaking that accepts risks from insurers by reinsurance.", "", "Directive 2009/138/EC Article 13"],
      ["Reinsurer Identifier", "재보험자 번호", "reinsurer_id; reinsurer code; reinsurer id", "An identifier that distinguishes one reinsurer from all others in the insurer's records.", "", ""],
      ["Treaty", "특약", "reinsurance treaty; treaty reinsurance; obligatory reinsurance", "A reinsurance contract that covers a defined class of an insurer's business for a period, every risk within its terms being ceded automatically.", "", "", "Facultative reinsurance, by contrast, is placed risk by risk."],
      ["Treaty Identifier", "특약 번호", "treaty_id; treaty code; treaty number", "An identifier that distinguishes one reinsurance treaty, or one layer of it, from all others in the insurer's records.", "", "", "Often made of the treaty's kind and its year."],
      ["Treaty Type", "특약 유형", "treaty_type; reinsurance type; treaty form", "A code for the form of a reinsurance treaty.", "", "", "Quota share, surplus, per-risk excess of loss and catastrophe excess of loss are common forms."],
      ["Reinsurer Share", "재보험자 인수비율", "signed line; written line; ri share; reinsurer percentage", "The percentage of a treaty or layer that one reinsurer accepts.", "", "", "The shares of all reinsurers on a treaty add up to 100."],
      ["Quota Share", "비례분할 특약", "quota share treaty; qs; quota share reinsurance", "Reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class.", "", "", "The reinsurer usually pays a ceding commission toward the cedant's costs."],
      ["Excess of Loss", "초과손해액 재보험", "xl; xol; excess of loss treaty; excess of loss reinsurance", "Reinsurance under which the reinsurer pays the part of each loss, or of the losses of each event, above a retention up to a limit.", "", ""],
      ["Catastrophe Excess of Loss", "재해 초과손해액 재보험", "cat xl; cat xol; catastrophe xl; catastrophe programme", "Excess of loss reinsurance that covers the total of an insurer's losses from one catastrophe event.", "", "", "Defined by an hours clause; usually in several layers."],
    ]],
    ["Layers and retention", [
      ["Layer", "레이어", "reinsurance layer; xl layer", "A band of loss, from an attachment point up to a limit, that one excess of loss contract covers.", "", "", "Written as limit xs attachment point: 20m xs 10m."],
      ["Layer Number", "레이어 번호", "layer_no; layer no", "A number that orders the layers of an excess of loss programme from the lowest.", "", ""],
      ["Attachment Point", "부담개시점", "attachment; attachment_eur; excess point; layer deductible", "The amount of loss above which a layer of excess of loss reinsurance begins to pay.", "", "", "For the lowest layer it equals the net retention."],
      ["Net Retention", "보유한도", "retained amount; retained line; own retention; priority", "The part of each risk or loss that an insurer keeps for its own account after reinsurance.", "", "", "Not named Retention, which the enterprise dictionary holds as a synonym of Customer Retention Rate."],
      ["Hours Clause", "시간 조항", "event definition; 72-hour clause; hours clause period", "A condition of catastrophe reinsurance that sets the span of time within which losses from one peril count as one event.", "", "", "Commonly 72 hours for windstorm and 168 hours for flood."],
    ]],
    ["Reinsurance money", [
      ["Reinsurance Premium", "재보험료", "ceded premium; deposit premium; deposit_premium_eur; minimum and deposit premium; ri premium; outward premium", "The premium an insurer pays a reinsurer for reinsurance.", "", "", "Excess of loss premium is usually paid as a deposit, adjusted at the end of the year."],
      ["Reinstatement Premium", "복원 보험료", "reinstatement_premium_eur; rip; reinstatement premium amount", "The premium an insurer pays to restore the limit of an excess of loss layer after the layer has paid a loss.", "", "", "Often one reinstatement at 100% additional premium, in proportion to the limit used."],
      ["Rate on Line", "한도 대비 보험료율", "rol; rate_on_line", "The reinsurance premium of a layer as a percentage of its limit.", "[Reinsurance Premium] ÷ [Limit of Indemnity] × 100", "", "Its inverse is the payback period in years."],
      ["Reinsurance Recovery", "재보험 회수액", "ri recovery; ri_recoverable; reinsurance recoverable; recovery_eur; reinsurance recoverables", "An amount due to the insurer from its reinsurers on claims it has paid or reserved.", "", "IFRS 17 paragraph 98"],
      ["Bordereau", "보더로", "bordereaux; premium bordereau; claims bordereau; bdx", "A periodic schedule of premiums or claims that one party to a reinsurance or delegated arrangement sends the other.", "", ""],
    ]],
  ]],
  ["Insurance accounting (IFRS 17)", [
    ["Contracts and groups", [
      ["Portfolio of Insurance Contracts", "보험계약 포트폴리오", "ifrs 17 portfolio; insurance portfolio", "A set of insurance contracts whose risks are alike and which the insurer manages as one.", "", "IFRS 17 paragraph 14", "Each line of business is usually one portfolio."],
      ["Group of Insurance Contracts", "보험계약집합", "group of contracts; contract group; ifrs 17 group; unit of account", "A set of contracts of one portfolio and one annual cohort that share the same expected profitability at initial recognition.", "", "IFRS 17 paragraphs 14–24", "Contracts onerous at initial recognition, those with no significant possibility of becoming onerous, and the rest form separate groups."],
      ["Group of Contracts Identifier", "보험계약집합 식별자", "group_id; contract group id; goc id", "An identifier that distinguishes one group of insurance contracts from all others in the insurer's records.", "", "IFRS 17 paragraph 16"],
      ["Annual Cohort", "연간 코호트", "cohort; cohort_year; cohort year; issue year", "The year of issue that bounds which contracts of a portfolio may share a group of insurance contracts.", "", "IFRS 17 paragraph 22", "Contracts issued more than one year apart are not placed in the same group."],
      ["Onerous Contract Indicator", "손실부담계약 여부", "onerous_flag; onerous flag; onerous group indicator", "An indicator of whether a group of insurance contracts is expected to make a loss over its coverage.", "", "IFRS 17 paragraphs 16, 47 and 57"],
    ]],
    ["Measurement", [
      ["Measurement Model", "측정모형", "measurement_model; measurement approach; ifrs 17 model", "A code for the IFRS 17 approach by which a group of insurance contracts is measured.", "", "IFRS 17 paragraphs 29–59", "The general model, the premium allocation approach and the variable fee approach are the three."],
      ["Premium Allocation Approach", "보험료배분접근법", "paa; premium allocation", "A simplified IFRS 17 measurement of the liability for remaining coverage as premiums received, less acquisition cash flows paid and amounts recognised as insurance revenue.", "", "IFRS 17 paragraphs 53–59", "Open to groups whose coverage period is a year or less, or where it gives no materially different result from the general model (53). Acquisition cash flows may then be expensed when incurred (59(a))."],
      ["Present Value of Future Cash Flows", "미래현금흐름 현재가치", "pvfcf; pv_future_cash_flows; pv of future cash flows; discounted future cash flows", "The expected future cash flows of a group of insurance contracts, discounted to the valuation date.", "", "IFRS 17 paragraphs 33–36", "Under the premium allocation approach the liability for incurred claims need not be discounted when it is paid within a year (59(b))."],
      ["Risk Adjustment", "위험조정", "risk adjustment for non-financial risk; ra; risk_adjustment", "The amount an insurer adds to the present value of future cash flows as the price it sets on uncertainty in their amount and timing that comes from non-financial risk.", "", "IFRS 17 paragraphs 37 and 119", "The confidence level it corresponds to is disclosed."],
      ["Fulfilment Cash Flows", "이행현금흐름", "fulfillment cash flows; fulfilment cashflows", "The present value of the future cash flows of a group of insurance contracts with its risk adjustment for non-financial risk.", "[Present Value of Future Cash Flows] + [Risk Adjustment]", "IFRS 17 paragraph 32", "Under the general model a contractual service margin is added to them."],
      ["Insurance Acquisition Cash Flows", "보험취득현금흐름", "acquisition cash flows; deferred acquisition costs; dac; deferred_acquisition; acquisition costs", "Payments for winning, assessing and setting up the contracts of a group of insurance contracts that can be traced directly to the portfolio the group belongs to.", "", "IFRS 17 Appendix A; paragraphs 28A–28F and 59(a)", "Commission is the largest part. Under the premium allocation approach they may be deferred and amortised over coverage, or expensed when incurred."],
    ]],
    ["Liabilities", [
      ["Liability for Remaining Coverage", "잔여보장부채", "lrc; lrc_excl_loss_component; lrc excluding loss component", "An insurer's obligation to provide insurance contract services under a group of insurance contracts for the part of its coverage period not yet expired.", "", "IFRS 17 Appendix A; paragraphs 55 and 100", "Reconciled apart from any loss component, as the registry's column holds it."],
      ["Loss Component", "손실요소", "loss_component; lc; onerous loss component", "The part of the liability for remaining coverage that measures the expected loss on an onerous group of insurance contracts.", "", "IFRS 17 paragraphs 47–52 and 100"],
      ["Liability for Incurred Claims", "발생사고부채", "lic; incurred claims liability", "An insurer's obligation, under a group of insurance contracts, for claims from insured events that have already happened, whether reported or not, and for the related expenses already incurred.", "", "IFRS 17 Appendix A; paragraphs 59(b) and 100", "Measured as the present value of future cash flows and the risk adjustment."],
      ["Insurance Contract Liability", "보험계약부채", "insurance contract liabilities; ifrs 17 liability", "The carrying amount of the groups of insurance contracts an insurer has issued that are liabilities.", "[Liability for Remaining Coverage] + [Liability for Incurred Claims]", "IFRS 17 paragraphs 78 and 99–100", "The liability for remaining coverage is taken here with its loss component."],
    ]],
    ["Performance", [
      ["Insurance Revenue", "보험수익", "insurance contract revenue; ifrs 17 revenue", "The amount an insurer recognises in a period for the insurance contract services it provided in that period.", "", "IFRS 17 paragraphs 83 and B126", "Under the premium allocation approach, the expected premium receipts allocated to the period by the passage of time. Revenue, in the enterprise dictionary, is the broader concept."],
      ["Insurance Service Expenses", "보험서비스비용", "insurance service expense; ise", "The claims, expenses and losses an insurer recognises in a period for the insurance contract services it provides.", "", "IFRS 17 paragraphs 84 and 103", "Incurred claims and other expenses, amortisation of acquisition cash flows, changes that relate to past service and losses on onerous groups."],
      ["Reinsurance Result", "재보험손익", "income or expenses from reinsurance contracts held; net expenses from reinsurance contracts held; reinsurance net result", "The income less the expenses an insurer recognises in a period from reinsurance contracts held.", "", "IFRS 17 paragraphs 82 and 86; IAS 1 paragraph 82", "'Net expenses from reinsurance contracts held' is market wording; the standard's is 'income or expenses from reinsurance contracts held'."],
      ["Insurance Service Result", "보험서비스결과", "isr; insurance service result after reinsurance", "Insurance revenue less insurance service expenses, with the result of reinsurance contracts held.", "[Insurance Revenue] - [Insurance Service Expenses] + [Reinsurance Result]", "IFRS 17 paragraph 80", "Some present it before the reinsurance result as well."],
      ["Insurance Finance Income or Expenses", "보험금융손익", "ifie; insurance finance expense; insurance finance income", "The change in the carrying amount of groups of insurance contracts that comes from the time value of money and financial risk.", "", "IFRS 17 paragraph 87"],
    ]],
  ]],
  ["Solvency and capital (Solvency II)", [
    ["Technical provisions", [
      ["Technical Provisions", "기술적 준비금", "technical reserves; sii technical provisions; solvency ii technical provisions", "The Solvency II value of an insurer's insurance obligations, set at what another insurer would need to be paid to take them over at once.", "[Best Estimate] + [Risk Margin]", "Directive 2009/138/EC Articles 76–77; Implementing Regulation (EU) 2023/895 S.17.01.02"],
      ["Best Estimate", "최선추정", "best estimate liability; bel; best estimate liabilities", "The expected present value of the future cash flows of insurance obligations, weighted by their probabilities and discounted at risk-free rates.", "", "Directive 2009/138/EC Article 77(2)", "Shown gross, with reinsurance recoverables as an asset."],
      ["Risk Margin", "위험마진", "rm; risk_margin; market value margin", "The part of technical provisions, above the best estimate, that pays for the capital another insurer would have to hold to take over the obligations until they run off.", "", "Directive 2009/138/EC Article 77(5); Delegated Regulation (EU) 2015/35 Article 37", "Calculated by a cost-of-capital method."],
    ]],
    ["Capital", [
      ["Solvency Capital Requirement", "지급여력기준금액", "scr; required capital", "The capital an insurer must hold to absorb the losses it could suffer over one year at a 99.5% confidence level.", "", "Directive 2009/138/EC Articles 100–101; Implementing Regulation (EU) 2023/895 S.25.01.21"],
      ["Minimum Capital Requirement", "최소자본요구액", "mcr", "The level of capital below which the supervisor withdraws an insurer's authorisation unless it is promptly restored.", "", "Directive 2009/138/EC Articles 128–129 and 144; Implementing Regulation (EU) 2023/895 S.28.01.01", "Calibrated at an 85% confidence level over one year, between 25% and 45% of the solvency capital requirement, above an absolute floor."],
      ["Own Funds", "가용자본", "eligible own funds; available own funds; capital resources", "The capital resources of an insurer that Solvency II recognises to cover its capital requirements.", "", "Directive 2009/138/EC Articles 87–99; Implementing Regulation (EU) 2023/895 S.23.01.01", "Basic own funds are the excess of assets over liabilities with subordinated liabilities; items are sorted into three tiers by quality, and limits on the lower tiers make eligible own funds differ for the two requirements."],
      ["Solvency Ratio", "지급여력비율", "scr coverage ratio; solvency coverage; scr ratio; solvency coverage ratio", "Eligible own funds as a percentage of the solvency capital requirement.", "[Own Funds] ÷ [Solvency Capital Requirement] × 100", "Implementing Regulation (EU) 2023/895 S.23.01.01", "Insurers set a target well above 100 in their risk appetite."],
      ["MCR Coverage Ratio", "최소자본 충족률", "mcr ratio; minimum capital coverage ratio", "Eligible own funds as a percentage of the minimum capital requirement.", "[Own Funds] ÷ [Minimum Capital Requirement] × 100", "Implementing Regulation (EU) 2023/895 S.23.01.01", "The own funds eligible for it are narrower than for the solvency capital requirement."],
      ["Credit Quality Step", "신용등급 단계", "cqs; credit_quality_step; credit quality step code", "A step, from 0 to 6, of the Solvency II scale to which an external credit assessment is mapped.", "", "Directive 2009/138/EC Article 109a; Implementing Regulation (EU) 2016/1800", "Step 0 is the highest quality; reinsurers of step 1 or 2 are common."],
    ]],
    ["Governance and reporting", [
      ["Own Risk and Solvency Assessment", "자체위험 및 지급여력 평가", "orsa", "An insurer's own forward-looking assessment of the capital its risks need and of whether it will keep meeting its capital and technical provision requirements over its business plan.", "", "Directive 2009/138/EC Article 45", "Run at least once a year and after any significant change in the risk profile."],
      ["Identified Staff Indicator", "식별 직원 여부", "identified_staff_flag; identified staff; material risk taker", "An indicator of whether an employee holds a role whose work has a material impact on the insurer's risk profile, as Solvency II remuneration rules mean it.", "", "Delegated Regulation (EU) 2015/35 Article 275"],
      ["Solvency and Financial Condition Report", "지급여력 및 재무상태 보고서", "sfcr", "The report an insurer publishes each year on its business, governance, risk profile, valuation and capital under Solvency II.", "", "Directive 2009/138/EC Articles 51–56; Implementing Regulation (EU) 2023/895", "Quantitative templates are annexed to it."],
      ["Quantitative Reporting Template", "정량보고서식", "qrt; reporting template; sii template", "A Solvency II template in which an insurer reports quantitative information to its supervisor or the public.", "", "Implementing Regulation (EU) 2023/895", "S.02.01.02 is the balance sheet; S.05.01.02, premiums, claims and expenses by line of business; S.17.01.02, non-life technical provisions; S.23.01.01, own funds; S.25.01.21, the solvency capital requirement under the standard formula; S.28.01.01, the minimum capital requirement. Amounts are in thousands."],
      ["Template Row Code", "보고서식 행 코드", "row_code; row code; qrt row", "A code, of the letter R and four digits, that identifies a row of a quantitative reporting template.", "", "Implementing Regulation (EU) 2023/895", "R0110 is gross written premium of direct business in S.05.01.02."],
      ["Template Column Code", "보고서식 열 코드", "column_code; column code; qrt column", "A code, of the letter C and four digits, that identifies a column of a quantitative reporting template.", "", "Implementing Regulation (EU) 2023/895", "The same line of business may have different column codes in different templates: motor vehicle liability is C0040 in S.05.01.02 and C0050 in S.17.01.02."],
    ]],
  ]],
  ["Distribution and conduct", [
    ["Intermediaries", [
      ["Insurance Intermediary", "보험모집인", "intermediary; insurance distributor", "A person who distributes insurance for payment and is neither an insurer nor an insurer's employee.", "", "Directive (EU) 2016/97 Article 2"],
      ["Broker", "보험중개사", "insurance broker; brkr; broking firm", "An insurance intermediary that acts for its customer in arranging insurance with insurers.", "", "Directive (EU) 2016/97"],
      ["Broker Identifier", "중개사 코드", "brkr_cd; broker_code; broker code; broker id; agency code", "An identifier that distinguishes one broker from all others in the insurer's records.", "", ""],
      ["Broker Name", "중개사명", "brkr_nm; broker_name; intermediary name", "The name of a broker as the insurer records it.", "", ""],
      ["Terms of Business Agreement", "업무위탁계약", "toba; terms of business; agency agreement", "A written agreement between an insurer and an intermediary that sets the terms on which the intermediary places business with the insurer.", "", "Central Bank of Ireland Consumer Protection Code"],
      ["Regulator Reference Number", "감독당국 등록번호", "cbi_ref; cbi reference number; firm reference number; frn; authorisation number", "The number under which a regulator registers or authorises a regulated firm.", "", "Directive (EU) 2016/97 Article 3"],
      ["Commission Amount", "수수료", "commission; comm_amt; brokerage; broker commission", "The amount an insurer pays an intermediary for placing or servicing a policy.", "", "Directive (EU) 2016/97 Article 19"],
      ["Commission Ratio", "수수료율", "commission rate; brokerage rate; comm_rt", "Commission as a percentage of gross written premium.", "[Commission Amount] ÷ [Gross Written Premium] × 100", ""],
    ]],
    ["Disclosure and fair treatment", [
      ["Insurance Product Information Document", "보험상품 안내서", "ipid; product information document", "A standardised pre-contractual summary of a non-life insurance product in a format set by EU law.", "", "Directive (EU) 2016/97 Article 20; Implementing Regulation (EU) 2017/1469", "Two sides of A4, under headings in a set order: What is this type of insurance? What is insured? What is not insured? Are there any restrictions on cover? Where am I covered? What are my obligations? When and how do I pay? When does the cover start and end? How do I cancel the contract?"],
      ["Price Walking", "갱신 가격 차별", "differential pricing; loyalty penalty; renewal price walking", "The charging of a renewing customer a higher premium than a new customer with the same risk profile would pay through the same channel.", "", "Central Bank (Supervision and Enforcement) Act 2013 (Section 48(1)) (Insurance Requirements) Regulations 2022", "Banned in Ireland for private motor and home insurance since 2022."],
      ["Vulnerable Customer Indicator", "취약 고객 여부", "vuln_ind; vulnerable customer flag; vulnerability flag", "An indicator of whether a customer or claimant has been identified as being in circumstances that call for extra care.", "", "Central Bank of Ireland Consumer Protection Code", "Illness, bereavement, age and financial difficulty are common circumstances."],
    ]],
    ["Complaints", [
      ["Complaint", "민원", "customer complaint; grievance; cmplt", "An expression of dissatisfaction made to an insurer about its products, service or conduct, by or for a customer, that calls for a response.", "", "Central Bank of Ireland Consumer Protection Code"],
      ["Complaint Reference", "민원 접수번호", "cmplt_ref; complaint_reference; complaint number; complaint id", "An identifier that distinguishes one complaint from all others in the insurer's records.", "", ""],
      ["Complaint Category", "민원 유형", "complaint type; complaint_category; complaint subject", "A code for the subject a complaint is about.", "", "", "Claims handling, premium and renewal, policy administration and sales are common categories."],
      ["Complaint Outcome", "민원 처리 결과", "complaint result; complaint decision", "A code for how a complaint was resolved.", "", "", "Upheld, partly upheld and not upheld are the usual outcomes."],
      ["Acknowledgement Date", "민원 접수 확인일", "ack_dt; acknowledged date; date acknowledged", "The date on which the insurer acknowledged a complaint to the complainant.", "", "Central Bank of Ireland Consumer Protection Code", "Due within five business days of receipt."],
      ["Final Response Date", "최종 답변일", "final_rsp_dt; final response; resolution date", "The date on which the insurer gave a complainant its final response to a complaint.", "", "Central Bank of Ireland Consumer Protection Code", "After it the complainant may go to the Financial Services and Pensions Ombudsman."],
      ["Timeline Breach Indicator", "처리기한 초과 여부", "breached_40_days; sla breach; complaint timeline breach", "An indicator of whether a complaint was not resolved within the time the regulator allows.", "", "Central Bank of Ireland Consumer Protection Code", "The Code allows 40 business days from receipt."],
    ]],
  ]],
  ["Catastrophe and exposure", [
    ["Catastrophe events", [
      ["Catastrophe Event", "재해 사고", "cat event; catastrophe; natural catastrophe; nat cat", "A single natural or man-made event that causes many insured losses at once.", "", "", "Windstorm, flood, freeze and a large fire are common catastrophe events of a non-life insurer."],
      ["Catastrophe Event Code", "재해 사고 코드", "event_cd; event_code; cat code; cat event code", "A code that ties together the claims and reinsurance recoveries arising from one catastrophe event.", "", "", "Usually the event's name, given once the event is declared."],
      ["Gross Loss Estimate", "총손해 추정액", "event loss estimate; gross event loss", "The estimated total of insured claims, before reinsurance, arising from one catastrophe event.", "", "", "Revised as claims are reported and settled."],
      ["Net Event Loss", "보유 재해손해액", "net loss; net of reinsurance event loss; net event cost", "The loss from one catastrophe event that stays with the insurer after reinsurance recoveries.", "[Gross Loss Estimate] - [Reinsurance Recovery]", "", "Reinstatement premium is often added to it."],
    ]],
    ["Exposure and modelling", [
      ["Accumulation Zone", "집적 구역", "accumulation area; cat zone; accumulation_zone", "A geographical area within which insured values are summed to measure the exposure to one catastrophe event.", "", "Delegated Regulation (EU) 2015/35, natural catastrophe risk", "Zones are usually postal code areas or counties, chosen to match the catastrophe model and the reinsurance programme."],
      ["Total Insured Value", "총가입금액", "tiv; total sum insured", "The total of the sums insured of the risks in a portfolio, area or location.", "Σ ([Sum Insured])", ""],
      ["Probable Maximum Loss", "추정최대손실", "pml", "The largest loss an insurer expects from one event at a stated return period or on a stated scenario.", "", "", "The 1-in-200-year loss underlies the Solvency II catastrophe risk."],
      ["Return Period", "재현기간", "recurrence interval; return interval", "The average number of years between events of at least a given size.", "", "", "A 200-year return period is an annual probability of 0.5%."],
    ]],
  ]],
];

/** How many terms the dictionary has. */
export const INSURANCE_COUNT = INSURANCE_TERMS.reduce((n, [, subjects]) => n + subjects.reduce((m, [, terms]) => m + terms.length, 0), 0);

/**
 * The insurance dictionary, made new (a dictionary of the page's own, to change as one's own).
 * @param {string} name
 */
export function insuranceDictionary(name, now = Date.now()) {
  const dict = { ...newDictionary(name, INSURANCE_SHAPE, now), readme: insuranceReadme() };
  const records = [];
  for (const [area, subjects] of INSURANCE_TERMS) {
    for (const [subject, terms] of subjects) {
      for (const [term, korean, synonyms, about, formula, reference, note] of terms) {
        const values = { about, synonyms: synonyms ? synonyms.split("; ") : [], korean };
        if (formula) values.formula = formula;
        if (reference) values.reference = reference;
        if (note) values.note = note;
        records.push({ path: [area, subject], name: term, values });
      }
    }
  }
  /* put one by one, each given the next id */
  return records.reduce((d, r) => putRecord(d, r, now), dict);
}

/** The subject areas, each with its subjects and how many terms and formulas it has, as the README's table lists them. */
const insuranceAreaRows = () => INSURANCE_TERMS.map(([area, subjects]) => {
  const terms = subjects.flatMap(([, ts]) => ts);
  return `| ${area} | ${subjects.map(([s]) => s).join(", ")} | ${terms.length} | ${terms.filter((t) => t[4]).length} |`;
}).join("\n");

/**
 * The dictionary's README: what it is, where it came from and how it is written, shown in its README tab. Its numbers
 * are counted from INSURANCE_TERMS, so they are the dictionary's own.
 */
export function insuranceReadme() {
  const formulas = INSURANCE_TERMS.reduce((n, [, subjects]) => n + subjects.reduce((m, [, ts]) => m + ts.filter((t) => t[4]).length, 0), 0);
  return `# Insurance Business Dictionary

An English non-life insurance dictionary of **${INSURANCE_COUNT} terms** in **${INSURANCE_TERMS.length} subject areas**, with **${formulas} metric formulas** the page runs on the folder's tables. It is built into fuzzydocs for an insurer's documents and data: policies and covers, claims and reserves, reinsurance, IFRS 17 statements, Solvency II templates, distribution and complaints. Once added, it is yours like any other dictionary: rename it, reshape it, add, change or delete its terms, and edit this README.

## It extends the enterprise dictionary

It is meant to sit beside the built-in **Enterprise Business Dictionary**, which already holds what an insurer shares with any company: parties, customers, contracts, payments, the ledger, employees, dates and places. Those terms are not repeated here. Where an insurance concept narrows an enterprise one, its note says so (*Insurance Contract* and *Contract*, *Insurance Revenue* and *Revenue*). No name, Korean name or synonym here is also one of the enterprise dictionary's, so a column name leads to one term across the two: reinsurance *Net Retention* is not called Retention, which the enterprise dictionary holds for *Customer Retention Rate*. Formulas may use the terms of both.

## Where it comes from

Its terms are what a non-life insurer's corpus carries. They were drawn from the corpus of a fictional Irish non-life insurer that writes motor, household, commercial property, liability and marine cargo business, reports under IFRS 17 with the premium allocation approach and under the Solvency II standard formula, and sells direct and through brokers. Every insurance concept that its databases name in a column's description is a term here, under that name; so are the core concepts its documents use without a column (*Loss Ratio*, *Chain Ladder*, *Solvency Capital Requirement*, *Hours Clause*, *Price Walking*).

Every definition is written for this dictionary, under the app's licence (Apache-2.0). The standards and laws an insurer works under are named, never quoted: the IFRS Foundation's standards are its copyright, ACORD's data standards are licensed to its members, and the EU acts and Irish statutes are cited by article or section so that a reader can look them up. Each term's **Reference** names them.

## How it is organized

Two levels, **Subject area › Subject**, with the term under the subject, as in the enterprise dictionary. The areas follow the work of a non-life insurer, from writing a policy to reporting its capital.

| Subject area | Subjects | Terms | Formulas |
|---|---|---|---|
${insuranceAreaRows()}

## How each term is written

- **Definition.** One sentence, by ISO/IEC 11179-4 [1] and ISO 704:2000 [2], as in the enterprise dictionary: an *intensional definition* that starts from the broader concept and adds what sets this one apart (*Quota Share: reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class*) (6.2.1). It holds no examples, open-ended lists or hidden definitions (6.3.3, 6.4.2), and it is negative only where an absence is essential, as for *Incurred But Not Reported Reserve* and *Timeline Breach Indicator* (6.4.3).
- **Note.** What ISO 704 keeps out of a definition (6.5): typical members (*Comprehensive; third party, fire and theft; and third party only*), rates and periods set by law at the time of writing, the convention other sources use, and the enterprise term a concept narrows.
- **Name.** Where a column holds the concept, the name is the column's business name, ending in its ISO/IEC 11179 representation term where one fits: Claim Number, Inception Date, Sum Insured, Line of Business Code, Vulnerable Customer Indicator.
- **Synonyms.** Other names, market abbreviations and the forms columns are written with: \`pol_no\`, \`clm_no\`, \`ibnr\`, \`gwp\`, \`xs_amt\`, \`scr\`. No synonym belongs to two terms of either dictionary.
- **Korean name.** Each term has one, in Korean insurance usage (Policy Number 보험계약번호, Case Reserve 개별추산액, Net Retention 보유한도), so Korean headers match too.
- **Formula.** For a metric, over the terms of this dictionary and the enterprise one: ratios of claims and expenses to earned premium, rate on line, the solvency ratio, the IFRS 17 insurance service result. Where conventions differ, the note says which one is used: the loss ratio on accident years against ultimate loss, the expense ratio against earned premium.
- **Reference.** Names only: IFRS 17 paragraphs and IAS 1; Directive 2009/138/EC, Delegated Regulation (EU) 2015/35 and Implementing Regulation (EU) 2023/895 (Solvency II); Directive (EU) 2016/97 and Implementing Regulation (EU) 2017/1469 (insurance distribution); the Consumer Insurance Contracts Act 2019 and the Central Bank of Ireland Consumer Protection Code; ACORD; the Institute Cargo Clauses and Incoterms 2020.

## What it leaves out

- **What the enterprise dictionary holds.** Parties, contracts, payments, accounts, employees and reference data are there, not here.
- **Record keys and housekeeping columns.** Row sequences, surrogate keys, load and migration timestamps, and free-text descriptions are the IT meta's.
- **Life, health and pensions.** Mortality, lapses of life policies, unit-linked funds and the variable fee approach are a life insurer's to add.
- **Data types and personal data.** A column's type and whether it holds personal data (개인정보) come from the IT meta under 스키마.
- **A company's own codes and limits.** Its lines of business, treaty codes, claims teams and thresholds are its to add, in the notes or as terms.
- **Rates in force.** Levies, contribution rates and time limits set by law change; the notes give them as at the time of writing, and the references say where to check them.

## How it is checked

The tests hold every term to: a name, Korean name and synonyms that no other term of this dictionary or the enterprise dictionary has; a definition of one sentence that does not use its own term (ISO 704 6.4.1), with no examples, open-ended lists, parentheses or trailing contrast (6.3.3, 6.4.2); a formula that parses and names only terms of the two dictionaries; and every insurance column description in the fictional insurer's registry being a term's name.

## References

1. ISO/IEC 11179-4, *Formulation of data definitions*.
2. ISO 704:2000, *Terminology work: principles and methods*, 2nd ed.
3. IFRS 17 *Insurance Contracts*, as endorsed by Regulation (EU) 2021/2036; IAS 1 *Presentation of Financial Statements*.
4. Directive 2009/138/EC (Solvency II); Delegated Regulation (EU) 2015/35; Implementing Regulation (EU) 2023/895; Implementing Regulation (EU) 2016/1800.
5. Directive (EU) 2016/97 (Insurance Distribution Directive); Implementing Regulation (EU) 2017/1469.
6. Consumer Insurance Contracts Act 2019; Central Bank of Ireland, *Consumer Protection Code*; Insurance Act 1964; Stamp Duties Consolidation Act 1999.
7. ACORD, *ACORD data standards*.
8. Lloyd's Market Association and International Underwriting Association, *Institute Cargo Clauses*, 2009; ICC, *Incoterms 2020*.
`;
}
