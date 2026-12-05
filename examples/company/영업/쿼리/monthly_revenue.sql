-- 월별 고객 매출: 주문을 고객과 이어 월별로 합한다 (Spark)
-- 결과는 mart.monthly_revenue에 쌓는다.
WITH s AS (
  SELECT o.cust_id, date_format(o.order_dt, 'yyyy-MM') AS month, SUM(o.amount) AS revenue
  FROM sales.orders o
  JOIN crm.customers c ON c.cust_id = o.cust_id
  WHERE o.status <> '취소'
  GROUP BY o.cust_id, date_format(o.order_dt, 'yyyy-MM')
)
INSERT INTO mart.monthly_revenue (cust_id, month, revenue)
SELECT s.cust_id, s.month, s.revenue FROM s;
