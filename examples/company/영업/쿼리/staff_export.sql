-- 인사 시스템에서 직원 명부를 내려받는다 (Spark)
INSERT INTO mart.staff_list SELECT * FROM hr.employees;
