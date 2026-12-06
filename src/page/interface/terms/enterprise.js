// SPDX-License-Identifier: Apache-2.0
// The built-in dictionary: an English enterprise business dictionary, for a company's corpus before it has its own.
// - Subject areas (the first level) and subjects (the second) follow the enterprise models that agree on a core:
//   Silverston's universal data models (parties, products, orders, shipments, work efforts, invoicing, accounting and
//   budgeting, human resources), Uschold et al.'s Enterprise Ontology (activity, organisation, strategy, marketing,
//   time), REA (resources, events, agents) and TOVE.
// - Definitions are written for this page, under its licence, by ISO/IEC 11179-4 (singular, a descriptive phrase that
//   says what the concept is, precise, concise, standing alone, no rationale or procedure, not circular) and ISO
//   704:2000 (the broader concept first, then what sets this one apart; no examples, open lists or hidden definitions,
//   which go in the note; negative only where an absence is essential).
// - No data type: a column's type and whether it is personal data are the IT meta's (스키마), not the dictionary's.
// - Synonyms are other names and the abbreviations columns are written with (cust_id, qty, amt).
// - Formulas, for metrics, use the dictionary's own terms; the convention used is said in the definition where
//   published sources differ (CFA Institute, OpenStax, SHRM and BLS, PMI).
// - References name the standards and models a term agrees with (ISO 4217, schema.org, GS1, Incoterms...): names
//   only, no text taken from them.
// docs/concepts/terms.md has the sources; enterpriseReadme() writes them as the dictionary's README, which its README
// tab shows.

import { newDictionary, putRecord } from "../../domain/glossary/index.js";

/** The dictionary's shape: two levels, the term under the second; its fields in English. */
export const ENTERPRISE_SHAPE = {
  levels: [{ key: "area", name: "Subject area", type: "object", fields: [] }, { key: "subject", name: "Subject", type: "object", fields: [] }],
  top: [],
  termAt: 1,
  termLabel: "Term",
  fields: [
    { key: "about", name: "Definition", type: "string", role: "about" },
    { key: "note", name: "Note", type: "string", role: "" },
    { key: "synonyms", name: "Synonyms", type: "array", role: "synonyms" },
    { key: "formula", name: "Formula", type: "string", role: "formula" },
    { key: "korean", name: "Korean name", type: "string", role: "korean" },
    { key: "reference", name: "Reference", type: "string", role: "" },
  ],
};

/*
 * Subject area › subject › terms. A term is [name, Korean name, synonyms ("; " between), definition, formula,
 * reference, note]. The note holds what ISO 704:2000 (6.5) keeps out of a definition: examples, typical members, and
 * remarks such as the convention other sources use.
 */
