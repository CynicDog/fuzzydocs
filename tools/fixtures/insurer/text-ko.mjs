// SPDX-License-Identifier: Apache-2.0
// The Korean edition's words for the records the drive keeps as data (tools/fixtures/insurer/families.mjs and
// render.mjs with `--lang ko`): the portfolios, causes, covers, statuses and categories the world's records hold, the
// accounts of the trial balance, the goods of the bordereaux, the servers, and how Korean writes a date and an amount.
// The terms follow fixtures/insurer/ko/WRITING.ko.md.

export const PORTFOLIO = { "Private motor": "개인용 자동차", Household: "주택", "Commercial property": "기업재산", "SME liability": "중소기업 배상책임", "Marine cargo": "적하" };
export const LINE = { motor: "개인용 자동차", household: "주택", commercial: "기업재산", liability: "중소기업 배상책임", marine: "적하" };
export const LINE_SHORT = { motor: "자동차", household: "주택", commercial: "기업재산", liability: "배상책임", marine: "적하" };

export const CAUSE = {
  "Accidental damage": "우연한 사고에 의한 손해",
  "Burst pipe": "배관 파열",
  "Business interruption following fire": "화재에 따른 기업휴지",
  "Collision with third-party vehicle": "상대 차량과의 충돌",
  "Employers' liability: workplace injury": "사용자배상책임: 근로자 업무상 부상",
  "Escape of water": "누수",
  Fire: "화재",
  "Fire damage to vehicle": "차량 화재",
  "Fire in container stack at terminal": "터미널 적치 컨테이너 화재",
  "General average contribution": "공동해손 분담금",
  "Machinery breakdown": "기계 고장",
  "Malicious damage": "악의적 파손",
  "Passenger injury": "동승자 부상",
  "Pedestrian injury": "보행자 부상",
  "Products liability: defective product": "생산물배상책임: 제품 결함",
  "Public liability: property damage": "시설소유자배상책임: 대물",
  "Public liability: slip or trip": "시설소유자배상책임: 미끄러짐·걸려 넘어짐",
  "Single-vehicle collision": "단독 사고",
  "Storm damage": "폭풍 피해",
  "Storm damage: roof and building": "폭풍 피해: 지붕과 건물",
  Subsidence: "지반 침하",
  "Theft and burglary": "도난·절도",
  "Theft in transit": "운송 중 도난",
  "Third-party bodily injury": "대인배상(상대방 부상)",
  "Windscreen damage": "앞유리 파손",
};
export const COVER = {
  Buildings: "건물",
  "Business interruption (12 months)": "기업휴지(보상기간 12개월)",
  Comprehensive: "종합(자기차량손해 포함)",
  Contents: "가재도구",
  "Contents and stock": "집기비품·재고자산",
  "Employers' liability": "사용자배상책임",
  "Open cover: any one conveyance": "포괄예정보험: 1운송용구당",
  "Open cover: any one location": "포괄예정보험: 1장소당",
  "Products liability": "생산물배상책임",
  "Public liability": "시설소유자배상책임",
  "Third party, fire and theft": "대인·대물배상, 화재·도난",
};
export const STATUS = { Open: "진행", Closed: "종결", "Closed (settled)": "종결(지급)", "Closed (nil)": "종결(무지급)" };
export const COMPLAINT = {
  "Cancellation and refund": "해지·환급",
  "Claims: amount offered": "보험금: 제시 금액",
  "Claims: declined": "보험금: 부지급",
  "Claims: delay in settlement": "보험금: 지급 지연",
  "Customer service": "고객 응대",
  "Data protection: misdirected renewal notice": "개인정보: 갱신 안내문 오발송",
  "Policy terms not explained": "약관 설명 미흡",
  "Renewal premium increase": "갱신보험료 인상",
  Email: "이메일", Letter: "우편", Phone: "전화", "Web form": "웹 접수",
  "Not upheld": "기각", "Partially upheld": "일부 인용", Upheld: "인용",
  No: "아니요", Yes: "예",
};
export const FUNCTION = {
  Actuarial: "계리", Claims: "보상", "Distribution and customer service": "영업·고객서비스", "Executive office": "경영지원(대표이사실)",
  Finance: "재무", "Information technology": "IT", People: "인사", "Risk, compliance and internal audit": "리스크관리·준법감시·내부감사", Underwriting: "언더라이팅",
};
export const ACCOUNT = {
  "Allocation of reinsurance premiums": "재보험료 배분액",
  "Amounts recovered from reinsurance": "재보험 회수액",
  "Cash at bank": "예금",
  "Debt securities at FVOCI": "기타포괄손익-공정가치 측정 채무증권",
  "FVOCI reserve": "기타포괄손익-공정가치 측정 금융자산 평가손익",
  "Income tax expense": "법인세비용",
  "Insurance contract liabilities: liability for incurred claims": "보험계약부채: 발생사고요소",
  "Insurance contract liabilities: liability for remaining coverage": "보험계약부채: 잔여보장요소",
  "Insurance finance expenses": "보험금융비용",
  "Insurance revenue": "보험수익",
  "Insurance service expenses: amortisation of acquisition cash flows": "보험서비스비용: 보험취득현금흐름 상각",
  "Insurance service expenses: attributable administration": "보험서비스비용: 귀속 관리비",
  "Insurance service expenses: claims handling": "보험서비스비용: 손해조사비",
  "Insurance service expenses: claims incurred": "보험서비스비용: 발생보험금",
  "Intangible assets (software)": "무형자산(소프트웨어)",
  "Investment funds at FVTPL": "당기손익-공정가치 측정 집합투자증권",
  "Lease liabilities": "리스부채",
  "Net investment income": "순투자수익",
  "Other assets": "기타자산",
  "Other liabilities": "기타부채",
  "Other operating expenses (non-attributable)": "기타영업비용(비귀속)",
  "Property, equipment and right-of-use assets": "유형자산 및 사용권자산",
  "Reinsurance contract assets": "재보험계약자산",
  "Reinsurance finance income": "재보험금융수익",
  "Retained earnings (opening, after dividends)": "이익잉여금(기초, 배당 후)",
  "Share capital": "자본금",
  "Share premium": "주식발행초과금",
};
export const GOODS = {
  "Bananas, fresh": "생바나나",
  Coffee: "커피",
  "Computers and units thereof": "컴퓨터와 그 부품",
  Furniture: "가구",
  "Medicaments in measured doses": "투여량 단위 의약품",
  "Men's suits and trousers": "남성용 정장·바지",
  "Parts of motor vehicles": "자동차 부품",
  "Refrigerators and freezers": "냉장고·냉동고",
  "Telephone sets and network equipment": "전화기·네트워크 장비",
  "Wine of fresh grapes": "포도주",
};
export const SERVER_ABOUT = {
  KMPAS01: "기존 계약관리시스템(Db2 LUW). Larch 프로젝트로 교체 중이며, 이관 전까지 자동차보험의 원장 시스템",
  LARCH01: "Larch 프로젝트: Tessellate 계약관리 플랫폼(PostgreSQL). 주택·기업재산은 2025년, 자동차는 2026년 이관",
  KMCLM01: "보상(Db2 LUW): 사고접수부터 종결까지, 추산액, 지급, 회수, 조사, 민원",
  KMFIN01: "재무(SQL Server): 총계정원장, IFRS 17, Solvency II 보고, 재보험, 자산운용",
  KMHR01: "인사·급여(SQL Server)",
  KMDW01: "레이크하우스(Spark SQL): 원천 사본(bronze), 통합(silver), 계리·재무·감독 보고용(gold)",
  KMMART01: "보상·계약 데이터 마트(PostgreSQL). 매일 밤 레이크하우스 silver 계층에서 적재, 보상 MI와 계리팀용",
};

/** A Korean date: 2025년 2월 17일. */
export const koDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return `${y}년 ${m}월 ${d}일`; };
/** A month: 2025년 2월. */
export const koMonth = (ym) => { const [y, m] = ym.split("-").map(Number); return `${y}년 ${m}월`; };
/** An amount in euro to the cent or the euro: 10,895.48유로. */
export const koEur = (x, dp = 2) => `${Number(x).toLocaleString("en-IE", { minimumFractionDigits: dp, maximumFractionDigits: dp })}유로`;
/** A large amount as Korean writes it, to the 10만: 4,240만 유로, 2억 9,300만 유로. */
export function koMan(x) {
  const man = Math.round(x / 1e5) * 10, eok = Math.floor(man / 1e4), rest = man % 1e4;
  return `${eok ? `${eok}억${rest ? " " : ""}` : ""}${rest || !eok ? `${rest.toLocaleString("en-IE")}만` : ""} 유로`;
}
