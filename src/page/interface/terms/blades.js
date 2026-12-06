// SPDX-License-Identifier: Apache-2.0
// The Terms page's two left panels (the menus and the picked dictionary's index) sized and folded, each remembered:
// - its width by dragging the grip at its right edge, or by the arrow keys on the grip;
// - folded to a thin rail by its « button or a double click on its grip, opened again by the rail (» and its name).

const TERMS_BLADES = { side: { min: 180, max: 480 }, index: { min: 220, max: 640 } };

/**
 * @param {HTMLElement} host the Terms page, whose --tsidew and --tindexw give the widths
 * @param {{ remembered: (k: string, f: string) => string, remember: (k: string, v: string) => void }} store
 * @param {(k: string) => string} t the page's messages
 */
export function mountBlades(host, store, t) {
  const el = (k) => /** @type {HTMLElement} */ (host.querySelector(k === "side" ? ".tside" : ".tindex"));
  const clampW = (k, w) => Math.round(Math.max(TERMS_BLADES[k].min, Math.min(TERMS_BLADES[k].max, w)));
  const setWidth = (k, w, keep = true) => {
    const v = clampW(k, w);
    host.style.setProperty(`--t${k}w`, v + "px");
    el(k).nextElementSibling?.setAttribute("aria-valuenow", String(v));
    if (keep) store.remember(`terms.${k}.w`, String(v));
  };
  const folded = (k) => el(k).classList.contains("folded");
  const setFold = (k, on, keep = true) => {
    const p = el(k);
    p.classList.toggle("folded", on);
    for (const b of p.querySelectorAll("[data-fold]")) b.setAttribute("aria-expanded", String(!on));
    if (keep) store.remember(`terms.${k}.folded`, on ? "1" : "");
  };

  for (const k of Object.keys(TERMS_BLADES)) {
    const saved = Number(store.remembered(`terms.${k}.w`, "0"));
    if (saved) setWidth(k, saved, false);
    setFold(k, store.remembered(`terms.${k}.folded`, "") === "1", false);
    const grip = /** @type {HTMLElement} */ (el(k).nextElementSibling);
    grip.setAttribute("aria-valuemin", String(TERMS_BLADES[k].min));
    grip.setAttribute("aria-valuemax", String(TERMS_BLADES[k].max));
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const x0 = e.clientX, w0 = el(k).getBoundingClientRect().width;
      host.classList.add("sizing");
      const move = (m) => setWidth(k, w0 + m.clientX - x0);
      const up = () => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); host.classList.remove("sizing"); };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
    });
    grip.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      setWidth(k, el(k).getBoundingClientRect().width + (e.key === "ArrowRight" ? 24 : -24));
    });
    grip.addEventListener("dblclick", () => setFold(k, true));
  }

  return {
    /** Folds or opens the panel a [data-fold] button names; true when the click was one. */
    click(e) {
      const b = e.target.closest("[data-fold]");
      if (!b) return false;
      setFold(b.dataset.fold, !folded(b.dataset.fold));
      if (!folded(b.dataset.fold)) el(b.dataset.fold).querySelector(".tfold")?.focus();
      return true;
    },
    /** The panel's name, on its rail and its buttons, in the page's language. */
    label(k, name) {
      const p = el(k);
      p.querySelector(".trail-name").textContent = name;
      p.querySelector(".tfold").setAttribute("aria-label", `${t("terms.fold")}: ${name}`);
      p.querySelector(".tfold").title = t("terms.fold");
      p.querySelector(".trail").setAttribute("aria-label", `${t("terms.unfold")}: ${name}`);
      p.querySelector(".trail").title = t("terms.unfold");
      p.nextElementSibling.setAttribute("aria-label", `${t("terms.resize")}: ${name}`);
    },
  };
}
