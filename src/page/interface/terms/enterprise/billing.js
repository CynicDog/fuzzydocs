// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Billing and payment: invoices, payments and the receivables and
// payables between them, with ISO 13616 and ISO 9362 for bank identifiers.

export const BILLING_AREA = ["Billing and payment", [
  ["Invoice", [
    ["Invoice", "송장", "bill; tax invoice; commercial invoice; inv", "A commercial document that states the products or services supplied and the amount the buyer owes.", "", "Silverston (2001) Invoice; schema.org Invoice; Microsoft CDM Invoice"],
    ["Invoice Number", "송장번호", "invoice no; invoice id; inv_no; bill number; billing number", "An identifier that distinguishes one invoice from all others the enterprise has issued or received.", "", ""],
    ["Invoice Date", "송장일자", "billing date; inv_dt; bill date; date of invoice", "The date on which an invoice was issued.", "", ""],
    ["Invoice Amount", "청구금액", "billed amount; invoice total; inv_amt; amount billed", "The total amount an invoice asks the buyer to pay.", "", "schema.org totalPaymentDue"],
    ["Payment Due Date", "지급기일", "pay_due_dt; payment due; due date of payment", "The date by which an invoice is to be paid.", "", "schema.org paymentDueDate"],
    ["Credit Note", "대변표", "credit memo; credit_memo; cn", "A document that reduces the amount a buyer owes, issued for returns, allowances or errors.", "", ""],
  ]],
  ["Payment", [
    ["Payment", "지급", "remittance; settlement; pmt; pymt", "A transfer of money from one party to another that settles an obligation.", "", "REA economic event"],
    ["Payment Date", "지급일", "paid date; pmt_dt; settlement date; value date", "The date on which a payment is made.", "", ""],
    ["Payment Amount", "지급금액", "paid amount; pmt_amt; amount paid", "The amount of money transferred in a payment.", "", ""],
    ["Payment Method", "결제수단", "payment type; pay method; tender type; pay_mthd", "The means by which a payment is made.", "", "schema.org PaymentMethod", "Bank transfer, card, cash and cheque are payment methods."],
    ["Bank Account Number", "계좌번호", "account number; bank account; acct_no; bank_acct", "An identifier a bank assigns to an account it holds for a customer.", "", "schema.org BankAccount"],
    ["IBAN", "국제계좌번호", "international bank account number; iban_no", "An internationally agreed code of up to 34 characters that identifies a bank account across borders.", "", "ISO 13616"],
    ["BIC", "BIC", "swift code; swift; bic code; swift_bic", "A code of 8 or 11 characters that identifies a bank or other financial institution.", "", "ISO 9362"],
  ]],
  ["Receivables and payables", [
    ["Accounts Receivable", "매출채권", "receivables; ar; trade receivables; debtors; ar_amt", "Amounts that customers owe the enterprise for products or services delivered on credit.", "", ""],
    ["Accounts Payable", "매입채무", "payables; ap; trade payables; creditors; ap_amt", "Amounts the enterprise owes suppliers for products or services received on credit.", "", ""],
    ["Days Past Due", "연체일수", "days overdue; overdue days; dpd", "The number of days by which an unpaid amount is past its payment due date.", "", ""],
    ["Aging Bucket", "연령구간", "aging; ageing; aging band; overdue band", "A range of days past due into which open receivables or payables are grouped.", "", "", "0–30 and 31–60 days are common aging buckets."],
    ["Days Sales Outstanding", "매출채권회수기간", "dso; average collection period; days receivable; collection period", "The average number of days customers take to pay, measured with receivables at the end of the period.", "[Accounts Receivable] ÷ [Net Revenue] × [Days in Period]", "CFA Institute; OpenStax Principles of Finance 2e §6.2", "Some sources use average receivables instead."],
    ["Days Payable Outstanding", "매입채무지급기간", "dpo; days payable; payables period", "The average number of days the enterprise takes to pay suppliers; here measured against cost of goods sold, a common stand-in for purchases.", "[Accounts Payable] ÷ [Cost of Goods Sold] × [Days in Period]", "CFA Institute"],
    ["Cash Conversion Cycle", "현금전환주기", "ccc; cash cycle; cash-to-cash cycle", "The number of days between paying for inventory and collecting cash from its sale.", "[Days Inventory Outstanding] + [Days Sales Outstanding] - [Days Payable Outstanding]", "CFA Institute"],
  ]],
]];
