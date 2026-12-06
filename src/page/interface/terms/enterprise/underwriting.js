// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Underwriting: accepting and rating risks (motor and property), the
// premium written and earned, and the underwriting ratios.

export const UNDERWRITING_AREA = ["Underwriting", [
  ["Underwriting and rating", [
    ["Underwriting", "언더라이팅", "risk selection; uw; risk acceptance", "The assessment of a risk proposed for insurance and the decision whether, and on what terms, to accept it.", "", "", "Personal lines are often underwritten by rules in a rating engine; commercial lines by underwriters."],
    ["New Business", "신계약", "nb; new policies; new business policies", "Policies written for policyholders the insurer did not insure in the period of insurance before.", "", "", "A premium transaction is new business, renewal, mid-term adjustment or cancellation."],
    ["Rating Factor", "요율요소", "fctr_cd; rating variable; risk factor", "A characteristic of a risk by which the rating of a policy varies its premium.", "", "", "Driver age, vehicle group, no claims discount years and flood zone are common rating factors."],
    ["Rating Factor Level", "요율요소수준", "fctr_lvl; factor level; rating band", "One value or band of a rating factor, with its own relativity.", "", ""],
    ["Relativity", "요율상대도", "rltvty; rating relativity; rate relativity", "A multiplier applied to a base rate for one level of a rating factor.", "", "", "1.00 is the base level."],
    ["Rating Version", "요율버전", "rt_ver_no; rate version; tariff version", "An identifier of the set of base rates and relativities used for policies quoted from a given date.", "", ""],
  ]],
  ["Motor risk", [
    ["Driver Age", "운전자연령", "age of driver; youngest driver age; drv_age", "The age in completed years of a person named to drive an insured vehicle, as a rating factor.", "", "", "The youngest named driver's age is the usual rating basis; young drivers are those under 25."],
    ["Vehicle Registration Number", "차량등록번호", "veh_reg_no; reg no; number plate; licence plate; vrn", "The identifier a licensing authority gives a road vehicle and shows on its number plates.", "", ""],
    ["Vehicle Identification Number", "차대번호", "vin; chassis number; vin_no", "A 17-character code a manufacturer gives one road vehicle.", "", "ISO 3779"],
    ["Vehicle Make", "차량제조사", "make; make_nm; vehicle manufacturer", "The manufacturer of a road vehicle as its registration records it.", "", ""],
    ["Vehicle Model", "차량모델", "model_nm; vehicle model name", "The name a manufacturer gives a design of road vehicle.", "", ""],
    ["Year of Manufacture", "제작연도", "yr_of_mfr; manufacture year; model year", "The year in which a vehicle was built.", "", ""],
    ["Vehicle Group", "차량등급", "veh_grp_cd; insurance group; car group", "A rating band that places together vehicles of similar repair cost, performance and security.", "", ""],
    ["Driving Licence Number", "운전면허번호", "lic_no; licence number; driver licence number; driver's license number", "The identifier a licensing authority gives a person's driving licence.", "", ""],
    ["Driving Licence Type", "운전면허종류", "lic_typ_cd; licence type; driver licence type", "A code for the kind of driving licence a driver holds.", "", "", "Full, learner permit and foreign licence are common types."],
    ["Penalty Points", "벌점", "pnlty_pts; licence points; driving penalty points", "The number of points recorded against a driver's licence for road traffic offences.", "", ""],
    ["No Claims Discount Years", "무사고연수", "ncd_yrs; ncd years; no claims bonus years; claim-free years", "The number of consecutive years a motor policyholder has been insured without a claim against them.", "", ""],
  ]],
  ["Property risk", [
    ["Construction Class", "건물구조등급", "cnstr_cd; construction type; construction_class", "A code for the materials of which a building's walls and roof are made.", "", "", "Standard construction is brick or stone walls under a slate or tile roof."],
    ["Roof Survey Date", "지붕점검일", "roof_srvy_dt; roof inspection date", "The date on which a building's roof was last surveyed for the insurer.", "", "", "Asked for on commercial property after windstorm losses."],
    ["Flood Zone", "홍수위험구역", "flood_zn_cd; flood risk zone; flood band", "A code for the flood hazard of the area in which a property lies.", "", ""],
  ]],
  ["Premium", [
    ["Premium", "보험료", "insurance premium; prem; prem_amt; premium amount", "The amount a policyholder pays an insurer for an insurance contract.", "", "IFRS 17 Appendix A"],
    ["Gross Written Premium", "원수보험료", "gwp; gwp_amt; written premium; gross premiums written; gross premium written", "The premiums of policies written in a period, before deducting reinsurance and without levies or taxes.", "", "Implementing Regulation (EU) 2023/895 S.05.01.02", "Solvency II's written premium leaves out premium taxes and levies, as here."],
    ["Net Written Premium", "보유보험료", "nwp; net premiums written; net premium written", "Gross written premium less the reinsurance premium ceded on it.", "[Gross Written Premium] - [Reinsurance Premium]", "Implementing Regulation (EU) 2023/895 S.05.01.02"],
    ["Earned Premium", "경과보험료", "gross earned premium; premium earned; earned premiums; gep", "The part of written premium that relates to the cover provided in a period.", "[Gross Written Premium] - [Change in Unearned Premium]", "Implementing Regulation (EU) 2023/895 S.05.01.02", "Gross of reinsurance unless called net. Under the premium allocation approach it is close to insurance revenue."],
    ["Unearned Premium", "미경과보험료", "upr; unearned premium reserve; unexpired premium; provision for unearned premiums", "The part of written premium that relates to cover still to be provided after a stated date.", "", "", "Usually spread evenly over the period of insurance."],
    ["Change in Unearned Premium", "미경과보험료증감", "movement in unearned premium; change in upr; upr movement", "Unearned premium at the end of a period less unearned premium at its start.", "", ""],
    ["Insurance Levy", "보험료부담금", "levy; levy_amt; levy_amount; stamp duty levy; non-life levy", "A stamp duty charged on the gross premiums of certain non-life insurance on Irish risks and paid through the insurer.", "", "Stamp Duties Consolidation Act 1999, section 125", "3% of the premium; reinsurance and marine, aviation and transit insurance are among the contracts it does not apply to. Kept apart from premium in the books. The Netherlands charges a premium tax, assurantiebelasting, at 21% instead; Tax Amount is the broader concept."],
    ["Insurance Compensation Fund Contribution", "보험보상기금출연금", "icf; icf_amt; icf contribution; icf levy; insurance compensation fund levy", "A contribution charged on the premiums of non-life insurance on Irish risks that funds payments to policyholders of insolvent insurers.", "", "Insurance Act 1964, section 6", "2% of gross premiums up to 31 December 2025 and 1% in 2026. Collected with the insurance levy and kept apart from premium in the books."],
  ]],
  ["Underwriting performance", [
    ["Underwriting Expenses", "사업비", "underwriting expense; acquisition and administrative expenses; management expenses; expenses incurred", "The acquisition and administrative costs an insurer incurs in a period in writing and keeping insurance business.", "", "Implementing Regulation (EU) 2023/895 S.05.01.02", "Commission is the largest acquisition cost of broker business. Expense is the broader concept."],
    ["Loss Ratio", "손해율", "claims ratio; lr; loss_ratio", "Ultimate loss as a percentage of earned premium for the same accident year or period.", "[Ultimate Loss] ÷ [Earned Premium] × 100", "", "Measured here on accident years; a calendar-year loss ratio uses the claims paid in the period plus the change in claims reserves. Some sources add loss adjustment expense to the claims."],
    ["Expense Ratio", "사업비율", "expense_ratio; cost ratio; underwriting expense ratio", "Underwriting expenses as a percentage of earned premium.", "[Underwriting Expenses] ÷ [Earned Premium] × 100", "", "Some sources divide by written premium instead."],
    ["Combined Ratio", "합산비율", "cor; combined operating ratio; combined_ratio", "The sum of the loss ratio and the expense ratio.", "[Loss Ratio] + [Expense Ratio]", "", "Below 100 means an underwriting profit."],
    ["Underwriting Result", "보험영업손익", "underwriting profit; technical result; uw result", "Earned premium less ultimate loss and underwriting expenses for a period.", "[Earned Premium] - [Ultimate Loss] - [Underwriting Expenses]", ""],
  ]],
]];
