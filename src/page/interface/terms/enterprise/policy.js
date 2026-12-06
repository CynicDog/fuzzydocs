// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Policy and cover: a non-life insurer's policies, their lifecycle,
// the covers they give and the sums insured, after ACORD, IFRS 17 and the Consumer Insurance Contracts Act 2019.

export const POLICY_AREA = ["Policy and cover", [
  ["Policy", [
    ["Policy Count", "계약건수", "number of policies; pol_cnt; policies in force count", "A count of the policies, in force at a date or written in a period, that meet stated criteria.", "", "", "Counted by policy term unless stated otherwise; a renewal is a new term."],
    ["Insurance Contract", "보험계약", "contract of insurance; insurance policy; policy", "A contract by which an insurer takes on significant insurance risk from a policyholder, in return for a premium, and promises compensation should an uncertain future event cause the policyholder loss.", "", "IFRS 17 Appendix A; Consumer Insurance Contracts Act 2019", "Contract is the broader concept."],
    ["Policyholder", "보험계약자", "policy holder; assured; policyholder_party_id; policyholder party", "The party who holds an insurance contract with an insurer and owes its premium.", "", "IFRS 17 Appendix A; Consumer Insurance Contracts Act 2019", "Usually also a customer."],
    ["Policy Number", "보험계약번호", "pol_no; policy no; policy ref; policy reference; polno; 증권번호", "An identifier that distinguishes one insurance contract from all others the insurer has issued, kept across its renewals.", "", "ACORD", "Often made of a prefix, the line of business, the year of first inception and a sequence."],
    ["Policy Term Sequence", "보험기간회차", "term_seq; term number; policy term number; renewal sequence", "A number that orders the successive periods of insurance of one policy from its first inception.", "", "", "1 is the first period of insurance; each renewal adds one."],
    ["Policy Version Number", "계약변경차수", "version_no; policy version; endorsement sequence", "A number that orders the successive states of one period of insurance, each made by an endorsement or other change.", "", "ACORD"],
    ["Policy Status Code", "계약상태코드", "pol_stat_cd; policy status; policy state", "A code for whether a policy is in force, lapsed or cancelled.", "", "", "Live, lapsed and cancelled are common policy statuses."],
    ["Line of Business Code", "보험종목코드", "lob_cd; lob code; class of business; portfolio_code; portfolio code; business line code; line of business; lob", "A code for the class of insurance to which a policy, claim or balance belongs.", "", "Delegated Regulation (EU) 2015/35 Annex I", "Private motor, household, commercial property, liability and marine cargo are common classes; an insurer maps its own codes to the Solvency II lines of business. A business unit may run one line of business or several."],
    ["Branch Code", "지점코드", "br_cd; branch_code; branch", "A code for the establishment of the insurer through which a policy is written or a claim handled.", "", "Directive 2009/138/EC Article 145", "The head office and each branch in another Member State have one."],
  ]],
  ["Policy lifecycle", [
    ["Inception Date", "보험개시일", "incpt_dt; inception; inception_date; cover start date; policy start date", "The date from which a policy or a reinsurance treaty gives cover.", "", "ACORD", "For a policy renewed each year, the inception date of each period of insurance; the year of first inception often appears in the policy number."],
    ["Expiry Date", "보험만기일", "expry_dt; expiry; expiry_date; cover end date; policy end date", "The last date on which a policy or a reinsurance treaty gives cover.", "", "ACORD"],
    ["Renewal", "갱신", "policy renewal; renewed policy; rn", "The making of a further period of insurance for a policy on the expiry of the one before, at terms the insurer offers and the policyholder accepts.", "", "Central Bank of Ireland Consumer Protection Code"],
    ["Endorsement", "배서", "mid-term adjustment; mta; policy amendment; policy alteration", "A change to the terms of a policy made during its period of insurance and recorded in writing.", "", "ACORD", "A change of vehicle, address or sum insured is a common endorsement; it may carry an additional or return premium."],
    ["Cancellation", "해지", "policy cancellation; cancelled policy; early termination", "The ending of a policy before its expiry date by the policyholder or the insurer.", "", "Consumer Insurance Contracts Act 2019", "The premium for the unexpired period is usually returned in proportion."],
    ["Cancellation Date", "해지일", "cncl_dt; cancel date; date cancelled", "The date from which a policy ended before its expiry date stops giving cover.", "", ""],
    ["Cancellation Reason Code", "해지사유코드", "cncl_rsn_cd; cancellation reason; cancel reason", "A code for why a policy was ended before its expiry date.", "", "", "Sale of the vehicle, non-payment and the policyholder's request are common reasons."],
    ["Cooling-off Period", "청약철회기간", "cooling off period; withdrawal period; right of withdrawal", "A period after a consumer insurance contract is made during which the consumer may withdraw from it without penalty.", "", "Consumer Insurance Contracts Act 2019; Central Bank of Ireland Consumer Protection Code", "Its length is set by law and depends on the kind of contract and how it was sold."],
  ]],
  ["Cover", [
    ["Cover", "담보", "coverage; policy section; cvr", "A part of an insurance contract that insures a stated set of risks under its own limit, excess and premium.", "", "ACORD", "Buildings, contents, third-party liability and business interruption are common covers."],
    ["Cover Code", "담보코드", "cvr_cd; coverage_code; coverage code", "A code that identifies a kind of cover within the insurer's product range.", "", ""],
    ["Motor Cover Type", "자동차보험담보유형", "cvr_typ_cd; level of cover; motor cover level", "A code for the extent of the protection a motor policy gives.", "", "", "Comprehensive; third party, fire and theft; and third party only are the usual types."],
    ["Insured Object Identifier", "보험목적물식별자", "insured_property_id; insured object id; insured property id", "An identifier that distinguishes one insured object from all others in the insurer's records.", "", ""],
    ["Institute Cargo Clauses", "협회적하약관", "icc; cargo clauses; institute clauses", "A set of standard clauses, in three forms of widening scope, that define what a marine cargo policy insures.", "", "Institute Cargo Clauses 2009; Incoterms 2020", "Clauses A insure all risks subject to exclusions; B and C insure named perils. Whether the seller or the buyer insures the goods follows the Incoterms rule of the sale."],
  ]],
  ["Sum insured and limits", [
    ["Sum Insured", "보험가입금액", "si; si_amt; insured value; amount insured; insured amount", "The amount for which a property or interest is insured, which sets the most the insurer pays for its loss.", "", "", "The condition of average may reduce a payment when it is less than the value at risk."],
    ["Buildings Sum Insured", "건물보험가입금액", "bldg_si_amt; buildings si; rebuild sum insured", "The sum insured on the structure of a building and its permanent fixtures.", "", "", "Normally the full cost of rebuilding, which may differ from the market value."],
    ["Contents Sum Insured", "동산보험가입금액", "cnts_si_amt; contents si", "The sum insured on the movable property kept in a building.", "", ""],
    ["Business Interruption Sum Insured", "기업휴지보험가입금액", "bi_si_amt; bi sum insured; loss of profits sum insured; gross profit sum insured", "The sum insured on the gross profit or income lost when damage to insured property interrupts a business.", "", ""],
    ["Limit of Indemnity", "보상한도액", "limit; lmt_amt; limit_amount; limit_eur; indemnity limit; liability limit", "The most an insurer or reinsurer pays under a cover or a layer for one claim, one event or one period.", "", "", "Irish motor third-party injury cover has no limit."],
    ["Excess", "자기부담금", "deductible; xs_amt; excess_amount; voluntary excess; compulsory excess", "The part of each loss that the insured bears before the insurer pays.", "", "", "Called a deductible in American usage and in reinsurance."],
  ]],
]];
