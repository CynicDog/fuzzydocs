// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Catastrophe: catastrophe events and their losses, the accumulation
// of exposure, and the output of catastrophe models (Homer and Li).

export const CATASTROPHE_AREA = ["Catastrophe", [
  ["Catastrophe events", [
    ["Catastrophe Event", "재해사고", "cat event; catastrophe; natural catastrophe; nat cat", "A single natural or man-made event that causes many insured losses at once.", "", "", "Windstorm, flood, freeze and a large fire are common catastrophe events of a non-life insurer."],
    ["Catastrophe Event Code", "재해사고코드", "event_cd; event_code; cat code; cat event code", "A code that ties together the claims and reinsurance recoveries arising from one catastrophe event.", "", "", "Usually the event's name, given once the event is declared."],
    ["Gross Loss Estimate", "총손해추정액", "event loss estimate; gross event loss", "The estimated total of insured claims, before reinsurance, arising from one catastrophe event.", "", "", "Revised as claims are reported and settled."],
    ["Net Event Loss", "보유재해손해액", "net loss; net of reinsurance event loss; net event cost", "The loss from one catastrophe event that stays with the insurer after reinsurance recoveries.", "[Gross Loss Estimate] - [Reinsurance Recovery]", "", "Reinstatement premium is often added to it."],
    ["Realistic Disaster Scenario", "현실적재해시나리오", "rds; realistic disaster scenarios; lloyd's rds", "A prescribed catastrophe scenario, defined by peril, place and severity, against which an insurer estimates its gross and net loss.", "", "Lloyd's, Realistic Disaster Scenarios", "A deterministic complement to the probabilistic curves; reinsurance recoveries and reinstatement premium are applied to the gross loss."],
  ]],
  ["Accumulation", [
    ["Accumulation Zone", "집적구역", "accumulation area; cat zone; accumulation_zone", "A geographical area within which insured values are summed to measure the exposure to one catastrophe event.", "", "Delegated Regulation (EU) 2015/35, natural catastrophe risk", "Zones are usually postal code areas or counties, chosen to match the catastrophe model and the reinsurance programme."],
    ["Total Insured Value", "총가입금액", "tiv; total sum insured", "The total of the sums insured of the risks in a portfolio, area or location.", "Σ ([Sum Insured])", ""],
    ["Probable Maximum Loss", "추정최대손실", "pml", "The largest loss an insurer expects from one event at a stated return period or on a stated scenario.", "", "", "The 1-in-200-year loss underlies the Solvency II catastrophe risk."],
  ]],
  ["Catastrophe modelling", [
    ["Catastrophe Model", "재해모델", "cat model; catastrophe modelling; vendor model", "A simulation model that estimates the distribution of insured losses from a peril by combining event hazard, the vulnerability of the exposed property and the financial terms of cover.", "", "Grossi and Kunreuther (2005), Catastrophe Modeling", "Verisk, Moody's RMS and CoreLogic supply the common vendor models; their output is the event loss table and the exceedance probability curves."],
    ["Event Loss Table", "사건손실표", "elt; event loss set", "A table of a catastrophe model's stochastic events, each with its annual rate of occurrence and the mean and spread of the loss it would cause a portfolio.", "", "Homer and Li (2017), CAS E-Forum", "A year loss table instead lists the simulated years event by event, keeping their order and clustering."],
    ["Exceedance Probability Curve", "초과확률곡선", "ep curve; loss exceedance curve; exceedance curve", "A curve giving, for each loss amount, the annual probability that losses exceed it.", "", "Homer and Li (2017), CAS E-Forum", "Read at a probability it gives the probable maximum loss at the return period 1 ÷ probability."],
    ["Occurrence Exceedance Probability", "단일사건초과확률", "oep; oep curve; occurrence ep", "The annual probability that the largest single event loss in a year exceeds a given amount.", "", "Homer and Li (2017), CAS E-Forum section 1.2.1", "Used for per-event catastrophe excess of loss."],
    ["Aggregate Exceedance Probability", "연간누적초과확률", "aep; aep curve; aggregate ep", "The annual probability that the total of all event losses in a year exceeds a given amount.", "", "Homer and Li (2017), CAS E-Forum section 1.2.4", "Used for aggregate covers and for solvency, which looks at the year."],
    ["Average Annual Loss", "연평균손실", "aal; annual average loss; expected annual loss; aal_amt", "The mean annual loss of a portfolio from a peril over a catastrophe model's simulated years.", "", "Homer and Li (2017), CAS E-Forum", "Σ over the events of the event loss table of rate × mean loss; it is the catastrophe pure premium. Not to be confused with an annual aggregate limit."],
    ["Return Period", "재현기간", "recurrence interval; return interval", "The average number of years between events of at least a given size.", "", "", "A 200-year return period is an annual probability of 0.5%."],
  ]],
]];
