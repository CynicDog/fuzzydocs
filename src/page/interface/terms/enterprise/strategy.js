// SPDX-License-Identifier: Apache-2.0
// The Enterprise Business Dictionary's subject area Strategy and performance: objectives and the indicators that measure
// them, after the Enterprise Ontology's strategy.

export const STRATEGY_AREA = ["Strategy and performance", [
  ["Objective", [
    ["Objective", "목표", "goal; aim; okr objective", "A result the enterprise or one of its units intends to achieve by a stated time.", "", "Enterprise Ontology Objective; Microsoft CDM Goal"],
    ["Key Result", "핵심결과", "kr; key results", "A measurable outcome that shows progress toward an objective.", "", "Doerr (2018)"],
    ["Target Value", "목표치", "target; goal value; plan value; tgt", "The value a measure is meant to reach by a stated time.", "", ""],
    ["Baseline", "기준치", "baseline value; base value", "The value of a measure at the start, against which change is judged.", "", ""],
  ]],
  ["Performance", [
    ["Key Performance Indicator", "핵심성과지표", "kpi; metric; performance measure; indicator name", "A measure, with a target, that shows how well the enterprise or a unit performs against an objective.", "", "Enterprise Ontology Critical Success Factor"],
    ["Actual Value", "실적치", "achieved value; result value; actual result", "The value a measure actually reached in a period.", "", ""],
    ["Achievement Rate", "달성률", "attainment; achievement; target achievement; % to target", "The actual value as a percentage of the target value.", "[Actual Value] ÷ [Target Value] × 100", ""],
  ]],
]];
