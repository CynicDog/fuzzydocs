// SPDX-License-Identifier: Apache-2.0
// Choices as buttons, never a drop-down: a row of buttons, the chosen one(s) pressed. One of a set is a radio group;
// several of a set are checkboxes. Every choice is in sight, and one click picks it.

import { esc } from "./html.js";

/**
 * A group of buttons, one chosen (`multi` false) or several.
 * @param {string} group the name the group's buttons carry in `data-group`
 * @param {{ value: string, label: string, title?: string, swatch?: string }[]} options
 * @param {string | Set<string>} chosen
 * @param {{ label: string, multi?: boolean }} o
 */
export function choicesHtml(group, options, chosen, o) {
  const on = (v) => (chosen instanceof Set ? chosen.has(v) : chosen === v);
  return `<div class="choices" role="${o.multi ? "group" : "radiogroup"}" aria-label="${esc(o.label)}">` +
    options.map((x) => `<button type="button" class="choice" role="${o.multi ? "checkbox" : "radio"}" data-group="${esc(group)}" data-v="${esc(x.value)}" aria-checked="${on(x.value)}"${x.title ? ` title="${esc(x.title)}"` : ""}>` +
      (x.swatch ? `<i class="sw" style="background:${esc(x.swatch)}"></i>` : "") + `${esc(x.label)}</button>`).join("") + "</div>";
}

/** The button of a group an event came from, or null. */
export function choiceOf(e) {
  return e.target.closest ? e.target.closest("button.choice[data-group]") : null;
}
