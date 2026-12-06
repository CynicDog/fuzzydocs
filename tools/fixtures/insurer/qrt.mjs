// SPDX-License-Identifier: Apache-2.0
// The Solvency II public disclosure templates of Kestrelmoor's SFCR, laid out as Implementing Regulation (EU) 2023/895
// lays them out (row and column codes and labels from its Annex I; amounts in thousands of euro, Article 1), filled
// from world/facts.json. Only the rows and columns a non-life direct writer of lines 4 to 8 fills are drawn; the codes
// skipped are blank in its real templates too.

const k = (v) => Math.round(v / 1000);
const pct = (v) => Math.round(v * 10000) / 100;

/** S.02.01.02 Balance sheet, column C0010 Solvency II value. */
function s020102(sv) {
  const b = sv.balanceSheet, invest = b.governmentBonds + b.corporateBonds + b.collectiveInvestmentUndertakings;
  return [
    ["S.02.01.02", "Balance sheet", "", "C0010"], ["", "", "", "Solvency II value"], ["", "Assets", "", ""],
    ["R0030", "Intangible assets", "", k(b.intangibleAssets)], ["R0040", "Deferred tax assets", "", 0], ["R0060", "Property, plant & equipment held for own use", "", k(b.propertyPlantAndEquipmentForOwnUse)],
    ["R0070", "Investments (other than assets held for index-linked and unit-linked contracts)", "", k(invest)], ["R0130", "Bonds", "", k(b.governmentBonds + b.corporateBonds)], ["R0140", "Government Bonds", "", k(b.governmentBonds)], ["R0150", "Corporate Bonds", "", k(b.corporateBonds)], ["R0180", "Collective Investments Undertakings", "", k(b.collectiveInvestmentUndertakings)],
    ["R0270", "Reinsurance recoverables from:", "", k(b.reinsuranceRecoverables)], ["R0280", "Non-life and health similar to non-life", "", k(b.reinsuranceRecoverables)], ["R0290", "Non-life excluding health", "", k(b.reinsuranceRecoverables)],
    ["R0410", "Cash and cash equivalents", "", k(b.cashAndCashEquivalents)], ["R0420", "Any other assets, not elsewhere shown", "", k(b.otherAssets)], ["R0500", "Total assets", "", k(b.totalAssets)],
    ["", "Liabilities", "", ""],
    ["R0510", "Technical provisions – non-life", "", k(b.technicalProvisionsNonLife)], ["R0520", "Technical provisions – non-life (excluding health)", "", k(b.technicalProvisionsNonLife)], ["R0540", "Best Estimate", "", k(b.bestEstimate)], ["R0550", "Risk margin", "", k(b.riskMargin)],
    ["R0780", "Deferred tax liabilities", "", k(b.deferredTaxLiabilities)], ["R0810", "Financial liabilities other than debts owed to credit institutions", "", k(b.financialLiabilities)], ["R0880", "Any other liabilities, not elsewhere shown", "", k(b.otherLiabilities)],
    ["R0900", "Total liabilities", "", k(b.totalLiabilities)], ["R1000", "Excess of assets over liabilities", "", k(b.excessOfAssetsOverLiabilities)],
  ];
}

/* the lines Kestrelmoor writes: S.05.01.02's columns, and S.17.01.02's, shifted by one */
const LOBS = [["Motor vehicle liability insurance", "C0040", "C0050"], ["Other motor insurance", "C0050", "C0060"], ["Marine, aviation and transport insurance", "C0060", "C0070"], ["Fire and other damage to property insurance", "C0070", "C0080"], ["General liability insurance", "C0080", "C0090"]];

