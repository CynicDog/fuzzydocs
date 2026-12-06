// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Agreements and orders: contracts, quotations and orders with their
// lines, after Silverston's order model, ICC Incoterms 2020 and UN/CEFACT.

export const ORDERS_AREA = ["Agreements and orders", [
  ["Contract", [
    ["Contract", "계약", "agreement; contract document; cntr", "An agreement between parties that creates obligations they can enforce by law.", "", "Silverston (2001) Agreement; gist Contract; Microsoft CDM Contract"],
    ["Contract Number", "계약번호", "contract id; contract_no; cntr_no; agreement number; contract_id", "An identifier that distinguishes one contract from all others in the enterprise.", "", ""],
    ["Contract Start Date", "계약시작일", "contract start; contract_start_dt; commencement date", "The date from which a contract is in force.", "", ""],
    ["Contract End Date", "계약종료일", "contract end; contract expiry; contract_end_dt; term end", "The date after which a contract is no longer in force.", "", ""],
    ["Contract Value", "계약금액", "contract amount; total contract value; tcv; cntr_amt", "The total amount payable under a contract over its term.", "", ""],
    ["Payment Terms", "지급조건", "terms of payment; payment term; pay_terms; net terms", "The conditions under which a payment falls due.", "", "", "Usually stated as a number of days after the invoice date."],
    ["Incoterms Code", "인코텀즈", "incoterm; incoterms; trade terms; delivery terms", "A three-letter code, under the ICC Incoterms rules, for which party bears the cost and risk of delivering goods.", "", "ICC Incoterms 2020", "FOB and DAP are Incoterms codes."],
  ]],
  ["Order", [
    ["Quotation", "견적", "quote; price quote; proposal", "An offer to supply products or services at stated prices and terms, valid for a period.", "", "Microsoft CDM Quote; schema.org Offer"],
    ["Quotation Number", "견적번호", "quote number; quote_no; quote_id; estimate number", "An identifier that distinguishes one quotation from all others in the enterprise.", "", ""],
    ["Sales Order", "수주", "order; customer order; so; sales_order", "A customer's request, accepted by the enterprise, to supply products or services at agreed prices.", "", "Silverston (2001) Sales Order; schema.org Order; Microsoft CDM SalesOrder"],
    ["Purchase Order", "발주", "po; purchase_order; procurement order", "An order the enterprise places with a supplier for products or services at agreed prices.", "", "Silverston (2001) Purchase Order"],
    ["Order Number", "주문번호", "order id; order_no; ord_no; order_id; so number; po number; po_no", "An identifier that distinguishes one order from all others in the enterprise.", "", "schema.org orderNumber"],
    ["Order Date", "주문일", "ord_dt; order_dt; booking date; date ordered", "The date on which an order was placed.", "", "schema.org orderDate"],
    ["Order Status", "주문상태", "ord_stat; order state; order_status", "A code for the stage an order has reached.", "", "schema.org OrderStatus", "Open, shipped, invoiced and cancelled are common order statuses."],
    ["Requested Delivery Date", "납기요청일", "requested date; need-by date; req_dt; required date; promised date", "The date by which the buyer asks for an order to be delivered.", "", ""],
    ["Order Count", "주문건수", "number of orders; orders; ord_cnt", "The number of orders placed in a period.", "COUNT([Order Number])", ""],
    ["Order Backlog", "수주잔고", "backlog; open orders; unfilled orders", "The value of orders accepted but not yet delivered.", "", ""],
  ]],
  ["Order line", [
    ["Order Line", "주문항목", "order item; line item; order line item; ord_ln", "One product or service, with its quantity and price, within an order.", "", "schema.org OrderItem"],
    ["Line Number", "항목번호", "line no; line_no; ln_no; item line", "A number that orders the lines within a document.", "", "", "Orders and invoices are documents with numbered lines."],
    ["Order Quantity", "주문수량", "ordered quantity; ord_qty; order_qty; quantity ordered", "The number of units of a product requested in an order line.", "", "schema.org orderQuantity"],
    ["Line Amount", "항목금액", "line total; extended amount; ext_amt; line_amt; extended price", "The amount of an order line: its unit price times its quantity, less its discount.", "[Unit Price] × [Order Quantity] - [Discount Amount]", ""],
  ]],
]];
