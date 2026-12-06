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
// Each maker returns [path, () => Promise<Buffer>]. Each takes a language, "en" (the default) or "ko": the Korean
// edition's records are the same records, their folders, names, headings and letters in Korean (the words in
// tools/fixtures/insurer/text-ko.mjs, the rules in fixtures/insurer/ko/WRITING.ko.md).

import { docx, pptx, xlsx } from "./office.mjs";
import { KOREAN_FONTS, page } from "./printer.mjs";
import { CAUSE, COVER, GOODS, koDate, koEur, koMan, koMonth, LINE, LINE_SHORT, PORTFOLIO, STATUS } from "./text-ko.mjs";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const eur = (x, dp = 2) => `€${Number(x).toLocaleString("en-IE", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
const eurm = (x) => `€${(x / 1e6).toFixed(1)}m`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const LINES = ["motor", "household", "commercial", "liability", "marine"];
const meta = (title, creator, date, subject = "", lang = "en") => ({ title, creator, created: `${date}T09:00:00Z`, modified: `${date}T17:30:00Z`, subject, ...(lang === "ko" ? { lang } : {}) });
const table = (rows, numeric = []) => `<table><thead><tr>${rows[0].map((h, i) => `<th${numeric.includes(i) ? ' class="n"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c, i) => `<td${numeric.includes(i) ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const pick = (lang, en, ko) => (lang === "ko" ? ko : en);

/** The monthly packs: management accounts, claims MI, underwriting MI, Project Larch status. */
export function monthly(facts, pr, lang = "en") {
  const ko = lang === "ko", out = [], names = Object.fromEntries(LINES.map((k) => [k, ko ? LINE[k] : facts.portfolios[2025][k].name]));
  const money = ko ? (x) => koEur(x, 0) : (x) => eur(x, 0), big = ko ? koMan : eurm;
  facts.monthly2025.forEach((m, i) => {
    const ym = m.month, mname = ko ? koMonth(ym) : `${MONTHS[i]} 2025`, issued = addDays(`${ym}-01`, 40).slice(0, 8) + "08";
    const ytd = facts.monthly2025.slice(0, i + 1);
    const sumY = (k, f) => ytd.reduce((a, r) => a + r.byLine[k][f], 0);
    out.push([pick(lang, `02 Finance/Management accounts/${ym} Management accounts.xlsx`, `02 재무/관리회계/${ym} 관리회계 보고서.xlsx`), async () => xlsx([
      [pick(lang, "Month", "당월"), [pick(lang, ["Portfolio", "Gross written premium", "Earned premium", "Claims paid", "Movement in incurred", "Open claims at month end"], ["보종", "원수보험료(유로)", "경과보험료(유로)", "지급보험금(유로)", "발생손해액 변동(유로)", "월말 미결 사고(건)"]), ...LINES.map((k) => [names[k], m.byLine[k].grossWrittenPremium, m.byLine[k].earnedPremium, m.byLine[k].claimsPaid, m.byLine[k].incurredMovement, m.byLine[k].openClaimsAtMonthEnd])]],
      [pick(lang, "Year to date", "누계"), [pick(lang, ["Portfolio", "Gross written premium", "Earned premium", "Claims paid", "Movement in incurred"], ["보종", "원수보험료(유로)", "경과보험료(유로)", "지급보험금(유로)", "발생손해액 변동(유로)"]), ...LINES.map((k) => [names[k], sumY(k, "grossWrittenPremium"), sumY(k, "earnedPremium"), sumY(k, "claimsPaid"), sumY(k, "incurredMovement")])]],
      [pick(lang, "Notes", "주석"), ko
        ? [["주석"], [`${mname} 관리회계 보고서. 재무관리팀 작성. 보험료에는 보험부과금과 보험보상기금(ICF) 분담금을 포함하지 않음.`], ["발생손해액 변동은 당월 지급보험금에 전 사고연도 개별추산액의 증감을 더한 금액. 계리팀이 분기마다 정하는 미보고발생손해액(IBNR)은 제외함."], ["외부감사를 받지 않은 관리 정보임."]]
        : [["Note"], [`Management accounts for ${mname}, prepared by Financial Control. Premium excludes the insurance levy and the Insurance Compensation Fund contribution.`], ["Movement in incurred is paid in the month plus the change in case reserves across all accident years; it excludes IBNR, which the Actuarial Function sets quarterly."], ["Figures are unaudited management information."]]],
    ], meta(pick(lang, `Management accounts ${mname}`, `${mname} 관리회계 보고서`), "Brian Treacy", issued, pick(lang, "Financial Control", "재무관리팀"), lang))]);
    out.push([pick(lang, `05 Claims/MI/${ym} Claims MI.xlsx`, `05 보상/MI/${ym} 보상 MI.xlsx`), async () => xlsx([
      [pick(lang, "Claims by portfolio", "보종별 사고"), [pick(lang, ["Portfolio", "Claims notified", "Large claims notified (EUR 250,000 or more)", "Claims paid", "Open claims at month end"], ["보종", "사고 접수(건)", "대형사고 접수(25만 유로 이상, 건)", "지급보험금(유로)", "월말 미결 사고(건)"]), ...LINES.map((k) => [names[k], m.byLine[k].claimsNotified, m.byLine[k].largeClaimsNotified, m.byLine[k].claimsPaid, m.byLine[k].openClaimsAtMonthEnd])]],
      [pick(lang, "Year to date", "누계"), [pick(lang, ["Portfolio", "Claims notified", "Large claims notified", "Claims paid"], ["보종", "사고 접수(건)", "대형사고 접수(건)", "지급보험금(유로)"]), ...LINES.map((k) => [names[k], sumY(k, "claimsNotified"), sumY(k, "largeClaimsNotified"), sumY(k, "claimsPaid")])]],
    ], meta(pick(lang, `Claims MI ${mname}`, `${mname} 보상 MI`), "Darren Coughlan", issued, pick(lang, "Claims MI", "보상 MI"), lang))]);
    const remark = ko
      ? (i === 1 ? "이달 주택·기업재산 사고 접수는 대부분 폭풍 페닉 관련" : i === 6 ? "자동차 요율 인상 첫 달: 갱신율 추이 주시" : "월말 현재 전결권 초과 상위 승인 요청 미결 없음")
      : (i === 1 ? "Storm Fennick dominates household and commercial notifications this month." : i === 6 ? "First month of the motor rate change: watch retention." : "No referral above authority outstanding at month end.");
    out.push([pick(lang, `04 Underwriting/MI/${ym} Underwriting MI.pptx`, `04 언더라이팅/MI/${ym} 언더라이팅 MI.pptx`), async () => pptx([
      { title: pick(lang, `Underwriting MI: ${mname}`, `언더라이팅 MI: ${mname}`), subtitle: pick(lang, "Underwriting Committee pack · Laura Fennelly", "언더라이팅위원회 보고자료 · Laura Fennelly") },
      { title: pick(lang, "Gross written premium by portfolio", "보종별 원수보험료"), bullets: [`${pick(lang, "Month: ", "당월 ")}${big(LINES.reduce((a, k) => a + m.byLine[k].grossWrittenPremium, 0))}`, `${pick(lang, "Year to date: ", "누계 ")}${big(LINES.reduce((a, k) => a + sumY(k, "grossWrittenPremium"), 0))}`], table: [pick(lang, ["Portfolio", "Month", "Year to date"], ["보종", "당월", "누계"]), ...LINES.map((k) => [names[k], money(m.byLine[k].grossWrittenPremium), money(sumY(k, "grossWrittenPremium"))])], notes: pick(lang, "Premium excludes levies. Motor includes the rate change from 1 July.", "보험료에는 부과금이 포함되지 않습니다. 자동차는 7월 1일 요율 인상분이 반영된 금액입니다.") },
      { title: pick(lang, "Earned premium and claims notified", "경과보험료와 사고 접수"), table: [pick(lang, ["Portfolio", "Earned (month)", "Claims notified (month)", "Claims per €1m earned"], ["보종", "경과보험료(당월)", "사고 접수(당월)", "경과보험료 100만 유로당 사고"]), ...LINES.map((k) => [names[k], money(m.byLine[k].earnedPremium), String(m.byLine[k].claimsNotified), (m.byLine[k].claimsNotified / (m.byLine[k].earnedPremium / 1e6)).toFixed(1)])], notes: pick(lang, "Claims per million earned is a frequency proxy for the committee; the actuarial frequency on exposure is in the quarterly experience pack.", "경과보험료 100만 유로당 사고 건수는 위원회 보고용 사고빈도 대용 지표입니다. 익스포저 기준 사고빈도는 계리팀 분기 경험통계 자료에 있습니다.") },
      { title: pick(lang, "For the committee", "위원회 참고 사항"), bullets: [remark, pick(lang, "Large claims notified this month are listed in the Claims MI.", "당월 접수 대형사고 내역은 보상 MI에 수록")] },
    ], meta(pick(lang, `Underwriting MI ${mname}`, `${mname} 언더라이팅 MI`), "Laura Fennelly", issued, pick(lang, "Underwriting Committee", "언더라이팅위원회"), lang))]);
    const evm = facts.projectLarch.months.find((x) => x.month === ym);
    if (evm) {
      const rag = evm.cpi >= 0.98 && evm.spi >= 0.98 ? "Green" : evm.cpi >= 0.93 && evm.spi >= 0.93 ? "Amber" : "Red";
      const num = (v) => v.toLocaleString("en-IE");
      const body = ko
        ? `<p>프로젝트 총괄: Saoirse Quigley. 구축 업체: Tessellate Core Systems Ltd. 총예산(BAC) ${koMan(facts.projectLarch.bac * 1000)}.</p>` +
          `<h2>획득가치(누적, 천 유로)</h2>${table([["항목", "값"], ["계획가치(PV)", num(evm.pv)], ["획득가치(EV)", num(evm.ev)], ["실제원가(AC)", num(evm.ac)], ["원가성과지수(CPI)", evm.cpi.toFixed(2)], ["일정성과지수(SPI)", evm.spi.toFixed(2)], ["완료시점 예상원가(EAC)", num(evm.eac)]], [1])}` +
          `<h2>종합 상태: ${{ Green: "녹색", Amber: "황색", Red: "적색" }[rag]}</h2><p>${rag === "Red" ? "원가와 일정 모두 계획에 못 미침. 운영위원회에 조정된 오픈 일정과 추가 비용을 보고함." : rag === "Amber" ? "원가 또는 일정이 허용 범위 안에서 계획에 못 미침. 만회 조치 진행 중." : "계획대로 진행 중."}</p><p class="small">획득가치는 2024년 4월 승인된 기준 계획으로 측정하며, 진척률은 워크스트림 책임자가 확인함.</p>`
        : `<p>Programme Director: Saoirse Quigley. Vendor: Tessellate Core Systems Ltd. Budget at completion €${(facts.projectLarch.bac / 1000).toFixed(1)}m.</p>` +
          `<h2>Earned value (EUR thousands, cumulative)</h2>${table([["Measure", "Value"], ["Planned value (PV)", num(evm.pv)], ["Earned value (EV)", num(evm.ev)], ["Actual cost (AC)", num(evm.ac)], ["Cost performance index (CPI)", evm.cpi.toFixed(2)], ["Schedule performance index (SPI)", evm.spi.toFixed(2)], ["Estimate at completion", num(evm.eac)]], [1])}` +
          `<h2>Overall status: ${rag}</h2><p>${rag === "Red" ? "Cost and schedule are both behind plan; the Steering Committee is asked to note the revised go-live and the extension cost." : rag === "Amber" ? "Behind plan on cost or schedule within tolerance; recovery actions are in train." : "On plan."}</p><p class="small">Earned value is measured on the plan of record approved in April 2024; percentages complete are signed off by workstream leads.</p>`;
      out.push([pick(lang, `09 IT and data/Project Larch/Status/${ym} Project Larch status.pdf`, `09 IT와 데이터/Larch 프로젝트/진행 현황/${ym} Larch 프로젝트 진행 현황.pdf`), () => pr.pdf(page(pick(lang, `Project Larch: status at ${mname}`, `Larch 프로젝트: ${mname} 진행 현황`), body, { meta: pick(lang, `Steering Committee · ${longDate(issued)}`, `운영위원회 · ${ko ? koDate(issued) : ""}`), lang }), { footer: pick(lang, `Project Larch status ${ym}`, `Larch 프로젝트 진행 현황 ${ym}`) })]);
    }
    /* the claims dashboard, screenshotted for the pack every second month */
    if (i % 2 === 1) out.push([pick(lang, `05 Claims/MI/Dashboards/${ym} Claims dashboard.png`, `05 보상/MI/대시보드/${ym} 보상 대시보드.png`), () => pr.image(dashboard(m, mname, lang), { width: 1280, height: 800 })]);
  });
  return out;
}

function dashboard(m, mname, lang) {
  const ko = lang === "ko", label = ko ? LINE_SHORT : { motor: "Motor", household: "Household", commercial: "Commercial", liability: "Liability", marine: "Marine" };
  const max = Math.max(...LINES.map((k) => m.byLine[k].claimsNotified), 1);
  const bars = LINES.map((k, i) => { const h = Math.round((m.byLine[k].claimsNotified / max) * 220); return `<g transform="translate(${60 + i * 120},0)"><rect x="0" y="${260 - h}" width="70" height="${h}" fill="#2E5395"/><text x="35" y="${252 - h}" text-anchor="middle" font-size="14">${m.byLine[k].claimsNotified.toLocaleString("en-IE")}</text><text x="35" y="282" text-anchor="middle" font-size="12">${esc(label[k])}</text></g>`; }).join("");
  const tiles = [[pick(lang, "Claims notified", "사고 접수"), LINES.reduce((a, k) => a + m.byLine[k].claimsNotified, 0).toLocaleString("en-IE")], [pick(lang, "Claims paid", "지급보험금"), (ko ? koMan : eurm)(LINES.reduce((a, k) => a + m.byLine[k].claimsPaid, 0))], [pick(lang, "Open at month end", "월말 미결"), LINES.reduce((a, k) => a + m.byLine[k].openClaimsAtMonthEnd, 0).toLocaleString("en-IE")], [pick(lang, "Large claims notified", "대형사고 접수"), String(LINES.reduce((a, k) => a + m.byLine[k].largeClaimsNotified, 0))]];
  return `<!doctype html><html${ko ? ' lang="ko-KR"' : ""}><head><meta charset="utf-8"><style>body{margin:0;font:14px "Segoe UI",Arial,${ko ? `${KOREAN_FONTS},` : ""}sans-serif;background:#f3f2f1;color:#252423}header{background:#1F3864;color:#fff;padding:14px 24px;font-size:18px}main{padding:20px 24px;display:grid;grid-template-columns:repeat(4,1fr);gap:14px}.tile{background:#fff;padding:14px;border-radius:4px;box-shadow:0 1px 2px #0002}.tile b{display:block;font-size:28px;margin-top:6px;color:#1F3864}.chart{grid-column:1/-1;background:#fff;padding:14px;border-radius:4px;box-shadow:0 1px 2px #0002}</style></head><body><header>${pick(lang, "Claims dashboard", "보상 대시보드")} · ${esc(mname)} · Kestrelmoor Insurance</header><main>${tiles.map(([k, v]) => `<div class="tile">${esc(k)}<b>${esc(v)}</b></div>`).join("")}<div class="chart"><div>${pick(lang, "Claims notified by portfolio", "보종별 사고 접수")}</div><svg width="700" height="300">${bars}</svg></div></main></body></html>`;
}

/** Each broker's commission statement, each quarter. */
export function brokerStatements(samples, facts, lang = "en") {
  const ko = lang === "ko", out = [], by = new Map();
  for (const r of samples["broker-statements"]) { const k = `${r.quarter}|${r.broker}`; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  for (const [k, rows] of by) {
    const [q, broker] = k.split("|"), country = facts.extracts.brokers.find((b) => b.name === broker).country;
    const issued = { "2025Q1": "2025-04-10", "2025Q2": "2025-07-10", "2025Q3": "2025-10-10", "2025Q4": "2026-01-12" }[q];
    const folder = ko ? (country === "NL" ? "11 네덜란드 지점/중개사 수수료 명세서" : "10 판매채널과 상품/중개사 수수료 명세서") : (country === "NL" ? "11 Netherlands branch/Broker statements" : "10 Distribution and products/Broker statements");
    out.push([`${folder}/${q}/${broker} - ${pick(lang, `commission statement ${q}`, `수수료 명세서 ${q}`)}.xlsx`, async () => xlsx([
      [pick(lang, "Statement", "명세"), [pick(lang, ["Portfolio", "Gross written premium (EUR)", "Commission rate", "Commission (EUR)"], ["보종", "원수보험료(유로)", "수수료율", "수수료(유로)"]), ...rows.map((r) => [ko ? PORTFOLIO[r.portfolio] : r.portfolio, r.grossWrittenPremium, { pct: r.commissionRate }, r.commission]), [pick(lang, "Total", "합계"), rows.reduce((a, r) => a + r.grossWrittenPremium, 0), "", rows.reduce((a, r) => a + r.commission, 0)]]],
      [pick(lang, "Terms", "조건"), ko
        ? [["조건"], [`${broker}의 2025년 ${q.slice(-1)}분기 수수료 명세. 중개사 업무협약에 따름.`], ["수수료는 수납한 보험료에 대해 지급함. 보험료에는 보험부과금과 보험보상기금(ICF) 분담금이 포함되지 않음."], ["문의는 명세서 발행일부터 30일 이내에 distribution@kestrelmoor.example로 보내 주시기 바람."]]
        : [["Term"], [`Commission statement for ${broker}, ${q.replace("2025Q", "quarter ")} 2025, under the terms of business agreement.`], ["Commission is paid on premium received; premium excludes the insurance levy and the Insurance Compensation Fund contribution."], ["Queries to distribution@kestrelmoor.example within 30 days of this statement."]]],
    ], meta(pick(lang, `${broker}: commission statement ${q}`, `${broker}: ${q} 수수료 명세서`), "Méabh Corrigan", issued, pick(lang, "Distribution", "영업"), lang))]);
  }
  return out;
}

/** A claim's file: its report, its letter, the paper that came in with it. */
export function claimFiles(samples, pr, lang = "en") {
  const ko = lang === "ko", out = [], money = ko ? koEur : eur, day = ko ? koDate : longDate;
  for (const c of samples.claims) {
    const folder = `${pick(lang, "05 Claims/Claim files", "05 보상/사고 파일")}/${c.claim}`, last = c.payments[c.payments.length - 1];
    const addr = [c.address.line1, c.address.town, c.address.county, c.address.eircode].join(", ");
    const reserves = [pick(lang, ["Date", "Case reserve estimate"], ["일자", "개별추산액"]), ...c.reserves.map((r) => [r.date, money(r.estimate)])];
    const pays = [pick(lang, ["Date", "Payment"], ["일자", "지급액"]), ...c.payments.map((p) => [p.date, money(p.amount)])];
    const reportTitle = c.adjuster ? pick(lang, `Loss adjuster's report: ${c.claim}`, `손해사정 보고서: ${c.claim}`) : pick(lang, `Claim summary: ${c.claim}`, `사고 요약: ${c.claim}`);
    const reportDate = c.adjuster ? addDays(c.reported, 21) : addDays(c.reported, 10);
    const event = c.event === "STORM-FENNICK" ? pick(lang, "Storm Fennick, 3–4 February 2025", "폭풍 페닉, 2025년 2월 3일~4일") : pick(lang, "Container fire, Port of Rotterdam, 19 August 2025", "로테르담항 컨테이너 화재, 2025년 8월 19일");
    const facts = ko
      ? [["피보험자", c.insured], ["증권번호", c.policy], ["보종", PORTFOLIO[c.portfolio]], ["소재지", addr], ["사고일자", koDate(c.occurred)], ["접수일자", koDate(c.reported)], ["사고원인", CAUSE[c.cause]], ...(c.event ? [["재해", event]] : []), ...(c.vehicle ? [["차량", `${c.vehicle.make}, ${c.vehicle.registration}`]] : []), ...(c.thirdParty ? [["상대방", c.thirdParty]] : []), ["보상 담당자", c.handler], ...(c.adjuster ? [["손해사정", c.adjuster]] : [])]
      : [["Insured", c.insured], ["Policy", c.policy], ["Portfolio", c.portfolio], ["Risk address", addr], ["Date of loss", longDate(c.occurred)], ["Notified", longDate(c.reported)], ["Cause", c.cause], ...(c.event ? [["Event", event]] : []), ...(c.vehicle ? [["Vehicle", `${c.vehicle.make}, ${c.vehicle.registration}`]] : []), ...(c.thirdParty ? [["Third party", c.thirdParty]] : []), ["Handler", c.handler], ...(c.adjuster ? [["Loss adjuster", c.adjuster]] : [])];
    const position = ko ? [["누적 지급보험금", koEur(c.paidToDate)], ["개별추산액", koEur(c.caseReserve)], ["발생손해액", koEur(c.incurred)], ["재보험 회수 예정액", koEur(c.reinsuranceRecovery)], ["상태", STATUS[c.status]]] : [["Paid to date", eur(c.paidToDate)], ["Case reserve", eur(c.caseReserve)], ["Incurred", eur(c.incurred)], ["Reinsurance recoverable", eur(c.reinsuranceRecovery)], ["Status", c.status]];
    const recommend = c.status === "Open" ? pick(lang, "Reserve to be held at the current estimate pending final accounts; next report within 30 days.", "최종 정산서가 나올 때까지 현재 추산액을 유지하고, 30일 이내에 다음 보고서를 제출함.") : pick(lang, "Claim concluded on the basis of the agreed adjustment; no further action recommended.", "합의한 사정 결과에 따라 종결함. 추가 조치 없음.");
    out.push([`${folder}/${c.adjuster ? pick(lang, "Loss adjuster report", "손해사정 보고서") : pick(lang, "Claim summary", "사고 요약")} ${c.claim}.pdf`, () => pr.pdf(page(reportTitle,
      `<div class="box">${table(facts)}</div>` +
      `<h2>${pick(lang, "Circumstances", "사고 경위")}</h2><p>${esc(circumstances(c, lang))}</p><h2>${pick(lang, "Reserve history", "추산액 변경 이력")}</h2>${table(reserves, [1])}${c.payments.length ? `<h2>${pick(lang, `Payments to ${longDate("2025-12-31")}`, "2025년 12월 31일까지 지급 내역")}</h2>${table(pays, [1])}` : ""}` +
      `<h2>${pick(lang, "Position at 31 December 2025", "2025년 12월 31일 현재")}</h2>${table(position, [1])}` +
      (c.adjuster ? `<h2>${pick(lang, "Recommendation", "의견")}</h2><p>${recommend}</p><div class="sig">${esc(c.adjuster)}</div>` : ""),
      { meta: `${c.adjuster ? c.adjuster : pick(lang, "Kestrelmoor Claims", "Kestrelmoor 보상팀")} · ${day(reportDate)}`, branch: c.line === "marine" ? pick(lang, "Netherlands branch", "네덜란드 지점") : "", lang }), { footer: c.claim, classification: pick(lang, "Confidential: claim file", "대외비: 사고 파일") })]);
    /* the letter: settlement, closure without payment, or an update while open */
    const kind = c.status === "Open" ? "Update" : c.status === "Closed (nil)" ? "Closure" : "Settlement";
    const letterDate = kind === "Update" ? "2025-12-12" : c.closed || last?.date || c.reported;
    const letter = ko ? letterKo(c, kind, letterDate, last) : letterEn(c, kind, letterDate, last);
    out.push([`${folder}/${ko ? `${{ Update: "진행 안내", Closure: "종결 안내", Settlement: "보험금 지급 안내" }[kind]} ${c.claim}` : `${kind} letter ${c.claim}`}.docx`, async () => docx(letter, { ...meta(ko ? `${{ Update: "진행 안내", Closure: "종결 안내", Settlement: "보험금 지급 안내" }[kind]} ${c.claim}` : `${kind} letter ${c.claim}`, c.handler, letterDate, pick(lang, "Claim correspondence", "사고 서신"), lang), classification: pick(lang, "Confidential", "대외비") })]);
    /* the paper that came in: a repair estimate or roofer's invoice scanned, else the notification form photographed */
    if (c.repairer) out.push([`${folder}/${ko ? `스캔 - ${c.line === "motor" ? "수리 견적서" : "청구서"}` : `Scan - ${c.line === "motor" ? "repair estimate" : "invoice"}`} ${c.repairer}.jpg`, () => pr.image(invoiceHtml(c, lang), { scan: true, skew: (c.claim.charCodeAt(c.claim.length - 1) % 7) / 10 - 0.3 })]);
    else out.push([`${folder}/${pick(lang, "Claim notification form", "사고 접수서")} ${c.claim}.png`, () => pr.image(formHtml(c, lang), { width: 1240, height: 1600 })]);
  }
  return out;
}

function letterEn(c, kind, letterDate, last) {
  const salutation = /Ltd|B\.V\.|DAC/.test(c.insured) ? "Dear Sir or Madam" : `Dear ${c.insured.split(" ")[0]}`;
  const body = kind === "Settlement" ? [`We are pleased to confirm settlement of your claim for ${c.cause.toLowerCase()} on ${longDate(c.occurred)}.`, `The total paid under the claim is ${eur(c.paidToDate)}${c.payments.length > 1 ? `, in ${c.payments.length} payments, the last on ${longDate(last.date)}` : ""}, by credit transfer to the account you gave us.`, "If you are not satisfied with how we handled your claim, you can make a complaint to us at complaints@kestrelmoor.example. If you remain dissatisfied, you may refer the matter to the Financial Services and Pensions Ombudsman."]
    : kind === "Closure" ? [`We have now closed your claim for ${c.cause.toLowerCase()} on ${longDate(c.occurred)} without payment.`, "This is because the loss, as assessed, fell within your policy excess or was not covered by the policy. The reasons are set out in our earlier correspondence, which we enclose again.", "If you disagree with this decision you may ask us to review it, or make a complaint to complaints@kestrelmoor.example. You may also refer the matter to the Financial Services and Pensions Ombudsman."]
    : [`We write with an update on your claim for ${c.cause.toLowerCase()} on ${longDate(c.occurred)}.`, `${c.payments.length ? `We have paid ${eur(c.paidToDate)} to date. ` : ""}We are waiting for ${c.kind === "injury" ? "the medical report and the Injuries Resolution Board's assessment" : c.adjuster ? "the loss adjuster's final report" : "the final repair accounts"}, and we will write to you again within 20 business days.`, "If anything about your circumstances has changed, please tell your claims handler."];
  return [["p", "Kestrelmoor Insurance DAC, 4 Gannet Quay, Dublin 2"], ["p", longDate(letterDate)], ["p", [c.insured, c.address.line1, c.address.town, c.address.eircode].join("\n")], ["p", `**Your claim ${c.claim} · Policy ${c.policy}**`], ["p", salutation], ...body.map((t) => ["p", t]), ["p", "Yours sincerely"], ["p", `${c.handler}\nClaims Handler, Kestrelmoor Insurance`]];
}

/* the Korean letter: as a Korean insurer writes to its customer, -ㅂ니다 throughout */
function letterKo(c, kind, letterDate, last) {
  const company = /Ltd|B\.V\.|DAC/.test(c.insured), cause = CAUSE[c.cause];
  const body = kind === "Settlement" ? [`${koDate(c.occurred)}에 발생한 ${cause} 사고의 보험금 지급을 마쳤기에 알려 드립니다.`, `지급한 보험금은 모두 ${koEur(c.paidToDate)}${c.payments.length > 1 ? `로, ${c.payments.length}회에 나누어 지급하였으며 마지막 지급일은 ${koDate(last.date)}입니다` : "입니다"}. 보험금은 알려 주신 계좌로 이체하였습니다.`, "사고 처리 과정에 불편하신 점이 있으면 complaints@kestrelmoor.example로 민원을 접수하실 수 있습니다. 당사의 답변에 동의하지 않으시면 금융서비스·연금 옴부즈만(FSPO)에 조정을 신청하실 수 있습니다."]
    : kind === "Closure" ? [`${koDate(c.occurred)}에 발생한 ${cause} 사고는 보험금 지급 없이 종결하였음을 알려 드립니다.`, "사정 결과 손해액이 자기부담금 이내이거나 보험계약에서 보상하지 않는 손해에 해당하기 때문입니다. 자세한 사유는 앞서 보내 드린 안내문에 있으며, 함께 동봉합니다.", "이 결정에 동의하지 않으시면 재검토를 요청하시거나 complaints@kestrelmoor.example로 민원을 접수하실 수 있습니다. 금융서비스·연금 옴부즈만(FSPO)에 조정을 신청하실 수도 있습니다."]
    : [`${koDate(c.occurred)}에 발생한 ${cause} 사고의 처리 상황을 알려 드립니다.`, `${c.payments.length ? `지금까지 ${koEur(c.paidToDate)}를 지급하였습니다. ` : ""}현재 ${c.kind === "injury" ? "진단서와 상해배상위원회(IRB)의 산정 결과" : c.adjuster ? "손해사정사의 최종 보고서" : "최종 수리비 정산서"}를 기다리고 있으며, 영업일 기준 20일 이내에 다시 연락드리겠습니다.`, "그사이 사정이 달라진 점이 있으면 담당자에게 알려 주시기 바랍니다."];
  return [["p", "Kestrelmoor Insurance DAC, 4 Gannet Quay, Dublin 2"], ["p", koDate(letterDate)], ["p", [`${c.insured} ${company ? "귀중" : "고객님"}`, c.address.line1, c.address.town, c.address.eircode].join("\n")], ["p", `**사고번호 ${c.claim} · 증권번호 ${c.policy}**`], ["p", company ? "안녕하십니까. Kestrelmoor Insurance 보상팀입니다." : `${c.insured} 고객님, 안녕하십니까. Kestrelmoor Insurance 보상팀입니다.`], ...body.map((t) => ["p", t]), ["p", "감사합니다."], ["p", `Kestrelmoor Insurance 보상 담당\n${c.handler}`]];
}

const circumstances = (c, lang = "en") => (lang === "ko"
  ? c.event === "STORM-FENNICK" ? `2025년 2월 3일 밤부터 4일 새벽 사이 폭풍 페닉의 강풍 피해. ${c.line === "commercial" ? "바람을 정면으로 받은 면의 지붕 마감재와 외장재가 들리면서 빗물이 들어와 재고가 젖음." : "슬레이트와 용마루 기와가 떨어져 나가 다락과 위층 방으로 빗물이 들어옴."} 피해 양상은 이번 폭풍과 부합함.`
    : c.event === "RTM-CONTAINER-FIRE" ? "2025년 8월 19일 로테르담항 발하번의 한 터미널에서 적치 컨테이너에 불이 남. 리튬이온 배터리를 일반화물로 잘못 신고한 인접 컨테이너에서 시작된 불로, 피보험자의 가전제품 화물이 화염과 열, 소화용수에 손상됨."
    : c.kind === "injury" ? `교통사고에 따른 대인 손해(${CAUSE[c.cause]}) 청구. 배상책임 여부는 검토 중이며, 상해배상위원회(IRB) 절차로 진행됨.`
    : `피보험자가 신고한 ${CAUSE[c.cause]} 사고. 담보 범위와 자기부담금을 기준으로 손해액을 사정함.`
  : c.event === "STORM-FENNICK" ? `Wind damage during Storm Fennick on the night of 3 to 4 February 2025. ${c.line === "commercial" ? "Roof covering and cladding lifted on the windward elevation; water entered the premises and damaged stock." : "Slates and ridge tiles were dislodged and rain entered the attic and upper rooms."} The damage is consistent with the event.`
  : c.event === "RTM-CONTAINER-FIRE" ? "Fire in a container stack at a terminal in the Waalhaven, Port of Rotterdam, on 19 August 2025, starting in a neighbouring container whose lithium-ion batteries were misdeclared as general cargo. The insured's consignment of consumer electronics was damaged by fire, heat and water."
  : c.kind === "injury" ? `The claimant alleges ${c.cause.toLowerCase()} arising from a road traffic accident. Liability is under review; the claim proceeds through the Injuries Resolution Board.`
  : `${c.cause} reported by the insured. The loss was assessed against the policy cover and excess.`);

function invoiceHtml(c, lang = "en") {
  const ko = lang === "ko", money = ko ? koEur : eur;
  const lines = c.line === "motor"
    ? [[pick(lang, "Panel and paint, front offside", "앞 우측 판금·도장"), 0.42], [pick(lang, "Parts: bumper, headlamp unit, wing", "부품: 범퍼, 헤드램프, 펜더"), 0.38], [pick(lang, "Labour", "공임"), 0.14], [pick(lang, "Courtesy car (days)", "대차료(일수)"), 0.06]]
    : [[pick(lang, "Strip and re-slate damaged roof area", "파손 지붕 철거 및 슬레이트 재시공"), 0.55], [pick(lang, "Replace ridge tiles and flashing", "용마루 기와·후레싱 교체"), 0.2], [pick(lang, "Scaffolding", "비계 설치"), 0.15], [pick(lang, "Internal ceiling repair", "실내 천장 보수"), 0.1]];
  const total = Math.max(c.paidToDate, c.incurred, 1500) * 0.98, net = total / 1.135;
  const what = c.line === "motor" ? pick(lang, "REPAIR ESTIMATE", "수리 견적서") : pick(lang, "INVOICE", "청구서");
  const re = c.vehicle ? ` · ${esc(c.vehicle.make)} ${esc(c.vehicle.registration)}` : ` · ${esc(c.address.line1)}, ${esc(c.address.town)}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font:15px "Courier New",monospace${ko ? `,${KOREAN_FONTS}` : ""};color:#111}h1{font:700 26px Arial;margin:0}table{width:100%;border-collapse:collapse;margin:18px 0}td{border-bottom:1px solid #999;padding:6px 4px}td.n{text-align:right}</style></head><body><h1>${esc(c.repairer)}</h1>` +
    (ko
      ? `<p>부가가치세 등록번호 IE${(9000000 + c.claim.length * 13).toString().slice(0, 7)}X · 전화는 문의 시 안내</p><p><b>${what}</b> 번호 ${c.claim.slice(-6)}-${c.reported.slice(5, 7)}<br>일자: ${koDate(addDays(c.reported, 6))}</p><p>수신: Kestrelmoor Insurance DAC 보상팀<br>건명: 사고 ${esc(c.claim)} · ${esc(c.insured)}${re}</p>`
      : `<p>VAT No. IE${(9000000 + c.claim.length * 13).toString().slice(0, 7)}X · Tel. on request</p><p><b>${what}</b> No. ${c.claim.slice(-6)}-${c.reported.slice(5, 7)}<br>Date: ${longDate(addDays(c.reported, 6))}</p><p>To: Kestrelmoor Insurance DAC, claims department<br>Re: claim ${esc(c.claim)} · ${esc(c.insured)}${re}</p>`) +
    `<table>${lines.map(([t, s]) => `<tr><td>${esc(t)}</td><td class="n">${money(net * s)}</td></tr>`).join("")}<tr><td>${pick(lang, "Subtotal", "소계")}</td><td class="n">${money(net)}</td></tr><tr><td>${pick(lang, "VAT 13.5%", "부가가치세 13.5%")}</td><td class="n">${money(total - net)}</td></tr><tr><td><b>${pick(lang, "Total", "합계")}</b></td><td class="n"><b>${money(total)}</b></td></tr></table><p>${pick(lang, "Payment terms: 30 days. Thank you for your business.", "결제 조건: 청구일부터 30일 이내. 감사합니다.")}</p></body></html>`;
}

function formHtml(c, lang = "en") {
  const ko = lang === "ko", day = ko ? koDate : longDate;
  const field = (k, v) => `<div class="f"><span>${esc(k)}</span><b>${esc(v)}</b></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font:17px Arial,${ko ? `${KOREAN_FONTS},` : ""}sans-serif;margin:40px;color:#222}h1{color:#1F3864;font-size:28px;margin:0 0 4px}.f{display:flex;border-bottom:1px solid #bbb;padding:10px 0}.f span{width:300px;color:#555}.f b{font-weight:600}.box{border:2px solid #1F3864;padding:16px;margin-top:20px}</style></head><body><h1>Kestrelmoor Insurance · ${pick(lang, "Claim notification", "사고 접수서")}</h1><p>${pick(lang, `Received ${longDate(c.reported)} · reference ${esc(c.claim)}`, `접수 ${koDate(c.reported)} · 접수번호 ${esc(c.claim)}`)}</p>` +
    field(pick(lang, "Policy number", "증권번호"), c.policy) + field(pick(lang, "Policyholder", "계약자"), c.insured) + field(pick(lang, "Address", "주소"), `${c.address.line1}, ${c.address.town}`) + field(pick(lang, "Postal code", "우편번호"), c.address.eircode) + field(pick(lang, "Date of incident", "사고일자"), day(c.occurred)) + field(pick(lang, "What happened", "사고 내용"), ko ? CAUSE[c.cause] : c.cause) + (c.vehicle ? field(pick(lang, "Vehicle", "차량"), `${c.vehicle.make}, ${c.vehicle.registration}`) : "") + (c.thirdParty ? field(pick(lang, "Other party", "상대방"), c.thirdParty) : "") +
    (ko ? `<div class="box">위 내용은 사실이며 아는 바를 빠짐없이 기재하였음을 확인합니다.<br><br>서명: ____________________ &nbsp; 일자: ${esc(c.reported)}</div></body></html>` : `<div class="box">I declare that the information given is true and complete to the best of my knowledge.<br><br>Signed: ____________________ &nbsp; Date: ${esc(c.reported)}</div></body></html>`);
}

/** Each policy's schedule, and for household and motor the renewal notice for 2026. */
export function policyDocs(samples, pr, lang = "en") {
  const ko = lang === "ko", out = [], money = ko ? koEur : eur;
  for (const p of samples.policies) {
    const addr = [p.address.line1, p.address.town, p.address.county, p.address.eircode].join(", ");
    const portfolio = ko ? PORTFOLIO[p.portfolio] : p.portfolio;
    const covers = [pick(lang, ["Cover", "Sum insured or limit", "Excess"], ["담보", "보험가입금액 또는 보상한도", "자기부담금"]), ...p.covers.map((c) => [ko ? COVER[c.cover] : c.cover, money(c.sumInsured, 0), c.excess ? money(c.excess, 0) : pick(lang, "Nil", "없음")])];
    const folder = `${pick(lang, "10 Distribution and products/Policy documents", "10 판매채널과 상품/증권 서류")}/${portfolio}`;
    const details = ko
      ? [["증권번호", p.policy], ["계약자", p.policyholder], ["주소", addr], ["보험기간", `${koDate(p.inception)}부터 ${koDate(p.expiry)}까지(양일 포함)`], ["모집 중개사", p.broker || "Kestrelmoor Insurance(다이렉트)"], ...(p.nace ? [["업종(NACE Rev. 2)", p.nace]] : []), ...(p.vehicle ? [["차량", `${p.vehicle.make}, ${p.vehicle.registration}`], ["무사고할인(NCD)", `${p.vehicle.ncdYears}년`], ["지정 운전자", `${p.vehicle.drivers}명`]] : [])]
      : [["Policy number", p.policy], ["Policyholder", p.policyholder], ["Address", addr], ["Period of insurance", `${longDate(p.inception)} to ${longDate(p.expiry)}, both days inclusive`], ["Intermediary", p.broker || "Kestrelmoor Insurance (direct)"], ...(p.nace ? [["Business (NACE Rev. 2)", p.nace]] : []), ...(p.vehicle ? [["Vehicle", `${p.vehicle.make}, ${p.vehicle.registration}`], ["No claims discount", `${p.vehicle.ncdYears} years`], ["Drivers", String(p.vehicle.drivers)]] : [])];
    const premium = ko
      ? [["보험료", koEur(p.premium)], ...(p.levy ? [["보험부과금(3%)", koEur(p.levy)], ["보험보상기금(ICF) 분담금(2%)", koEur(p.insuranceCompensationFund)]] : []), ["납입 총액", koEur(p.premium + p.levy + p.insuranceCompensationFund)]]
      : [["Premium", eur(p.premium)], ...(p.levy ? [["Insurance levy (3%)", eur(p.levy)], ["Insurance Compensation Fund contribution (2%)", eur(p.insuranceCompensationFund)]] : []), ["Total payable", eur(p.premium + p.levy + p.insuranceCompensationFund)]];
    out.push([`${folder}/${p.policy} ${pick(lang, "schedule", "보험증권 명세")}.pdf`, () => pr.pdf(page(pick(lang, `Policy schedule: ${p.portfolio}`, `보험증권 명세: ${portfolio}`),
      table(details) +
      `<h2>${pick(lang, "Cover", "담보")}</h2>${table(covers, [1, 2])}<h2>${pick(lang, "Premium", "보험료")}</h2>${table(premium, [1])}` +
      `<p class="small">${pick(lang, "This schedule forms part of your policy and must be read with the policy wording and any endorsements. Please check it carefully and tell us at once if anything is wrong.", "이 명세는 보험증권의 일부로, 보통약관 및 배서와 함께 보셔야 합니다. 내용을 확인하시고 잘못된 부분이 있으면 바로 알려 주십시오.")}</p>`,
      { meta: pick(lang, `Issued ${longDate(p.inception)}`, `발행 ${ko ? koDate(p.inception) : ""}`), branch: p.line === "marine" ? pick(lang, "Netherlands branch", "네덜란드 지점") : "", lang }), { footer: p.policy, classification: pick(lang, "Policy document", "보험증권 서류") })]);
    if (p.line === "household" || p.line === "motor") {
      const renewal = addDays(p.expiry, 1), notice = addDays(p.expiry, -24), prev = p.premium + p.levy + p.insuranceCompensationFund, next = p.renewalPremium2026 * 1.05;
      const body = ko
        ? `<p>${esc(p.policyholder)} 고객님<br>${esc(p.address.line1)}<br>${esc(p.address.town)}<br>${esc(p.address.eircode)}</p><p>고객님의 ${esc(portfolio)}보험 증권 ${esc(p.policy)}이 ${koDate(renewal)}에 갱신됩니다.</p>` +
          table([["", "직전 보험기간", "갱신 후"], ["보험료", koEur(p.premium), koEur(p.renewalPremium2026)], ["보험부과금 및 보험보상기금 분담금", koEur(p.levy + p.insuranceCompensationFund), koEur(p.renewalPremium2026 * 0.05)], ["합계", koEur(prev), koEur(next)]], [1, 2]) +
          `<p>보험료가 ${koEur(Math.abs(next - prev))} ${next >= prev ? "올랐습니다" : "내렸습니다"}. ${p.line === "motor" ? "자동차 수리비와 보험금 비용이 시장 전반에서 오르고 있어 이를 반영하였습니다." : "서부 일부 주의 보험료에는 최근 폭풍 피해 보험금이 반영되었습니다."}</p><p>갱신 보험료는 같은 조건의 신규 고객에게 제시하는 보험료보다 높지 않습니다. 갱신을 원하지 않으시면 ${koDate(renewal)} 전에 연락해 주십시오.</p>`
        : `<p>${esc(p.policyholder)}<br>${esc(p.address.line1)}<br>${esc(p.address.town)}<br>${esc(p.address.eircode)}</p><p>Your ${esc(p.portfolio.toLowerCase())} policy ${esc(p.policy)} renews on ${longDate(renewal)}.</p>` +
          table([["", "Last year", "This year"], ["Premium", eur(p.premium), eur(p.renewalPremium2026)], ["Levy and Insurance Compensation Fund", eur(p.levy + p.insuranceCompensationFund), eur(p.renewalPremium2026 * 0.05)], ["Total", eur(prev), eur(next)]], [1, 2]) +
          `<p>Your premium has ${next >= prev ? "increased" : "decreased"} by ${eur(Math.abs(next - prev))}. ${p.line === "motor" ? "Motor premiums reflect rising repair and claims costs across the market." : "Premiums in some western counties reflect the cost of recent storm claims."}</p><p>The price you are offered at renewal is no higher than we would offer a new customer with the same details. If you do not want to renew, please contact us before ${longDate(renewal)}.</p>`;
      out.push([`${folder}/${pick(lang, "Renewal notices", "갱신 안내문")}/${p.policy} ${pick(lang, "renewal notice 2026", "2026년 갱신 안내문")}.pdf`, () => pr.pdf(page(pick(lang, "Your renewal notice", "보험계약 갱신 안내"), body,
        { meta: pick(lang, `Issued ${longDate(notice)}`, `발송 ${ko ? koDate(notice) : ""}`), lang }), { footer: `${p.policy} ${pick(lang, "renewal", "갱신")}`, classification: pick(lang, "Customer communication", "고객 안내") })]);
    }
  }
  return out;
}

/** The marine cargo bordereau, month by month. */
export function bordereaux(samples, lang = "en") {
  const ko = lang === "ko";
  const csv = (rows) => (ko ? "﻿" : "") + rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n";
  const head = ko ? ["적하증명서번호", "중개사", "출항일", "적재항(UN/LOCODE)", "양륙항(UN/LOCODE)", "HS 코드", "화물", "인코텀즈", "보험가입금액(유로)", "요율", "보험료(유로)"] : ["certificate", "broker", "sailing_date", "port_of_loading_locode", "port_of_discharge_locode", "hs_code", "goods", "incoterm", "sum_insured_eur", "rate", "premium_eur"];
  return Object.entries(samples["marine-bordereaux"]).map(([ym, rows]) => [pick(lang, `11 Netherlands branch/Bordereaux/${ym} Marine cargo bordereau.csv`, `11 네덜란드 지점/보더로/${ym} 적하보험 보더로.csv`), async () => Buffer.from(csv([head, ...rows.map((r) => [r.certificate, r.broker, r.sailing, r.from, r.to, `HS ${r.hs}`, ko ? GOODS[r.goods] : r.goods, r.incoterm, r.sumInsured, r.rate, r.premium])]))]);
}
