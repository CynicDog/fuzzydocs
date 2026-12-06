# Kestrelmoor 문서 작성 지침 (한국어판)

`fixtures/insurer/ko/`는 Kestrelmoor Insurance DAC 말뭉치의 한국어판이다. 회사도, 사람도, 2025년에 일어난 일도, 모든
숫자도 영어판과 같다. 다른 회사를 만드는 것이 아니라 같은 회사의 같은 기록을, 한국 손해보험사의 실무자가 처음부터
한국어로 썼다면 어떻게 썼을지를 기준으로 다시 쓴다. 문장을 하나씩 옮기는 번역이 아니다.

영어판의 규칙(`../WRITING.md`)과 회사의 사실(`../WORLD.md`, `../world/facts.json`)이 그대로 적용된다. 이 문서는 그
위에 한국어판에만 해당하는 규칙을 정한다. 숫자 검사는 `tools/fixtures/insurer/check-ko.mjs`가 한다.

## 1. 파일과 머리말

- 영어 문서 하나에 한국어 문서 하나. `ko/docs/` 아래에 영어판과 같은 폴더 구조로 두되, 폴더와 파일 이름은 한국어로
  쓴다(3절의 표). 파일은 머리말 `path`와 같은 위치·같은 이름에 확장자만 `.md`로 둔다.
- 머리말의 키는 영어 그대로(`title`, `path`, `render`, `author`, `date`, `audience`, `facts`, `numbers`, SQL은
  `dialect`, `statement`)이고 값은 한국어로 쓴다. 여기에 `original`을 더해 영어 원문의 경로(`docs/` 기준, `.md`
  포함)를 적는다.
- `render`, `date`, `dialect`, `statement`, `facts`는 원문과 같다. 원문이 인용한 사실을 한국어판도 인용한다.
- `numbers`는 원문 항목을 한국어로 옮기되, **콜론 앞은 본문에 쓴 그대로의 숫자 표기**여야 한다. 원문이
  `"€5,000,000: …"`이고 본문에 `500만 유로`라고 썼다면 `"500만 유로: 건당 최대 인수한도, …"`로 쓴다. 콜론 뒤의 설명도
  한국어로 쓴다.
- `author`, `audience`는 `이름, 직함` 순서: `Orla Kinsella, 이사회 사무국장`.

```yaml
---
title: 이사회 의사록(2025년 3월 27일)
path: 01 이사회와 거버넌스/이사회/2025-03-27 이사회 의사록.docx
original: 01 Board and governance/Board/2025-03-27 Board minutes.md
render: docx
author: Orla Kinsella, 이사회 사무국장
date: 2025-03-27
audience: 이사회
facts:
  - profitOrLoss.2024
numbers:
  - "226.3%: (2억 4,340만 유로 - 3월 31일 기준 세후 순추정액 1,460만 유로) ÷ SCR 1억 110만 유로, SCR은 2024년 말 금액으로 고정"
  - "14.4%p: 240.8% - 226.3%"
---
```

## 2. 숫자, 날짜, 통화

검사기가 읽는 형식이 곧 표기 규칙이다. 원문과 같은 정밀도로 쓴다.

| 대상 | 쓰는 법 | 예 | 쓰지 않는 법 |
|---|---|---|---|
| 100만 유로 이상(본문) | 만·억 단위, 마지막 단위는 10만 유로까지 | 4,240만 유로, 2억 9,300만 유로, 1,460만 유로, 12억 유로 | €42.4m, 42,400,000유로, 4천2백4십만 유로 |
| 100만 유로 미만(본문) | 자릿수 그대로, 또는 만·천 단위 | 615,000유로, 61만 5천 유로, 9,000유로 | €615k |
| 표 | 표 위에 `(단위: 백만 유로)`, 셀은 소수 첫째 자리 | 136.0, 309.8, △3.8 | 셀마다 "백만 유로" 반복 |
| 표(소액) | 열 머리에 단위: `금액(유로)`, `금액(천 유로)` | 9,000 | |
| 비율 | 소수 첫째 자리, % | 101.3%, 211.2% | 101.3퍼센트 |
| 비율의 차이 | %p | 3.2%p 상승, 29.6%p 하락 | 3.2% 상승(비율 차이를 %로) |
| 금리·수익률 차이 | bp | 25bp | |
| 건수·인원 | 숫자 뒤에 단위 붙여 씀 | 139,000건, 1,206건, 14명 | 13.9만 건 |
| 날짜(본문) | 연월일 | 2025년 2월 17일, 같은 해 안에서는 2월 17일 | 2025.2.17, 17 February |
| 날짜(표) | ISO 8601 | 2025-02-17 | |
| 요일·시각 | 괄호 요일, 24시간제 | 3월 27일(목) 10:00 | 오전 10시 정각 |
| 기간 | 물결표 | 2월 3일~4일, 2025년 1분기, 상반기 | 3–4 February |
| 회계연도 | 연도 + 회계연도 | 2025 회계연도, FY2025(표·제목에서만) | |