export const ENTERPRISE_TERMS = [
  ["Party", [
    ["Party and role", [
      ["Party", "당사자", "counterparty; party_id", "A person or organization of interest to the enterprise.", "", "Silverston (2001) Party; REA Agent; FIBO Party"],
      ["Party Role", "당사자 역할", "role; party role type; role_cd", "A capacity in which a party relates to the enterprise.", "", "Silverston (2001) Party Role", "Customer, supplier, employee and partner are common party roles."],
      ["Customer", "고객", "client; buyer; cust; clnt; purchaser", "A party that buys, or may buy, the enterprise's products or services.", "", "Silverston (2001) Customer; Microsoft CDM Account"],
      ["Customer Identifier", "고객 번호", "customer id; customer number; cust_id; cust_no; custno; client id; client_no", "An identifier that distinguishes one customer from all others in the enterprise.", "", "ISO/IEC 11179-5 naming"],
      ["Customer Name", "고객명", "cust_nm; client name; customer_name; buyer name", "The name of a customer as the enterprise records it.", "", ""],
      ["Supplier", "공급업체", "vendor; seller; provider; vend; vndr; supp", "A party that sells, or may sell, products or services to the enterprise.", "", "Silverston (2001) Supplier"],
      ["Supplier Identifier", "공급업체 번호", "supplier id; vendor id; vendor number; vendor_no; vend_cd; supp_id; vendor_id", "An identifier that distinguishes one supplier from all others in the enterprise.", "", ""],
      ["Supplier Name", "공급업체명", "vendor name; vend_nm; supp_nm; supplier_name", "The name of a supplier as the enterprise records it.", "", ""],
      ["Partner", "협력사", "business partner; alliance partner; channel partner", "A party with which the enterprise cooperates under an agreement for mutual benefit.", "", ""],
      ["Competitor", "경쟁사", "rival; competitor name; comp_nm", "An organization offering products or services that customers could buy instead of the enterprise's.", "", "Enterprise Ontology Competitor"],
    ]],
    ["Person", [
      ["Person", "개인", "individual; natural person; person_id", "A human being of interest to the enterprise, apart from any role played.", "", "Silverston (2001) Person; schema.org Person"],
      ["Person Name", "성명", "full name; full_nm; person_nm; name of person", "The name by which a person is known, written in full.", "", "schema.org Person name"],
      ["Given Name", "이름", "first name; first_nm; fname; forename", "The part of a person's name that identifies the person within a family.", "", "schema.org givenName"],
      ["Family Name", "성", "last name; surname; last_nm; lname", "The part of a person's name shared with the person's family.", "", "schema.org familyName"],
      ["Birth Date", "생년월일", "date of birth; dob; birth_dt; birthday", "The date on which a person was born.", "", "ISO 8601 date"],
      ["Gender Code", "성별", "gender; sex; sex_cd; gender_cd", "A code for a person's gender as the person or a governing scheme records it.", "", "ISO/IEC 5218"],
      ["National Identifier", "주민등록번호", "national id; national id number; ssn; social security number; resident registration number; rrn", "An identifier a government assigns to a person for civil, social security or tax purposes.", "", "Personal data under ISO/IEC 29100"],
      ["Nationality Code", "국적", "nationality; citizenship; nat_cd", "A code, from ISO 3166-1, for the country of which a person is a citizen.", "", "ISO 3166-1 alpha-2"],
    ]],
    ["Organization", [
      ["Organization", "조직", "company; firm; enterprise; corporation; org", "A group of people organized for a purpose and recognized as a party in its own right.", "", "Silverston (2001) Organization; schema.org Organization; W3C ORG FormalOrganization"],
      ["Legal Entity", "법인", "legal person; incorporated entity; corp", "An organization with legal rights and obligations of its own.", "", "FIBO LegalEntity", "A company registered under law is a typical legal entity."],
      ["Legal Entity Identifier", "LEI", "lei; lei_cd; lei code", "A 20-character code that identifies a legal entity taking part in financial transactions.", "", "ISO 17442"],
      ["Business Registration Number", "사업자등록번호", "business number; tax id; tax identification number; brn; biz_no; ein; vat number; tin", "An identifier a tax authority assigns to an organization that conducts business.", "", ""],
      ["Organization Name", "회사명", "company name; corporate name; org_nm; corp_nm; firm name; legal name", "The name under which an organization is registered or known.", "", "schema.org legalName"],
      ["Industry Code", "업종 코드", "industry; sector; isic; naics; sic; ind_cd; industry classification", "A code, from an industry classification, for the economic activity an organization mainly carries out.", "", "UN ISIC Rev. 4; NAICS", "ISIC and NAICS are such classifications."],
    ]],
    ["Organizational unit", [
      ["Organizational Unit", "조직 단위", "org unit; org_unit; organisational unit", "A part of an organization that has its own purpose and is managed as a whole.", "", "W3C ORG OrganizationalUnit; Enterprise Ontology Organisational Unit", "Divisions, departments and teams are organizational units."],
      ["Department", "부서", "dept; department name; dept_nm; team; division name", "An organizational unit responsible for one function of the enterprise.", "", "schema.org department"],
      ["Department Code", "부서 코드", "dept_cd; dept_id; department id; department number; dept_no", "A code that identifies a department within the enterprise.", "", ""],
      ["Business Unit", "사업부", "bu; business segment; line of business; lob", "An organizational unit that runs a line of business and answers for its own revenue and cost.", "", "Microsoft CDM BusinessUnit"],
      ["Manager", "관리자", "supervisor; head; mgr; manager name; mgr_nm", "A person who directs an organizational unit or the work of other people.", "", ""],
    ]],
    ["Contact", [
      ["Contact Person", "담당자", "contact; contact name; person in charge; pic; contact_nm", "A person whom the enterprise deals with on behalf of a party.", "", "Microsoft CDM Contact"],
      ["Email Address", "이메일", "email; e-mail; mail; email_addr; email address", "An address to which electronic mail is delivered.", "", "IETF RFC 5322"],
      ["Telephone Number", "전화번호", "phone; telephone; tel; phone number; phone_no; mobile; mobile number; cell phone; fax", "A number at which a party is reached by telephone.", "", "ITU-T E.164"],
      ["Postal Address", "주소", "address; addr; mailing address; street address; address line", "A location to which postal mail is delivered, written as street, city, region, postal code and country.", "", "schema.org PostalAddress; UPU S42"],
      ["Postal Code", "우편번호", "zip; zip code; postcode; zip_cd; post_cd; postal_cd", "A code a postal service assigns to an area for sorting mail.", "", "schema.org postalCode"],
    ]],
  ]],
  ["Product and service", [
    ["Product", [
      ["Product", "제품", "item; goods; merchandise; article; prod; prd", "A good or service that the enterprise offers, or has offered, for sale.", "", "Silverston (2001) Product; schema.org Product; GS1 Web Vocabulary Product"],
      ["Product Identifier", "제품 코드", "product code; product id; prod_cd; prod_id; item code; item_cd; material number; part number", "An identifier that distinguishes one product from all others in the enterprise's catalog.", "", "schema.org productID"],
      ["Stock Keeping Unit", "SKU", "sku; sku_cd; item number; item_no", "An identifier for one variant of a product that is stocked and counted on its own.", "", "schema.org sku"],
      ["Global Trade Item Number", "GTIN", "gtin; ean; upc; barcode; jan; ean13", "A GS1 identifier of up to 14 digits for a trade item.", "", "GS1 General Specifications", "Carried in barcodes such as EAN-13 and UPC-A."],
      ["Product Name", "제품명", "item name; prod_nm; product title; goods name; item description", "The name under which a product is offered.", "", ""],
      ["Service", "서비스", "service offering; svc", "A product that consists of work done for a customer rather than goods handed over.", "", "schema.org Service"],
      ["Brand", "브랜드", "brand name; trademark; brand_nm", "A name or symbol under which products are marketed to show where they come from.", "", "schema.org Brand"],
    ]],
    ["Classification", [
      ["Product Category", "제품 분류", "category; cat; product group; product class; prod_cat; category_cd", "A group of products that share characteristics, used to classify the catalog.", "", "schema.org category"],
      ["Product Line", "제품군", "product family; series; line", "A set of related products managed and marketed together.", "", ""],
    ]],
    ["Price", [
      ["Unit Price", "단가", "price; unit_prc; unit_price; price per unit; selling price", "The amount charged for one unit of a product or service, before discounts and taxes.", "", "schema.org UnitPriceSpecification"],
      ["List Price", "정가", "catalog price; msrp; retail price; list_prc", "The price of a product as published in the enterprise's price list.", "", ""],
      ["Price List", "가격표", "price book; tariff; pricelist", "A list of products with the prices at which they are offered for a period.", "", ""],
      ["Discount Amount", "할인액", "discount; disc; disc_amt; rebate", "An amount by which a price or charge is reduced.", "", ""],
      ["Discount Rate", "할인율", "discount percent; disc_rt; discount %", "A discount amount as a percentage of the price before discount.", "[Discount Amount] ÷ ([Unit Price] × [Order Quantity]) × 100", ""],
      ["Standard Cost", "표준원가", "std cost; std_cost; standard unit cost", "A predetermined cost of making or buying one unit of a product, used to value inventory and to measure variances.", "", ""],
    ]],
  ]],
  ["Sales and marketing", [
    ["Pipeline", [
      ["Lead", "리드", "prospect; inquiry; enquiry", "A person or organization that has shown interest but is not yet qualified as a potential customer.", "", "Microsoft CDM Lead"],
      ["Lead Count", "리드 수", "leads; number of leads; lead_cnt", "The number of leads received in a period.", "", ""],
      ["Opportunity", "영업 기회", "deal; oppty; opp; sales opportunity", "A qualified potential sale to a customer, with an expected value and close date.", "", "Microsoft CDM Opportunity"],
      ["Sales Stage", "영업 단계", "stage; pipeline stage; deal stage; stage_cd", "A step of the sales process that an opportunity has reached.", "", ""],
      ["Estimated Value", "예상 금액", "deal size; deal value; opportunity amount; est_amt; expected revenue", "The revenue an opportunity is expected to bring if it is won.", "", ""],
      ["Win Probability", "수주 확률", "probability; close probability; win_prob", "The estimated likelihood, in percent, that an opportunity results in a sale.", "", ""],
      ["Weighted Pipeline", "가중 파이프라인", "pipeline value; weighted forecast; weighted_amt", "The sum of open opportunities' estimated values, each weighted by its win probability.", "Σ ([Estimated Value] × [Win Probability] ÷ 100)", ""],
      ["Sales Representative", "영업 담당자", "sales rep; account manager; salesperson; rep; sales_rep", "An employee responsible for selling to a set of customers or a territory.", "", ""],
      ["Sales Territory", "영업 지역", "territory; sales region; terr_cd", "A geographic area or group of customers assigned to a sales representative or team.", "", ""],
    ]],
    ["Market", [
      ["Market Segment", "시장 세그먼트", "segment; customer segment; seg_cd", "A group of customers that share characteristics and are addressed by one marketing approach.", "", "Enterprise Ontology Market Segment"],
      ["Sales Channel", "판매 채널", "channel; distribution channel; route to market; chnl_cd", "The means by which products reach customers.", "", "", "Direct, retail, online and partner are common sales channels."],
      ["Market Size", "시장 규모", "total addressable market; tam; market value", "The total revenue of all sellers in a market over a period.", "", ""],
      ["Market Share", "시장 점유율", "share; share of market; mkt_share", "The enterprise's revenue in a market as a percentage of the market size.", "[Net Revenue] ÷ [Market Size] × 100", "Farris et al. (2010)"],
      ["Campaign", "캠페인", "marketing campaign; promotion; promo; campaign_nm", "A coordinated set of marketing activities run over a period toward a stated objective.", "", ""],
      ["Marketing Spend", "마케팅 비용", "marketing cost; ad spend; advertising expense; mkt_cost", "The amount spent on marketing and advertising in a period.", "", ""],
    ]],
    ["Customer metrics", [
      ["New Customers", "신규 고객 수", "new customer count; acquisitions; new_cust_cnt", "The number of customers who made a first purchase in a period.", "", ""],
      ["Customer Acquisition Cost", "고객 획득 비용", "cac; cost per acquisition; cpa", "The average sales and marketing cost of gaining one new customer in a period.", "[Marketing Spend] ÷ [New Customers]", "Farris et al. (2010)"],
      ["Conversion Rate", "전환율", "conversion; conv_rt; lead conversion rate", "The percentage of leads in a period that become customers.", "[New Customers] ÷ [Lead Count] × 100", ""],
      ["Customers at Start", "기초 고객 수", "opening customers; customers at beginning; start_cust_cnt", "The number of customers at the start of a period.", "", ""],
      ["Customers Lost", "이탈 고객 수", "churned customers; lost customers; churn count", "The number of customers at the start of a period who stopped being customers during it.", "", ""],
      ["Customer Churn Rate", "고객 이탈률", "churn rate; churn; customer attrition; churn_rt", "The percentage of customers at the start of a period who stopped being customers during it.", "[Customers Lost] ÷ [Customers at Start] × 100", "Farris et al. (2010)", "Measured against the customers at the start of the period; some sources use the average number of customers instead."],
      ["Customer Retention Rate", "고객 유지율", "retention rate; retention; retention_rt", "The percentage of customers at the start of a period who are still customers at its end.", "100 - [Customer Churn Rate]", "Farris et al. (2010)"],
      ["Average Order Value", "평균 주문 금액", "aov; average basket; avg order value", "The average net revenue of an order in a period.", "[Net Revenue] ÷ [Order Count]", ""],
      ["Customer Lifetime Value", "고객 생애 가치", "clv; ltv; cltv; lifetime value", "The present value of the margin a customer is expected to bring over the whole relationship.", "", "Farris et al. (2010)"],
      ["Net Promoter Score", "순추천지수", "nps; promoter score", "The percentage of promoters less the percentage of detractors among respondents asked, on a scale of 0 to 10, how likely they are to recommend the enterprise.", "", "Reichheld (2003)", "Promoters answer 9 or 10; detractors answer 0 to 6."],
    ]],
  ]],
  ["Agreements and orders", [
    ["Contract", [
      ["Contract", "계약", "agreement; contract document; cntr", "An agreement between parties that creates obligations they can enforce by law.", "", "Silverston (2001) Agreement; gist Contract; Microsoft CDM Contract"],
      ["Contract Number", "계약 번호", "contract id; contract_no; cntr_no; agreement number; contract_id", "An identifier that distinguishes one contract from all others in the enterprise.", "", ""],
      ["Contract Start Date", "계약 시작일", "contract start; contract_start_dt; commencement date", "The date from which a contract is in force.", "", ""],
      ["Contract End Date", "계약 종료일", "contract end; contract expiry; contract_end_dt; term end", "The date after which a contract is no longer in force.", "", ""],
      ["Contract Value", "계약 금액", "contract amount; total contract value; tcv; cntr_amt", "The total amount payable under a contract over its term.", "", ""],
      ["Payment Terms", "지급 조건", "terms of payment; payment term; pay_terms; net terms", "The conditions under which a payment falls due.", "", "", "Usually stated as a number of days after the invoice date."],
      ["Incoterms Code", "인코텀즈", "incoterm; incoterms; trade terms; delivery terms", "A three-letter code, under the ICC Incoterms rules, for which party bears the cost and risk of delivering goods.", "", "ICC Incoterms 2020", "FOB and DAP are Incoterms codes."],
    ]],
    ["Quotation", [
      ["Quotation", "견적", "quote; estimate; price quote; proposal", "An offer to supply products or services at stated prices and terms, valid for a period.", "", "Microsoft CDM Quote; schema.org Offer"],
      ["Quotation Number", "견적 번호", "quote number; quote_no; quote_id; estimate number", "An identifier that distinguishes one quotation from all others in the enterprise.", "", ""],
    ]],
    ["Order", [
      ["Sales Order", "수주", "order; customer order; so; sales_order", "A customer's request, accepted by the enterprise, to supply products or services at agreed prices.", "", "Silverston (2001) Sales Order; schema.org Order; Microsoft CDM SalesOrder"],
      ["Purchase Order", "발주", "po; purchase_order; procurement order", "An order the enterprise places with a supplier for products or services at agreed prices.", "", "Silverston (2001) Purchase Order"],
      ["Order Number", "주문 번호", "order id; order_no; ord_no; order_id; so number; po number; po_no", "An identifier that distinguishes one order from all others in the enterprise.", "", "schema.org orderNumber"],
      ["Order Date", "주문일", "ord_dt; order_dt; booking date; date ordered", "The date on which an order was placed.", "", "schema.org orderDate"],
      ["Order Line", "주문 항목", "order item; line item; order line item; ord_ln", "One product or service, with its quantity and price, within an order.", "", "schema.org OrderItem"],
      ["Line Number", "항목 번호", "line no; line_no; ln_no; item line; seq; sequence number", "A number that orders the lines within a document.", "", "", "Orders and invoices are documents with numbered lines."],
      ["Order Quantity", "주문 수량", "ordered quantity; ord_qty; order_qty; quantity ordered", "The number of units of a product requested in an order line.", "", "schema.org orderQuantity"],
      ["Line Amount", "항목 금액", "line total; extended amount; ext_amt; line_amt; extended price", "The amount of an order line: its unit price times its quantity, less its discount.", "[Unit Price] × [Order Quantity] - [Discount Amount]", ""],
      ["Order Status", "주문 상태", "ord_stat; order state; order_status", "A code for the stage an order has reached.", "", "schema.org OrderStatus", "Open, shipped, invoiced and cancelled are common order statuses."],
      ["Requested Delivery Date", "납기 요청일", "requested date; need-by date; req_dt; required date; promised date", "The date by which the buyer asks for an order to be delivered.", "", ""],
      ["Order Count", "주문 건수", "number of orders; orders; ord_cnt", "The number of orders placed in a period.", "COUNT([Order Number])", ""],
      ["Order Backlog", "수주 잔고", "backlog; open orders; unfilled orders", "The value of orders accepted but not yet delivered.", "", ""],
    ]],
  ]],
  ["Logistics and inventory", [
    ["Facility", [
      ["Facility", "시설", "site; premises; facility_cd", "A physical place where the enterprise carries out operations.", "", "Silverston (2001) Facility; W3C ORG Site", "Plants, warehouses and offices are facilities."],
      ["Warehouse", "창고", "wh; whse; wh_cd; depot; storage location; distribution center; dc", "A facility where goods are received, stored and dispatched.", "", ""],
      ["Plant", "공장", "factory; plant_cd; manufacturing site; mill", "A facility where products are made.", "", ""],
    ]],
    ["Inventory", [
      ["Inventory", "재고", "stock; inventories; stock value; inventory value", "Goods held for sale, in production, or as materials to be used up in production, valued at cost.", "", "IAS 2"],
      ["On-hand Quantity", "재고 수량", "stock on hand; on hand; qoh; soh; stock qty; inventory quantity; onhand_qty", "The quantity of an item physically held in stock at a point in time.", "", ""],
      ["Safety Stock", "안전 재고", "buffer stock; ss; safety_stock", "A quantity of stock held to guard against variation in demand or supply.", "", ""],
      ["Average Daily Demand", "일평균 수요", "daily demand; average daily usage; adu", "The average quantity of an item used or sold per day.", "", ""],
      ["Lead Time", "리드타임", "lead time days; lt; lead_time; replenishment time", "The number of days between placing an order and receiving it.", "", ""],
      ["Reorder Point", "재주문점", "rop; reorder level; reorder_pt", "The stock level at which a new replenishment order is placed.", "[Average Daily Demand] × [Lead Time] + [Safety Stock]", ""],
      ["Beginning Inventory", "기초 재고", "opening inventory; opening stock; beg_inv", "The value of inventory at the start of a period.", "", ""],
      ["Ending Inventory", "기말 재고", "closing inventory; closing stock; end_inv", "The value of inventory at the end of a period.", "", ""],
      ["Average Inventory", "평균 재고", "avg inventory; average stock", "The mean of the inventory at the start and at the end of a period.", "([Beginning Inventory] + [Ending Inventory]) ÷ 2", ""],
      ["Inventory Turnover", "재고 회전율", "inventory turns; stock turnover; stock turns", "The number of times inventory is sold and replaced in a period.", "[Cost of Goods Sold] ÷ [Average Inventory]", "OpenStax Principles of Finance 2e §6.2"],
      ["Days Inventory Outstanding", "재고 보유 일수", "dio; days in inventory; days sales of inventory; dsi", "The average number of days inventory is held before it is sold.", "[Average Inventory] ÷ [Cost of Goods Sold] × [Days in Period]", "CFA Institute"],
      ["Lot Number", "로트 번호", "lot; batch; batch number; lot_no; batch_no", "An identifier for a quantity of goods made or handled together under the same conditions.", "", "GS1 batch/lot number"],
      ["Serial Number", "일련번호", "serial; serial_no; sn; s/n", "An identifier that distinguishes one unit of a product from every other unit.", "", "GS1 serial number"],
    ]],
    ["Shipment", [
      ["Shipment", "출하", "delivery; consignment; dispatch; shipping", "A set of goods sent together from one place to another at one time.", "", "Silverston (2001) Shipment; schema.org ParcelDelivery"],
      ["Shipment Number", "출하 번호", "delivery number; shipment id; ship_no; delivery note number; dn_no", "An identifier that distinguishes one shipment from all others in the enterprise.", "", ""],
      ["Ship Date", "출하일", "shipped date; ship_dt; dispatch date; shipping date", "The date on which a shipment leaves the shipper.", "", ""],
      ["Delivery Date", "납품일", "delivered date; dlv_dt; arrival date; date delivered", "The date on which a shipment reaches its recipient.", "", ""],
      ["Tracking Number", "운송장 번호", "tracking no; waybill; air waybill; awb; bill of lading; bol; b/l", "An identifier a carrier assigns to a shipment so that its movement can be followed.", "", "schema.org trackingNumber"],
      ["Carrier", "운송사", "logistics provider; freight forwarder; carrier_nm; shipping company", "A party that transports goods for others.", "", "schema.org carrier"],
      ["Freight Cost", "운임", "shipping cost; freight; delivery charge; frt_amt; shipping fee", "The amount charged for transporting goods.", "", ""],
      ["On-time Delivery Rate", "정시 납품률", "on time delivery; otd; delivery performance", "The percentage of shipments delivered on or before the requested delivery date.", "AVG(IF([Delivery Date] <= [Requested Delivery Date], 100, 0))", ""],
      ["Goods Receipt", "입고", "receipt; goods received note; grn; receiving", "The acceptance of delivered goods into stock, recorded against an order.", "", ""],
    ]],
  ]],
  ["Work and projects", [
    ["Project", [
      ["Project", "프로젝트", "program; initiative; job; proj", "A temporary endeavor with a defined objective, schedule and budget.", "", "PMI PMBOK Guide; schema.org Project"],
      ["Project Code", "프로젝트 코드", "project id; project number; proj_cd; proj_no; wbs code; job number", "A code that identifies a project within the enterprise.", "", ""],
      ["Project Manager", "프로젝트 관리자", "pm; project lead; proj_mgr", "The person responsible for delivering a project's objective.", "", "PMI PMBOK Guide"],
      ["Milestone", "마일스톤", "checkpoint; gate; stage gate", "A significant point or event in a project.", "", "PMI PMBOK Guide", "The completion of a deliverable is a common milestone."],
      ["Percent Complete", "진척률", "progress; completion rate; pct_complete; % complete", "The share of a task's or project's work that has been done, in percent.", "", ""],
    ]],
    ["Work effort", [
      ["Task", "작업", "activity; work item; work effort; ticket", "A unit of work assigned to a person or team, with an expected result and a due date.", "", "Silverston (2001) Work Effort; Enterprise Ontology Activity"],
      ["Due Date", "마감일", "deadline; due; due_dt; target date", "The date by which a task or deliverable is to be finished.", "", ""],
      ["Hours Worked", "작업 시간", "hours; actual hours; effort hours; man-hours; hrs", "The number of hours a person spent working, in a period or on a task.", "", ""],
      ["Billable Hours", "청구 가능 시간", "chargeable hours; billable_hrs", "The hours worked that can be charged to a customer.", "", ""],
      ["Available Hours", "가용 시간", "capacity hours; available_hrs", "The hours a person could work in a period, less leave and holidays.", "", ""],
      ["Utilization Rate", "가동률", "utilization; billable utilization; util_rt", "Billable hours as a percentage of available hours.", "[Billable Hours] ÷ [Available Hours] × 100", ""],
    ]],
    ["Earned value", [
      ["Planned Value", "계획 가치", "pv; budgeted cost of work scheduled; bcws", "The budgeted cost of the work scheduled to be done by a point in time.", "", "PMI PMBOK Guide"],
      ["Earned Value", "획득 가치", "ev; budgeted cost of work performed; bcwp", "The budgeted cost of the work actually done by a point in time.", "", "PMI PMBOK Guide"],
      ["Actual Cost", "실제 원가", "ac; actual cost of work performed; acwp", "The cost actually incurred for the work done by a point in time.", "", "PMI PMBOK Guide"],
      ["Cost Performance Index", "원가 성과 지수", "cpi", "Earned value divided by actual cost; below 1 means the work costs more than planned.", "[Earned Value] ÷ [Actual Cost]", "PMI PMBOK Guide"],
      ["Schedule Performance Index", "일정 성과 지수", "spi", "Earned value divided by planned value; below 1 means the work is behind schedule.", "[Earned Value] ÷ [Planned Value]", "PMI PMBOK Guide"],
    ]],
    ["Asset", [
      ["Asset", "자산", "resource; asset item", "A resource the enterprise controls as a result of past events and from which it expects economic benefit.", "", "IASB Conceptual Framework (2018)"],
      ["Fixed Asset", "유형자산", "tangible asset; property plant and equipment; ppe; capital asset; fa", "A tangible asset held for use in operations for more than one year.", "", "IAS 16", "Land, buildings and equipment are fixed assets."],
      ["Asset Number", "자산 번호", "asset id; asset tag; asset_no; tag number", "An identifier that distinguishes one asset from all others in the enterprise's register.", "", ""],
      ["Acquisition Cost", "취득가액", "purchase cost; historical cost; acq_cost; original cost", "The amount paid to acquire an asset and bring it into use.", "", "IAS 16"],
      ["Useful Life", "내용연수", "life; useful life years; service life", "The period, in years, over which an asset is expected to be used.", "", "IAS 16"],
      ["Depreciation", "감가상각비", "depreciation expense; depr; dep_amt", "The part of a tangible asset's cost charged as an expense in a period over its useful life.", "", "IAS 16"],
      ["Amortization", "무형자산상각비", "amortisation; amortization expense; amort", "The part of an intangible asset's cost charged as an expense in a period over its useful life.", "", "IAS 38"],
      ["Accumulated Depreciation", "감가상각누계액", "acc dep; accum_depr; accumulated depr", "The total depreciation charged on an asset since it came into use.", "", ""],
      ["Net Book Value", "장부가액", "nbv; book value; carrying amount; carrying value", "The amount at which an asset is carried in the books: its cost less accumulated depreciation.", "[Acquisition Cost] - [Accumulated Depreciation]", "IAS 16"],
    ]],
  ]],
  ["Billing and payment", [
    ["Invoice", [
      ["Invoice", "송장", "bill; tax invoice; commercial invoice; inv", "A commercial document that states the products or services supplied and the amount the buyer owes.", "", "Silverston (2001) Invoice; schema.org Invoice; Microsoft CDM Invoice"],
      ["Invoice Number", "송장 번호", "invoice no; invoice id; inv_no; bill number; billing number", "An identifier that distinguishes one invoice from all others the enterprise has issued or received.", "", ""],
      ["Invoice Date", "송장 일자", "billing date; inv_dt; bill date; date of invoice", "The date on which an invoice was issued.", "", ""],
      ["Invoice Amount", "청구 금액", "billed amount; invoice total; inv_amt; amount billed", "The total amount an invoice asks the buyer to pay.", "", "schema.org totalPaymentDue"],
      ["Payment Due Date", "지급 기일", "pay_due_dt; payment due; due date of payment", "The date by which an invoice is to be paid.", "", "schema.org paymentDueDate"],
      ["Credit Note", "대변표", "credit memo; credit_memo; cn", "A document that reduces the amount a buyer owes, issued for returns, allowances or errors.", "", ""],
    ]],
    ["Payment", [
      ["Payment", "지급", "remittance; settlement; pmt; pymt", "A transfer of money from one party to another that settles an obligation.", "", "REA economic event"],
      ["Payment Date", "지급일", "paid date; pmt_dt; settlement date; value date", "The date on which a payment is made.", "", ""],
      ["Payment Amount", "지급 금액", "paid amount; pmt_amt; amount paid", "The amount of money transferred in a payment.", "", ""],
      ["Payment Method", "결제 수단", "payment type; pay method; tender type; pay_mthd", "The means by which a payment is made.", "", "schema.org PaymentMethod", "Bank transfer, card, cash and cheque are payment methods."],
      ["Bank Account Number", "계좌 번호", "account number; bank account; acct_no; bank_acct", "An identifier a bank assigns to an account it holds for a customer.", "", "schema.org BankAccount"],
      ["IBAN", "국제 계좌 번호", "international bank account number; iban_no", "An internationally agreed code of up to 34 characters that identifies a bank account across borders.", "", "ISO 13616"],
      ["BIC", "BIC", "swift code; swift; bic code; swift_bic", "A code of 8 or 11 characters that identifies a bank or other financial institution.", "", "ISO 9362"],
    ]],
    ["Receivables and payables", [
      ["Accounts Receivable", "매출채권", "receivables; ar; trade receivables; debtors; ar_amt", "Amounts that customers owe the enterprise for products or services delivered on credit.", "", ""],
      ["Accounts Payable", "매입채무", "payables; ap; trade payables; creditors; ap_amt", "Amounts the enterprise owes suppliers for products or services received on credit.", "", ""],
      ["Days Past Due", "연체 일수", "days overdue; overdue days; dpd", "The number of days by which an unpaid amount is past its payment due date.", "", ""],
      ["Aging Bucket", "연령 구간", "aging; ageing; aging band; overdue band", "A range of days past due into which open receivables or payables are grouped.", "", "", "0–30 and 31–60 days are common aging buckets."],
      ["Days Sales Outstanding", "매출채권 회수 기간", "dso; average collection period; days receivable; collection period", "The average number of days customers take to pay, measured with receivables at the end of the period.", "[Accounts Receivable] ÷ [Net Revenue] × [Days in Period]", "CFA Institute; OpenStax Principles of Finance 2e §6.2", "Some sources use average receivables instead."],
      ["Days Payable Outstanding", "매입채무 지급 기간", "dpo; days payable; payables period", "The average number of days the enterprise takes to pay suppliers; here measured against cost of goods sold, a common stand-in for purchases.", "[Accounts Payable] ÷ [Cost of Goods Sold] × [Days in Period]", "CFA Institute"],
      ["Cash Conversion Cycle", "현금 전환 주기", "ccc; cash cycle; cash-to-cash cycle", "The number of days between paying for inventory and collecting cash from its sale.", "[Days Inventory Outstanding] + [Days Sales Outstanding] - [Days Payable Outstanding]", "CFA Institute"],
    ]],
  ]],
  ["Finance and accounting", [
    ["Ledger", [
      ["General Ledger Account", "계정 과목", "gl account; account code; gl_acct; acct_cd; gl code; chart of accounts", "An account in the chart of accounts that classifies and accumulates transactions of one kind.", "", ""],
      ["Account Name", "계정명", "gl account name; acct_nm; account title", "The name of a general ledger account.", "", ""],
      ["Journal Entry", "분개", "journal; je; voucher; posting; accounting entry", "A record of a transaction in the books, with equal debits and credits to one or more accounts.", "", "REA; double-entry bookkeeping"],
      ["Journal Entry Number", "전표 번호", "voucher number; je_no; voucher_no; slip number; je number", "An identifier that distinguishes one journal entry from all others in the books.", "", ""],
      ["Posting Date", "전기일", "posted date; gl date; post_dt; accounting date", "The date on which a journal entry is recorded in the ledger.", "", ""],
      ["Debit Amount", "차변 금액", "debit; dr; dr_amt", "An amount entered on the left side of an account, increasing an asset or expense or decreasing a liability, equity or revenue.", "", ""],
      ["Credit Amount", "대변 금액", "credit; cr; cr_amt", "An amount entered on the right side of an account, increasing a liability, equity or revenue or decreasing an asset or expense.", "", ""],
      ["Fiscal Year", "회계연도", "fy; fiscal_yr; financial year; fyear", "The twelve-month period for which the enterprise prepares its annual financial statements.", "", ""],
      ["Fiscal Period", "회계 기간", "accounting period; posting period; fiscal month; fp; period", "A part of a fiscal year for which the books are closed.", "", "", "Usually a month or a quarter."],
    ]],
    ["Income statement", [
      ["Revenue", "매출", "sales; turnover; gross revenue; gross sales; rev; sales amount; sales_amt", "Income arising from the enterprise's ordinary activities.", "", "IFRS 15; ASC 606", "Chiefly the sale of goods and services."],
      ["Sales Deductions", "매출 차감", "returns and allowances; sales returns; sales discounts", "Returns, allowances and discounts deducted from revenue.", "", ""],
      ["Net Revenue", "순매출", "net sales; net turnover; net_rev; net_sales", "Revenue less returns, allowances and discounts.", "[Revenue] - [Sales Deductions]", ""],
      ["Prior Period Revenue", "전기 매출", "prior year revenue; last year sales; ly sales; py revenue; previous period revenue", "Revenue of the period just before the one being measured.", "", ""],
      ["Revenue Growth Rate", "매출 성장률", "revenue growth; sales growth; yoy growth; growth rate", "The change in revenue from the prior period, as a percentage of the prior period's revenue.", "([Revenue] - [Prior Period Revenue]) ÷ [Prior Period Revenue] × 100", ""],
      ["Cost of Goods Sold", "매출원가", "cogs; cost of sales; cos; cost of revenue", "The cost of the goods or services sold in a period.", "", "IAS 2"],
      ["Gross Profit", "매출총이익", "gross margin amount; gp", "Net revenue less cost of goods sold.", "[Net Revenue] - [Cost of Goods Sold]", "CFA Institute"],
      ["Gross Margin", "매출총이익률", "gross margin %; gross profit margin; gm; gm_pct", "Gross profit as a percentage of net revenue.", "[Gross Profit] ÷ [Net Revenue] × 100", "CFA Institute"],
      ["Operating Expense", "판매비와관리비", "opex; sg&a; sga; operating expenses; selling general and administrative", "The costs of running the enterprise that are not part of cost of goods sold.", "", "", "Selling and administrative costs are operating expenses."],
      ["Operating Income", "영업이익", "operating profit; op income; oi", "Gross profit less operating expenses.", "[Gross Profit] - [Operating Expense]", "CFA Institute"],
      ["Operating Margin", "영업이익률", "operating profit margin; op margin; opm", "Operating income as a percentage of net revenue.", "[Operating Income] ÷ [Net Revenue] × 100", "CFA Institute"],
      ["EBITDA", "EBITDA", "ebitda; earnings before interest taxes depreciation and amortization", "Operating income with depreciation and amortization added back.", "[Operating Income] + [Depreciation] + [Amortization]", "CFA Institute"],
      ["Net Income", "당기순이익", "net profit; profit after tax; pat; net earnings; ni", "The profit left for a period after all expenses, interest and taxes.", "", ""],
      ["Net Profit Margin", "순이익률", "net margin; npm; profit margin", "Net income as a percentage of net revenue.", "[Net Income] ÷ [Net Revenue] × 100", "CFA Institute"],
      ["Expense", "비용", "expenditure; spend; expense amount; exp_amt", "An amount used up or incurred in a period to earn revenue or to run the enterprise.", "", ""],
    ]],
    ["Balance sheet", [
      ["Total Assets", "자산 총계", "assets; total_assets", "The sum of everything the enterprise owns or controls that has value, at a point in time.", "", ""],
      ["Current Assets", "유동자산", "current_assets; short-term assets", "Assets expected to be turned into cash or used up within one year or one operating cycle.", "", "IAS 1"],
      ["Total Liabilities", "부채 총계", "liabilities; total_liabilities; total debt", "The sum of the enterprise's present obligations to transfer economic resources, at a point in time.", "", ""],
      ["Current Liabilities", "유동부채", "current_liabilities; short-term liabilities", "Liabilities due to be settled within one year or one operating cycle.", "", "IAS 1"],
      ["Shareholders' Equity", "자본 총계", "equity; stockholders' equity; net assets; book equity; total equity", "Total assets less total liabilities: the owners' residual interest in the enterprise.", "[Total Assets] - [Total Liabilities]", ""],
      ["Current Ratio", "유동비율", "liquidity ratio; working capital ratio", "Current assets divided by current liabilities.", "[Current Assets] ÷ [Current Liabilities]", "OpenStax Principles of Finance 2e §6.3"],
      ["Debt-to-Equity Ratio", "부채비율", "debt to equity; d/e; de ratio; leverage ratio", "Total liabilities divided by shareholders' equity.", "[Total Liabilities] ÷ [Shareholders' Equity]", "CFA Institute"],
      ["Return on Assets", "총자산이익률", "roa", "Net income as a percentage of total assets at the end of the period.", "[Net Income] ÷ [Total Assets] × 100", "CFA Institute", "Some sources use average total assets instead."],
      ["Return on Equity", "자기자본이익률", "roe", "Net income as a percentage of shareholders' equity at the end of the period.", "[Net Income] ÷ [Shareholders' Equity] × 100", "CFA Institute", "Some sources use average equity instead."],
    ]],
    ["Cash flow", [
      ["Operating Cash Flow", "영업활동 현금흐름", "cash from operations; cfo; ocf; operating cash", "The cash that the enterprise's ordinary activities brought in, less what they paid out, in a period.", "", "IAS 7"],
      ["Capital Expenditure", "자본적 지출", "capex; capital spending; capital investment", "Cash spent in a period to acquire or improve long-lived assets.", "", ""],
      ["Free Cash Flow", "잉여현금흐름", "fcf", "Operating cash flow less capital expenditure.", "[Operating Cash Flow] - [Capital Expenditure]", "CFA Institute"],
    ]],
    ["Budget and cost", [
      ["Budget", "예산", "budget amount; budgeted amount; plan amount; bdgt; budget_amt", "An amount of money planned and approved for a purpose over a period.", "", "Silverston (2001) Budget"],
      ["Actual Amount", "실적", "actuals; actual spend; act_amt; executed amount; spent", "The amount actually earned or spent in a period, as recorded in the books.", "", ""],
      ["Budget Variance", "예산 차이", "variance; budget vs actual; bva; budget_var", "The actual amount less the budget; favourable when revenue is above budget or cost is below it.", "[Actual Amount] - [Budget]", "OpenStax Principles of Managerial Accounting §7.5"],
      ["Budget Execution Rate", "예산 집행률", "budget utilization; execution rate; spend rate; burn rate", "The actual amount spent as a percentage of the budget.", "[Actual Amount] ÷ [Budget] × 100", ""],
      ["Forecast", "전망", "forecast amount; outlook; fcst; rolling forecast; projection", "An amount the enterprise expects for a coming period, revised as the period nears.", "", ""],
      ["Cost Center", "코스트센터", "cost centre; cc; cost_ctr; cctr", "An organizational unit to which costs are assigned for planning and control, without revenue of its own.", "", ""],
      ["Profit Center", "손익센터", "profit centre; pc; profit_ctr; pctr", "An organizational unit answerable for both its revenue and its costs.", "", ""],
      ["Fixed Cost", "고정비", "fixed costs; fixed expense; overhead", "A cost that stays the same over a period regardless of how much is produced or sold.", "", ""],
      ["Variable Cost", "변동비", "variable costs; variable expense", "A cost that changes in proportion to how much is produced or sold.", "", ""],
      ["Contribution Margin", "공헌이익", "contribution; cm", "Net revenue less variable costs: what is left to cover fixed costs and profit.", "[Net Revenue] - [Variable Cost]", ""],
    ]],
    ["Tax and currency", [
      ["Amount Excluding Tax", "공급가액", "net amount; amount before tax; taxable amount; supply value; excl. tax", "An amount before taxes are added.", "", "", "Value-added tax is the tax most often excluded."],
      ["Tax Amount", "세액", "tax; vat; vat amount; sales tax; gst; tax_amt", "The amount of tax charged on a transaction.", "", ""],
      ["Amount Including Tax", "합계 금액", "gross amount; total including tax; incl. tax; total_amt", "An amount with taxes added.", "[Amount Excluding Tax] + [Tax Amount]", ""],
      ["Tax Rate", "세율", "vat rate; tax_rt; tax percent", "The percentage of a taxable amount charged as tax.", "", ""],
      ["Transaction Amount", "거래 금액", "amount; amt; txn_amt; trx_amt; transaction value", "The money amount of a business transaction, in the currency in which it took place.", "", "schema.org MonetaryAmount"],
      ["Currency Code", "통화 코드", "currency; ccy; cur; curr; currency_cd", "A three-letter code, from ISO 4217, for a currency.", "", "ISO 4217", "USD, EUR and KRW are currency codes."],
      ["Exchange Rate", "환율", "fx rate; fx; xrate; exch_rt; currency rate", "The number of units of one currency given for one unit of another at a stated time.", "", ""],
      ["Reporting Currency Amount", "보고통화 금액", "converted amount; group currency amount; reporting amount; functional currency amount", "A transaction amount converted into the currency in which the enterprise reports.", "[Transaction Amount] × [Exchange Rate]", "IAS 21"],
    ]],
  ]],
  ["Human resources", [
    ["Employment", [
      ["Employee", "직원", "staff; worker; personnel; associate; emp; empl", "A person who works for the enterprise under a contract of employment.", "", "Silverston (2001) Employee; schema.org EmployeeRole"],
      ["Employee Identifier", "사번", "employee id; employee number; emp_id; emp_no; empno; staff number; personnel number", "An identifier that distinguishes one employee from all others in the enterprise.", "", ""],
      ["Employee Name", "직원명", "emp_nm; staff name; employee_name", "The name of an employee as the enterprise records it.", "", ""],
      ["Hire Date", "입사일", "date of joining; join date; hire_dt; join_dt; doj; employment start date", "The date on which an employee's employment began.", "", ""],
      ["Termination Date", "퇴사일", "separation date; leaving date; exit date; term_dt; last working day", "The date on which an employee's employment ended.", "", ""],
      ["Employment Type", "고용 형태", "employee type; worker type; emp_type; employment category", "A code for the basis on which a person is employed.", "", "", "Full-time, part-time, fixed-term and contractor are common employment types."],
      ["Employment Status", "재직 상태", "emp_status; employee status; active status", "A code for whether an employee is active, on leave or separated.", "", ""],
    ]],
    ["Position", [
      ["Position", "직책", "post; seat; position_id; pos_cd", "A post in an organizational unit that one employee fills at a time.", "", "W3C ORG Post", "A position exists whether or not anyone fills it now."],
      ["Job Title", "직위", "title; designation; position title; job name", "The name of the job an employee holds.", "", "schema.org jobTitle"],
      ["Job Grade", "직급", "grade; band; pay grade; job level; rank", "A level in the enterprise's job structure that groups jobs of similar value for pay and progression.", "", ""],
      ["Reports To", "상사", "manager id; supervisor id; mgr_id; reporting line; line manager", "The employee to whom another employee reports.", "", "W3C ORG reportsTo"],
    ]],
    ["Compensation", [
      ["Base Salary", "기본급", "salary; base pay; basic pay; sal; annual salary", "The fixed pay for a job, before bonuses, allowances and benefits.", "", "schema.org baseSalary"],
      ["Bonus", "상여금", "incentive; variable pay; bonus_amt", "Pay given in addition to base salary, usually for performance.", "", ""],
      ["Benefits Cost", "복리후생비", "benefits; employee benefits; fringe benefits", "The cost to the enterprise of non-wage benefits.", "", "", "Insurance and pensions are typical non-wage benefits."],
      ["Total Compensation", "총보상", "total pay; total rewards; total_comp", "Base salary, bonus and benefits cost together.", "[Base Salary] + [Bonus] + [Benefits Cost]", ""],
      ["Payroll Cost", "인건비", "labor cost; labour cost; personnel expense; payroll; staff costs", "The total cost of employing staff in a period, made up of pay, taxes and benefits.", "", ""],
    ]],
    ["Time and absence", [
      ["Scheduled Work Days", "소정 근로일수", "scheduled days; working days; work days", "The number of days employees were scheduled to work in a period.", "", ""],
      ["Absence Days", "결근 일수", "absent days; days absent", "The number of scheduled work days on which employees were absent.", "", ""],
      ["Absence Rate", "결근율", "absenteeism; absenteeism rate; absence_rt", "Absence days as a percentage of scheduled work days.", "[Absence Days] ÷ [Scheduled Work Days] × 100", "BLS"],
      ["Leave Days", "휴가 일수", "leave; annual leave; vacation days; pto; holiday days", "The number of days of paid or unpaid leave taken or allowed.", "", ""],
      ["Overtime Hours", "초과근무 시간", "overtime; ot; ot hours; ot_hrs", "Hours worked beyond the scheduled working time.", "", ""],
      ["Training Hours", "교육 시간", "learning hours; training_hrs", "Hours employees spent in training in a period.", "", ""],
    ]],
    ["Workforce metrics", [
      ["Headcount", "인원", "head count; hc; number of employees; employee count; staff count", "The number of employees on the payroll at a point in time.", "", ""],
      ["Full-time Equivalent", "상시 환산 인원", "fte; ftes", "A measure of workforce size in which one equals one person working full-time hours.", "", ""],
      ["Average Headcount", "평균 인원", "average employees; avg headcount", "The average number of employees over a period.", "AVG([Headcount])", "SHRM; BLS JOLTS"],
      ["Separations", "퇴직자 수", "terminations; leavers; exits; separation count", "The number of employees whose employment ended in a period, whether they left or were let go.", "", "BLS JOLTS"],
      ["Employee Turnover Rate", "이직률", "staff turnover; employee attrition; turnover rate; attrition rate", "Separations in a period as a percentage of the average headcount.", "[Separations] ÷ [Average Headcount] × 100", "SHRM; BLS JOLTS"],
      ["Revenue per Employee", "1인당 매출", "sales per employee; revenue per head", "Revenue divided by the average headcount.", "[Revenue] ÷ [Average Headcount]", ""],
    ]],
  ]],
  ["Strategy and performance", [
    ["Objective", [
      ["Objective", "목표", "goal; aim; okr objective", "A result the enterprise or one of its units intends to achieve by a stated time.", "", "Enterprise Ontology Objective; Microsoft CDM Goal"],
      ["Key Result", "핵심 결과", "kr; key results", "A measurable outcome that shows progress toward an objective.", "", "Doerr (2018)"],
      ["Target Value", "목표치", "target; goal value; plan value; tgt", "The value a measure is meant to reach by a stated time.", "", ""],
      ["Baseline", "기준치", "baseline value; base value", "The value of a measure at the start, against which change is judged.", "", ""],
    ]],
    ["Measurement", [
      ["Key Performance Indicator", "핵심성과지표", "kpi; metric; performance measure; indicator name", "A measure, with a target, that shows how well the enterprise or a unit performs against an objective.", "", "Enterprise Ontology Critical Success Factor"],
      ["Actual Value", "실적치", "achieved value; result value; actual result", "The value a measure actually reached in a period.", "", ""],
      ["Achievement Rate", "달성률", "attainment; achievement; target achievement; % to target", "The actual value as a percentage of the target value.", "[Actual Value] ÷ [Target Value] × 100", ""],
    ]],
    ["Risk", [
      ["Risk", "리스크", "risk item; risk description; threat", "An uncertain event or condition that, if it occurs, affects an objective.", "", "ISO 31000"],
      ["Likelihood", "발생 가능성", "probability score; likelihood score", "A score for how probable a risk is.", "", "ISO 31000", "Often on a scale of 1 to 5."],
      ["Impact", "영향도", "severity; consequence; impact score", "A score for how much a risk would affect an objective if it occurred.", "", "ISO 31000", "Often on a scale of 1 to 5."],
      ["Risk Score", "리스크 점수", "risk rating; risk level; inherent risk", "A risk's likelihood score times its impact score.", "[Likelihood] × [Impact]", ""],
      ["Control", "통제", "mitigation; safeguard; control activity", "A measure that keeps a risk within the level the enterprise accepts.", "", "ISO 31000"],
    ]],
  ]],
  ["Reference", [
    ["Time", [
      ["Date", "일자", "dt; day; calendar date; as of date", "A calendar day, written as year, month and day.", "", "ISO 8601"],
      ["Timestamp", "일시", "datetime; date time; ts; created at; updated at", "A date and time of day at which something happened, with its offset from UTC.", "", "ISO 8601"],
      ["Year", "연도", "yr; yyyy; calendar year", "A period of twelve months from 1 January to 31 December, written with four digits.", "", "ISO 8601"],
      ["Quarter", "분기", "qtr; quarter of year; fiscal quarter", "One of the four three-month parts of a year.", "", ""],
      ["Month", "월", "mth; mon; yyyymm; year month", "One of the twelve parts into which a year is divided.", "", "ISO 8601"],
      ["Week", "주", "wk; week number; iso week", "A period of seven days, numbered within the year from Monday.", "", "ISO 8601"],
      ["Days in Period", "기간 일수", "number of days; days_in_period; period days", "The number of calendar days in the period being measured.", "", "", "365 for a year."],
      ["Effective Date", "적용 시작일", "valid from; effective from; eff_dt; from date; start_dt", "The date from which a record or rule applies.", "", ""],
      ["Expiration Date", "적용 종료일", "valid to; effective to; exp_dt; to date; end_dt", "The date after which a record or rule no longer applies.", "", ""],
    ]],
    ["Location", [
      ["Country Code", "국가 코드", "country; ctry; cntry; country_cd; nation", "A two-letter code, from ISO 3166-1, for a country.", "", "ISO 3166-1 alpha-2", "US and KR are country codes."],
      ["Region", "지역", "area; state; province; prefecture; region_nm", "A part of a country, or a group of countries, treated as one area.", "", "ISO 3166-2", "States and provinces are regions within a country."],
      ["City", "도시", "town; municipality; city_nm", "The town or other municipality in which an address or facility lies.", "", "schema.org addressLocality"],
      ["Location Code", "위치 코드", "location; loc; loc_cd; site code; unlocode", "A code that identifies a place used in trade and transport.", "", "UN/LOCODE", "Ports and inland locations are such places."],
      ["Latitude", "위도", "lat", "The angle, in degrees, of a place north or south of the equator.", "", "WGS 84", "Positive north of the equator, negative south of it."],
      ["Longitude", "경도", "lng; lon; long", "The angle, in degrees, of a place east or west of the prime meridian.", "", "WGS 84", "Positive east of the prime meridian, negative west of it."],
    ]],
    ["Measure", [
      ["Quantity", "수량", "qty; qnty; units; volume", "A number of units of something, counted or measured in a unit of measure.", "", "UN/CEFACT CCTS Quantity"],
      ["Unit of Measure", "단위", "uom; unit; unit_cd; uom_cd; measure unit", "A code for the unit in which a quantity is expressed.", "", "UN/CEFACT Recommendation 20", "EA, KGM and MTR are unit of measure codes."],
      ["Weight", "중량", "wt; gross weight; net weight; weight_kg", "The mass of an item or shipment, in a stated unit of measure.", "", ""],
    ]],
    ["Identifier and status", [
      ["Identifier", "식별자", "id; key; uuid; guid", "A character string that distinguishes one thing from all others within a stated scope.", "", "UN/CEFACT CCTS Identifier"],
      ["Code", "코드", "cd; type code", "A character string, drawn from a defined list, that stands for a value.", "", "UN/CEFACT CCTS Code", "Categories and statuses are often recorded as codes."],
      ["Name", "명칭", "nm; label", "A word or phrase by which something is known.", "", "UN/CEFACT CCTS Text (Name)"],
      ["Description", "설명", "desc; descr; remarks; notes; comment; memo", "Free text that tells what something is or what it is like.", "", "UN/CEFACT CCTS Text"],
      ["Status", "상태", "stat; sts; status_cd", "A code for the stage something has reached in its life.", "", "", "Draft, active and closed are common statuses."],
      ["Indicator", "여부", "flag; flg; yn; y/n; boolean", "A value, true or false, that states whether a condition holds.", "", "UN/CEFACT CCTS Indicator"],
    ]],
    ["Document", [
      ["Document", "문서", "file; record; doc", "A recorded unit of information, on paper or electronic, kept as a whole.", "", "Dublin Core; Hay (1996) Document"],
      ["Document Number", "문서 번호", "doc_no; document id; reference number; ref_no; ref", "An identifier that distinguishes one document from all others in a register.", "", "Dublin Core identifier"],
      ["Document Date", "문서 일자", "doc_dt; issue date; date issued", "The date on which a document was issued.", "", "Dublin Core date"],
      ["Author", "작성자", "created by; creator; writer; drafter", "The person or organization primarily responsible for making a document.", "", "Dublin Core creator"],
      ["Approver", "승인자", "approved by; approver_nm; signed off by", "The person who approved a document or request.", "", ""],
      ["Approval Date", "승인일", "approved date; appr_dt; date approved", "The date on which a document or request was approved.", "", ""],
    ]],
  ]],
];

