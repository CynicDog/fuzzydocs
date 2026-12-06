// SPDX-License-Identifier: Apache-2.0
// The records Kestrelmoor's systems produce, one family at a time, each record made from its own data in the world
// (world/facts.json and world/samples/): what a company's drive fills with between the documents people write.
// - monthly: management accounts and claims MI (.xlsx), underwriting MI (.pptx), Project Larch status (.pdf);
// - per broker and quarter: the commission statement (.xlsx);
// - per claim: its summary or loss adjuster's report (.pdf), its letter to the insured (.docx: acknowledgement and
//   update, settlement, or closure), and the paper that came in with it, scanned (.jpg: a repair estimate, a roofer's
//   invoice) or photographed (.png: the notification form);
// - per policy: its schedule (.pdf), and for household and motor its renewal notice (.pdf);
// - per month: the marine cargo bordereau (.csv); and the claims dashboard, as screenshotted for the monthly pack (.png).
// Each maker returns [path, () => Promise<Buffer>].

import { docx, pptx, xlsx } from "./office.mjs";
import { page } from "./printer.mjs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const eur = (x, dp = 2) => `€${Number(x).toLocaleString("en-IE", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
const eurm = (x) => `€${(x / 1e6).toFixed(1)}m`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const LINES = ["motor", "household", "commercial", "liability", "marine"];
const meta = (title, creator, date, subject = "") => ({ title, creator, created: `${date}T09:00:00Z`, modified: `${date}T17:30:00Z`, subject });
const table = (rows, numeric = []) => `<table><thead><tr>${rows[0].map((h, i) => `<th${numeric.includes(i) ? ' class="n"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c, i) => `<td${numeric.includes(i) ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

/** The monthly packs: management accounts, claims MI, underwriting MI, Project Larch status. */
export function monthly(facts, pr) {
  const out = [], names = Object.fromEntries(LINES.map((k) => [k, facts.portfolios[2025][k].name]));
  facts.monthly2025.forEach((m, i) => {
    const ym = m.month, mname = `${MONTHS[i]} 2025`, issued = addDays(`${ym}-01`, 40).slice(0, 8) + "08";
    const ytd = facts.monthly2025.slice(0, i + 1);
    const sumY = (k, f) => ytd.reduce((a, r) => a + r.byLine[k][f], 0);
    out.push([`02 Finance/Management accounts/${ym} Management accounts.xlsx`, async () => xlsx([
      ["Month", [["Portfolio", "Gross written premium", "Earned premium", "Claims paid", "Movement in incurred", "Open claims at month end"], ...LINES.map((k) => [names[k], m.byLine[k].grossWrittenPremium, m.byLine[k].earnedPremium, m.byLine[k].claimsPaid, m.byLine[k].incurredMovement, m.byLine[k].openClaimsAtMonthEnd])]],
      ["Year to date", [["Portfolio", "Gross written premium", "Earned premium", "Claims paid", "Movement in incurred"], ...LINES.map((k) => [names[k], sumY(k, "grossWrittenPremium"), sumY(k, "earnedPremium"), sumY(k, "claimsPaid"), sumY(k, "incurredMovement")])]],
      ["Notes", [["Note"], [`Management accounts for ${mname}, prepared by Financial Control. Premium excludes the insurance levy and the Insurance Compensation Fund contribution.`], ["Movement in incurred is paid in the month plus the change in case reserves across all accident years; it excludes IBNR, which the Actuarial Function sets quarterly."], ["Figures are unaudited management information."]]],
    ], meta(`Management accounts ${mname}`, "Brian Treacy", issued, "Financial Control"))]);
    out.push([`05 Claims/MI/${ym} Claims MI.xlsx`, async () => xlsx([
      ["Claims by portfolio", [["Portfolio", "Claims notified", "Large claims notified (EUR 250,000 or more)", "Claims paid", "Open claims at month end"], ...LINES.map((k) => [names[k], m.byLine[k].claimsNotified, m.byLine[k].largeClaimsNotified, m.byLine[k].claimsPaid, m.byLine[k].openClaimsAtMonthEnd])]],
      ["Year to date", [["Portfolio", "Claims notified", "Large claims notified", "Claims paid"], ...LINES.map((k) => [names[k], sumY(k, "claimsNotified"), sumY(k, "largeClaimsNotified"), sumY(k, "claimsPaid")])]],
    ], meta(`Claims MI ${mname}`, "Darren Coughlan", issued, "Claims MI"))]);
    out.push([`04 Underwriting/MI/${ym} Underwriting MI.pptx`, async () => pptx([
      { title: `Underwriting MI: ${mname}`, subtitle: "Underwriting Committee pack · Laura Fennelly" },
      { title: "Gross written premium by portfolio", bullets: [`Month: ${eurm(LINES.reduce((a, k) => a + m.byLine[k].grossWrittenPremium, 0))}`, `Year to date: ${eurm(LINES.reduce((a, k) => a + sumY(k, "grossWrittenPremium"), 0))}`], table: [["Portfolio", "Month", "Year to date"], ...LINES.map((k) => [names[k], eur(m.byLine[k].grossWrittenPremium, 0), eur(sumY(k, "grossWrittenPremium"), 0)])], notes: "Premium excludes levies. Motor includes the rate change from 1 July." },
      { title: "Earned premium and claims notified", table: [["Portfolio", "Earned (month)", "Claims notified (month)", "Claims per €1m earned"], ...LINES.map((k) => [names[k], eur(m.byLine[k].earnedPremium, 0), String(m.byLine[k].claimsNotified), (m.byLine[k].claimsNotified / (m.byLine[k].earnedPremium / 1e6)).toFixed(1)])], notes: "Claims per million earned is a frequency proxy for the committee; the actuarial frequency on exposure is in the quarterly experience pack." },
      { title: "For the committee", bullets: [i === 1 ? "Storm Fennick dominates household and commercial notifications this month." : i === 6 ? "First month of the motor rate change: watch retention." : "No referral above authority outstanding at month end.", "Large claims notified this month are listed in the Claims MI."] },
    ], meta(`Underwriting MI ${mname}`, "Laura Fennelly", issued, "Underwriting Committee"))]);
    const evm = facts.projectLarch.months.find((x) => x.month === ym);
    if (evm) {
      const rag = evm.cpi >= 0.98 && evm.spi >= 0.98 ? "Green" : evm.cpi >= 0.93 && evm.spi >= 0.93 ? "Amber" : "Red";
      out.push([`09 IT and data/Project Larch/Status/${ym} Project Larch status.pdf`, () => pr.pdf(page(`Project Larch: status at ${mname}`, `<p>Programme Director: Saoirse Quigley. Vendor: Tessellate Core Systems Ltd. Budget at completion €${(facts.projectLarch.bac / 1000).toFixed(1)}m.</p>` +
        `<h2>Earned value (EUR thousands, cumulative)</h2>${table([["Measure", "Value"], ["Planned value (PV)", evm.pv.toLocaleString("en-IE")], ["Earned value (EV)", evm.ev.toLocaleString("en-IE")], ["Actual cost (AC)", evm.ac.toLocaleString("en-IE")], ["Cost performance index (CPI)", evm.cpi.toFixed(2)], ["Schedule performance index (SPI)", evm.spi.toFixed(2)], ["Estimate at completion", evm.eac.toLocaleString("en-IE")]], [1])}` +
        `<h2>Overall status: ${rag}</h2><p>${rag === "Red" ? "Cost and schedule are both behind plan; the Steering Committee is asked to note the revised go-live and the extension cost." : rag === "Amber" ? "Behind plan on cost or schedule within tolerance; recovery actions are in train." : "On plan."}</p><p class="small">Earned value is measured on the plan of record approved in April 2024; percentages complete are signed off by workstream leads.</p>`, { meta: `Steering Committee · ${longDate(issued)}` }), { footer: `Project Larch status ${ym}` })]);
    }
    /* the claims dashboard, screenshotted for the pack every second month */
    if (i % 2 === 1) out.push([`05 Claims/MI/Dashboards/${ym} Claims dashboard.png`, () => pr.image(dashboard(m, mname), { width: 1280, height: 800 })]);
  });
  return out;
}

function dashboard(m, mname) {
  const max = Math.max(...LINES.map((k) => m.byLine[k].claimsNotified), 1);
  const bars = LINES.map((k, i) => { const h = Math.round((m.byLine[k].claimsNotified / max) * 220); return `<g transform="translate(${60 + i * 120},0)"><rect x="0" y="${260 - h}" width="70" height="${h}" fill="#2E5395"/><text x="35" y="${252 - h}" text-anchor="middle" font-size="14">${m.byLine[k].claimsNotified.toLocaleString("en-IE")}</text><text x="35" y="282" text-anchor="middle" font-size="12">${esc({ motor: "Motor", household: "Household", commercial: "Commercial", liability: "Liability", marine: "Marine" }[k])}</text></g>`; }).join("");
  const tiles = [["Claims notified", LINES.reduce((a, k) => a + m.byLine[k].claimsNotified, 0).toLocaleString("en-IE")], ["Claims paid", eurm(LINES.reduce((a, k) => a + m.byLine[k].claimsPaid, 0))], ["Open at month end", LINES.reduce((a, k) => a + m.byLine[k].openClaimsAtMonthEnd, 0).toLocaleString("en-IE")], ["Large claims notified", String(LINES.reduce((a, k) => a + m.byLine[k].largeClaimsNotified, 0))]];
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;font:14px "Segoe UI",Arial,sans-serif;background:#f3f2f1;color:#252423}header{background:#1F3864;color:#fff;padding:14px 24px;font-size:18px}main{padding:20px 24px;display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.tile{background:#fff;padding:14px;border-radius:4px;box-shadow:0 1px 2px #0002}.tile b{display:block;font-size:28px;margin-top:6px;color:#1F3864}.chart{grid-column:1/-1;background:#fff;padding:14px;border-radius:4px;box-shadow:0 1px 2px #0002}</style></head><body><header>Claims dashboard · ${esc(mname)} · Kestrelmoor Insurance</header><main>${tiles.map(([k, v]) => `<div class="tile">${esc(k)}<b>${esc(v)}</b></div>`).join("")}<div class="chart"><div>Claims notified by portfolio</div><svg width="700" height="300">${bars}</svg></div></main></body></html>`;
}

/** Each broker's commission statement, each quarter. */
export function brokerStatements(samples, facts) {
  const out = [], by = new Map();
  for (const r of samples["broker-statements"]) { const k = `${r.quarter}|${r.broker}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  for (const [k, rows] of by) {
    const [q, broker] = k.split("|"), country = facts.extracts.brokers.find((b) => b.name === broker).country;
    const issued = { "2025Q1": "2025-04-10", "2025Q2": "2025-07-10", "2025Q3": "2025-10-10", "2025Q4": "2026-01-12" }[q];
    out.push([`${country === "NL" ? "11 Netherlands branch/Broker statements" : "10 Distribution and products/Broker statements"}/${q}/${broker} - commission statement ${q}.xlsx`, async () => xlsx([
      ["Statement", [["Portfolio", "Gross written premium (EUR)", "Commission rate", "Commission (EUR)"], ...rows.map((r) => [r.portfolio, r.grossWrittenPremium, { pct: r.commissionRate }, r.commission]), ["Total", rows.reduce((a, r) => a + r.grossWrittenPremium, 0), "", rows.reduce((a, r) => a + r.commission, 0)]]],
      ["Terms", [["Term"], [`Commission statement for ${broker}, ${q.replace("2025Q", "quarter ")} 2025, under the terms of business agreement.`], ["Commission is paid on premium received; premium excludes the insurance levy and the Insurance Compensation Fund contribution."], ["Queries to distribution@kestrelmoor.example within 30 days of this statement."]]],
    ], meta(`${broker}: commission statement ${q}`, "Méabh Corrigan", issued, "Distribution"))]);
  }
  return out;
}

/** A claim's file: its report, its letter, the paper that came in with it. */
export function claimFiles(samples, pr) {
  const out = [];
  for (const c of samples.claims) {
    const folder = `05 Claims/Claim files/${c.claim}`, last = c.payments[c.payments.length - 1];
    const addr = [c.address.line1, c.address.town, c.address.county, c.address.eircode].join(", ");
    const reserves = [["Date", "Case reserve estimate"], ...c.reserves.map((r) => [r.date, eur(r.estimate)])];
    const pays = [["Date", "Payment"], ...c.payments.map((p) => [p.date, eur(p.amount)])];
    const reportTitle = c.adjuster ? `Loss adjuster's report: ${c.claim}` : `Claim summary: ${c.claim}`;
    const reportDate = c.adjuster ? addDays(c.reported, 21) : addDays(c.reported, 10);
    out.push([`${folder}/${c.adjuster ? "Loss adjuster report" : "Claim summary"} ${c.claim}.pdf`, () => pr.pdf(page(reportTitle,
      `<div class="box">${table([["Insured", c.insured], ["Policy", c.policy], ["Portfolio", c.portfolio], ["Risk address", addr], ["Date of loss", longDate(c.occurred)], ["Notified", longDate(c.reported)], ["Cause", c.cause], ...(c.event ? [["Event", c.event === "STORM-FENNICK" ? "Storm Fennick, 3–4 February 2025" : "Container fire, Port of Rotterdam, 19 August 2025"]] : []), ...(c.vehicle ? [["Vehicle", `${c.vehicle.make}, ${c.vehicle.registration}`]] : []), ...(c.thirdParty ? [["Third party", c.thirdParty]] : []), ["Handler", c.handler], ...(c.adjuster ? [["Loss adjuster", c.adjuster]] : [])])}</div>` +
      `<h2>Circumstances</h2><p>${esc(circumstances(c))}</p><h2>Reserve history</h2>${table(reserves, [1])}${c.payments.length ? `<h2>Payments to ${longDate("2025-12-31")}</h2>${table(pays, [1])}` : ""}` +
      `<h2>Position at 31 December 2025</h2>${table([["Paid to date", eur(c.paidToDate)], ["Case reserve", eur(c.caseReserve)], ["Incurred", eur(c.incurred)], ["Reinsurance recoverable", eur(c.reinsuranceRecovery)], ["Status", c.status]], [1])}` +
      (c.adjuster ? `<h2>Recommendation</h2><p>${c.status === "Open" ? "Reserve to be held at the current estimate pending final accounts; next report within 30 days." : "Claim concluded on the basis of the agreed adjustment; no further action recommended."}</p><div class="sig">${esc(c.adjuster)}</div>` : ""),
      { meta: `${c.adjuster ? c.adjuster : "Kestrelmoor Claims"} · ${longDate(reportDate)}`, branch: c.line === "marine" ? "Netherlands branch" : "" }), { footer: c.claim, classification: "Confidential: claim file" })]);
    /* the letter: settlement, closure without payment, or an update while open */
    const kind = c.status === "Open" ? "Update" : c.status === "Closed (nil)" ? "Closure" : "Settlement";
    const letterDate = kind === "Update" ? "2025-12-12" : c.closed || last?.date || c.reported;
    const salutation = /Ltd|B\.V\.|DAC/.test(c.insured) ? "Dear Sir or Madam" : `Dear ${c.insured.split(" ")[0]}`;
    const body = kind === "Settlement" ? [`We are pleased to confirm settlement of your claim for ${c.cause.toLowerCase()} on ${longDate(c.occurred)}.`, `The total paid under the claim is ${eur(c.paidToDate)}${c.payments.length > 1 ? `, in ${c.payments.length} payments, the last on ${longDate(last.date)}` : ""}, by credit transfer to the account you gave us.`, "If you are not satisfied with how we handled your claim, you can make a complaint to us at complaints@kestrelmoor.example. If you remain dissatisfied, you may refer the matter to the Financial Services and Pensions Ombudsman."]
      : kind === "Closure" ? [`We have now closed your claim for ${c.cause.toLowerCase()} on ${longDate(c.occurred)} without payment.`, "This is because the loss, as assessed, fell within your policy excess or was not covered by the policy. The reasons are set out in our earlier correspondence, which we enclose again.", "If you disagree with this decision you may ask us to review it, or make a complaint to complaints@kestrelmoor.example. You may also refer the matter to the Financial Services and Pensions Ombudsman."]
      : [`We write with an update on your claim for ${c.cause.toLowerCase()} on ${longDate(c.occurred)}.`, `${c.payments.length ? `We have paid ${eur(c.paidToDate)} to date. ` : ""}We are waiting for ${c.kind === "injury" ? "the medical report and the Injuries Resolution Board's assessment" : c.adjuster ? "the loss adjuster's final report" : "the final repair accounts"}, and we will write to you again within 20 business days.`, "If anything about your circumstances has changed, please tell your claims handler."];
    out.push([`${folder}/${kind} letter ${c.claim}.docx`, async () => docx([["p", "Kestrelmoor Insurance DAC, 4 Gannet Quay, Dublin 2"], ["p", longDate(letterDate)], ["p", [c.insured, c.address.line1, c.address.town, c.address.eircode].join("\n")], ["p", `**Your claim ${c.claim} · Policy ${c.policy}**`], ["p", salutation], ...body.map((t) => ["p", t]), ["p", "Yours sincerely"], ["p", `${c.handler}\nClaims Handler, Kestrelmoor Insurance`]], { ...meta(`${kind} letter ${c.claim}`, c.handler, letterDate, "Claim correspondence"), classification: "Confidential" })]);
    /* the paper that came in: a repair estimate or roofer's invoice scanned, else the notification form photographed */
    if (c.repairer) out.push([`${folder}/Scan - ${c.line === "motor" ? "repair estimate" : "invoice"} ${c.repairer}.jpg`, () => pr.image(invoiceHtml(c), { scan: true, skew: (c.claim.charCodeAt(c.claim.length - 1) % 7) / 10 - 0.3 })]);
    else out.push([`${folder}/Claim notification form ${c.claim}.png`, () => pr.image(formHtml(c), { width: 1240, height: 1600 })]);
  }
  return out;
}

const circumstances = (c) => c.event === "STORM-FENNICK" ? `Wind damage during Storm Fennick on the night of 3 to 4 February 2025. ${c.line === "commercial" ? "Roof covering and cladding lifted on the windward elevation; water entered the premises and damaged stock." : "Slates and ridge tiles were dislodged and rain entered the attic and upper rooms."} The damage is consistent with the event.`
  : c.event === "RTM-CONTAINER-FIRE" ? "Fire in a container stack at a terminal in the Waalhaven, Port of Rotterdam, on 19 August 2025, starting in a neighbouring container whose lithium-ion batteries were misdeclared as general cargo. The insured's consignment of consumer electronics was damaged by fire, heat and water."
  : c.kind === "injury" ? `The claimant alleges ${c.cause.toLowerCase()} arising from a road traffic accident. Liability is under review; the claim proceeds through the Injuries Resolution Board.`
  : `${c.cause} reported by the insured. The loss was assessed against the policy cover and excess.`;

function invoiceHtml(c) {
  const lines = c.line === "motor" ? [["Panel and paint, front offside", 0.42], ["Parts: bumper, headlamp unit, wing", 0.38], ["Labour", 0.14], ["Courtesy car (days)", 0.06]] : [["Strip and re-slate damaged roof area", 0.55], ["Replace ridge tiles and flashing", 0.2], ["Scaffolding", 0.15], ["Internal ceiling repair", 0.1]];
  const total = Math.max(c.paidToDate, c.incurred, 1500) * 0.98, net = total / 1.135;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font:15px "Courier New",monospace;color:#111}h1{font:700 26px Arial;margin:0}table{width:100%;border-collapse:collapse;margin:18px 0}td{border-bottom:1px solid #999;padding:6px 4px}td.n{text-align:right}</style></head><body><h1>${esc(c.repairer)}</h1><p>VAT No. IE${(9000000 + c.claim.length * 13).toString().slice(0, 7)}X · Tel. on request</p><p><b>${c.line === "motor" ? "REPAIR ESTIMATE" : "INVOICE"}</b> No. ${c.claim.slice(-6)}-${c.reported.slice(5, 7)}<br>Date: ${longDate(addDays(c.reported, 6))}</p><p>To: Kestrelmoor Insurance DAC, claims department<br>Re: claim ${esc(c.claim)} · ${esc(c.insured)}${c.vehicle ? ` · ${esc(c.vehicle.make)} ${esc(c.vehicle.registration)}` : ` · ${esc(c.address.line1)}, ${esc(c.address.town)}`}</p><table>${lines.map(([t, s]) => `<tr><td>${esc(t)}</td><td class="n">${eur(net * s)}</td></tr>`).join("")}<tr><td>Subtotal</td><td class="n">${eur(net)}</td></tr><tr><td>VAT 13.5%</td><td class="n">${eur(total - net)}</td></tr><tr><td><b>Total</b></td><td class="n"><b>${eur(total)}</b></td></tr></table><p>Payment terms: 30 days. Thank you for your business.</p></body></html>`;
}

function formHtml(c) {
  const field = (k, v) => `<div class="f"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font:17px Arial,sans-serif;margin:40px;color:#222}h1{color:#1F3864;font-size:28px;margin:0 0 4px}.f{display:flex;border-bottom:1px solid #bbb;padding:10px 0}.f span{width:300px;color:#555}.f b{font-weight:600}.box{border:2px solid #1F3864;padding:16px;margin-top:20px}</style></head><body><h1>Kestrelmoor Insurance · Claim notification</h1><p>Received ${longDate(c.reported)} · reference ${esc(c.claim)}</p>` +
    field("Policy number", c.policy) + field("Policyholder", c.insured) + field("Address", `${c.address.line1}, ${c.address.town}`) + field("Postal code", c.address.eircode) + field("Date of incident", longDate(c.occurred)) + field("What happened", c.cause) + (c.vehicle ? field("Vehicle", `${c.vehicle.make}, ${c.vehicle.registration}`) : "") + (c.thirdParty ? field("Other party", c.thirdParty) : "") +
    `<div class="box">I declare that the information given is true and complete to the best of my knowledge.<br><br>Signed: ____________________ &nbsp; Date: ${esc(c.reported)}</div></body></html>`;
}

/** Each policy's schedule, and for household and motor the renewal notice for 2026. */
export function policyDocs(samples, pr) {
  const out = [];
  for (const p of samples.policies) {
    const addr = [p.address.line1, p.address.town, p.address.county, p.address.eircode].join(", ");
    const covers = [["Cover", "Sum insured or limit", "Excess"], ...p.covers.map((c) => [c.cover, eur(c.sumInsured, 0), c.excess ? eur(c.excess, 0) : "Nil"])];
    const folder = `10 Distribution and products/Policy documents/${p.portfolio}`;
    out.push([`${folder}/${p.policy} schedule.pdf`, () => pr.pdf(page(`Policy schedule: ${p.portfolio}`,
      table([["Policy number", p.policy], ["Policyholder", p.policyholder], ["Address", addr], ["Period of insurance", `${longDate(p.inception)} to ${longDate(p.expiry)}, both days inclusive`], ["Intermediary", p.broker || "Kestrelmoor Insurance (direct)"], ...(p.nace ? [["Business (NACE Rev. 2)", p.nace]] : []), ...(p.vehicle ? [["Vehicle", `${p.vehicle.make}, ${p.vehicle.registration}`], ["No claims discount", `${p.vehicle.ncdYears} years`], ["Drivers", String(p.vehicle.drivers)]] : [])]) +
      `<h2>Cover</h2>${table(covers, [1, 2])}<h2>Premium</h2>${table([["Premium", eur(p.premium)], ...(p.levy ? [["Insurance levy (3%)", eur(p.levy)], ["Insurance Compensation Fund contribution (2%)", eur(p.insuranceCompensationFund)]] : []), ["Total payable", eur(p.premium + p.levy + p.insuranceCompensationFund)]], [1])}` +
      `<p class="small">This schedule forms part of your policy and must be read with the policy wording and any endorsements. Please check it carefully and tell us at once if anything is wrong.</p>`,
      { meta: `Issued ${longDate(p.inception)}`, branch: p.line === "marine" ? "Netherlands branch" : "" }), { footer: p.policy, classification: "Policy document" })]);
    if (p.line === "household" || p.line === "motor") {
      const renewal = addDays(p.expiry, 1), notice = addDays(p.expiry, -24), prev = p.premium + p.levy + p.insuranceCompensationFund, next = p.renewalPremium2026 * 1.05;
      out.push([`${folder}/Renewal notices/${p.policy} renewal notice 2026.pdf`, () => pr.pdf(page("Your renewal notice",
        `<p>${esc(p.policyholder)}<br>${esc(p.address.line1)}<br>${esc(p.address.town)}<br>${esc(p.address.eircode)}</p><p>Your ${esc(p.portfolio.toLowerCase())} policy ${esc(p.policy)} renews on ${longDate(renewal)}.</p>` +
        table([["", "Last year", "This year"], ["Premium", eur(p.premium), eur(p.renewalPremium2026)], ["Levy and Insurance Compensation Fund", eur(p.levy + p.insuranceCompensationFund), eur(p.renewalPremium2026 * 0.05)], ["Total", eur(prev), eur(next)]], [1, 2]) +
        `<p>Your premium has ${next >= prev ? "increased" : "decreased"} by ${eur(Math.abs(next - prev))}. ${p.line === "motor" ? "Motor premiums reflect rising repair and claims costs across the market." : "Premiums in some western counties reflect the cost of recent storm claims."}</p><p>The price you are offered at renewal is no higher than we would offer a new customer with the same details. If you do not want to renew, please contact us before ${longDate(renewal)}.</p>`,
        { meta: `Issued ${longDate(notice)}` }), { footer: `${p.policy} renewal`, classification: "Customer communication" })]);
    }
  }
  return out;
}

/** The marine cargo bordereau, month by month. */
export function bordereaux(samples) {
  const csv = (rows) => rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n";
  return Object.entries(samples["marine-bordereaux"]).map(([ym, rows]) => [`11 Netherlands branch/Bordereaux/${ym} Marine cargo bordereau.csv`, async () => Buffer.from(csv([["certificate", "broker", "sailing_date", "port_of_loading_locode", "port_of_discharge_locode", "hs_code", "goods", "incoterm", "sum_insured_eur", "rate", "premium_eur"], ...rows.map((r) => [r.certificate, r.broker, r.sailing, r.from, r.to, `HS ${r.hs}`, r.goods, r.incoterm, r.sumInsured, r.rate, r.premium])]))]);
}