- 통화는 유로(EUR) 그대로이며 원화로 환산하지 않는다.
- 금액 표기 원칙: 원문이 `€42.4m`(소수 첫째 자리)이면 `4,240만 유로`, `€14.60m`이면 `1,460만 유로`, `€243.4m`이면
  `2억 4,340만 유로`. 원문이 `€48.48m`처럼 1만 유로 단위까지 쓰면 `4,848만 유로`.
- 음수는 본문에서 말로 쓴다(`380만 유로 손실`, `150만 유로 감소`). 표에서는 `△3.8` 또는 `(3.8)`.
- 표의 단위는 표 바로 위 줄의 `(단위: 백만 유로)`, 또는 열 머리의 괄호(`금액(천 유로)`, `손해율(%)`, `증감(%p)`,
  `건수(건)`)가 정한다. 열 머리에 `율`, `비율`, `비중`이 있으면 %로, `건수`, `인원`이 있으면 건수로 읽는다. 단위가
  백만 유로인 표에 건수 열을 둘 때는 열 머리에 `(건)`을 붙인다.
- 대사(reconciliation)처럼 유로 단위까지 맞아야 하는 문서는 본문과 표 모두 자릿수 그대로(29,860,799유로,
  `(단위: 유로)`) 쓴다. 천 유로로 관리하는 수치(Larch 프로젝트 원가)는 `19,600천 유로`처럼 쓸 수 있다.
- `(단위: 백만 유로)` 표의 셀은 검사기가 `136.0백만 유로`로 읽는다. 사실이 아닌 셀(계획, 차이, 합계)은 `numbers`에 그
  형태로 적는다(`"11.17백만 유로: 계획 대비 차이"`). 같은 금액을 본문에도 쓰면 본문 표기로 한 번 더 적는다.
- 날짜 범위는 `2월 15일~28일`처럼 써도 되고, 기간을 나타내는 연도 범위는 `2026년~2028년`으로 쓴다.
- 검사기가 숫자로 보지 않는 것: 날짜, 시각, 연도, 조·항·호(`제33조`, `제2항`), 문단(`문단 53`), 기준서 번호(`IFRS 17`,
  `K-IFRS 1117`, `ISO 31000`), 식별번호와 코드(`KM-MOT-2025-000123`, `S.05.01`, `R0110`), 차수(`제3차`, `2차`).
  `30일 이내`, `72시간`, `18개월` 같은 기간은 숫자이므로 13 이상이면 사실이거나 `numbers`에 있어야 한다.

## 3. 폴더와 파일 이름

| 영어 | 한국어 |
|---|---|
| 01 Board and governance | 01 이사회와 거버넌스 |
| 02 Finance | 02 재무 |
| 03 Actuarial | 03 계리 |
| 04 Underwriting | 04 언더라이팅 |
| 05 Claims | 05 보상 |
| 06 Reinsurance | 06 재보험 |
| 07 Risk and compliance | 07 리스크관리와 준법 |
| 08 People | 08 인사 |
| 09 IT and data | 09 IT와 데이터 |
| 10 Distribution and products | 10 판매채널과 상품 |
| 11 Netherlands branch | 11 네덜란드 지점 |

| 하위 폴더 | 한국어 | 하위 폴더 | 한국어 |
|---|---|---|---|
| Board | 이사회 | Audit Committee | 감사위원회 |
| Risk Committee | 위험관리위원회 | Remuneration Committee | 보수위원회 |
| Executive Committee | 경영위원회 | Reserving Committee | 준비금위원회 |
| Underwriting Committee | 언더라이팅위원회 | Correspondence | 메일 |
| SQL | SQL | Investments | 자산운용 |
| Catastrophe | 자연재해 | Experience | 경험통계 |
| Pricing | 요율 | Reserving | 지급준비금 |
| Injury | 대인 | MI | MI |
| SIU | SIU | Technical | 보상기술 |
| Business continuity | 업무연속성 | Complaints | 민원 |
| Internal audit | 내부감사 | Outsourcing | 업무위탁 |
| Data governance | 데이터 거버넌스 | Incidents | 장애 |
| Lakehouse | 레이크하우스 | Analytics | 분석 |
| Project Larch | Larch 프로젝트 | Third parties | ICT 제3자 |
| Marketing | 마케팅 | Product development | 상품개발 |
| Insight | 영업분석 | General ledger | 총계정원장 |
| Management accounts | 관리회계 | Solvency II | Solvency II |
| Claim files | 사고 파일 | Payments | 보험금 지급 |
| Storm Fennick | 폭풍 페닉 | Dashboards | 대시보드 |
| Bordereaux | 보더로 | Broker statements | 중개사 수수료 명세서 |
| Policy documents | 증권 서류 | Renewal notices | 갱신 안내문 |
| Status | 진행 현황 | Database DDL | 데이터베이스 DDL |