/** S.05.01.02 Premiums, claims and expenses by line of business (non-life, direct business). */
function s050102(by) {
  const L = by.lines, cols = LOBS.map(([n]) => L[n]);
  const row = (code, label, f) => { const v = cols.map(f); return [code, label, ...v.map(k), k(v.reduce((a, b) => a + b, 0))]; };
  return [
    ["S.05.01.02", "Premiums, claims and expenses by line of business", ...LOBS.map(([, c]) => c), "C0200"], ["", "", ...LOBS.map(([n]) => n), "Total"],
    ["", "Premiums written", "", "", "", "", "", ""],
    row("R0110", "Gross - Direct Business", (x) => x.premiumsWrittenGross), row("R0140", "Reinsurers' share", (x) => x.premiumsWrittenReinsurersShare), row("R0200", "Net", (x) => x.premiumsWrittenGross - x.premiumsWrittenReinsurersShare),
    ["", "Premiums earned", "", "", "", "", "", ""],
    row("R0210", "Gross - Direct Business", (x) => x.premiumsEarnedGross), row("R0240", "Reinsurers' share", (x) => x.premiumsEarnedReinsurersShare), row("R0300", "Net", (x) => x.premiumsEarnedGross - x.premiumsEarnedReinsurersShare),
    ["", "Claims incurred", "", "", "", "", "", ""],
    row("R0310", "Gross - Direct Business", (x) => x.claimsIncurredGross), row("R0340", "Reinsurers' share", (x) => x.claimsIncurredReinsurersShare), row("R0400", "Net", (x) => x.claimsIncurredGross - x.claimsIncurredReinsurersShare),
    row("R0550", "Expenses incurred", (x) => x.expensesIncurred), ["R1200", "Balance - other technical expenses/income", "", "", "", "", "", 0], row("R1300", "Total expenses", (x) => x.expensesIncurred),
  ];
}

/** S.17.01.02 Non-life technical provisions: Kestrelmoor's portfolios mapped to the lines, the risk margin shared by net best estimate. */
function s170102(sv, by) {
  const be = sv.bestEstimateByLine, mvl = by.motorVehicleLiabilityShareOfMotorClaims;
  const parts = { "Motor vehicle liability insurance": [["motor", mvl]], "Other motor insurance": [["motor", 1 - mvl]], "Marine, aviation and transport insurance": [["marine", 1]], "Fire and other damage to property insurance": [["household", 1], ["commercial", 1]], "General liability insurance": [["liability", 1]] };
  const recShare = (line) => be[line].reinsuranceRecoverable / Math.max(1, be[line].claimsProvision + be[line].premiumProvision);
  const cols = LOBS.map(([n]) => { const ps = parts[n]; const g = (f) => ps.reduce((a, [line, sh]) => a + f(line) * sh, 0); const premG = g((l) => be[l].premiumProvision), clmG = g((l) => be[l].claimsProvision), premR = g((l) => be[l].premiumProvision * recShare(l)), clmR = g((l) => be[l].claimsProvision * recShare(l)); return { premG, premR, clmG, clmR }; });
  const netTotal = cols.reduce((a, c) => a + c.premG + c.clmG - c.premR - c.clmR, 0);
  for (const c of cols) c.rm = sv.riskMargin * ((c.premG + c.clmG - c.premR - c.clmR) / netTotal);
  const row = (code, label, f) => { const v = cols.map(f); return [code, label, ...v.map(k), k(v.reduce((a, b) => a + b, 0))]; };
  return [
    ["S.17.01.02", "Non-life Technical Provisions", ...LOBS.map(([, , c]) => c), "C0180"], ["", "", ...LOBS.map(([n]) => n), "Total Non-Life obligation"],
    ["R0010", "Technical provisions calculated as a whole", 0, 0, 0, 0, 0, 0],
    ["", "Best estimate: Premium provisions", "", "", "", "", "", ""],
    row("R0060", "Gross", (c) => c.premG), row("R0140", "Total recoverable from reinsurance/SPV and Finite Re after the adjustment for expected losses due to counterparty default", (c) => c.premR), row("R0150", "Net Best Estimate of Premium Provisions", (c) => c.premG - c.premR),
    ["", "Best estimate: Claims provisions", "", "", "", "", "", ""],
    row("R0160", "Gross", (c) => c.clmG), row("R0240", "Total recoverable from reinsurance/SPV and Finite Re after the adjustment for expected losses due to counterparty default", (c) => c.clmR), row("R0250", "Net Best Estimate of Claims Provisions", (c) => c.clmG - c.clmR),
    row("R0260", "Total Best estimate - gross", (c) => c.premG + c.clmG), row("R0270", "Total Best estimate - net", (c) => c.premG + c.clmG - c.premR - c.clmR), row("R0280", "Risk margin", (c) => c.rm),
    row("R0320", "Technical provisions - total", (c) => c.premG + c.clmG + c.rm), row("R0330", "Recoverable from reinsurance contract/SPV and Finite Re after the adjustment for expected losses due to counterparty default - total", (c) => c.premR + c.clmR), row("R0340", "Technical provisions minus recoverables from reinsurance/SPV and Finite Re - total", (c) => c.premG + c.clmG + c.rm - c.premR - c.clmR),
  ];
}

