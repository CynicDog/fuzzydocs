-- 지역별 매출과 주문 수 (Db2)
SELECT r.region_name, COUNT(o.order_id) AS orders, SUM(o.amount) AS revenue, AVG(o.amount) AS avg_amount
FROM sales.orders o
JOIN crm.customers c ON c.cust_id = o.cust_id
JOIN crm.regions r ON r.region_id = c.region_id
GROUP BY r.region_name
FETCH FIRST 10 ROWS ONLY WITH UR;