- 파일 이름은 한국 회사의 공유 드라이브에서 흔히 보는 형태로 쓴다: 날짜(ISO) + 문서 종류 + 대상.
  `2025-03-27 이사회 의사록`, `2025-02-07 RE 폭풍 전담반 인력 배치`, `상업용 재산 인수지침 v2.1`이 아니라
  `기업재산 인수지침 v2.1`.
- 메일 제목의 `RE:`는 그대로 둔다. 증권번호·사고번호·민원번호 같은 식별자도 그대로 둔다.
- 파일 이름에 쓸 수 없는 문자(`/ \ : * ? " < > |`)는 쓰지 않는다. 가운뎃점(·)은 쓴다.

## 4. 고유명사

- **사람 이름은 로마자 그대로** 쓴다: `Siobhán Ferriter 대표이사`, `Dr Padraig Lennon 계리책임자`. 한글 음역은 하지 않는다.
  호칭은 이름 뒤에 직함을 붙이거나(`Ronan Tierney 보상총괄`), 의사록과 보고서에서 두 번째부터는 직함만 쓴다
  (`보상총괄은 …`). 메일 본문의 호칭은 `Michelle 님`.
- **회사 이름**: 당사는 처음에 `Kestrelmoor Insurance DAC(이하 "당사")`, 이후 `당사`. 문서 밖 사람에게 쓰는 서신에서는
  `Kestrelmoor`. 중개사, 재보험자, 손해사정법인, 고객사 이름은 로마자 그대로(`Halvard Re SE`, `Ardfinnan Insurance
  Brokers Ltd`). 법인 형태는 로마자 그대로 둔다(Ltd, DAC, B.V., SE, AG).
- **사건과 사업 이름**: `폭풍 페닉`(처음에 `폭풍 페닉(Storm Fennick)`, 이후 `폭풍 페닉` 또는 `페닉`), `Larch 프로젝트`(처음에 `계약관리 차세대
  시스템 구축 사업(Larch 프로젝트)`), `로테르담항 컨테이너 화재`, `Hawthorn 조사`(SIU의 조직적 위장사고 조사,
  원문 Operation Hawthorn).
- **지명**: 한글 표기, 아일랜드의 카운티는 `~주`.

| 원문 | 한국어 | 원문 | 한국어 |
|---|---|---|---|
| Ireland | 아일랜드 | Netherlands | 네덜란드 |
| Dublin | 더블린 | Cork | 코크(주는 코크주) |
| Rotterdam | 로테르담 | Port of Rotterdam | 로테르담항 |
| Galway | 골웨이주 | Mayo | 메이요주 |
| Clare | 클레어주 | Kerry | 케리주 |
| Limerick | 리머릭주(시는 리머릭) | Sligo | 슬라이고주 |
| Donegal | 도니골주 | Waterford | 워터퍼드주 |
| Tipperary | 티퍼레리주 | Wexford | 웩스퍼드주 |
| Waalhaven | 발하번 | Lahinch | 라힌치 |
| Ennis | 에니스 | Shannon | 섀넌 |

  거리 주소, Eircode, 우편번호는 로마자 그대로 둔다(`4 Gannet Quay, Dublin 2`).
- **법령과 감독기관**: 실제 이름을 한국어로 쓰고 처음에 원어를 괄호에 둔다. 조문을 인용하지 않고 무엇을 요구하는지만
  쓴다.

