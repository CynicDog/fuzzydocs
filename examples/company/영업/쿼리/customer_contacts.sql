-- 캠페인 대상 고객의 연락처 (PostgreSQL)
-- 주의: 이메일과 전화번호는 개인정보다. 마스킹 없이 내보내지 말 것.
SELECT c.cust_id, c.cust_name, c.email, c.phone, r.region_name
FROM crm.customers c
JOIN crm.regions r ON r.region_id = c.region_id
WHERE c.grade = '우수'
ORDER BY c.cust_name;
