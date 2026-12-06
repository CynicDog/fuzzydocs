// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Human resources: employment, positions, pay, time and the
// workforce measures SHRM and the BLS publish.

export const PEOPLE_AREA = ["Human resources", [
  ["Employment", [
    ["Employee", "직원", "staff; worker; personnel; associate; emp; empl", "A person who works for the enterprise under a contract of employment.", "", "Silverston (2001) Employee; schema.org EmployeeRole"],
    ["Employee Identifier", "사번", "employee id; employee number; emp_id; emp_no; empno; staff number; personnel number", "An identifier that distinguishes one employee from all others in the enterprise.", "", ""],
    ["Employee Name", "직원명", "emp_nm; staff name; employee_name", "The name of an employee as the enterprise records it.", "", ""],
    ["Hire Date", "입사일", "date of joining; join date; hire_dt; join_dt; doj; employment start date", "The date on which an employee's employment began.", "", ""],
    ["Termination Date", "퇴사일", "separation date; leaving date; exit date; term_dt; last working day", "The date on which an employee's employment ended.", "", ""],
    ["Employment Type", "고용형태", "employee type; worker type; emp_type; employment category", "A code for the basis on which a person is employed.", "", "", "Full-time, part-time, fixed-term and contractor are common employment types."],
    ["Employment Status", "재직상태", "emp_status; employee status; active status", "A code for whether an employee is active, on leave or separated.", "", ""],
  ]],
  ["Position", [
    ["Position", "직책", "post; seat; position_id; pos_cd", "A post in an organizational unit that one employee fills at a time.", "", "W3C ORG Post", "A position exists whether or not anyone fills it now."],
    ["Job Title", "직위", "designation; position title; job name", "The name of the job an employee holds.", "", "schema.org jobTitle"],
    ["Job Grade", "직급", "grade; pay grade; job level; rank", "A level in the enterprise's job structure that groups jobs of similar value for pay and progression.", "", ""],
    ["Reports To", "상사", "manager id; supervisor id; mgr_id; reporting line; line manager", "The employee to whom another employee reports.", "", "W3C ORG reportsTo"],
  ]],
  ["Compensation", [
    ["Base Salary", "기본급", "salary; base pay; basic pay; sal; annual salary", "The fixed pay for a job, before bonuses, allowances and benefits.", "", "schema.org baseSalary"],
    ["Bonus", "상여금", "incentive; variable pay; bonus_amt", "Pay given in addition to base salary, usually for performance.", "", ""],
    ["Benefits Cost", "복리후생비", "employee benefits; fringe benefits", "The cost to the enterprise of non-wage benefits.", "", "", "Insurance and pensions are typical non-wage benefits."],
    ["Total Compensation", "총보상", "total pay; total rewards; total_comp", "Base salary, bonus and benefits cost together.", "[Base Salary] + [Bonus] + [Benefits Cost]", ""],
    ["Payroll Cost", "인건비", "labor cost; labour cost; personnel expense; payroll; staff costs", "The total cost of employing staff in a period, made up of pay, taxes and benefits.", "", ""],
  ]],
  ["Time and absence", [
    ["Scheduled Work Days", "소정근로일수", "scheduled days; working days; work days", "The number of days employees were scheduled to work in a period.", "", ""],
    ["Absence Days", "결근일수", "absent days; days absent", "The number of scheduled work days on which employees were absent.", "", ""],
    ["Absence Rate", "결근율", "absenteeism; absenteeism rate; absence_rt", "Absence days as a percentage of scheduled work days.", "[Absence Days] ÷ [Scheduled Work Days] × 100", "BLS"],
    ["Leave Days", "휴가일수", "leave; annual leave; vacation days; pto; holiday days", "The number of days of paid or unpaid leave taken or allowed.", "", ""],
    ["Overtime Hours", "초과근무시간", "overtime; ot; ot hours; ot_hrs", "Hours worked beyond the scheduled working time.", "", ""],
    ["Training Hours", "교육시간", "learning hours; training_hrs", "Hours employees spent in training in a period.", "", ""],
  ]],
  ["Workforce metrics", [
    ["Headcount", "인원", "head count; hc; number of employees; employee count; staff count", "The number of employees on the payroll at a point in time.", "", ""],
    ["Full-time Equivalent", "상시환산인원", "fte; ftes", "A measure of workforce size in which one equals one person working full-time hours.", "", ""],
    ["Average Headcount", "평균인원", "average employees; avg headcount", "The average number of employees over a period.", "AVG([Headcount])", "SHRM; BLS JOLTS"],
    ["Separations", "퇴직자수", "terminations; leavers; exits; separation count", "The number of employees whose employment ended in a period, whether they left or were let go.", "", "BLS JOLTS"],
    ["Employee Turnover Rate", "이직률", "staff turnover; employee attrition; turnover rate; attrition rate", "Separations in a period as a percentage of the average headcount.", "[Separations] ÷ [Average Headcount] × 100", "SHRM; BLS JOLTS"],
    ["Revenue per Employee", "1인당매출", "sales per employee; revenue per head", "Revenue divided by the average headcount.", "[Revenue] ÷ [Average Headcount]", ""],
  ]],
]];