| 원문 | 한국어 |
|---|---|
| Central Bank of Ireland | 아일랜드 중앙은행(CBI) |
| Data Protection Commission | 아일랜드 개인정보보호위원회(DPC) |
| Financial Services and Pensions Ombudsman | 금융서비스·연금 옴부즈만(FSPO) |
| An Garda Síochána | 아일랜드 경찰(An Garda Síochána) |
| Injuries Resolution Board | 상해배상위원회(Injuries Resolution Board, IRB) |
| De Nederlandsche Bank / AFM | 네덜란드 중앙은행(DNB) / 네덜란드 금융시장감독청(AFM) |
| EIOPA | 유럽보험연금감독청(EIOPA) |
| Solvency II Directive 2009/138/EC | Solvency II 지침(Directive 2009/138/EC) |
| Delegated Regulation (EU) 2015/35 | Solvency II 위임규정(Delegated Regulation (EU) 2015/35) |
| Consumer Protection Code 2012 | 소비자보호규정(Consumer Protection Code 2012, CPC) |
| GDPR Articles 33 and 34 | GDPR 제33조·제34조 |
| Insurance Distribution Directive | 보험판매지침(IDD) |
| DORA | 디지털 운영복원력법(DORA) |
| Individual Accountability Framework | 개인책임체계(IAF) |
| Companies Act 2014 | 2014년 회사법(Companies Act 2014) |
| Protection of Employment Act 1977 | 1977년 고용보호법(Protection of Employment Act 1977) |
| Organisation of Working Time Act 1997 | 1997년 근로시간법(Organisation of Working Time Act 1997) |
| Insurance Compensation Fund | 보험보상기금(ICF) |
| insurance levy | 보험부과금(levy) |

## 5. 직함과 회의체

| 원문 | 한국어 | 원문 | 한국어 |
|---|---|---|---|
| Chair (Board) | 이사회 의장 | Independent non-executive director | 사외이사 |
| Shareholder non-executive director | 기타비상무이사(주주 추천) | Company Secretary | 이사회 사무국장 |
| Chief Executive Officer | 대표이사(CEO) | Chief Financial Officer | 재무총괄(CFO) |
| Chief Underwriting Officer | 언더라이팅총괄(CUO) | Chief Claims Officer | 보상총괄(CCO) |
| Chief Risk Officer | 위험관리책임자(CRO) | Head of Actuarial Function | 계리책임자 |
| Chief Information Officer | IT총괄(CIO) | Chief People Officer | 인사총괄(CPO) |
| Head of Compliance | 준법감시인 | Head of Internal Audit | 내부감사책임자 |
| Data Protection Officer | 개인정보 보호책임자(DPO) | Country Manager, Netherlands branch | 네덜란드 지점장 |
| Head of Reinsurance | 재보험팀장 | Head of SIU | SIU팀장 |
| Programme Director, Project Larch | Larch 프로젝트 총괄(PD) | Financial Controller | 재무관리팀장 |
| Head of Pricing | 요율팀장 | Claims Operations Manager, Cork | 코크 보상센터장 |
| Underwriting Manager, Commercial Property | 기업재산 언더라이팅팀장 | Head of Distribution | 영업총괄 |
| Head of Marine Cargo | 적하보험팀장 | Head of Financial Reporting | 재무보고팀장 |
| Data Governance Lead | 데이터거버넌스 담당 | claims handler | 보상 담당자 |
| loss adjuster | 손해사정사(법인은 손해사정법인) | underwriter | 언더라이터 |
| Board of Directors | 이사회 | Audit Committee | 감사위원회 |
| Risk Committee | 위험관리위원회 | Remuneration and Nomination Committee | 보수·후보추천위원회 |
| Executive Committee | 경영위원회 | Reserving Committee | 준비금위원회 |
| Underwriting Committee | 언더라이팅위원회 | Investment Committee | 투자위원회 |
| Steering Committee | 운영위원회 | Special Investigations Unit | 보험사기특별조사팀(SIU) |

원문에 직함만 있고 위 표에 없는 직무는 `~ 담당`(Analyst), `선임 ~`(Senior), `~팀장`(Head of, Manager)으로 쓴다:
리스크 분석 담당, 준법감시 담당, 감독보고 담당, 선임 계리분석가, 고객분석팀장, 데이터 이관 책임자.

## 6. 용어

용어는 아래 출처의 한국어를 따른다. 한 문서 안에서 같은 개념은 같은 말로 쓴다.

- 「보험업법」, 「보험업감독규정」·「보험업감독업무시행세칙」(금융위원회·금융감독원): 원수보험료, 보유보험료, 경과보험료,
  출재·수재, 재보험자산, 지급준비금, 미경과보험료적립금, 손해율, 사업비율, 지급여력비율, 손해사정, 구상, 민원.
- 「금융회사의 지배구조에 관한 법률」: 사외이사, 기타비상무이사, 감사위원회, 위험관리위원회, 보수위원회,
  임원후보추천위원회, 내부통제기준, 위험관리기준, 준법감시인, 위험관리책임자.
- K-IFRS 제1117호 「보험계약」 한국어판(한국회계기준원): 보험수익, 보험서비스비용, 보험서비스결과, 보험금융수익(비용),
  잔여보장요소, 발생사고요소, 손실요소, 위험조정(비금융위험에 대한 위험조정), 보험계약마진, 보험료배분접근법,
  보험취득현금흐름, 이행현금흐름, 보유 재보험계약. 당사가 적용하는 기준은 EU가 채택한 IFRS 17이므로 본문에서는
  `IFRS 17`이라 쓰고, 용어만 K-IFRS 1117 한국어판을 따른다.
