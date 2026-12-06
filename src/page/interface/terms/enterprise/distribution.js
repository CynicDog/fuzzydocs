// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Distribution and conduct: intermediaries and commission, disclosure
// and fair treatment, and complaints, after Directive (EU) 2016/97 and the Central Bank of Ireland's code.

export const DISTRIBUTION_AREA = ["Distribution and conduct", [
  ["Intermediaries", [
    ["Insurance Intermediary", "보험모집인", "intermediary; insurance distributor", "A person who distributes insurance for payment and is neither an insurer nor an insurer's employee.", "", "Directive (EU) 2016/97 Article 2"],
    ["Broker", "보험중개사", "insurance broker; brkr; broking firm", "An insurance intermediary that acts for its customer in arranging insurance with insurers.", "", "Directive (EU) 2016/97"],
    ["Broker Identifier", "중개사번호", "brkr_cd; broker_code; broker code; broker id; agency code", "An identifier that distinguishes one broker from all others in the insurer's records.", "", ""],
    ["Broker Name", "중개사명", "brkr_nm; broker_name; intermediary name", "The name of a broker as the insurer records it.", "", ""],
    ["Terms of Business Agreement", "업무위탁계약", "toba; terms of business; agency agreement", "A written agreement between an insurer and an intermediary that sets the terms on which the intermediary places business with the insurer.", "", "Central Bank of Ireland Consumer Protection Code"],
    ["Regulator Reference Number", "감독당국등록번호", "cbi_ref; cbi reference number; firm reference number; frn; authorisation number", "The number under which a regulator registers or authorises a regulated firm.", "", "Directive (EU) 2016/97 Article 3"],
    ["Commission Amount", "수수료", "commission; comm_amt; brokerage; broker commission", "The amount an insurer pays an intermediary for placing or servicing a policy.", "", "Directive (EU) 2016/97 Article 19"],
    ["Commission Ratio", "수수료율", "commission rate; brokerage rate; comm_rt", "Commission as a percentage of gross written premium.", "[Commission Amount] ÷ [Gross Written Premium] × 100", ""],
  ]],
  ["Disclosure and fair treatment", [
    ["Insurance Product Information Document", "보험상품안내서", "ipid; product information document", "A standardised pre-contractual summary of a non-life insurance product in a format set by EU law.", "", "Directive (EU) 2016/97 Article 20; Implementing Regulation (EU) 2017/1469", "Two sides of A4, under headings in a set order: What is this type of insurance? What is insured? What is not insured? Are there any restrictions on cover? Where am I covered? What are my obligations? When and how do I pay? When does the cover start and end? How do I cancel the contract?"],
    ["Price Walking", "갱신가격차별", "differential pricing; loyalty penalty; renewal price walking", "The charging of a renewing customer a higher premium than a new customer with the same risk profile would pay through the same channel.", "", "Central Bank (Supervision and Enforcement) Act 2013 (Section 48(1)) (Insurance Requirements) Regulations 2022", "Banned in Ireland for private motor and home insurance since 2022."],
    ["Vulnerable Customer Indicator", "취약고객여부", "vuln_ind; vulnerable customer flag; vulnerability flag", "An indicator of whether a customer or claimant has been identified as being in circumstances that call for extra care.", "", "Central Bank of Ireland Consumer Protection Code", "Illness, bereavement, age and financial difficulty are common circumstances."],
  ]],
  ["Complaints", [
    ["Complaint", "민원", "customer complaint; grievance; cmplt", "An expression of dissatisfaction made to an insurer about its products, service or conduct, by or for a customer, that calls for a response.", "", "Central Bank of Ireland Consumer Protection Code"],
    ["Complaint Reference", "민원접수번호", "cmplt_ref; complaint_reference; complaint number; complaint id", "An identifier that distinguishes one complaint from all others in the insurer's records.", "", ""],
    ["Complaint Category", "민원유형", "complaint type; complaint_category; complaint subject", "A code for the subject a complaint is about.", "", "", "Claims handling, premium and renewal, policy administration and sales are common categories."],
    ["Complaint Outcome", "민원처리결과", "complaint result; complaint decision", "A code for how a complaint was resolved.", "", "", "Upheld, partly upheld and not upheld are the usual outcomes."],
    ["Acknowledgement Date", "민원접수확인일", "ack_dt; acknowledged date; date acknowledged", "The date on which the insurer acknowledged a complaint to the complainant.", "", "Central Bank of Ireland Consumer Protection Code", "Due within five business days of receipt."],
    ["Final Response Date", "최종답변일", "final_rsp_dt; final response; resolution date", "The date on which the insurer gave a complainant its final response to a complaint.", "", "Central Bank of Ireland Consumer Protection Code", "After it the complainant may go to the Financial Services and Pensions Ombudsman."],
    ["Timeline Breach Indicator", "처리기한초과여부", "breached_40_days; sla breach; complaint timeline breach", "An indicator of whether a complaint was not resolved within the time the regulator allows.", "", "Central Bank of Ireland Consumer Protection Code", "The Code allows 40 business days from receipt."],
  ]],
]];
