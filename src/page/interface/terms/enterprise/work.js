// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Work and projects: projects, the work done on them and PMI's
// earned value measures.

export const WORK_AREA = ["Work and projects", [
  ["Project", [
    ["Project", "프로젝트", "program; initiative; job; proj", "A temporary endeavor with a defined objective, schedule and budget.", "", "PMI PMBOK Guide; schema.org Project"],
    ["Project Code", "프로젝트코드", "project id; project number; proj_cd; proj_no; wbs code; job number", "A code that identifies a project within the enterprise.", "", ""],
    ["Project Manager", "프로젝트관리자", "pm; project lead; proj_mgr", "The person responsible for delivering a project's objective.", "", "PMI PMBOK Guide"],
    ["Milestone", "마일스톤", "checkpoint; gate; stage gate", "A significant point or event in a project.", "", "PMI PMBOK Guide", "The completion of a deliverable is a common milestone."],
    ["Percent Complete", "진척률", "progress; completion rate; pct_complete; % complete", "The share of a task's or project's work that has been done, in percent.", "", ""],
  ]],
  ["Work effort", [
    ["Task", "작업", "activity; work item; work effort; ticket", "A unit of work assigned to a person or team, with an expected result and a due date.", "", "Silverston (2001) Work Effort; Enterprise Ontology Activity"],
    ["Due Date", "마감일", "deadline; due; due_dt; target date", "The date by which a task or deliverable is to be finished.", "", ""],
    ["Hours Worked", "작업시간", "hours; actual hours; effort hours; man-hours; hrs", "The number of hours a person spent working, in a period or on a task.", "", ""],
    ["Billable Hours", "청구가능시간", "chargeable hours; billable_hrs", "The hours worked that can be charged to a customer.", "", ""],
    ["Available Hours", "가용시간", "capacity hours; available_hrs", "The hours a person could work in a period, less leave and holidays.", "", ""],
    ["Utilization Rate", "가동률", "utilization; billable utilization; util_rt", "Billable hours as a percentage of available hours.", "[Billable Hours] ÷ [Available Hours] × 100", ""],
  ]],
  ["Earned value", [
    ["Planned Value", "계획가치", "budgeted cost of work scheduled; bcws", "The budgeted cost of the work scheduled to be done by a point in time.", "", "PMI PMBOK Guide"],
    ["Earned Value", "획득가치", "ev; budgeted cost of work performed; bcwp", "The budgeted cost of the work actually done by a point in time.", "", "PMI PMBOK Guide"],
    ["Actual Cost", "실제원가", "ac; actual cost of work performed; acwp", "The cost actually incurred for the work done by a point in time.", "", "PMI PMBOK Guide"],
    ["Cost Performance Index", "원가성과지수", "cpi", "Earned value divided by actual cost; below 1 means the work costs more than planned.", "[Earned Value] ÷ [Actual Cost]", "PMI PMBOK Guide"],
    ["Schedule Performance Index", "일정성과지수", "spi", "Earned value divided by planned value; below 1 means the work is behind schedule.", "[Earned Value] ÷ [Planned Value]", "PMI PMBOK Guide"],
  ]],
]];
