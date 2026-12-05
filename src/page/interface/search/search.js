// SPDX-License-Identifier: Apache-2.0
// The search box and its results, an ARIA combobox: on Home, large, and in the dialog Ctrl K (or /) opens. Each
// keystroke searches the opened folder's names and contents; results are grouped by type, each with its file name,
// its folder and the line of it that matched, the words marked. ↑ and ↓ move (wrapping), Enter opens the document,
// Esc clears the box and then closes the dialog. What the search matches is told to the graph and the list, which mark
// those documents. A switch beside the magnifier turns the box from Search to Ask: then Enter asks, and the answers
// stand under the box as a conversation, each question able to build on the answer before (interface/ask). Both boxes
// share the mode and the conversation.

import { FAMILIES } from "../../domain/vocabulary/index.js";
import { esc, familyClass, folderOf, marked, placeText } from "../app/index.js";
import { askerOf } from "../ask/index.js";

const PER_GROUP = 6;
let searchIds = 0;

/**
 * Mounts a search box in `host`.
 * @param {HTMLElement} host
 * @param {ReturnType<import("../app/app.js").createApp>} app
 * @param {{ onPick: (doc: number) => void, onEscape?: () => boolean, onLeave?: () => void, onActive?: (on: boolean) => void }} o
 *   `onEscape` returns true when it handled Esc; `onLeave` is called before an answer takes the page to another view;
 *   `onActive` is told whether the box is in use (something typed, or a conversation open)
 */
