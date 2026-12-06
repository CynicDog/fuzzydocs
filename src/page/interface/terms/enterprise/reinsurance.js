// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Reinsurance: treaties, layers and retention, the accounts between
// insurer and reinsurer, and reinsurance pricing after Clark's Basics of Reinsurance Pricing.

export const REINSURANCE_AREA = ["Reinsurance", [
  ["Reinsurance contract", [
    ["Reinsurance", "재보험", "ri; outward reinsurance; reinsurance ceded", "Insurance that one insurer buys from another to transfer part of the risks it has written.", "", "Directive 2009/138/EC Article 13"],
    ["Reinsurer", "재보험자", "reinsurance undertaking; reinsurance company; reinsurer_nm", "An undertaking that accepts risks from insurers by reinsurance.", "", "Directive 2009/138/EC Article 13"],
    ["Reinsurer Identifier", "재보험자번호", "reinsurer_id; reinsurer code; reinsurer id", "An identifier that distinguishes one reinsurer from all others in the insurer's records.", "", ""],
    ["Treaty", "특약", "reinsurance treaty; treaty reinsurance; obligatory reinsurance", "A reinsurance contract that covers a defined class of an insurer's business for a period, every risk within its terms being ceded automatically.", "", "", "Facultative reinsurance, by contrast, is placed risk by risk."],
    ["Treaty Identifier", "특약번호", "treaty_id; treaty code; treaty number", "An identifier that distinguishes one reinsurance treaty, or one layer of it, from all others in the insurer's records.", "", "", "Often made of the treaty's kind and its year."],
    ["Treaty Type", "특약유형", "treaty_type; reinsurance type; treaty form", "A code for the form of a reinsurance treaty.", "", "", "Quota share, surplus, per-risk excess of loss and catastrophe excess of loss are common forms."],
    ["Reinsurer Share", "재보험자인수비율", "signed line; written line; ri share; reinsurer percentage; share", "The percentage of a treaty or layer that one reinsurer accepts.", "", "", "The shares of all reinsurers on a treaty add up to 100."],
    ["Quota Share", "비례분할특약", "quota share treaty; qs; quota share reinsurance", "Reinsurance under which the reinsurer takes the same fixed share of the premium and claims of every risk in a class.", "", "", "The reinsurer usually pays a ceding commission toward the cedant's costs."],
    ["Excess of Loss", "초과손해액재보험", "xl; xol; excess of loss treaty; excess of loss reinsurance", "Reinsurance under which the reinsurer pays the part of each loss, or of the losses of each event, above a retention up to a limit.", "", ""],
    ["Catastrophe Excess of Loss", "재해초과손해액재보험", "cat xl; cat xol; catastrophe xl; catastrophe programme", "Excess of loss reinsurance that covers the total of an insurer's losses from one catastrophe event.", "", "", "Defined by an hours clause; usually in several layers."],
  ]],
  ["Layers and retention", [
    ["Layer", "레이어", "reinsurance layer; xl layer", "A band of loss, from an attachment point up to a limit, that one excess of loss contract covers.", "", "", "Written as limit xs attachment point: 20m xs 10m."],
    ["Layer Number", "레이어번호", "layer_no; layer no", "A number that orders the layers of an excess of loss programme from the lowest.", "", ""],
    ["Attachment Point", "부담개시점", "attachment; attachment_eur; excess point; layer deductible", "The amount of loss above which a layer of excess of loss reinsurance begins to pay.", "", "", "For the lowest layer it equals the net retention."],
    ["Net Retention", "보유한도", "retained amount; retained line; own retention; priority; retention", "The part of each risk or loss that an insurer keeps for its own account after reinsurance.", "", "", "Retention, unqualified, means this in an insurer's documents; the share of customers kept is Customer Retention Rate."],
    ["Hours Clause", "시간조항", "event definition; 72-hour clause; hours clause period", "A condition of catastrophe reinsurance that sets the span of time within which losses from one peril count as one event.", "", "", "Commonly 72 hours for windstorm and 168 hours for flood."],
  ]],
  ["Reinsurance accounts", [
    ["Reinsurance Premium", "재보험료", "ceded premium; deposit premium; deposit_premium_eur; minimum and deposit premium; ri premium; outward premium", "The premium an insurer pays a reinsurer for reinsurance.", "", "", "Excess of loss premium is usually paid as a deposit, adjusted at the end of the year."],
    ["Reinstatement Premium", "복원보험료", "reinstatement_premium_eur; rip; reinstatement premium amount", "The premium an insurer pays to restore the limit of an excess of loss layer after the layer has paid a loss.", "", "", "Often one reinstatement at 100% additional premium, in proportion to the limit used."],
    ["Ceding Commission", "출재수수료", "reinsurance commission; ceding_comm_amt; ceding commission rate", "The allowance a reinsurer pays a ceding insurer under proportional reinsurance toward the acquisition and other costs of the business ceded.", "", "IFRS 17 paragraph 86", "A sliding scale commission varies inversely with the loss ratio of the business ceded between a minimum and a maximum. Under IFRS 17 a commission not contingent on claims reduces the reinsurance premium."],
    ["Profit Commission", "이익수수료", "profit share; profit commission rate; prft_comm_amt", "A further commission a reinsurer pays a ceding insurer as a share of the profit on the business ceded after the reinsurer's allowance for its expenses.", "", "", "Calculated after the treaty year closes, often with deficits carried forward."],
    ["Reinsurance Recovery", "재보험회수액", "ri recovery; ri_recoverable; reinsurance recoverable; recovery_eur; reinsurance recoverables", "An amount due to the insurer from its reinsurers on claims it has paid or reserved.", "", "IFRS 17 paragraph 98"],
    ["Bordereau", "보더로", "bordereaux; premium bordereau; claims bordereau; bdx", "A periodic schedule of premiums or claims that one party to a reinsurance or delegated arrangement sends the other.", "", ""],
  ]],
  ["Reinsurance pricing", [
    ["Rate on Line", "한도대비보험료율", "rol; rate_on_line", "The reinsurance premium of a layer as a percentage of its limit.", "[Reinsurance Premium] ÷ [Limit of Indemnity] × 100", "", "Its inverse is the payback period in years."],
    ["Burning Cost", "번잉코스트", "burning cost rate; burn cost; burn_cost_rt", "The losses to a reinsurance layer over past years, adjusted to current conditions or not, as a percentage of the subject premium of those years.", "", "Clark (2014) section 2", "Clark notes the phrase usually means the unadjusted experience; trended and developed, it becomes an experience rate."],
    ["Exposure Rating", "익스포저요율법", "exposure curve rating; first loss scale rating; exposure curve", "The pricing of a reinsurance layer or high limit from the share of each risk's expected loss that falls in the layer, read from a size-of-loss distribution or exposure curve.", "", "Clark (2014) section 2; Bernegger (1997), ASTIN Bulletin 27(1)", "The MBBEFD curves of Bernegger and the Swiss Re curves are common for property."],
    ["Increased Limit Factor", "고액한도계수", "ilf; increased limits factor; ilf_fctr", "The ratio of the limited expected loss at a given policy limit to that at the basic limit.", "", "Werner and Modlin (2016) chapter 11", "ILF(L) = E[X ∧ L] ÷ E[X ∧ B], where E[X ∧ L] is the limited average severity; assumes frequency and expenses do not vary by limit."],
    ["Loss Elimination Ratio", "손해제거율", "ler; deductible loss elimination ratio", "The share of expected ground-up losses that a deductible removes.", "", "Klugman, Panjer and Willmot, Loss Models, chapter 8; Werner and Modlin (2016) chapter 11", "LER(d) = E[X ∧ d] ÷ E[X]; the deductible relativity is 1 - LER(d)."],
    ["Payback Period", "회수기간", "payback; payback years; years to pay back", "The number of years of reinsurance premium a layer needs to pay for one total loss of its limit.", "100 ÷ [Rate on Line]", "", "A 10% rate on line pays back in 10 years. Not the payback of a capital investment."],
  ]],
]];
