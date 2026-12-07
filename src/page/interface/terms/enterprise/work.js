// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Work and projects: projects, the work done on them and PMI's
// earned value measures.

export const WORK_AREA = ["Work and projects", [
  ["Project", [
    ["Project", "프로젝트", "program; initiative; job; proj", "A temporary endeavor with a defined objective, schedule and budget.", "", "PMI PMBOK Guide; schema.org Project", "", { about: "목표, 일정, 예산을 정하고 한시적으로 수행하는 업무" }],
    ["Project Code", "프로젝트코드", "project id; project number; proj_cd; proj_no; wbs code; job number", "A code that identifies a project within the enterprise.", "", "", "", { about: "기업 안에서 프로젝트를 식별하는 코드" }],
    ["Project Manager", "프로젝트관리자", "pm; project lead; proj_mgr", "The person responsible for delivering a project's objective.", "", "PMI PMBOK Guide", "", { about: "프로젝트의 목표 달성에 책임을 지는 사람" }],
    ["Milestone", "마일스톤", "checkpoint; gate; stage gate", "A significant point or event in a project.", "", "PMI PMBOK Guide", "The completion of a deliverable is a common milestone.", { about: "프로젝트 진행에서 중요한 시점이나 사건", note: "산출물의 완료가 흔한 마일스톤이다." }],
    ["Percent Complete", "진척률", "progress; completion rate; pct_complete; % complete", "The share of a task's or project's work that has been done, in percent.", "", "PMI PMBOK Guide", "", { about: "작업이나 프로젝트의 전체 업무량 가운데 끝낸 업무량의 백분율", sources: ["공통표준용어(8차) 「진행률」"], std: { term: "진행률", abbr: "PRGRT", domain: "율N5,2", basis: "registered" } }],
  ]],
  ["Work effort", [
    ["Task", "작업", "activity; work item; work effort; ticket", "A unit of work assigned to a person or team, with an expected result and a due date.", "", "Silverston (2001) Work Effort; Enterprise Ontology Activity", "", { about: "기대하는 결과와 마감일을 정해 사람이나 팀에 맡긴 업무 단위", sources: ["공통표준용어(8차) 「작업명」"], std: { term: "작업", abbr: "JOB", domain: "", basis: "composed" } }],
    ["Due Date", "마감일", "deadline; due; due_dt; target date", "The date by which a task or deliverable is to be finished.", "", "", "", { about: "작업이나 산출물을 끝내야 하는 마지막 일자", sources: ["공통표준용어(8차) 「완료예정일자」", "공통표준용어(8차) 「마감일자」"], std: { term: "완료예정일자", abbr: "CMPTN_PRNMNT_YMD", domain: "연월일C8", basis: "registered" } }],
    ["Hours Worked", "작업시간", "hours; actual hours; effort hours; man-hours; hrs", "The number of hours a person spent working, in a period or on a task.", "", "ILO, Resolution concerning the measurement of working time (18th ICLS, 2008)", "", { about: "한 사람이 일정 기간이나 한 작업에 실제로 일한 시간", sources: ["공통표준용어(8차) 「작업시간」"], std: { term: "작업시간", abbr: "JOB_HR", domain: "시분초C6", basis: "registered" } }],
    ["Billable Hours", "청구가능시간", "chargeable hours; billable_hrs", "The hours worked that can be charged to a customer.", "", "", "", { about: "작업시간 가운데 고객에게 대가를 청구할 수 있는 시간", std: { term: "청구가능시간", abbr: "CLM_PSBLTY_HR", domain: "시분초", basis: "composed" } }],
    ["Available Hours", "가용시간", "capacity hours; available_hrs", "The hours a person could work in a period, less leave and holidays.", "", "", "", { about: "한 사람이 일정 기간에 일할 수 있는 시간에서 휴가와 휴일을 뺀 시간", std: { term: "가용시간", abbr: "AVL_HR", domain: "시분초", basis: "composed" } }],
    ["Utilization Rate", "가동률", "utilization; billable utilization; util_rt", "Billable hours as a percentage of available hours.", "[Billable Hours] ÷ [Available Hours] × 100", "", "", { about: "가용시간에 대한 청구가능시간의 백분율", note: "공통표준용어와 한국은행 경제금융용어 700선의 가동률은 생산설비의 이용도를 가리킨다. 가동률은 인력의 가동률이다.", sources: ["공통표준용어(8차) 「가동률」", "한국은행 경제금융용어 700선 「가동률」"], std: { term: "가동률", abbr: "OPRT", domain: "율N5,2", basis: "registered" } }],
  ]],
  ["Earned value", [
    ["Planned Value", "계획가치", "budgeted cost of work scheduled; bcws", "The budgeted cost of the work scheduled to be done by a point in time.", "", "PMI PMBOK Guide", "", { about: "일정 시점까지 수행하기로 계획한 작업의 예산 원가", std: { term: "계획가치", abbr: "PLAN_WRTH", domain: "", basis: "composed" } }],
    ["Earned Value", "획득가치", "ev; budgeted cost of work performed; bcwp", "The budgeted cost of the work actually done by a point in time.", "", "PMI PMBOK Guide", "", { about: "일정 시점까지 실제로 수행한 작업의 예산 원가" }],
    ["Actual Cost", "실제원가", "ac; actual cost of work performed; acwp", "The cost actually incurred for the work done by a point in time.", "", "PMI PMBOK Guide", "", { about: "일정 시점까지 수행한 작업에 실제로 들어간 원가", std: { term: "실제원가", abbr: "ACTL_PRMCO", domain: "가격", basis: "composed" } }],
    ["Cost Performance Index", "원가성과지수", "cpi", "Earned value divided by actual cost; below 1 means the work costs more than planned.", "[Earned Value] ÷ [Actual Cost]", "PMI PMBOK Guide", "", { about: "실제원가에 대한 획득가치의 비율", note: "1보다 작으면 계획보다 원가가 더 들었다는 뜻이다.", std: { term: "원가성과지수", abbr: "PRMCO_OTCM_IDX", domain: "율", basis: "composed" } }],
    ["Schedule Performance Index", "일정성과지수", "spi", "Earned value divided by planned value; below 1 means the work is behind schedule.", "[Earned Value] ÷ [Planned Value]", "PMI PMBOK Guide", "", { about: "계획가치에 대한 획득가치의 비율", note: "1보다 작으면 일정이 계획보다 늦다는 뜻이다.", std: { term: "일정성과지수", abbr: "SCHDL_OTCM_IDX", domain: "율", basis: "composed" } }],
  ]],
]];