/** How many terms the built-in dictionary has. */
export const ENTERPRISE_COUNT = ENTERPRISE_TERMS.reduce((n, [, subjects]) => n + subjects.reduce((m, [, terms]) => m + terms.length, 0), 0);

/**
 * The built-in dictionary, made new (a dictionary of the page's own, to change as one's own).
 * @param {string} name
 */
export function enterpriseDictionary(name, now = Date.now()) {
  const dict = { ...newDictionary(name, ENTERPRISE_SHAPE, now), readme: enterpriseReadme() };
  const records = [];
  for (const [area, subjects] of ENTERPRISE_TERMS) {
    for (const [subject, terms] of subjects) {
      for (const [term, korean, synonyms, about, formula, reference, note] of terms) {
        const values = { about, synonyms: synonyms ? synonyms.split("; ") : [], korean };
        if (formula) values.formula = formula;
        if (reference) values.reference = reference;
        if (note) values.note = note;
        records.push({ path: [area, subject], name: term, values });
      }
    }
  }
  /* put one by one, each given the next id */
  return records.reduce((d, r) => putRecord(d, r, now), dict);
}

/** The subject areas, each with its subjects and how many terms and formulas it has, as the README's table lists them. */
const areaRows = () => ENTERPRISE_TERMS.map(([area, subjects]) => {
  const terms = subjects.flatMap(([, ts]) => ts);
  return `| ${area} | ${subjects.map(([s]) => s).join(", ")} | ${terms.length} | ${terms.filter((t) => t[4]).length} |`;
}).join("\n");

