// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Logistics and inventory: facilities, stock and shipments, after
// Silverston's shipment model and GS1.

export const LOGISTICS_AREA = ["Logistics and inventory", [
  ["Facility", [
    ["Facility", "시설", "site; premises; facility_cd", "A physical place where the enterprise carries out operations.", "", "Silverston (2001) Facility; W3C ORG Site", "Plants, warehouses and offices are facilities."],
    ["Warehouse", "창고", "wh; whse; wh_cd; depot; storage location; distribution center; dc", "A facility where goods are received, stored and dispatched.", "", ""],
    ["Plant", "공장", "factory; plant_cd; manufacturing site; mill", "A facility where products are made.", "", ""],
  ]],
  ["Inventory", [
    ["Inventory", "재고", "stock; inventories; stock value; inventory value", "Goods held for sale, in production, or as materials to be used up in production, valued at cost.", "", "IAS 2"],
    ["On-hand Quantity", "재고수량", "stock on hand; on hand; qoh; soh; stock qty; inventory quantity; onhand_qty", "The quantity of an item physically held in stock at a point in time.", "", ""],
    ["Safety Stock", "안전재고", "buffer stock; ss; safety_stock", "A quantity of stock held to guard against variation in demand or supply.", "", ""],
    ["Average Daily Demand", "일평균수요", "daily demand; average daily usage; adu", "The average quantity of an item used or sold per day.", "", ""],
    ["Lead Time", "리드타임", "lead time days; lt; lead_time; replenishment time", "The number of days between placing an order and receiving it.", "", ""],
    ["Reorder Point", "재주문점", "rop; reorder level; reorder_pt", "The stock level at which a new replenishment order is placed.", "[Average Daily Demand] × [Lead Time] + [Safety Stock]", ""],
    ["Beginning Inventory", "기초재고", "opening inventory; opening stock; beg_inv", "The value of inventory at the start of a period.", "", ""],
    ["Ending Inventory", "기말재고", "closing inventory; closing stock; end_inv", "The value of inventory at the end of a period.", "", ""],
    ["Average Inventory", "평균재고", "avg inventory; average stock", "The mean of the inventory at the start and at the end of a period.", "([Beginning Inventory] + [Ending Inventory]) ÷ 2", ""],
    ["Inventory Turnover", "재고회전율", "inventory turns; stock turnover; stock turns", "The number of times inventory is sold and replaced in a period.", "[Cost of Goods Sold] ÷ [Average Inventory]", "OpenStax Principles of Finance 2e §6.2"],
    ["Days Inventory Outstanding", "재고보유일수", "dio; days in inventory; days sales of inventory; dsi", "The average number of days inventory is held before it is sold.", "[Average Inventory] ÷ [Cost of Goods Sold] × [Days in Period]", "CFA Institute"],
    ["Lot Number", "로트번호", "lot; batch; batch number; lot_no; batch_no", "An identifier for a quantity of goods made or handled together under the same conditions.", "", "GS1 batch/lot number"],
    ["Serial Number", "일련번호", "serial; serial_no; sn; s/n", "An identifier that distinguishes one unit of a product from every other unit.", "", "GS1 serial number"],
  ]],
  ["Shipment", [
    ["Shipment", "출하", "delivery; consignment; dispatch; shipping", "A set of goods sent together from one place to another at one time.", "", "Silverston (2001) Shipment; schema.org ParcelDelivery"],
    ["Shipment Number", "출하번호", "delivery number; shipment id; ship_no; delivery note number; dn_no", "An identifier that distinguishes one shipment from all others in the enterprise.", "", ""],
    ["Ship Date", "출하일", "shipped date; ship_dt; dispatch date; shipping date", "The date on which a shipment leaves the shipper.", "", ""],
    ["Delivery Date", "납품일", "delivered date; dlv_dt; arrival date; date delivered", "The date on which a shipment reaches its recipient.", "", ""],
    ["Tracking Number", "운송장번호", "tracking no; waybill; air waybill; awb; bill of lading; bol; b/l", "An identifier a carrier assigns to a shipment so that its movement can be followed.", "", "schema.org trackingNumber"],
    ["Carrier", "운송사", "logistics provider; freight forwarder; carrier_nm; shipping company", "A party that transports goods for others.", "", "schema.org carrier"],
    ["Freight Cost", "운임", "shipping cost; freight; delivery charge; frt_amt; shipping fee", "The amount charged for transporting goods.", "", ""],
    ["On-time Delivery Rate", "정시납품률", "on time delivery; otd; delivery performance", "The percentage of shipments delivered on or before the requested delivery date.", "AVG(IF([Delivery Date] <= [Requested Delivery Date], 100, 0))", ""],
    ["Goods Receipt", "입고", "receipt; goods received note; grn; receiving", "The acceptance of delivered goods into stock, recorded against an order.", "", ""],
  ]],
]];