- 금융감독원 K-ICS(신지급여력제도) 해설서의 용어를 Solvency II에 대응시킨다: 요구자본(SCR), 최저요구자본(MCR),
  가용자본(Own Funds), 위험마진, 최선추정부채, 표준모형, 자연재해위험, 일반손해보험위험, 시장위험, 운영위험.
- 손해보험협회 「손해보험 용어사전」과 실무 관행: 보종, 담보, 보험가입금액, 자기부담금, 개별추산액, 미보고발생손해액,
  발생손해액, 최종손해액, 사고연도, 진전계수, 대인·대물, 무사고할인, 갱신, 실효, 해지, 배서, 청약철회, 보더로.

| 원문 | 한국어 |
|---|---|
| Gross Written Premium | 원수보험료 |
| Net written premium | 보유보험료 |
| Earned premium | 경과보험료 |
| Unearned premium | 미경과보험료 |
| Insurance Revenue | 보험수익 |
| Insurance service expenses / result | 보험서비스비용 / 보험서비스결과 |
| Insurance finance income or expenses | 보험금융수익(비용) |
| Liability for Remaining Coverage (LRC) | 잔여보장요소(LRC) |
| Liability for Incurred Claims (LIC) | 발생사고요소(LIC) |
| Loss component | 손실요소 |
| Risk Adjustment | 위험조정 |
| Contractual service margin | 보험계약마진(CSM) |
| Premium allocation approach | 보험료배분접근법(PAA) |
| Acquisition cash flows | 보험취득현금흐름 |
| Reinsurance contracts held | 보유 재보험계약 |
| Loss Ratio / Expense ratio / Combined Ratio | 손해율 / 사업비율 / 합산비율 |
| Claims paid / incurred | 지급보험금 / 발생손해액 |
| Case reserve | 개별추산액 |
| IBNR | 미보고발생손해액(IBNR) |
| Claims provision / reserves | 지급준비금 |
| Ultimate loss | 최종손해액 |
| Accident year / underwriting year | 사고연도 / 인수연도 |
| Development triangle / factor | 손해진전삼각형 / 진전계수 |
| Chain ladder / Bornhuetter-Ferguson | 체인래더법 / BF법 |
| Prior-year development | 전년도 이전 사고의 손해액 진전(유리한·불리한 진전) |
| Claims inflation | 보험금 인플레이션 |
| Frequency / severity | 사고빈도 / 사고심도 |
| Large loss | 대형사고(고액사고) |
| Policy number / claim number | 증권번호 / 사고번호 |
| Policyholder / insured | 계약자 / 피보험자 |
| Line of business / cover | 보종 / 담보 |
| Sum insured / excess | 보험가입금액 / 자기부담금 |
| Ceded / assumed | 출재 / 수재 |
| Ceded premium | 출재보험료 |
| Reinsurance asset / recoverable | 재보험자산 / 재보험 회수 예정액 |
| Excess of loss / quota share | 초과손해액재보험(XoL) / 비례재보험(쿼터셰어) |
| Catastrophe programme | 자연재해 XoL 프로그램(Cat XoL) |
| Retention / limit / layer | 보유(retention) / 한도 / 레이어 |
| Reinstatement (premium) | 복원 / 복원보험료 |
| Loss advice | 손해통지(loss advice) |
| Solvency ratio | 지급여력비율 |
| SCR / MCR / own funds | 요구자본(SCR) / 최저요구자본(MCR) / 가용자본 |
| Technical provisions | 기술적준비금 |
| ORSA | 자체위험·지급여력평가(ORSA) |
| SFCR | 지급여력·재무상태보고서(SFCR) |
| Risk appetite | 위험선호 |
| Risk register | 리스크 관리대장 |
| Key risk indicator | 핵심리스크지표(KRI) |
| Internal control / three lines | 내부통제 / 3선 방어체계 |
| Outsourcing | 업무위탁 |
| Complaint | 민원 |
| Vulnerable customer | 취약 금융소비자 |
| Personal data breach | 개인정보 유출 |
| Underwriting guidelines / authority | 인수지침 / 인수 전결권 |
| Referral | 상위 승인 요청(referral) |
| Mid-term adjustment | 중도 배서 |
| Renewal / lapse / cancellation | 갱신 / 실효 / 해지 |
| Cooling-off | 청약철회 |
| No claims discount | 무사고할인(NCD) |
| Business interruption | 기업휴지(BI) |
| Broker / commission | 중개사 / 중개수수료 |
| Terms of business agreement | 중개사 업무협약(TOBA) |
| Bordereau | 보더로 |
| Subrogation / salvage | 구상 / 잔존물 |
| Storm desk | 폭풍 전담반 |
| Fast track / core / complex and large loss / litigation | 간이처리 / 일반 / 고액·복합 / 소송 |
| Trial balance / journal | 시산표 / 분개(전표) |
| Policy administration system | 계약관리시스템 |
| Data migration / mock load | 데이터 이관 / 모의 이관 |
| Earned value (CPI, SPI, EAC) | 획득가치(EV): 원가성과지수(CPI), 일정성과지수(SPI), 완료시점 예상원가(EAC) |
| Attachment / exhaust point | 개시점 / 소진점 |
| A priori loss ratio | 기대손해율(a priori) |
| Tail factor | 꼬리계수 |
| Technical price | 기술보험료 |
| Event default reserve | 표준 추산액 |
| Overall solvency needs | 자체 필요자본 |
| Claims provision / premium provision (Solvency II) | 보험금부채 / 보험료부채 |
| Personal Injuries Guidelines | 상해배상 가이드라인(Personal Injuries Guidelines) |
| Identified staff | 보수 규제 대상 임직원(Identified Staff) |
| Declinature / nil claim | 면책(부지급) / 무지급 종결 |
| Open cover / any one conveyance | 포괄예정보험(open cover) / 운송용구당 |
| Surveyor (marine) | 검정인 |
| Staff Forum / voluntary redundancy | 노사협의회 / 희망퇴직 |

