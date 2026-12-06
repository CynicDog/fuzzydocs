// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Sales and marketing: the pipeline, markets and the metrics of
// customers won and kept, with the formulas Farris et al. publish.

export const SALES_AREA = ["Sales and marketing", [
  ["Pipeline", [
    ["Lead", "리드", "prospect; inquiry; enquiry", "A person or organization that has shown interest but is not yet qualified as a potential customer.", "", "Microsoft CDM Lead"],
    ["Lead Count", "리드수", "leads; number of leads; lead_cnt", "The number of leads received in a period.", "", ""],
    ["Opportunity", "영업기회", "deal; oppty; opp; sales opportunity", "A qualified potential sale to a customer, with an expected value and close date.", "", "Microsoft CDM Opportunity"],
    ["Sales Stage", "영업단계", "pipeline stage; deal stage", "A step of the sales process that an opportunity has reached.", "", ""],
    ["Estimated Value", "예상금액", "deal size; deal value; opportunity amount; est_amt; expected revenue", "The revenue an opportunity is expected to bring if it is won.", "", ""],
    ["Win Probability", "수주확률", "close probability; win_prob", "The estimated likelihood, in percent, that an opportunity results in a sale.", "", ""],
    ["Weighted Pipeline", "가중파이프라인", "pipeline value; weighted forecast; weighted_amt", "The sum of open opportunities' estimated values, each weighted by its win probability.", "Σ ([Estimated Value] × [Win Probability] ÷ 100)", ""],
    ["Sales Representative", "영업담당자", "sales rep; account manager; salesperson; rep; sales_rep", "An employee responsible for selling to a set of customers or a territory.", "", ""],
    ["Sales Territory", "영업지역", "territory; sales region; terr_cd", "A geographic area or group of customers assigned to a sales representative or team.", "", ""],
  ]],
  ["Market", [
    ["Market Segment", "시장세그먼트", "segment; customer segment; seg_cd", "A group of customers that share characteristics and are addressed by one marketing approach.", "", "Enterprise Ontology Market Segment"],
    ["Sales Channel", "판매채널", "channel; distribution channel; route to market; chnl_cd", "The means by which products reach customers.", "", "", "Direct, retail, online and partner are common sales channels."],
    ["Market Size", "시장규모", "total addressable market; tam; market potential", "The total revenue of all sellers in a market over a period.", "", ""],
    ["Market Share", "시장점유율", "share of market; mkt_share", "The enterprise's revenue in a market as a percentage of the market size.", "[Net Revenue] ÷ [Market Size] × 100", "Farris et al. (2010)"],
    ["Campaign", "캠페인", "marketing campaign; promotion; promo; campaign_nm", "A coordinated set of marketing activities run over a period toward a stated objective.", "", ""],
    ["Marketing Spend", "마케팅비용", "marketing cost; ad spend; advertising expense; mkt_cost", "The amount spent on marketing and advertising in a period.", "", ""],
  ]],
  ["Customer metrics", [
    ["New Customers", "신규고객수", "new customer count; new_cust_cnt", "The number of customers who made a first purchase in a period.", "", ""],
    ["Customer Acquisition Cost", "고객획득비용", "cac; cost per acquisition; cpa", "The average sales and marketing cost of gaining one new customer in a period.", "[Marketing Spend] ÷ [New Customers]", "Farris et al. (2010)"],
    ["Conversion Rate", "전환율", "conversion; conv_rt; lead conversion rate", "The percentage of leads in a period that become customers.", "[New Customers] ÷ [Lead Count] × 100", ""],
    ["Customers at Start", "기초고객수", "opening customers; customers at beginning; start_cust_cnt", "The number of customers at the start of a period.", "", ""],
    ["Customers Lost", "이탈고객수", "churned customers; lost customers; churn count", "The number of customers at the start of a period who stopped being customers during it.", "", ""],
    ["Customer Churn Rate", "고객이탈률", "churn rate; churn; customer attrition; churn_rt", "The percentage of customers at the start of a period who stopped being customers during it.", "[Customers Lost] ÷ [Customers at Start] × 100", "Farris et al. (2010)", "Measured against the customers at the start of the period; some sources use the average number of customers instead."],
    ["Customer Retention Rate", "고객유지율", "retention rate; retention_rt", "The percentage of customers at the start of a period who are still customers at its end.", "100 - [Customer Churn Rate]", "Farris et al. (2010)", "In an insurer's documents, retention alone is reinsurance's Net Retention."],
    ["Average Order Value", "평균주문금액", "aov; average basket; avg order value", "The average net revenue of an order in a period.", "[Net Revenue] ÷ [Order Count]", ""],
    ["Customer Lifetime Value", "고객생애가치", "clv; ltv; cltv; lifetime value", "The present value of the margin a customer is expected to bring over the whole relationship.", "", "Farris et al. (2010)"],
    ["Net Promoter Score", "순추천지수", "nps; promoter score", "The percentage of promoters less the percentage of detractors among respondents asked, on a scale of 0 to 10, how likely they are to recommend the enterprise.", "", "Reichheld (2003)", "Promoters answer 9 or 10; detractors answer 0 to 6."],
  ]],
]];
