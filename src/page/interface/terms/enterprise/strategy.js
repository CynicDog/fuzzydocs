// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Strategy and performance: objectives and the indicators that measure
// them, after the Enterprise Ontology's strategy.

export const STRATEGY_AREA = ["Strategy and performance", [
  ["Objective", [
    ["Objective", "목표", "goal; aim; okr objective", "A result the enterprise or one of its units intends to achieve by a stated time.", "", "Enterprise Ontology Objective; Microsoft CDM Goal", "", { about: "기업이나 그 조직단위가 정한 때까지 이루려는 결과", std: { term: "목표", abbr: "GOAL", domain: "", basis: "composed" } }],
    ["Key Result", "핵심결과", "kr; key results", "A measurable outcome that shows progress toward an objective.", "", "Doerr (2018)", "", { about: "목표에 얼마나 다가갔는지를 보여 주는 측정 가능한 결과", note: "목표와 핵심결과(OKR) 방식에서 쓰는 용어다.", std: { term: "핵심결과", abbr: "CORE_RSLT", domain: "", basis: "composed" } }],
    ["Target Value", "목표치", "target; goal value; plan value; tgt", "The value a measure is meant to reach by a stated time.", "", "", "", { about: "정해진 때까지 지표가 도달해야 할 값", std: { term: "목표값", abbr: "GOAL_VL", domain: "", basis: "composed" } }],
    ["Baseline", "기준치", "baseline value; base value", "The value of a measure at the start, against which change is judged.", "", "", "", { about: "변화를 판단하는 기준으로 삼는, 시작 시점의 지표 값", std: { term: "기준값", abbr: "CRTR_VL", domain: "", basis: "composed" } }],
  ]],
  ["Performance", [
    ["Key Performance Indicator", "핵심성과지표", "kpi; metric; performance measure; indicator name", "A measure, with a target, that shows how well the enterprise or a unit performs against an objective.", "", "Enterprise Ontology Critical Success Factor", "", { about: "기업이나 조직단위의 성과를 목표에 비추어 보여 주는, 목표치가 정해진 지표", note: "KPI라고도 한다.", sources: ["공통표준단어(8차) 「핵심성과지표」"], std: { term: "핵심성과지표", abbr: "KPI", domain: "", basis: "composed" } }],
    ["Actual Value", "실적치", "achieved value; result value; actual result", "The value a measure actually reached in a period.", "", "", "", { about: "일정 기간에 지표가 실제로 도달한 값", std: { term: "실적값", abbr: "PRFMNC_VL", domain: "", basis: "composed" } }],
    ["Achievement Rate", "달성률", "attainment; achievement; target achievement; % to target", "The actual value as a percentage of the target value.", "[Actual Value] ÷ [Target Value] × 100", "", "", { about: "목표치에 대한 실적치의 백분율", sources: ["공통표준용어(8차) 「달성비율」"], std: { term: "달성비율", abbr: "ACHV_RT", domain: "율N5,2", basis: "registered" } }],
  ]],
]];
