// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Product and service: what the enterprise offers, how it classifies
// it and at what price, after Silverston's product model, schema.org and GS1.

export const PRODUCT_AREA = ["Product and service", [
  ["Product", [
    ["Product", "제품", "item; goods; merchandise; article; prod; prd", "A good or service that the enterprise offers, or has offered, for sale.", "", "Silverston (2001) Product; schema.org Product; GS1 Web Vocabulary Product"],
    ["Product Identifier", "제품코드", "product code; product id; prod_cd; prod_id; item code; item_cd; material number; part number", "An identifier that distinguishes one product from all others in the enterprise's catalog.", "", "schema.org productID"],
    ["Stock Keeping Unit", "SKU", "sku; sku_cd; item number; item_no", "An identifier for one variant of a product that is stocked and counted on its own.", "", "schema.org sku"],
    ["Global Trade Item Number", "GTIN", "gtin; ean; upc; barcode; jan; ean13", "A GS1 identifier of up to 14 digits for a trade item.", "", "GS1 General Specifications", "Carried in barcodes such as EAN-13 and UPC-A."],
    ["Product Name", "제품명", "item name; prod_nm; product title; goods name; item description", "The name under which a product is offered.", "", ""],
    ["Service", "서비스", "service offering; svc", "A product that consists of work done for a customer rather than goods handed over.", "", "schema.org Service"],
  ]],
  ["Classification", [
    ["Product Category", "제품분류", "product group; product class; prod_cat", "A group of products that share characteristics, used to classify the catalog.", "", "schema.org category"],
    ["Product Line", "제품군", "product family; series", "A set of related products managed and marketed together.", "", ""],
    ["Brand", "브랜드", "brand name; trademark; brand_nm", "A name or symbol under which products are marketed to show where they come from.", "", "schema.org Brand"],
  ]],
  ["Price", [
    ["Unit Price", "단가", "price; unit_prc; unit_price; price per unit; selling price", "The amount charged for one unit of a product or service, before discounts and taxes.", "", "schema.org UnitPriceSpecification"],
    ["List Price", "정가", "catalog price; msrp; retail price; list_prc", "The price of a product as published in the enterprise's price list.", "", ""],
    ["Price List", "가격표", "price book; tariff; pricelist", "A list of products with the prices at which they are offered for a period.", "", ""],
    ["Discount Amount", "할인액", "disc; disc_amt; rebate", "An amount by which a price or charge is reduced.", "", ""],
    ["Price Discount Rate", "가격할인율", "discount percent; disc_rt; discount %", "A discount amount as a percentage of the price before discount.", "[Discount Amount] ÷ ([Unit Price] × [Order Quantity]) × 100", "", "Not the rate at which future cash flows are discounted, which is Valuation Discount Rate."],
    ["Standard Cost", "표준원가", "std cost; std_cost; standard unit cost", "A predetermined cost of making or buying one unit of a product, used to value inventory and to measure variances.", "", ""],
  ]],
]];
