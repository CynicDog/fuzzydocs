#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Writes an invented corporate corpus, for trying and testing the whole chain from the business dictionary to the
// IT meta, the schema and the documents (#138). The company, its people and every number are made up.
//
//   node tools/fixtures/corporate.mjs [dir]       default build/corporate
//
// <dir>/가온유통/ is the folder to open: reports, policies, sheets, CSV extracts and SQL files.
// <dir>/registry/ holds what the company's data office keeps, apart from the documents:
// - business-dictionary.json: the business terms (대분류 > 중분류 > 소분류 > 용어), with Korean synonyms only;
// - it-meta.csv: the standard columns (physical name, logical name, type, length, domain, sensitivity, masking);
// - standard-words.csv: the standard words and their abbreviations (고객 = CUST, 번호 = NO);
// - schema-syscat.csv: SYSCAT.COLUMNS of three Db2 servers, each column with its REMARKS (its Korean name), with a few
//   columns that stray from the standard (CUST_EMAIL, described 이메일주소, is EMAIL_ADDR under another name);
// - sensitive.json, as metchurial reads it.
import { mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { docx, pptx, xlsx } from "./make.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const csv = (rows) => rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n";

/* the IT meta: the standard columns */
const META = [
  // physical, logical, type, length, scale, domain, sensitive, enc_type, rule, description
  ["CUST_NO", "고객번호", "VARCHAR", 10, "", "번호", "N", "", "", "고객을 식별하는 번호"],
  ["CUST_NM", "고객명", "VARCHAR", 100, "", "명", "Y", "이름", "", "고객의 이름"],
  ["BRTH_DT", "생년월일", "CHAR", 8, "", "일자", "Y", "생년월일", "BACK4", "고객의 생년월일"],
  ["MBL_TEL_NO", "휴대전화번호", "VARCHAR", 20, "", "전화번호", "Y", "전화번호", "BACK4", "고객의 휴대전화 번호"],
  ["EMAIL_ADDR", "이메일주소", "VARCHAR", 100, "", "주소", "Y", "이메일", "", "연락용 이메일 주소"],
  ["ADDR", "주소", "VARCHAR", 200, "", "주소", "Y", "주소", "", "배송지 주소"],
  ["CUST_GRD_CD", "고객등급코드", "CHAR", 2, "", "코드", "N", "", "", "VIP, GOLD, SILVER, BASIC"],
  ["JOIN_DT", "가입일자", "DATE", "", "", "일자", "N", "", "", "회원 가입일"],
  ["ORD_NO", "주문번호", "VARCHAR", 14, "", "번호", "N", "", "", "주문 한 건을 식별하는 번호"],
  ["ORD_DT", "주문일자", "DATE", "", "", "일자", "N", "", "", "주문한 날"],
  ["ORD_AMT", "주문금액", "DECIMAL", 18, 0, "금액", "N", "", "", "할인 전 주문 금액(원)"],
  ["DSCNT_AMT", "할인금액", "DECIMAL", 18, 0, "금액", "N", "", "", "주문에 적용된 할인(원)"],
  ["PAY_MTHD_CD", "결제수단코드", "CHAR", 2, "", "코드", "N", "", "", "CD 카드, AT 계좌이체, PT 포인트"],
  ["DLVR_STAT_CD", "배송상태코드", "CHAR", 2, "", "코드", "N", "", "", "RD 준비, SH 배송중, DN 완료, CN 취소"],
  ["ORD_QTY", "주문수량", "INTEGER", "", "", "수량", "N", "", "", ""],
  ["PRD_CD", "상품코드", "VARCHAR", 12, "", "코드", "N", "", "", "상품을 식별하는 코드"],
  ["PRD_NM", "상품명", "VARCHAR", 200, "", "명", "N", "", "", ""],
  ["UNIT_PRC", "단가", "DECIMAL", 15, 2, "금액", "N", "", "", "상품 한 개의 판매 가격"],
  ["STCK_QTY", "재고수량", "INTEGER", "", "", "수량", "N", "", "", "창고에 남은 수량"],
  ["SALE_DT", "판매일자", "DATE", "", "", "일자", "N", "", "", ""],
  ["ORD_CNT", "주문건수", "INTEGER", "", "", "수량", "N", "", "", ""],
  ["EMP_NO", "사원번호", "VARCHAR", 8, "", "번호", "N", "", "", "사원을 식별하는 번호"],
  ["EMP_NM", "사원명", "VARCHAR", 50, "", "명", "Y", "이름", "", ""],
  ["RRN", "주민등록번호", "CHAR", 13, "", "번호", "Y", "주민번호", "BACK7", "주민등록번호(암호화 보관)"],
  ["DEPT_CD", "부서코드", "CHAR", 4, "", "코드", "N", "", "", ""],
  ["DEPT_NM", "부서명", "VARCHAR", 50, "", "명", "N", "", "", ""],
  ["HIRE_DT", "입사일자", "DATE", "", "", "일자", "N", "", "", ""],
  ["SAL_AMT", "급여금액", "DECIMAL", 15, 0, "금액", "Y", "급여", "ALL", "월 급여(원)"],
  ["ACCT_NO", "계좌번호", "VARCHAR", 20, "", "번호", "Y", "계좌번호", "BACK6", "급여 이체 계좌"],
  ["BANK_CD", "은행코드", "CHAR", 3, "", "코드", "N", "", "", ""],
];
const WORDS = [["고객", "CUST"], ["번호", "NO"], ["명", "NM"], ["생년월일", "BRTH_DT"], ["휴대전화", "MBL_TEL"], ["전화", "TEL"], ["이메일", "EMAIL"], ["주소", "ADDR"], ["등급", "GRD"], ["코드", "CD"], ["가입", "JOIN"], ["일자", "DT"],
  ["주문", "ORD"], ["금액", "AMT"], ["할인", "DSCNT"], ["결제", "PAY"], ["수단", "MTHD"], ["배송", "DLVR"], ["상태", "STAT"], ["수량", "QTY"], ["상품", "PRD"], ["단가", "UNIT_PRC"], ["재고", "STCK"], ["판매", "SALE"], ["건수", "CNT"],
  ["사원", "EMP"], ["주민등록번호", "RRN"], ["부서", "DEPT"], ["입사", "HIRE"], ["급여", "SAL"], ["계좌", "ACCT"], ["은행", "BANK"]];

/* the schema: three Db2 servers; DW.D_CUST strays (MBL_TELNO, ADDR of 100) */
/* a column's REMARKS: its Korean name, by the company's convention for DDL (COMMENT ON COLUMN) */
/* and its place in the table's primary key (KEYSEQ) */
const PK = { TB_CUST: ["CUST_NO"], TB_ORD: ["ORD_NO"], TB_ORD_DTL: ["ORD_NO", "PRD_CD"], TB_PRD: ["PRD_CD"], F_SALES_DAY: ["SALE_DT", "PRD_CD", "CUST_GRD_CD"], D_CUST: ["CUST_NO"], MART_CUST_MON: ["CUST_NO", "YM"], TB_EMP: ["EMP_NO"], TB_DEPT: ["DEPT_CD"] };
const T = (server, schema, table, cols) => cols.map(([c, type, len, scale, remarks]) => [server, schema, table, c, type, len ?? "", scale ?? "", remarks ?? (META.find((x) => x[0] === c) || [])[1] ?? "", (PK[table] || []).indexOf(c) + 1 || ""]);
const std = (c) => { const m = META.find((x) => x[0] === c); return [c, m[2], m[3] === "" ? null : m[3], m[4] === "" ? null : m[4]]; };
const SCHEMA = [
  ...T("PRDOLTP", "SALES", "TB_CUST", ["CUST_NO", "CUST_NM", "BRTH_DT", "MBL_TEL_NO", "EMAIL_ADDR", "ADDR", "CUST_GRD_CD", "JOIN_DT"].map(std)),
  ...T("PRDOLTP", "SALES", "TB_ORD", ["ORD_NO", "CUST_NO", "ORD_DT", "ORD_AMT", "DSCNT_AMT", "PAY_MTHD_CD", "DLVR_STAT_CD"].map(std)),
  ...T("PRDOLTP", "SALES", "TB_ORD_DTL", ["ORD_NO", "PRD_CD", "ORD_QTY", "UNIT_PRC"].map(std)),
  ...T("PRDOLTP", "SALES", "TB_PRD", ["PRD_CD", "PRD_NM", "UNIT_PRC", "STCK_QTY"].map(std)),
  ...T("PRDDW", "DW", "F_SALES_DAY", ["SALE_DT", "PRD_CD", "CUST_GRD_CD", "ORD_CNT", "ORD_AMT", "DSCNT_AMT"].map(std)),
  ...T("PRDDW", "DW", "D_CUST", [std("CUST_NO"), std("CUST_NM"), std("CUST_GRD_CD"), ["MBL_TELNO", "VARCHAR", 20, null, "휴대전화번호"], ["ADDR", "VARCHAR", 100], ["CUST_EMAIL", "VARCHAR", 100, null, "이메일주소"]]),
  ...T("PRDDW", "DW", "MART_CUST_MON", [std("CUST_NO"), ["YM", "CHAR", 6, null, "기준년월"], std("ORD_AMT"), std("DSCNT_AMT")]),
  ...T("PRDHR", "HR", "TB_EMP", ["EMP_NO", "EMP_NM", "RRN", "DEPT_CD", "HIRE_DT", "SAL_AMT", "ACCT_NO", "BANK_CD", "EMAIL_ADDR"].map(std)),
  ...T("PRDHR", "HR", "TB_DEPT", ["DEPT_CD", "DEPT_NM"].map(std)),
];

/* the business dictionary: terms with Korean names and synonyms; no physical names (the bridge finds them) */
const term = (synonyms, korean, type, about, formula) => ({ 유사어: synonyms, 한글명: korean, 데이터타입: type, ...(about ? { 설명: about } : {}), ...(formula ? { 계산식: formula } : {}) });
const DICTIONARY = {
  고객: {
    고객정보: {
      기본: {
        고객번호: term(["고객 ID", "회원번호"], "고객 식별번호", "VARCHAR(10)", "고객 한 사람에게 붙는 고유 번호."),
        고객명: term(["고객 이름", "회원명"], "고객 이름", "VARCHAR(100)", "주문한 고객의 이름."),
        생년월일: term(["생일"], "생년월일", "CHAR(8)"),
        휴대전화번호: term(["휴대폰 번호", "연락처", "핸드폰"], "휴대전화 번호", "VARCHAR(20)", "주문과 배송 안내를 받는 번호."),
        이메일: term(["메일", "이메일 주소", "전자우편"], "이메일 주소", "VARCHAR(100)"),
        배송지주소: term(["주소", "배송지"], "배송지 주소", "VARCHAR(200)"),
        고객등급: term(["회원등급", "등급"], "고객 등급", "CHAR(2)", "지난 12개월 구매 금액으로 정하는 VIP, GOLD, SILVER, BASIC."),
        가입일: term(["회원가입일", "가입일자"], "가입 일자", "DATE"),
      },
    },
  },
  영업: {
    주문: {
      주문: {
        주문번호: term(["주문 ID", "오더번호"], "주문 식별번호", "VARCHAR(14)"),
        주문일: term(["주문일자", "주문 날짜"], "주문 일자", "DATE"),
        주문금액: term(["주문 금액", "결제 전 금액"], "할인 전 주문 금액", "DECIMAL(18,0)"),
        할인금액: term(["할인액", "쿠폰 할인"], "할인 금액", "DECIMAL(18,0)"),
        결제수단: term(["결제 방법", "지불수단"], "결제 수단", "CHAR(2)"),
        배송상태: term(["배송 상태", "배송현황"], "배송 상태", "CHAR(2)"),
        주문수량: term(["수량"], "주문 수량", "INTEGER"),
      },
    },
    실적: {
      매출: {
        매출액: term(["매출", "순매출", "Revenue"], "순매출액", "DECIMAL(18,0)", "주문금액에서 할인금액을 뺀 금액.", "SUM(주문금액) - SUM(할인금액)"),
        주문건수: term(["주문 수", "오더 건수"], "주문 건수", "INTEGER", "", "COUNT(주문번호)"),
        객단가: term(["평균 주문금액"], "고객 1인당 평균 주문금액", "DECIMAL(18,0)", "", "매출액 / 주문건수"),
      },
    },
  },
  상품: {
    상품정보: {
      기본: {
        상품코드: term(["품번", "SKU"], "상품 코드", "VARCHAR(12)"),
        상품명: term(["품명", "제품명"], "상품 이름", "VARCHAR(200)"),
        판매가: term(["단가", "판매 단가"], "판매 단가", "DECIMAL(15,2)"),
        재고: term(["재고수량", "재고량"], "재고 수량", "INTEGER"),
      },
    },
  },
  인사: {
    사원: {
      기본: {
        사번: term(["사원번호", "직원번호"], "사원 번호", "VARCHAR(8)"),
        성명: term(["사원명", "직원명", "이름"], "사원 이름", "VARCHAR(50)"),
        주민등록번호: term(["주민번호"], "주민등록번호", "CHAR(13)", "법에 정한 경우에만 처리한다."),
        부서: term(["부서코드", "소속"], "부서 코드", "CHAR(4)"),
        입사일: term(["입사일자"], "입사 일자", "DATE"),
        급여: term(["월급", "급여액"], "월 급여", "DECIMAL(15,0)"),
        급여계좌: term(["계좌번호", "이체계좌"], "급여 이체 계좌", "VARCHAR(20)"),
      },
    },
  },
};

/* invented rows */
const CUSTOMERS = [
  ["C000010231", "한서윤", "19880412", "010-2381-4471", "seoyun.han@example.kr", "서울특별시 마포구 월드컵로 112", "VP", "2021-03-14"],
  ["C000010232", "정도현", "19920730", "010-5512-0938", "dohyun.jung@example.kr", "경기도 성남시 분당구 판교역로 45", "GD", "2022-07-02"],
  ["C000010233", "윤하린", "19790105", "010-7720-1184", "harin.yoon@example.kr", "부산광역시 해운대구 센텀중앙로 78", "SV", "2020-11-20"],
  ["C000010234", "서지호", "19951218", "010-3369-2207", "jiho.seo@example.kr", "대구광역시 수성구 달구벌대로 2450", "BS", "2023-01-09"],
  ["C000010235", "임채원", "19860923", "010-8841-5530", "chaewon.lim@example.kr", "인천광역시 연수구 송도과학로 32", "GD", "2021-09-30"],
];
const ORDERS = [
  ["O2026030100012", "C000010231", "2026-03-01", 420000, 21000, "CD", "DN"], ["O2026030200087", "C000010232", "2026-03-02", 89000, 0, "AT", "DN"],
  ["O2026030500143", "C000010231", "2026-03-05", 1250000, 125000, "CD", "DN"], ["O2026031100201", "C000010233", "2026-03-11", 56000, 5000, "PT", "SH"],
  ["O2026031800356", "C000010235", "2026-03-18", 310000, 15500, "CD", "DN"], ["O2026032400418", "C000010234", "2026-03-24", 47000, 0, "AT", "CN"],
  ["O2026032900502", "C000010232", "2026-03-29", 198000, 9900, "CD", "RD"],
];
const PRODUCTS = [["P00100231", "무선 청소기 V8", 389000, 42], ["P00100877", "공기청정기 미니", 159000, 120], ["P00200045", "전기 주전자 1.7L", 39000, 310], ["P00300112", "블루투스 스피커", 89000, 75], ["P00300499", "노이즈캔슬링 헤드폰", 329000, 18]];

const sql = {
  "영업/쿼리/일별매출.sql": `-- 일별 매출: 주문과 주문상세를 이어 날짜별로 합한다 (Db2, PRDOLTP)
-- 매출액 = 주문금액 - 할인금액, 취소 주문은 뺀다.
SELECT o.ORD_DT, COUNT(DISTINCT o.ORD_NO) AS ORD_CNT, SUM(o.ORD_AMT) AS ORD_AMT, SUM(o.DSCNT_AMT) AS DSCNT_AMT,
       SUM(o.ORD_AMT) - SUM(o.DSCNT_AMT) AS SALE_AMT
FROM SALES.TB_ORD o
JOIN SALES.TB_ORD_DTL d ON d.ORD_NO = o.ORD_NO
WHERE o.DLVR_STAT_CD <> 'CN'
GROUP BY o.ORD_DT
ORDER BY o.ORD_DT
WITH UR;
`,
  "영업/쿼리/등급별매출.sql": `-- 고객 등급별 매출 (Db2, PRDDW)
SELECT f.CUST_GRD_CD, SUM(f.ORD_AMT) AS ORD_AMT, SUM(f.DSCNT_AMT) AS DSCNT_AMT, SUM(f.ORD_CNT) AS ORD_CNT
FROM DW.F_SALES_DAY f
WHERE f.SALE_DT BETWEEN '2026-03-01' AND '2026-03-31'
GROUP BY f.CUST_GRD_CD
FETCH FIRST 10 ROWS ONLY WITH UR;
`,
  "영업/쿼리/캠페인대상.sql": `-- 봄맞이 캠페인 대상: VIP와 GOLD 고객의 연락처 (Db2, PRDOLTP)
-- 주의: 고객명, 휴대전화번호, 이메일주소는 개인정보다. 마스킹 없이 밖으로 내보내지 않는다.
SELECT c.CUST_NO, c.CUST_NM, c.MBL_TEL_NO, c.EMAIL_ADDR, c.CUST_GRD_CD
FROM SALES.TB_CUST c
WHERE c.CUST_GRD_CD IN ('VP', 'GD')
ORDER BY c.CUST_GRD_CD, c.CUST_NM;
`,
  "영업/쿼리/월마감_적재.sql": `-- 월 마감: 고객별 월 주문을 DW 마트에 쌓는다 (Db2)
INSERT INTO DW.MART_CUST_MON (CUST_NO, YM, ORD_AMT, DSCNT_AMT)
SELECT o.CUST_NO, VARCHAR_FORMAT(o.ORD_DT, 'YYYYMM'), SUM(o.ORD_AMT), SUM(o.DSCNT_AMT)
FROM SALES.TB_ORD o
WHERE o.DLVR_STAT_CD <> 'CN'
GROUP BY o.CUST_NO, VARCHAR_FORMAT(o.ORD_DT, 'YYYYMM');
`,
  "상품/쿼리/재고점검.sql": `-- 재고가 적은 상품 (Db2, PRDOLTP)
SELECT p.PRD_CD, p.PRD_NM, p.STCK_QTY, p.UNIT_PRC
FROM SALES.TB_PRD p
WHERE p.STCK_QTY < 50
ORDER BY p.STCK_QTY
WITH UR;
`,
  "인사/쿼리/급여대장.sql": `-- 3월 급여 대장 (Db2, PRDHR): 급여금액, 계좌번호, 주민등록번호는 개인정보다
SELECT e.EMP_NO, e.EMP_NM, e.RRN, t.DEPT_NM, e.SAL_AMT, e.BANK_CD, e.ACCT_NO
FROM HR.TB_EMP e
JOIN HR.TB_DEPT t ON t.DEPT_CD = e.DEPT_CD
ORDER BY t.DEPT_NM, e.EMP_NO;
`,
};

const meta = (title, creator, modified = "2026-03-31T18:00:00Z") => ({ title, creator, modified });
const FILES = [
  ["가온유통/영업/2026년 3월 영업 보고.docx", () => docx([
    ["h1", "2026년 3월 영업 보고"],
    ["p", "3월 순매출액은 23억 4천만원으로 전월보다 8% 늘었다. 주문건수는 41,280건, 객단가는 56,700원이다."],
    ["h2", "고객 등급별"],
    ["p", "VIP 고객의 주문금액이 전체의 38%를 차지했다. GOLD 등급 신규 가입이 늘어 할인금액도 함께 늘었다."],
    ["table", [["고객등급", "주문건수", "주문금액(백만원)", "할인금액(백만원)"], ["VIP", "6,120", "912", "64"], ["GOLD", "13,480", "781", "47"], ["SILVER", "12,900", "412", "18"], ["BASIC", "8,780", "289", "5"]]],
    ["h2", "다음 달"],
    ["li", "4월 봄맞이 캠페인은 VIP와 GOLD 고객에게 휴대전화와 이메일로 안내한다"],
    ["li", "배송상태가 '준비'로 사흘 넘게 머문 주문은 물류팀과 매일 점검한다"],
  ], meta("2026년 3월 영업 보고", "영업기획팀"))],
  ["가온유통/영업/고객 등급 정책.docx", () => docx([
    ["h1", "고객 등급 정책"],
    ["p", "고객등급은 지난 12개월 동안의 순매출액으로 정한다. 등급은 매월 1일에 다시 계산한다."],
    ["table", [["등급", "코드", "12개월 순매출액"], ["VIP", "VP", "300만원 이상"], ["GOLD", "GD", "100만원 이상"], ["SILVER", "SV", "30만원 이상"], ["BASIC", "BS", "그 밖"]]],
    ["p", "등급 산정에 쓰는 고객 정보(고객명, 휴대전화번호, 이메일)는 개인정보이므로 마케팅 동의를 한 고객에게만 안내한다."],
  ], meta("고객 등급 정책", "고객전략팀"))],
  ["가온유통/영업/2026 1분기 실적.pptx", () => pptx([
    { title: "2026년 1분기 실적", bullets: ["영업기획팀", "2026년 4월 3일"] },
    { title: "매출", bullets: ["1분기 순매출액 66억원, 목표 대비 104%", "할인금액 비중 6.1%로 0.4%p 낮아짐"], table: [["월", "주문금액", "할인금액", "매출액"], ["1월", "2,150", "131", "2,019"], ["2월", "2,240", "139", "2,101"], ["3월", "2,512", "154", "2,358"]], notes: "할인금액이 줄어든 것은 쿠폰 정책을 바꾼 덕분이라고 설명할 것" },
    { title: "주문", bullets: ["주문건수 12만 건", "객단가 5만 7천원", "취소율 2.3%"] },
  ], meta("2026년 1분기 실적", "영업기획팀"))],
  ["가온유통/영업/주문 현황 2026-03.xlsx", () => xlsx([
    ["3월 주문", [["주문번호", "고객번호", "주문일자", "주문금액", "할인금액", "결제수단", "배송상태"], ...ORDERS.map((o) => [o[0], o[1], { date: o[2] }, o[3], o[4], o[5], o[6]])]],
    ["결제수단 코드", [["코드", "결제수단"], ["CD", "카드"], ["AT", "계좌이체"], ["PT", "포인트"]]],
  ], meta("주문 현황 2026-03", "영업지원팀"))],
  ["가온유통/영업/추출/tb_cust_campaign_202603.csv", () => Buffer.from(csv([["CUST_NO", "CUST_NM", "MBL_TEL_NO", "EMAIL_ADDR", "CUST_GRD_CD"], ...CUSTOMERS.filter((c) => c[6] === "VP" || c[6] === "GD").map((c) => [c[0], c[1], c[3], c[4], c[6]])]))],
  ["가온유통/영업/추출/tb_ord_202603.csv", () => Buffer.from(csv([["ORD_NO", "CUST_NO", "ORD_DT", "ORD_AMT", "DSCNT_AMT", "PAY_MTHD_CD", "DLVR_STAT_CD"], ...ORDERS]))],
  ["가온유통/고객/고객 명부 2026-03.xlsx", () => xlsx([
    ["고객", [["고객번호", "고객명", "생년월일", "휴대폰 번호", "이메일", "주소", "등급", "가입일"], ...CUSTOMERS.map((c) => [c[0], c[1], c[2], c[3], c[4], c[5], c[6], { date: c[7] }])]],
  ], meta("고객 명부 2026-03", "고객전략팀"))],
  ["가온유통/고객/개인정보 처리 지침.md", () => Buffer.from([
    "# 개인정보 처리 지침", "",
    "가온유통은 고객과 사원의 개인정보를 업무에 꼭 필요한 만큼만 처리한다.", "",
    "## 개인정보 항목", "",
    "| 항목 | 표준 컬럼 | 마스킹 |", "|---|---|---|",
    "| 고객명, 사원명 | CUST_NM, EMP_NM | 첫 글자만 보임 |", "| 휴대전화번호 | MBL_TEL_NO | 끝 4자리 가림 |",
    "| 이메일주소 | EMAIL_ADDR | 아이디 가림 |", "| 주민등록번호 | RRN | 뒤 7자리 가림 |", "| 계좌번호 | ACCT_NO | 끝 6자리 가림 |", "| 급여금액 | SAL_AMT | 모두 가림 |", "",
    "## 예외", "",
    "급여 대장의 급여금액과 계좌번호는 인사팀 급여 담당자 외에는 볼 수 없다.", "",
    "문의: 데이터관리팀 (data-office@example.kr)", "",
  ].join("\n"))],
  ["가온유통/고객/상담 기록 2026-03.txt", () => Buffer.from("3월 고객 상담 기록 요약\n\n- 3/4 한서윤 고객(010-2381-4471)이 배송 지연을 문의함. 주문번호 O2026030500143, 배송상태 확인 후 안내.\n- 3/12 윤하린 고객이 포인트 결제 취소를 요청함.\n- 3/25 이메일 seoyun.han@example.kr로 VIP 등급 유지 안내를 보냄.\n\n상담 기록에 개인정보가 들어가므로 외부로 공유하지 않는다.\n")],
  ["가온유통/상품/상품 마스터.csv", () => Buffer.from(csv([["PRD_CD", "PRD_NM", "UNIT_PRC", "STCK_QTY"], ...PRODUCTS]))],
  ["가온유통/상품/재고 회의록 2026-03-20.docx", () => docx([
    ["h1", "재고 회의록 (2026-03-20)"],
    ["p", "참석: 상품기획팀, 물류팀, 영업지원팀"],
    ["li", "노이즈캔슬링 헤드폰 재고수량이 18개로 줄어 다음 주 발주한다"],
    ["li", "무선 청소기 판매가는 4월까지 유지한다"],
    ["li", "재고 점검 쿼리(재고점검.sql)를 매주 월요일에 돌린다"],
    ["table", [["상품코드", "상품명", "재고수량"], ["P00300499", "노이즈캔슬링 헤드폰", "18"], ["P00100231", "무선 청소기 V8", "42"]]],
  ], meta("재고 회의록 2026-03-20", "상품기획팀"))],
  ["가온유통/인사/사원 명부 2026.xlsx", () => xlsx([
    ["사원", [["사번", "성명", "부서", "입사일", "휴대전화번호", "이메일"], ["E2018031", "강민재", "D110", { date: "2018-03-02" }, "010-4471-2290", "minjae.kang@gaon.example.kr"], ["E2019072", "오수빈", "D120", { date: "2019-07-15" }, "010-6620-3381", "subin.oh@gaon.example.kr"], ["E2021040", "백지안", "D210", { date: "2021-04-01" }, "010-2209-7745", "jian.baek@gaon.example.kr"]]],
    ["부서", [["부서코드", "부서명"], ["D110", "영업기획팀"], ["D120", "고객전략팀"], ["D210", "인사팀"], ["D310", "데이터관리팀"]]],
  ], meta("사원 명부 2026", "인사팀"))],
  ["가온유통/인사/급여 지급 안내.docx", () => docx([
    ["h1", "3월 급여 지급 안내"],
    ["p", "3월 급여는 3월 25일에 등록된 급여계좌로 이체한다. 계좌를 바꾼 사원은 3월 20일까지 인사팀에 알린다."],
    ["p", "예: 강민재 사원(사번 E2018031)의 급여계좌 110-482-339021로 이체 예정."],
    ["p", "급여와 계좌번호, 주민등록번호(예: 850315-1234567)는 개인정보다. 메일로 보내지 않는다."],
  ], meta("3월 급여 지급 안내", "인사팀"))],
  ["가온유통/재무/2026 예산.xlsx", () => xlsx([
    ["부서별 예산", [["부서", "1분기", "2분기", "3분기", "4분기", "합계"], ["영업기획팀", 320, 340, 360, 380, 1400], ["고객전략팀", 180, 180, 200, 200, 760], ["인사팀", 90, 90, 95, 95, 370], ["데이터관리팀", 140, 150, 150, 160, 600]]],
  ], meta("2026 예산", "재무팀"))],
  ["가온유통/재무/1분기 결산 보고.pptx", () => pptx([
    { title: "2026년 1분기 결산", bullets: ["재무팀"] },
    { title: "손익", bullets: ["매출액 66억원", "매출총이익률 31%", "판매관리비 예산 집행률 94%"], table: [["항목", "금액(억원)"], ["매출액", "66.0"], ["매출원가", "45.5"], ["매출총이익", "20.5"]] },
  ], meta("2026년 1분기 결산", "재무팀"))],
  ...Object.entries(sql).map(([p, text]) => ["가온유통/" + p, () => Buffer.from(text)]),
  ["가온유통/데이터관리/데이터 표준 안내.md", () => Buffer.from([
    "# 데이터 표준 안내", "",
    "모든 DB 컬럼은 IT 메타(표준 컬럼)에서 이름과 타입을 가져온다. 표준 컬럼은 표준 단어를 이어 만든다(고객 + 번호 = CUST_NO).", "",
    "- 새 컬럼은 데이터관리팀의 승인을 받아 IT 메타에 먼저 등록한다.", "- 개인정보 컬럼은 IT 메타에 개인정보 여부와 마스킹 규칙을 함께 적는다.",
    "- DW.D_CUST의 MBL_TELNO는 표준(MBL_TEL_NO)과 다르다. 다음 정비 때 바로잡는다.", "",
  ].join("\n"))],
  /* the data office's registry, apart from the documents */
  ["registry/business-dictionary.json", () => Buffer.from(JSON.stringify(DICTIONARY, null, 1) + "\n")],
  ["registry/it-meta.csv", () => Buffer.from(csv([["표준컬럼명", "논리명", "데이터타입", "길이", "소수점", "도메인", "개인정보여부", "암호화유형", "마스킹규칙", "설명"], ...META]))],
  ["registry/standard-words.csv", () => Buffer.from(csv([["표준단어", "영문약어"], ...WORDS]))],
  ["registry/schema-syscat.csv", () => Buffer.from(csv([["SERVER", "TABSCHEMA", "TABNAME", "COLNAME", "TYPENAME", "LENGTH", "SCALE", "REMARKS", "KEYSEQ"], ...SCHEMA]))],
  ["registry/sensitive.json", () => Buffer.from(JSON.stringify(META.filter((m) => m[6] === "Y").map((m) => ({ column: m[0], enc_type: m[7], ...(m[8] ? { rule: m[8] } : {}) })), null, 1) + "\n")],
  ["README.md", () => Buffer.from([
    "# 가온유통 예제 코퍼스", "",
    "fuzzydocs를 시험하려고 지어낸 회사 자료입니다. 이름, 연락처, 주민등록번호, 계좌번호, 금액은 모두 지어낸 것입니다.", "",
    "- `가온유통/`: 폴더 열기로 여는 문서 폴더 (보고서, 정책, 시트, CSV 추출본, SQL)",
    "- `registry/`: 데이터관리팀이 관리하는 파일",
    "  - `business-dictionary.json`: 업무 용어 사전 (용어 › 사전 추가 › 파일에서)",
    "  - `it-meta.csv`: IT 메타, 표준 컬럼 (물리명, 논리명, 타입, 개인정보, 마스킹)",
    "  - `standard-words.csv`: 표준 단어와 영문 약어",
    "  - `schema-syscat.csv`: Db2 서버 세 대(PRDOLTP, PRDDW, PRDHR)의 SYSCAT.COLUMNS",
    "  - `sensitive.json`: 개인정보 컬럼 (설정 › 개인정보)", "",
  ].join("\n"))],
];

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || path.join(here, "..", "..", "build", "corporate"));
  rmSync(out, { recursive: true, force: true });
  for (const [rel, make] of FILES) { const f = path.join(out, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, make()); }
  console.log(`wrote ${FILES.length} files under ${out}`);
}
