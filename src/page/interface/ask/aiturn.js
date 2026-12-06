// SPDX-License-Identifier: Apache-2.0
// An Ask turn answered by an AI (docs/09-ask-and-ai.md), below the page's own answer:
// - handed off: the prompt (the question and the passages found, numbered, with their places) shown, copied or saved
//   as Markdown for any AI, Copilot included; the AI's reply pasted back has its [n] made links;
// - sent to this PC's server or an API: what will be sent shown first, sent only when Send is pressed; with an
//   embedding model, up to 20 passages are sent to be embedded and the 6 the question is nearest go to the answer.
// What is sent is masked as the page masks what it shows (#53). The answer's [n] open the reader at passage n; an
// answer that cites nothing sent, or a number not sent, is said so.

import { blendByVectors, citationsOf, promptFor, promptText } from "../../application/ai/index.js";
import { esc, placeText } from "../app/index.js";

const AI_ANSWER_PASSAGES = 6, AI_EMBED_PASSAGES = 20, AI_PASSAGE_CHARS = 1500;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {(id: string) => void} changed called when a turn's block is to be drawn again
 */
export function aiTurnsOf(app, changed) {
  const turns = new Map();
  let seq = 0;
  /* the passages a turn may send: each result's passage that matched, masked, cut to a length */
  const candidates = (results, n) => {
    const c = app.corpus, out = [];
    for (const r of results) {
      if (out.length >= n) break;
      const ps = c.passages(r.doc);
      const p = (r.passage && ps.find((x) => x.at === r.passage.at && x.place.kind === r.passage.place.kind)) || ps[0];
      if (!p) continue;
      out.push({ doc: r.doc, at: p.at, file: c.docs[r.doc].path, place: placeText(app, p.place), text: app.mask(p.text.slice(0, AI_PASSAGE_CHARS), true) });
    }
    return out;
  };
  const prompt = (t, list) => promptFor(app.mask(t.question, true), list);
  const download = (text, name) => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" })), a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const answerHtml = (t) => {
    const c = citationsOf(t.answer, t.sent.length);
    const body = c.parts.map((x) => (x.cite ? `<button type="button" class="askcite" data-doc="${t.sent[x.cite - 1].doc}" data-at="${esc(t.sent[x.cite - 1].at)}" title="${esc(t.sent[x.cite - 1].file + " · " + t.sent[x.cite - 1].place)}">[${x.cite}]</button>` : esc(x.text).replace(/\n/g, "<br>"))).join("");
    const notes = [t.refused ? app.t("ai.refused") : "", !t.refused && c.unsupported ? app.t("ai.unsupported") : "", c.unknown.length ? app.t("ai.unknown", { n: c.unknown.join(", ") }) : ""].filter(Boolean);
    return `<div class="askprose">${body}</div>${notes.map((n) => `<p class="askwarn">${esc(n)}</p>`).join("")}<p class="asksmall">${esc(t.by)}</p>`;
  };
  const html = (id) => {
    const t = turns.get(id);
    if (!t) return "";
    const btn = (act, label, primary) => `<button type="button" class="${primary ? "primary" : "asklink"}" data-ai="${id}" data-ai-act="${act}">${esc(app.t(label))}</button>`;
    const preview = (list) => `<details class="aisent"><summary>${esc(app.t("ai.what", { n: list.length }))}</summary><pre>${esc(promptText(prompt(t, list)))}</pre></details>`;
    let inner = "";
    if (t.status === "handoff") {
      inner = `<p class="asksmall">${esc(app.t("ai.handoff", { n: t.cands.length }))}</p>${preview(t.cands)}<div class="aibtns">${btn("copy", "ai.copy", true)}${btn("save", "ai.save")}</div>` +
        `<label class="aipaste"><span>${esc(app.t("ai.paste"))}</span><textarea rows="3" placeholder="${esc(app.t("ai.paste.hint"))}"></textarea></label>${btn("paste", "ai.paste.show")}${t.said ? `<span class="asksmall"> ${esc(t.said)}</span>` : ""}`;
    } else if (t.status === "preview") {
      inner = `<p class="asksmall">${esc(app.t("ai.send", { where: app.ai.label, n: t.cands.length }))}</p>${preview(t.cands)}<div class="aibtns">${btn("send", "ai.sendNow", true)}${btn("skip", "ai.skip")}</div>`;
    } else if (t.status === "sending") inner = `<p class="asksmall">${esc(app.t("ai.sending", { where: app.ai.label }))}</p>`;
    else if (t.status === "done") inner = answerHtml(t);
    else if (t.status === "error") inner = `<p class="askwarn">${esc(app.t("ai.error", { why: t.error }))}</p>${btn("send", "ai.again")}`;
    else if (t.status === "skipped") inner = `<p class="asksmall">${esc(app.t("ai.skipped"))}</p>`;
    return `<div class="askai" data-ai-turn="${id}"><div class="askaihead">AI</div>${inner}</div>`;
  };
  const send = async (id) => {
    const t = turns.get(id), p = app.ai.provider;
    t.status = "sending";
    changed(id);
    try {
      let list = t.cands;
      if (p.embed && list.length > AI_ANSWER_PASSAGES) {
        const [q] = await p.embed([app.mask(t.question, true)], "query"), vs = await p.embed(list.map((x) => x.text), "passage");
        list = blendByVectors(list, q, vs);
      }
      t.sent = list.slice(0, AI_ANSWER_PASSAGES);
      const r = await p.answer(prompt(t, t.sent));
      Object.assign(t, { status: "done", answer: r.text, refused: !!r.refused, by: [r.model, app.ai.label].filter(Boolean).join(" · ") });
    } catch (e) {
      Object.assign(t, { status: "error", error: String((e && e.message) || e) });
    }
    changed(id);
  };
  return {
    /** A turn for a question and the results found, or "" when no AI answers. */
    start(question, results) {
      const ai = app.ai;
      if (!ai || !ai.answers || !results.length || !app.corpus) return "";
      const id = "ai" + ++seq, handoff = ai.kind === "handoff";
      const cands = candidates(results, handoff || !(ai.provider && ai.provider.embed) ? AI_ANSWER_PASSAGES : AI_EMBED_PASSAGES);
      if (!cands.length) return "";
      turns.set(id, { question, cands, sent: cands.slice(0, AI_ANSWER_PASSAGES), status: handoff ? "handoff" : "preview", answer: "", by: "" });
      return id;
    },
    html,
    /** A button of a turn's block: copy, save, paste, send, skip. */
    async act(id, act, box) {
      const t = turns.get(id);
      if (!t) return;
      const text = promptText(prompt(t, t.sent));
      if (act === "copy") { try { await navigator.clipboard.writeText(text); t.said = app.t("ai.copied"); } catch (_e) { t.said = app.t("ai.copyFailed"); } }
      else if (act === "save") download(text, "question.md");
      else if (act === "paste") {
        const reply = box ? box.querySelector("textarea").value.trim() : "";
        if (!reply) return;
        Object.assign(t, { status: "done", answer: reply, refused: false, by: app.t("ai.pasted") });
      } else if (act === "send") { await send(id); return; }
      else if (act === "skip") t.status = "skipped";
      changed(id);
    },
  };
}