/**
 * The dictionary's README: where it came from and how it is written, shown in its README tab. Its numbers are counted
 * from ENTERPRISE_TERMS, so they are the dictionary's own.
 */
export function enterpriseReadme() {
  const formulas = ENTERPRISE_TERMS.reduce((n, [, subjects]) => n + subjects.reduce((m, [, ts]) => m + ts.filter((t) => t[4]).length, 0), 0);
  return `# Enterprise Business Dictionary

An English business dictionary of **${ENTERPRISE_COUNT} terms** in **${ENTERPRISE_TERMS.length} subject areas**, with **${formulas} metric formulas** the page runs on the folder's tables. It is built into fuzzydocs for a company's documents and data before the company has a dictionary of its own. Once added, it is yours like any other dictionary: rename it, reshape it, add, change or delete its terms, and edit this README.

## Where it comes from

It is not copied from one published vocabulary. The open ones that cover a company's everyday concepts do not allow that:

| Source | What it covers | Why its text is not used |
|---|---|---|
| UN/CEFACT Web Vocabulary | Trade, parties, invoices, payment, delivery | Its terms of use forbid redistribution and derivative works |
| IFRS Taxonomy | Financial reporting | Not for commercial use |
| APQC Process Classification Framework | Business processes | Reproduction is forbidden |
| US GAAP Financial Reporting Taxonomy | US financial reporting | Verbatim copies only |
| W3C ORG ontology | Organizations | Verbatim copies only (W3C document licence) |
| schema.org | A broad web vocabulary | CC BY-SA 3.0: copied text would be share-alike |

So every definition is written for this dictionary, under the app's licence (Apache-2.0), and each term's **Reference** names the standards and models it agrees with. Names only: no text is taken from them.

## How it is organized

Two levels, **Subject area › Subject**, with the term under the subject. The areas follow the core that the enterprise data models agree on: Silverston's universal data models (parties, products, orders, shipments, work efforts, invoicing, accounting and budgeting, human resources) [1], the Enterprise Ontology's activity, organisation, strategy, marketing and time [2], REA's resources, events and agents [3], and TOVE [4].

| Subject area | Subjects | Terms | Formulas |
|---|---|---|---|
${areaRows()}

## How each term is written

- **Definition.** One sentence, by ISO/IEC 11179-4 [5]: in the singular, a descriptive phrase that says what the concept is, precise, concise, able to stand alone, without rationale or procedure, and not circular. By ISO 704:2000 [6], it is an *intensional definition*: it starts from the broader concept and adds the characteristics that set this one apart (*Invoice: a commercial document that states...*) (6.2.1). It holds no examples, open-ended lists or hidden definitions of other concepts (6.3.3, 6.4.2), and it says what the concept is rather than what it is not, unless an absence is essential, as for *Lead* and *Order Backlog* (6.4.3).
- **Note.** What ISO 704 keeps out of a definition goes here (6.5): typical members (*USD, EUR and KRW are currency codes*), scales and ranges in common use, and the convention other sources use where they differ from the definition's.
- **Name.** A data element's name ends in its ISO/IEC 11179 and CCTS representation term [10] where one fits: Customer Identifier, Order Date, Unit Price, Currency Code, Order Quantity.
- **Synonyms.** Other names, and the abbreviations columns are written with: \`cust_id\`, \`qty\`, \`amt\`, \`po_no\`. Matching column names by such lists, and by splitting and expanding abbreviations, is the basic technique of schema matching [11, 12]. No synonym belongs to two terms.
- **Korean name.** Each term has one (Revenue 매출, Unit Price 단가), so Korean column headers match too.
- **Formula.** For a metric, a formula over the dictionary's own terms, as published by the CFA Institute and OpenStax (margins, turnover, DSO, DPO, current ratio), SHRM and the BLS (employee turnover), PMI (earned value) and Farris et al. (churn, market share). Where sources differ, the definition says which convention is used: DSO with receivables at the end of the period, DPO against cost of goods sold, churn against customers at the start.
- **Reference.** The standards a term agrees with, by name: ISO 4217, ISO 3166-1, ISO 8601, ISO 17442, ISO 13616, ISO 9362, GS1, ICC Incoterms 2020, UN/CEFACT Recommendation 20, UN/LOCODE, schema.org, Microsoft CDM, W3C ORG, IAS and IFRS standards.

These are the attributes DAMA-DMBOK [7], SBVR [8] and SKOS [9] give a glossary entry: preferred name, definition, synonyms and source.

## What it leaves out

- **Data types and personal data.** A column's type and whether it holds personal data (개인정보) come from the IT meta under 스키마, not from a business dictionary.
- **Company-specific terms.** Product names, internal codes and local jargon are the company's to add.

## How it is checked

The tests hold every term to: a name and synonyms no other term has; a definition of one sentence that does not use its own term (ISO 704 6.4.1), with no examples, open-ended lists or parentheses (6.3.3, 6.4.2); and a formula that names only terms in the dictionary.

## References

1. L. Silverston, *The Data Model Resource Book, Vol. 1*, rev. ed. Wiley, 2001.
2. M. Uschold, M. King, S. Moralee, Y. Zorgios, "The Enterprise Ontology," *Knowledge Engineering Review* 13(1), 1998.
3. W. E. McCarthy, "The REA Accounting Model," *The Accounting Review* 57(3), 1982; ISO/IEC 15944-4.
4. M. S. Fox, M. Grüninger, "Enterprise Modeling," *AI Magazine* 19(3), 1998.
5. ISO/IEC 11179-4, *Formulation of data definitions*.
6. ISO 704:2000, *Terminology work: principles and methods*, 2nd ed. Checked against this edition; later editions (2009, 2022) were not read.
7. DAMA International, *DAMA-DMBOK*, 2nd ed., 2017.
8. OMG, *Semantics of Business Vocabulary and Business Rules (SBVR)* 1.5, 2019.
9. W3C, *SKOS Simple Knowledge Organization System Reference*, 2009.
10. UN/CEFACT, *Core Components Technical Specification*; ISO/IEC 11179-5.
11. E. Rahm, P. A. Bernstein, "A survey of approaches to automatic schema matching," *VLDB Journal* 10(4), 2001.
12. S. Sorrentino, S. Bergamaschi, M. Gawinecki, L. Po, "Schema label normalization for improving schema matching," *Data & Knowledge Engineering* 69(12), 2010.
`;
}

/**
 * Whether a dictionary is the built-in one, added before dictionaries kept a README: its shape is this one's, so the
 * README tab shows this README until the person writes their own.
 * @param {any} d
 */
export const isEnterprise = (d) => !!d && Array.isArray(d.levels) && d.levels.map((l) => l.key).join() === "area,subject" && Array.isArray(d.fields) && d.fields.map((f) => f.key).filter((k) => k !== "note").join() === ENTERPRISE_SHAPE.fields.map((f) => f.key).filter((k) => k !== "note").join();