export function mountSearch(host, app, o) {
  const id = "srch" + ++searchIds;
  host.innerHTML = `<div class="srchbox"><div class="srchmode" role="group"><button type="button" data-mode="search" aria-pressed="true">Search</button><button type="button" data-mode="ask" aria-pressed="false">Ask</button></div><input class="srchq" id="${id}q" type="search" role="combobox" aria-expanded="false" aria-controls="${id}r" aria-autocomplete="list" autocomplete="off" spellcheck="false"><span class="srchms" aria-hidden="true"></span><button type="button" class="srchx" hidden>×</button></div>` +
    `<div class="srchres" id="${id}r" role="listbox"></div><div class="askthread" hidden><div class="askthead"><span class="asknote"></span><button type="button" class="asklink" data-ask="reset"></button></div><div class="askbody"><aside class="askhist"><h4></h4><ul></ul></aside><div class="askmain"><div class="asklog" role="log" aria-live="polite"></div><div class="askslot"></div></div></div></div><div class="sr" aria-live="polite"></div>`;
  const input = host.querySelector(".srchq"), list = host.querySelector(".srchres"), ms = host.querySelector(".srchms"), live = host.querySelector(".sr");
  /* the box's own clear button, at its end: the browser's own sits where the padding begins */
  const clearX = host.querySelector(".srchx");
  clearX.addEventListener("mousedown", (e) => e.preventDefault());
  clearX.addEventListener("click", () => { input.value = ""; run(); input.focus(); });
  const modeBox = host.querySelector(".srchmode"), thread = host.querySelector(".askthread"), log = host.querySelector(".asklog");
  const histHead = host.querySelector(".askhist h4"), histList = host.querySelector(".askhist ul");
  const asker = askerOf(app);
  const asking = () => app.state.searchMode === "ask";
  let results = [], active = -1, threadOpen = false;

  const label = () => {
    clearX.setAttribute("aria-label", app.t("search.clear"));
    clearX.title = app.t("search.clear");
    const has = !!(app.corpus && app.corpus.docs.length);
    input.placeholder = asking() ? app.t("ask.placeholder") : app.t(has ? "search.placeholder" : "search.placeholderEmpty");
    input.setAttribute("aria-label", app.t(asking() ? "ask.title" : "search.dialog"));
    input.setAttribute("role", asking() ? "textbox" : "combobox");
    modeBox.setAttribute("aria-label", app.t("search.mode"));
    thread.querySelector(".asknote").textContent = app.t("ask.note");
    thread.querySelector('[data-ask="reset"]').textContent = app.t("ask.new");
  };
  /* the conversation under the box: shown in Ask once there is one, or a hello when there is none yet */
  let wasActive = false;
  const tellActive = () => {
    const on = asking() ? threadOpen : !!input.value.trim();
    if (on !== wasActive && o.onActive) o.onActive(on);
    wasActive = on;
  };
  const renderThread = () => {
    const msgs = asker.log();
    thread.hidden = !asking() || !threadOpen;
    tellActive();
    placeBox();
    if (thread.hidden) return;
    /* the questions at the right, the answers at the left, each with its time; the newest at the bottom */
    const time = (at) => (at ? `<time>${esc(new Date(at).toLocaleTimeString(app.lang, { hour: "2-digit", minute: "2-digit" }))}</time>` : "");
    log.innerHTML = (msgs.length ? msgs : [{ who: "bot", html: esc(app.t("ask.hello")) }]).map((m) => `<div class="askturn ${m.who}"><div class="askmsg ${m.who}">${m.html}</div>${time(m.at)}</div>`).join("");
    /* the past conversations, beside: the one shown marked; each opened again, or forgotten */
    const hist = asker.history(), cur = asker.current();
    histHead.textContent = app.t("ask.history");
    histList.innerHTML = hist.length ? hist.map((h) => `<li class="${h.id === cur ? "on" : ""}"><button type="button" class="askpast" data-past="${esc(h.id)}"><span class="t">${esc(h.title)}</span><span class="m">${esc(app.t("ask.historyMeta", { n: h.questions.length, when: new Date(h.at).toLocaleString(app.lang, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) }))}</span></button><button type="button" class="askforget" data-forget="${esc(h.id)}" aria-label="${esc(app.t("ask.forget", { title: h.title }))}">×</button></li>`).join("") : `<li class="none">${esc(app.t("ask.historyNone"))}</li>`;
    fitThread();
    log.scrollTop = log.scrollHeight;
  };
  /* the conversation stands down to the window's bottom, less a margin, however little is in it; the search's results
     may grow as far */
  const fitThread = () => {
    if (!thread.hidden) {
      const h = Math.max(240, window.innerHeight - thread.getBoundingClientRect().top - 24) + "px";
      thread.style.height = h;
      thread.style.maxHeight = h;
    }
    if (list.childElementCount) list.style.maxHeight = Math.max(200, window.innerHeight - list.getBoundingClientRect().top - 24) + "px";
  };
  window.addEventListener("resize", fitThread);
  /* in Ask, once there is a conversation, the box goes to its bottom, where a reply is typed; back at the top in
     Search. It moves there smoothly: from where it stood to where it goes (FLIP), unless motion is to be reduced */
  const box = host.querySelector(".srchbox"), slot = host.querySelector(".askslot");
  const placeBox = () => {
    const chat = asking() && threadOpen;
    if ((box.parentElement === slot) === chat) return;
    const first = box.getBoundingClientRect();
    if (chat) slot.appendChild(box);
    else host.insertBefore(box, host.firstChild);
    host.classList.toggle("chat", chat);
    fitThread();
    const last = box.getBoundingClientRect();
    if (box.animate && first.height && !matchMedia("(prefers-reduced-motion: reduce)").matches) box.animate([{ transform: `translateY(${first.top - last.top}px)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" });
    if (chat) input.focus();
  };
  const setMode = (m) => {
    for (const b of modeBox.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.mode === m));
    host.classList.toggle("asking", m === "ask");
    label();
    if (m === "ask") { results = []; list.innerHTML = ""; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); ms.textContent = ""; }
    else run();
    renderThread();
  };
  const setActive = (i) => {
    active = i;
    for (const el of list.querySelectorAll(".srcho")) el.setAttribute("aria-selected", String(Number(el.dataset.i) === i));
    const el = list.querySelector(`.srcho[data-i="${i}"]`);
    if (el) { input.setAttribute("aria-activedescendant", el.id); el.scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
  };
  const render = () => {
    const q = input.value.trim();
    if (!q) {
      list.innerHTML = "";
      input.setAttribute("aria-expanded", "false");
      live.textContent = "";
      return;
    }
    input.setAttribute("aria-expanded", "true");
    if (!results.length && !(app.corpus.semantic && app.corpus.semantic(q, 1).length)) {
      list.innerHTML = `<div class="srchnone">${esc(app.t("search.none", { q }))}</div>`;
      live.textContent = app.t("search.none", { q });
      return;
    }
    const docs = app.corpus.docs;
    let html = "", i = 0;
    const order = [];
    /* the groups in the order of their best result, so the best match is the first option whatever its type */
    const families = FAMILIES.filter((f) => results.some((r) => docs[r.doc].family === f));
    families.sort((a, b) => results.findIndex((r) => docs[r.doc].family === a) - results.findIndex((r) => docs[r.doc].family === b));
    for (const fam of families) {
      const group = results.filter((r) => docs[r.doc].family === fam).slice(0, PER_GROUP);
      if (!group.length) continue;
      html += `<div class="srchg" role="presentation"><span class="dot ${familyClass(fam)}"></span>${esc(app.t("family." + fam))}</div>`;
      for (const r of group) {
        const d = docs[r.doc];
        const name = r.field === 0 ? marked(d.name, { positions: r.positions }) : esc(d.name);
        const snip = r.snippet ? marked(app.mask(r.snippet.text), { ranges: r.snippet.marks, tag: "mark" }) : "";
        html += `<div class="srcho" role="option" id="${id}o${i}" data-i="${i}" aria-selected="false"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}"></span>` +
          `<span class="sc"><span class="sl">${name}</span><span class="sp">${esc(folderOf(d.path) || app.state.folderName)}</span>${snip ? `<span class="sx">${r.passage ? `<span class="splace">${esc(placeText(app, r.passage.place))}</span>` : ""}${snip}</span>` : ""}</span></div>`;
        order.push(r);
        i++;
      }
    }
    /* documents near in meaning that the words did not find (LSA, the dictionary folded in) */
    const near = app.corpus.semantic ? app.corpus.semantic(input.value.trim(), 20).filter((r) => !order.some((o) => o.doc === r.doc)).slice(0, 5) : [];
    if (near.length) {
      html += `<div class="srchg" role="presentation">${esc(app.t("search.meaning"))}</div>`;
      for (const r of near) {
        const d = docs[r.doc];
        html += `<div class="srcho" role="option" id="${id}o${i}" data-i="${i}" aria-selected="false"><span class="dot ${familyClass(d.family)}${d.unreadable ? " hollow" : ""}"></span>` +
          `<span class="sc"><span class="sl">${esc(d.name)}</span><span class="sp">${esc(folderOf(d.path) || app.state.folderName)}</span></span></div>`;
        order.push(r);
        i++;
      }
    }
    results = order;
    list.innerHTML = html;
    fitThread();
    live.textContent = app.t("search.results", { n: order.length });
    setActive(order.length ? 0 : -1);
  };
  const run = () => {
    const q = input.value.trim();
    clearX.hidden = !input.value;
    tellActive();
    if (asking()) return;
    if (!q || !app.corpus) {
      results = [];
      ms.textContent = "";
      app.setQuery("", null);
      render();
      return;
    }
    const t0 = performance.now();
    results = app.corpus.search(q, 200);
    ms.textContent = Math.round(performance.now() - t0) + " ms";
    app.setQuery(q, new Set(results.map((r) => r.doc)));
    render();
  };
  const pick = (i) => {
    const r = results[i];
    /* opened at the passage that answered */
    if (r) { app.state.at = r.passage ? { doc: r.doc, at: r.passage.at } : null; o.onPick(r.doc); }
  };

  input.addEventListener("input", run);
  input.addEventListener("keydown", (e) => {
    /* while an input method is composing (Korean, Japanese, Chinese), Enter and the arrows belong to it: acting on them
       would send the word half made, and then again when the composition ends */
    if (e.isComposing || e.keyCode === 229) return;
    if (asking()) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (!input.value.trim()) return;
        threadOpen = true;
        asker.ask(input.value);
        input.value = "";
        clearX.hidden = true;
      } else if (e.key === "Escape") {
        if (input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; clearX.hidden = true; } else if (threadOpen && !(o.onEscape && o.onEscape())) { e.preventDefault(); threadOpen = false; renderThread(); } else e.preventDefault();
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results.length) return;
      e.preventDefault();
      const n = results.length;
      setActive(e.key === "ArrowDown" ? (active + 1) % n : (active - 1 + n) % n);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(active < 0 ? 0 : active);
    } else if (e.key === "Escape") {
      if (input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; run(); } else if (o.onEscape && o.onEscape()) e.preventDefault();
    }
  });
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const el = e.target.closest(".srcho");
    if (el) pick(Number(el.dataset.i));
  });
  list.addEventListener("mousemove", (e) => {
    const el = e.target.closest(".srcho");
    if (el && Number(el.dataset.i) !== active) setActive(Number(el.dataset.i));
  });
  modeBox.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (!b || b.dataset.mode === app.state.searchMode) return;
    app.setSearchMode(b.dataset.mode);
    input.focus();
  });
  thread.addEventListener("mousedown", (e) => { if (e.target.closest("button")) e.preventDefault(); });
  thread.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ai-act], [data-ask], [data-doc], [data-light], [data-term], [data-past], [data-forget]");
    if (!b) return;
    if (b.dataset.aiAct) { asker.aiAct(b.dataset.ai, b.dataset.aiAct, b.closest(".askai")); return; }
    if (b.dataset.ask === "reset") { asker.reset(); input.focus(); return; }
    if (b.dataset.past) { asker.open(b.dataset.past); input.focus(); return; }
    if (b.dataset.forget) { asker.forget(b.dataset.forget); return; }
    if (b.dataset.doc !== undefined) { app.state.at = b.dataset.at ? { doc: Number(b.dataset.doc), at: b.dataset.at } : null; o.onPick(Number(b.dataset.doc)); return; }
    if (o.onLeave) o.onLeave();
    if (b.dataset.term !== undefined) { app.setView("terms"); if (app.actions.openTerm) app.actions.openTerm(Number(b.dataset.term)); return; }
    const l = JSON.parse(b.dataset.light);
    app.setView("graph");
    app.select(-1);
    app.setQuery(l.q, new Set(l.docs), { reveal: true });
  });
  app.on("searchmode", (m) => { if (m === "ask") threadOpen = true; setMode(m); });
  app.on("asked", renderThread);
  app.on("lang", () => { label(); render(); renderThread(); });
  app.on("corpus", () => { label(); run(); });
  setMode(app.state.searchMode);
  return {
    input,
    focus() { input.focus(); input.select(); },
    clear() { input.value = ""; run(); },
    /** Puts text in the box and searches it. */
    set(q) { input.value = q; run(); },
    /** Asks, as if typed in Ask. */
    ask(q) { app.setSearchMode("ask"); input.value = q; input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })); },
  };
}