/** S.23.01.01 Own funds: all Tier 1 unrestricted (ordinary shares and the reconciliation reserve). */
function s230101(sv, f) {
  const b = sv.balanceSheet, sc = f.balanceSheet[2025].shareCapital, sp = f.balanceSheet[2025].sharePremium, rr = b.excessOfAssetsOverLiabilities - sc - sp;
  return [
    ["S.23.01.01", "Own funds", "C0010", "C0020"], ["", "", "Total", "Tier 1 - unrestricted"],
    ["R0010", "Ordinary share capital (gross of own shares)", k(sc), k(sc)], ["R0030", "Share premium account related to ordinary share capital", k(sp), k(sp)], ["R0130", "Reconciliation reserve", k(rr), k(rr)],
    ["R0290", "Total basic own funds after deductions", k(sv.ownFunds), k(sv.ownFunds)], ["R0500", "Total available own funds to meet the SCR", k(sv.ownFunds), k(sv.ownFunds)], ["R0510", "Total available own funds to meet the MCR", k(sv.ownFunds), k(sv.ownFunds)],
    ["R0540", "Total eligible own funds to meet the SCR", k(sv.ownFunds), k(sv.ownFunds)], ["R0550", "Total eligible own funds to meet the MCR", k(sv.ownFunds), k(sv.ownFunds)],
    ["R0580", "SCR", k(sv.scr), ""], ["R0600", "MCR", k(sv.mcr), ""], ["R0620", "Ratio of Eligible own funds to SCR", pct(sv.solvencyRatio), ""], ["R0640", "Ratio of Eligible own funds to MCR", pct(sv.mcrRatio), ""],
    ["", "Reconciliation reserve", "C0060", ""],
    ["R0700", "Excess of assets over liabilities", k(b.excessOfAssetsOverLiabilities), ""], ["R0710", "Own shares (held directly and indirectly)", 0, ""], ["R0720", "Foreseeable dividends, distributions and charges", 0, ""], ["R0730", "Other basic own fund items", k(sc + sp), ""], ["R0760", "Reconciliation reserve", k(rr), ""],
  ];
}

/** S.25.01.21 SCR for undertakings on the standard formula. */
function s252101(sv) {
  const m = sv.scrModules, sumModules = m.market + m.counterpartyDefault + m.nonLifeUnderwriting;
  return [
    ["S.25.01.21", "Solvency Capital Requirement - for undertakings on Standard Formula", "C0110"], ["", "", "Gross solvency capital requirement"],
    ["R0010", "Market risk", k(m.market)], ["R0020", "Counterparty default risk", k(m.counterpartyDefault)], ["R0030", "Life underwriting risk", 0], ["R0040", "Health underwriting risk", 0], ["R0050", "Non-life underwriting risk", k(m.nonLifeUnderwriting)],
    ["R0060", "Diversification", k(m.basicScr - sumModules)], ["R0070", "Intangible asset risk", 0], ["R0100", "Basic Solvency Capital Requirement", k(m.basicScr)],
    ["", "Calculation of Solvency Capital Requirement", "C0100"],
    ["R0130", "Operational risk", k(m.operational)], ["R0140", "Loss-absorbing capacity of technical provisions", 0], ["R0150", "Loss-absorbing capacity of deferred taxes", k(m.lossAbsorbingCapacityOfDeferredTaxes)],
    ["R0200", "Solvency Capital Requirement excluding capital add-on", k(sv.scr)], ["R0210", "Capital add-on already set", 0], ["R0220", "Solvency capital requirement", k(sv.scr)],
  ];
}

/** S.28.01.01 MCR, the overall calculation. */
function s280101(sv) {
  return [
    ["S.28.01.01", "Minimum Capital Requirement - Only life or only non-life insurance or reinsurance activity", "C0070"],
    ["R0300", "Linear MCR", k(sv.mcrLinear)], ["R0310", "SCR", k(sv.scr)], ["R0320", "MCR cap", k(sv.scr * 0.45)], ["R0330", "MCR floor", k(sv.scr * 0.25)], ["R0340", "Combined MCR", k(sv.mcr)], ["R0400", "Minimum Capital Requirement", k(sv.mcr)],
  ];
}

/** The templates of the year, as sheets for the xlsx writer: [name, rows]. */
export function qrtSheets(facts, y = 2025) {
  const sv = facts.solvency[y], by = facts.premiumsClaimsExpensesByLob[y];
  return [["S.02.01.02", s020102(sv)], ["S.05.01.02", s050102(by)], ["S.17.01.02", s170102(sv, by)], ["S.23.01.01", s230101(sv, facts)], ["S.25.01.21", s252101(sv)], ["S.28.01.01", s280101(sv)]];
}
