// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Claims: a claim from notification to settlement, its reserves and
// costs, recoveries, injury claims, fraud, and the claims frequency and severity.

export const CLAIMS_AREA = ["Claims", [
  ["Claim", [
    ["Claim", "보험금청구", "insurance claim; clm; claim file", "A demand made to an insurer for payment under an insurance contract on account of an event said to be insured.", "", "ACORD"],
    ["Claim Number", "사고접수번호", "clm_no; claim no; claim ref; claim reference; claim id", "An identifier the insurer gives a claim when it is notified, distinguishing it from all others.", "", "ACORD", "Often made of a prefix, the line of business, the year and a sequence."],
    ["Claim Status Code", "사고상태코드", "clm_stat_cd; claim status; claim state", "A code for whether a claim is open, closed or reopened.", "", "", "Open, closed and reopened are the usual claim statuses."],
    ["Occurrence Date", "사고일", "ocrd_dt; occurrence_date; date of loss; loss date; accident date; dol", "The date on which the event giving rise to a claim happened.", "", "ACORD", "It places a claim in its accident year."],
    ["Notification Date", "사고접수일", "rptd_dt; reported date; date reported; advised date; notification_date; fnol date", "The date on which a claim, or a loss under reinsurance, was first reported to the insurer or the reinsurer.", "", "", "The first notification of loss opens the claim."],
    ["Closed Date", "종결일", "clsd_dt; closed_date; close date; date closed; claim closed date", "The date on which a claim was closed, with nothing further expected to be paid or recovered on it.", "", ""],
    ["Cause of Loss Code", "사고원인코드", "cause_cd; cause of loss; loss cause; peril code", "A code for the peril or event that caused a loss.", "", "ACORD", "Storm, fire, escape of water, theft and collision are common causes."],
    ["Claimant", "청구인", "clmt; claimant party; claiming party", "A party who makes a claim, as policyholder, insured or third party.", "", ""],
    ["Claimant Role", "청구인역할", "clmt_role_cd; claimant type; claimant role code", "A code for the capacity in which a claimant claims.", "", "", "Policyholder, third-party driver, passenger and injured employee are common roles."],
  ]],
  ["Claim handling", [
    ["Claims Team", "보상팀", "team_cd; claims handling team; claims unit", "A code for the team that handles a claim, chosen by the claim's complexity or kind.", "", "", "Fast track, core, complex and large loss, litigation and a storm desk are common teams."],
    ["Claim Note", "사고메모", "note_txt; file note; claim diary note; diary entry", "A dated entry in a claim file that records what a handler did, learned or decided.", "", ""],
    ["Claim Payment Identifier", "보험금지급번호", "pay_id; claim payment id; claim payment number", "An identifier that distinguishes one payment on a claim from all others.", "", ""],
    ["Claim Payment Amount", "보험금지급액", "pay_amt; claim payment; indemnity payment", "The amount paid on a claim in one payment.", "", "", "Payment Amount is the broader concept."],
  ]],
  ["Claim financials", [
    ["Case Reserve", "개별추산액", "os reserve; case estimate; case_reserve; new_rsv_amt; prev_rsv_amt; outstanding claim amount", "The amount a claims handler estimates is still to be paid on one reported claim.", "", "", "Held separately for indemnity and for expenses."],
    ["Reserve Type", "준비금유형", "rsv_typ_cd; reserve category; reserve type code", "A code for the part of a claim's cost that a case reserve or a payment is for.", "", "", "Indemnity and expenses are the usual reserve types."],
    ["Reserve Change Reason", "준비금변경사유", "rsn_cd; reserve movement reason; reserve reason", "A code for why a case reserve was raised or lowered.", "", ""],
    ["Paid to Date", "누적지급액", "paid_to_date; claims paid; cumulative paid; paid losses", "The total paid on a claim from its notification up to a stated date.", "", ""],
    ["Incurred Claims", "발생손해액", "claims incurred; incurred; reported incurred; case incurred; gross incurred; gross_incurred; incurred loss", "The claims paid together with the case reserves held on them at a stated date.", "[Paid to Date] + [Case Reserve]", "", "Leaves out incurred but not reported claims; with them it is the ultimate loss."],
    ["Loss Adjustment Expense", "손해조사비", "lae; claims handling expense; claims handling costs", "The cost of investigating, handling and settling claims.", "", "Delegated Regulation (EU) 2015/35 Article 31", "Split into allocated expenses, charged to a claim, and unallocated expenses, such as the claims department's running costs."],
    ["Allocated Loss Adjustment Expense", "직접손해조사비", "alae; defence and cost containment; dcc; alae_amt", "Loss adjustment expense that is attributed to an individual claim.", "", "Friedland (2010) chapter 1; Werner and Modlin (2016) chapter 6", "Legal fees and expert reports on a claim are the usual items. Loss Adjustment Expense is the broader term."],
    ["Unallocated Loss Adjustment Expense", "간접손해조사비", "ulae; adjusting and other expense; ulae_amt", "Loss adjustment expense that cannot be attributed to an individual claim.", "", "Friedland (2010) chapter 1; Delegated Regulation (EU) 2015/35 Article 31", "The running cost of the claims department; reserved by a ratio to paid claims."],
  ]],
  ["Recoveries", [
    ["Recovery Type", "회수유형", "rcvy_typ_cd; recovery type code", "A code for the source from which money is recovered on a claim.", "", "", "Subrogation, salvage and a third party's insurer are common sources; reinsurance recoveries are kept apart."],
    ["Subrogation", "대위", "subrogation recovery; subrogated recovery", "The right of an insurer that has paid a claim to take the insured's place in pursuing a third party responsible for the loss.", "", ""],
    ["Salvage", "잔존물", "salvage recovery; salvage value", "Damaged property that passes to the insurer on payment of a claim and is sold to reduce the cost of the claim.", "", "", "A written-off vehicle is the most common salvage."],
  ]],
  ["Injury claims", [
    ["Injury Type", "상해유형", "inj_typ_cd; injury code; injury category", "A code for the kind of bodily injury a claimant suffered.", "", ""],
    ["Personal Injuries Guidelines Band", "인신사고가이드라인등급", "guideline_band_cd; guidelines band; injury band", "A bracket of general damages that Ireland's Personal Injuries Guidelines set for an injury of a given kind and severity.", "", "Personal Injuries Guidelines; Judicial Council Act 2019", "The guidelines replaced the Book of Quantum in 2021."],
    ["Injuries Resolution Board Reference", "상해해결위원회접수번호", "irb_ref; irb reference; piab reference; piab number", "The reference the Injuries Resolution Board gives a personal injury claim made to it for assessment.", "", "Personal Injuries Assessment Board Act 2003; Personal Injuries Resolution Board Act 2022", "The Board was formerly the Personal Injuries Assessment Board."],
    ["Medical Report Date", "의료소견서접수일", "med_rpt_rcvd_dt; medical report received date", "The date on which the insurer received a medical report on a claimant's injury.", "", ""],
    ["Legal Representative Name", "법률대리인명", "representative_nm; solicitor name; claimant solicitor", "The name of the solicitor or firm acting for a claimant.", "", ""],
  ]],
  ["Fraud", [
    ["Special Investigations Unit", "보험사기조사팀", "siu; fraud unit; counter-fraud team", "A unit of an insurer that investigates suspected insurance fraud.", "", ""],
    ["Fraud Referral Indicator", "보험사기의뢰여부", "siu_ref_ind; siu referral; fraud flag", "An indicator of whether a claim has been referred to the special investigations unit.", "", ""],
    ["Investigation Case Identifier", "조사사건번호", "siu_case_id; siu case number; investigation id", "An identifier that distinguishes one fraud investigation from all others.", "", "", "One investigation may link several claims, policies and parties."],
    ["Investigation Outcome", "조사결과", "siu outcome; investigation result", "A code for how a fraud investigation ended.", "", "", "Fraud proven, not proven and closed without finding are common outcomes."],
    ["Law Enforcement Referral Date", "수사의뢰일", "garda_ref_dt; garda referral date; police referral date", "The date on which the insurer reported a suspected fraud to the police.", "", "", "In Ireland, to An Garda Síochána."],
  ]],
  ["Claims metrics", [
    ["Claim Count", "사고건수", "claims reported; number of claims; claim_cnt", "The number of claims reported in a period or arising from one event.", "COUNT([Claim Number])", ""],
    ["Claim Frequency", "사고빈도", "frequency; claims frequency", "The number of claims per year of earned exposure in a period.", "[Claim Count] ÷ [Earned Exposure]", ""],
    ["Claim Severity", "사고심도", "average cost per claim; average claim cost; acpc; claims severity; severity", "The average incurred claims per claim in a period.", "[Incurred Claims] ÷ [Claim Count]", ""],
  ]],
]];
