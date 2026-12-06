// SPDX-License-Identifier: Apache-2.0
// The progress card: work that takes a while (a folder read, a dictionary put in use) told in a floating card beside
// the bar's thin progress, from the "busy" events ({ phase, text, done, total, kinds, first }): what is being done,
// how far, for how long, and the kinds of file read so far. It never blocks the page: only the card itself takes the
// pointer, at the bottom right, or over the middle of the empty page while a first folder is read. "In the background"
// leaves the bar's progress alone, with a button there to bring the card back. When the work is done it says so for a
// moment, letting the pointer through, and goes.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass } from "../app/index.js";

/** How long work runs before the card is shown (a dictionary put in use shows it at once: the page is about to stall). */
const SHOW_AFTER = 250, DONE_FOR = 1200;

/**
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {HTMLElement} bar the bar's progress (#loadbar)
 */
export function mountProgress(app, bar) {
  const card = document.createElement("div");
  card.className = "fdprog";
  card.hidden = true;
  card.setAttribute("role", "status");
  card.innerHTML = '<div class="fdp-head"><span class="fdp-mark" aria-hidden="true"></span><b class="fdp-title"></b><span class="fdp-time"></span></div>' +
    '<div class="fdp-bar"><i></i></div><div class="fdp-text"></div><div class="fdp-kinds"></div>' +
    '<div class="fdp-acts"><button type="button" data-fdp-min></button></div>';
  document.body.appendChild(card);
  const restore = document.createElement("button");
  restore.type = "button";
  restore.className = "fdp-restore";
  restore.hidden = true;
  bar.appendChild(restore);
  const $ = (s) => card.querySelector(s);

  let last = null, started = 0, minimised = false, showTimer = 0, tick = 0, doneTimer = 0, finishing = false;
  const clock = () => {
    const s = Math.max(0, Math.round((performance.now() - started) / 1000));
    $(".fdp-time").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const place = (first) => {
    /* a first read: over the middle of the page's empty work area; else out of the way, at the bottom right */
    const work = document.getElementById("work"), r = first && work ? work.getBoundingClientRect() : null;
    card.classList.toggle("center", !!(r && r.width));
    card.style.left = r && r.width ? `${Math.round(r.left + r.width / 2)}px` : "";
    card.style.top = r && r.width ? `${Math.round(r.top + r.height / 2)}px` : "";
  };
  const draw = () => {
    const b = last;
    if (!b) return;
    card.dataset.phase = b.phase || "";
    $(".fdp-title").textContent = app.t("prog.phase." + (b.phase || "working"));
    $(".fdp-text").textContent = b.text || "";
    const known = b.phase !== "listing" && b.total > 0;
    card.classList.toggle("unknown", !known);
    $(".fdp-bar i").style.width = known ? `${Math.max(2, Math.min(100, Math.round(((b.done || 0) / b.total) * 100)))}%` : "";
    const kinds = b.kinds || {};
    $(".fdp-kinds").innerHTML = FAMILIES.filter((f) => kinds[f]).map((f) => `<span><span class="dot ${familyClass(f)}"></span>${esc(app.t("family." + f))} <b>${kinds[f].toLocaleString(app.lang)}</b></span>`).join("");
    $("[data-fdp-min]").textContent = app.t("prog.background");
    restore.textContent = app.t("prog.show");
    restore.title = app.t("prog.show");
  };
  const show = () => {
    if (minimised || !last) return;
    place(!!last.first && !app.corpus);
    card.hidden = false;
    restore.hidden = true;
  };
  const stop = () => {
    clearTimeout(showTimer);
    clearInterval(tick);
    clearTimeout(doneTimer);
    showTimer = tick = doneTimer = 0;
  };
  const close = () => {
    stop();
    card.hidden = true;
    card.classList.remove("done");
    restore.hidden = true;
    last = null;
    minimised = false;
    finishing = false;
  };
  /* done: said for a moment, the pointer let through to what is under it */
  const finish = () => {
    const shown = !card.hidden;
    stop();
    if (!shown) { close(); return; }
    card.classList.add("done");
    card.classList.remove("unknown");
    $(".fdp-title").textContent = app.t("prog.done");
    $(".fdp-text").textContent = "";
    $(".fdp-bar i").style.width = "100%";
    doneTimer = setTimeout(close, DONE_FOR);
  };

  app.on("busy", (b) => {
    if (!b) {
      /* the end of a read is followed at once by the folder ("corpus"); a stop for another reason (nothing to read,
         an error) is not done: the card just goes */
      finishing = true;
      const phase = last && last.phase;
      setTimeout(() => { if (finishing) { if (phase === "dictionary") finish(); else close(); } }, 0);
      return;
    }
    finishing = false;
    if (!last || card.classList.contains("done")) {
      if (card.classList.contains("done")) close();
      started = performance.now();
      minimised = false;
      clearTimeout(showTimer);
      showTimer = setTimeout(() => { show(); clock(); }, b.phase === "dictionary" ? 0 : SHOW_AFTER);
      tick = setInterval(clock, 1000);
    }
    last = b;
    draw();
    if (b.phase === "dictionary" && !minimised) { clearTimeout(showTimer); show(); clock(); }
  });
  app.on("corpus", () => { if (finishing) { finishing = false; finish(); } });
  app.on("lang", draw);
  card.addEventListener("click", (e) => {
    if (!e.target.closest("[data-fdp-min]")) return;
    minimised = true;
    card.hidden = true;
    restore.hidden = false;
  });
  restore.addEventListener("click", () => { minimised = false; show(); });
  return { element: card };
}