보종 이름은 다음으로 통일한다. 표와 짧은 자리에서는 괄호 안의 줄임말을 쓴다.

| 원문 | 한국어 |
|---|---|
| Private motor | 개인용 자동차보험(자동차) |
| Household | 주택보험(주택) |
| Commercial property | 기업재산보험(기업재산) |
| SME liability | 중소기업 배상책임보험(배상책임) |
| Marine cargo | 적하보험(적하) |

- 영어 약어는 한국 실무에서 그대로 쓰는 것만 남긴다: IFRS 17, Solvency II, SCR, MCR, ORSA, SFCR, QRT, IBNR, LEI,
  IBAN, BIC, GDPR, DORA, KRI, NCD, XoL, PML, CPI, SPI, EAC. 처음 나올 때 한국어를 앞에 쓰고 약어를 괄호에 둔다
  (`요구자본(SCR)`). 그 뒤로는 어느 한쪽으로 통일한다.
- 영어 단어를 한글로 옮겨 적기만 한 말(`리저빙`, `클레임`, `커버`, `프리미엄`)은 쓰지 않는다. 각각 준비금 산출, 사고·보험금,
  담보, 보험료다. 업계가 실제로 쓰는 외래어는 쓴다: 언더라이팅, 언더라이터, 레이어, 보더로, 레이크하우스.

## 7. 문체: 장르별

### 의사록(이사회, 위원회)

- 머리에 개최 정보를 개조식으로: `일시`, `장소`, `출석`, `배석`, `불참`, `서기`. 출석 현황은 표로 둔다.
- 안건은 `## 1. 개회 및 성원 확인, 이해상충 신고` 식으로 번호를 붙이고, 세부 항목은 `1.1`, `1.2`.
- 문장은 `~함`, `~하였음`으로 끝내되, 발언의 요지는 `~고 설명함`, `~고 답변함`, `~을 요청함`으로 쓴다. 매 문장
  주어를 앞세우지 않는다. 같은 사람이 이어서 말하면 주어를 생략한다.
- 의결은 굵게 `**의결사항**`으로 시작하고 `원안대로 승인함`, `~하기로 의결함`, `~에게 위임하기로 함`으로 맺는다.
  반대·유보 의견은 누가 무엇을 근거로 했는지 남긴다(`Achterberg 의장은 위원회에서 밝힌 반대 의견을 다시 밝힘`).
- 끝에 `의결사항 요약` 표와 `후속조치` 표(번호, 조치, 담당, 기한)를 두고, `위 의사록이 사실과 같음을 확인함.`과
  서명란으로 맺는다.

> 1.1 의장은 10:00에 개회를 선언함. 재적이사 7명 전원이 출석하여 성원되었음.
>
> 4.2 이번 추정액은 자연재해 모델의 고위 시나리오인 5,200만 유로를 크게 밑돌아, 이사회가 정한 수시 ORSA 실시 요건 중
> 첫째 요건에는 해당하지 않음. van Dalen 위험관리책임자는 SCR을 연말 금액으로 고정하면 지급여력비율이 약 226.3%로
> 14.4%p 하락한다고 보고함.
>
> 3.4 **의결사항** 2024 회계연도 재무제표와 이사보고서를 원안대로 승인하고, 의장과 대표이사에게 서명을 위임하기로
> 의결함. 2024 회계연도 결산배당은 하지 않기로 함.

### 보고서(경영위원회 월간보고, 준비금 보고서, ORSA, 내부감사, 사후검토)

- 맨 앞에 `요약`(또는 `보고 요지`)을 개조식으로 둔다. 항목은 명사형으로 끝낸다: `~임`, `~함`, `~ 예정`, `~ 필요`, 또는
  명사로 끝맺음(`전년 대비 3.2%p 상승`).
- 본문의 분석과 판단은 서술형(`~다`)으로 쓴다. 왜 그렇게 판단했는지, 무엇이 아직 불확실한지를 쓴다.
- 표 위에는 `(단위: 백만 유로)`를 둔다. 표 아래 주석은 `주: …`.
- 한 문단 안에서 개조식과 서술형을 섞지 않는다.

> **요약**
> - 2025년 합산비율 101.3%, 전년 대비 5.9%p 상승. 폭풍 페닉의 순손해 1,660만 유로를 빼면 95.8%
> - 자동차보험 손해율 71.2%. 수리비 상승이 계속되어 7월 1일 요율 4.5% 인상 시행
> - 지급여력비율 211.2%, 목표 구간 상단(200%) 상회

### 규정·지침·방침(인수지침, 보상업무 처리지침, 보수정책, 위험선호, 데이터 거버넌스 헌장)

- `제1장 총칙`, `제1조(목적)`, `제2조(적용 범위)`, `제3조(정의)` 식으로 장·조를 세우고, 조 안은 `① ②`(항), `1. 2.`(호),
  `가. 나.`(목)로 나눈다. 원문의 절 구성이 조문에 맞지 않는 부분(배경 설명, 개정 이력)은 조문 밖의 `부칙`이나
  `개정 이력` 표로 둔다.
- 문장은 `~한다`, `~하여야 한다`, `~할 수 있다`, `~하지 아니한다`로 쓴다. `~해야 합니다`는 쓰지 않는다.
- 조문 번호는 숫자 검사에서 빠진다. 한도, 기한, 비율은 숫자이므로 `numbers`에 근거를 둔다.

> 제12조(최대 인수한도) ① 단일 위험의 최대 인수한도는 보험가입금액 기준 500만 유로로 한다.
> ② 다음 각 호의 위험은 제1항의 한도의 2분의 1을 넘어 인수하지 아니한다.
> 1. 가연성 심재 샌드위치 패널을 사용한 건물
> 2. 폭풍 피해 7개 주에서 위험조사를 하지 않은 지붕

### 품의·보고·내부 메모(재무 영향 분석, 회수 계산, 법률 질의)

- `제목`, `수신`, `발신`, `일자`를 머리에 두고, 본문은 `1. 보고 취지`, `2. 현황`, `3. 검토 의견`, `4. 요청 사항` 순서를
  기본으로 한다(원문의 구성이 다르면 그 내용에 맞게).
- 요청은 분명하게 쓴다: `아래와 같이 승인을 요청드립니다.`(품의) 또는 `~을 보고함`(보고). 품의서의 결론 문장만
  `-습니다`를 쓰고 나머지는 개조식으로 쓴다.

### 메일

- 한국 회사의 업무 메일처럼 쓴다. 머리는 Outlook 한국어판이 내보내는 형식: `보낸 사람:`, `받는 사람:`, `참조:`,
  `보낸 날짜: 2025년 2월 7일 금요일 오후 6:42`, `제목: RE: 폭풍 전담반 인력 배치`. 이전 메일은
  `-----원본 메시지-----` 아래에 둔다. 최신 메일이 맨 위.
- 인사(`Michelle 님, Gráinne 님,`), 용건, 맺음(`Ronan 드림`)의 순서. `-습니다`체를 쓰되 동료끼리는 짧게 쓴다.
  `~하시기 바랍니다`의 남발, `참고 부탁드립니다`의 반복, 메일 끝마다 `감사합니다`를 붙이는 습관은 피한다.
- 결정 사항은 번호를 붙여 짧게: `1. 더블린 파견 인력은 월요일부터 3주간 유지합니다.`

### 발표자료(pptx)

- 슬라이드 본문은 개조식 명사형. 한 줄에 한 메시지. 발표자 메모(`Notes:`)는 말하듯이 `-습니다`체로 쓴다.

### 약관과 상품정보문서(IPID)

- 약관은 국내 손해보험 표준약관의 말투: `회사는 … 손해를 보상합니다`, `다음 중 어느 하나에 해당하는 손해는 보상하지
  않습니다`. 약관과 IPID, 고객 안내문만 `-ㅂ니다`체를 쓴다. 용어 정의는 `제2조(용어의 정의)`에 모은다.

### SQL

- SQL 문장은 원문과 한 글자도 다르지 않게 둔다(문자열 리터럴, 별칭, 들여쓰기 포함). 바꾸는 것은 `--`와 `/* */`
  주석뿐이다. 검사기가 주석을 뺀 SQL을 원문과 비교한다.
- 머리 주석은 원문의 항목을 한국어로 쓴다: `목적`, `작성자`, `작성일`, `서버`, `원천`, `적재 대상`, `규칙`, `변경 이력`,
  `유의사항`. 주석 본문은 개조식 명사형(`~ 기준`, `~ 제외`, `~ 확인용`)이나 짧은 `~한다`체로 쓴다.
- 테이블·컬럼 이름은 주석 안에서도 그대로 쓰고, 처음 나올 때 한국어 의미를 붙인다(`CLM.CLAIM(사고 기본)`).

```sql
-- 목적      총계정원장 기준 2025년 12월 31일 시산표. 계정별 차변·대변·잔액, 잔액 합계 0 검증, 전표별 대차 일치
--           검증, 각 계정의 IFRS 17 재무제표 항목 대응.
-- 작성자    Brian Treacy, 재무관리팀장
-- 작성일    2026-01-09
```

## 8. 피해야 할 문장

번역투와 기계가 쓴 듯한 문장은 쓰지 않는다. 쓰기 전에 한국 손해보험사의 10년차 실무자가 같은 내용을 어떻게 쓸지
먼저 생각한다.

| 쓰지 않음 | 이렇게 |
|---|---|
| 손해율을 관리하는 것이 중요합니다 | 손해율 관리가 관건이다 / 손해율을 관리해야 한다 |
| 재보험 회수를 통해 순손해를 줄였다 | 재보험 회수로 순손해가 줄었다 |
| 다양한 요인, 효과적으로, 핵심적인 | 무엇이 어떤 요인인지 구체적으로 쓴다 |
| 준비금 산출에 있어서 | 준비금을 산출할 때 / 준비금 산출에서 |
| 위험이 크다고 할 수 있습니다 | 위험이 크다 |
| 승인되어졌다, 보여진다 | 승인되었다, 보인다 |
| ~것이다. ~것이다. | 단정할 것은 단정하고(`~다`), 추정은 `~로 본다` |
| 그것은 우리가 … 한 이유 때문이다 | … 때문이다 |
| 우리는, 당신은 | 당사는(또는 생략), 고객님께서는(고객 서신) |
| 이사회는 … 의장은 … 위원회는 …(매 문장 주어로 시작) | 주어를 생략하거나 시간·조건·대상을 앞에 둔다 |
| 개조식 항목을 완결된 문장으로(`~했습니다.`) | `~함`, `~ 예정`, 명사로 끝맺음 |
| -ㅂ니다체 보고서에 섞인 반말·명사형 | 한 문서 안에서 종결어미를 통일 |
| 영어 어순(`2억 9,300만 유로의 원수보험료를 기록했다`) | `원수보험료는 2억 9,300만 유로였다` |
| 무생물 주어(`이 보고서는 … 보여준다`) | `이 보고서에서는 …을 다룬다` / `…로 나타났다` |
| 복수 표지 남용(`위원들은`, `고객들의`) | 필요할 때만 |
| `~에 대한`, `~에 의한`, `~의`의 연쇄 | 동사로 풀어 쓴다 |

- 영어 원문의 문장 구조, 문단 경계, 수사(`I want to be clear about why`)를 그대로 옮기지 않는다. 같은 판단을 한국
  실무자의 말로 쓴다(`손실 원인부터 말씀드리겠습니다`).
- 영어판에만 있는 문화적 표현은 뜻을 살려 바꾼다. 원문에 없는 사실을 더하지 않는다.

## 9. 검사

```sh
node tools/fixtures/insurer/check-ko.mjs                       # 모든 한국어 문서와 판 전체(영어 문서마다 한국어 문서 하나)
node tools/fixtures/insurer/check-ko.mjs "fixtures/insurer/ko/docs/02 재무/…md"   # 한 문서
```

검사 항목: 머리말(`original`의 영어 문서가 있는지, `render`·`date`·`dialect`가 원문과 같은지, 경로가 한국어 폴더 아래
제 이름인지, 인용한 사실이 `facts.json`에 있는지), 본문의 모든 금액·비율·건수(사실이거나 `numbers`에 있는지), SQL은
주석을 뺀 본문이 원문과 같은지와 영어판과 같은 데이터베이스 검사.
