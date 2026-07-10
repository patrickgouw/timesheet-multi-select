(() => {
  "use strict";

  // Targets the PeopleSoft time grid specifically
  const GRID_SELECTOR    = "table.PSLEVEL1GRID";
  const INPUT_SELECTOR   = "input.PSEDITBOX";
  const ROW_LABEL_SEL    = "td.PSGRIDFIRSTCOLUMN";
  const COL_HEADER_SEL   = "th.PSLEVEL1GRIDCOLUMNHDR";

  // --- State ---
  const selectedFields = new Set();
  let isEnabled = true;
  let isFilling = false;

  // --- Helpers ---

  function isInGrid(el) {
    return !!el.closest(GRID_SELECTOR);
  }

  function selectField(el) {
    if (selectedFields.has(el)) return;
    selectedFields.add(el);
    el.classList.add("uren-multifill-selected");
    el.addEventListener("input",   onInput);
    el.addEventListener("change",  onChange);
    el.addEventListener("keydown", onKeyDownField);
  }

  function deselectField(el) {
    selectedFields.delete(el);
    el.classList.remove("uren-multifill-selected");
    el.removeEventListener("input",   onInput);
    el.removeEventListener("change",  onChange);
    el.removeEventListener("keydown", onKeyDownField);
  }

  function clearSelection() {
    for (const el of [...selectedFields]) {
      deselectField(el);
    }
    updateBadge();
  }

  function setFieldValue(el, value) {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, "value"
    );
    if (nativeSetter && nativeSetter.set) {
      nativeSetter.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event("input",  { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function fillAll(value, sourceEl) {
    if (isFilling) return;
    isFilling = true;
    for (const el of selectedFields) {
      if (el === sourceEl) continue;
      setFieldValue(el, value);
    }
    isFilling = false;
  }

  function updateBadge() {
    // Expose count so popup can read it via messaging
    updatePanel();
  }

  // --- Floating totaal-panel (geïnjecteerd in de pagina via Shadow DOM) ---
  let panelShadow = null;

  function initPanel() {
    if (panelShadow || !document.body) return;
    const host = document.createElement("div");
    host.id = "uren-multifill-host";
    host.style.cssText = [
      "position:fixed",
      "bottom:18px",
      "right:18px",
      "z-index:2147483647",
      "pointer-events:none"
    ].join(";");
    document.body.appendChild(host);
    panelShadow = host.attachShadow({ mode: "open" });
    panelShadow.innerHTML = `
      <style>
        .panel {
          display: none;
          background: #1e1e2e;
          color: #cdd6f4;
          border: 1px solid #45475a;
          border-radius: 10px;
          padding: 10px 16px 12px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 13px;
          min-width: 170px;
          box-shadow: 0 4px 16px rgba(0,0,0,0.45);
          pointer-events: auto;
        }
        .panel.visible { display: block; }
        .title {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: .06em;
          color: #6c7086;
          text-transform: uppercase;
          margin-bottom: 4px;
        }
        .total {
          font-size: 26px;
          font-weight: 700;
          color: #a6e3a1;
          line-height: 1.1;
        }
        .unit { font-size: 13px; font-weight: 400; color: #89b4fa; margin-left: 3px; }
        .meta { font-size: 11px; color: #585b70; margin-top: 4px; }
      </style>
      <div class="panel" id="panel">
        <div class="title">Geselecteerde uren</div>
        <div class="total" id="total">0.00<span class="unit">u</span></div>
        <div class="meta" id="meta">0 velden</div>
      </div>
    `;
  }

  function updatePanel() {
    if (!panelShadow) { initPanel(); }
    if (!panelShadow) return;
    const panel  = panelShadow.getElementById("panel");
    const totalEl = panelShadow.getElementById("total");
    const metaEl  = panelShadow.getElementById("meta");
    if (!panel) return;

    if (selectedFields.size === 0) {
      panel.classList.remove("visible");
      return;
    }

    let sum = 0;
    for (const el of selectedFields) {
      const v = parseFloat((el.value || "").replace(",", "."));
      if (!isNaN(v)) sum += v;
    }

    totalEl.innerHTML = `${sum.toFixed(2)}<span class="unit">u</span>`;
    metaEl.textContent = `${selectedFields.size} veld${selectedFields.size !== 1 ? "en" : ""} geselecteerd`;
    panel.classList.add("visible");
  }

  // --- Event handlers ---

  function onInput(e) {
    if (isFilling) return;
    fillAll(e.currentTarget.value, e.currentTarget);
    updatePanel();
  }

  function onChange(e) {
    if (isFilling) return;
    fillAll(e.currentTarget.value, e.currentTarget);
    updatePanel();
  }

  function onKeyDownField(e) {
    if (e.key !== "Backspace" && e.key !== "Delete") return;
    if (selectedFields.size < 2) return; // laat normaal gedrag voor enkel veld
    e.preventDefault();
    for (const el of selectedFields) {
      setFieldValue(el, "");
    }
    updatePanel();
  }

  function onClick(e) {
    if (!isEnabled || !e.ctrlKey) return;

    const target = e.target;

    // --- Ctrl+click on a time input: toggle that single field ---
    if (target.matches(INPUT_SELECTOR) && isInGrid(target)) {
      e.preventDefault();
      e.stopPropagation();
      if (selectedFields.has(target)) {
        deselectField(target);
      } else {
        selectField(target);
      }
      updateBadge();
      return;
    }

    // --- Ctrl+click on a row label (e.g. "Vacation"): toggle all 7 day fields in that row ---
    const rowLabel = target.closest(ROW_LABEL_SEL);
    if (rowLabel && isInGrid(rowLabel)) {
      e.preventDefault();
      e.stopPropagation();
      const tr = rowLabel.closest("tr");
      if (tr) {
        const inputs = [...tr.querySelectorAll(INPUT_SELECTOR)];
        const allSelected = inputs.length > 0 && inputs.every(i => selectedFields.has(i));
        inputs.forEach(i => allSelected ? deselectField(i) : selectField(i));
        updateBadge();
      }
      return;
    }

    // --- Ctrl+click on a column header (e.g. "Mo 13"): toggle all fields in that day column ---
    const th = target.closest(COL_HEADER_SEL);
    if (th && isInGrid(th)) {
      e.preventDefault();
      e.stopPropagation();
      const headerRow = th.parentElement;
      const colIndex  = [...headerRow.children].indexOf(th); // 1-based day columns start at index 1
      if (colIndex > 0) {
        const table  = th.closest("table");
        const inputs = [...table.querySelectorAll(
          `tbody tr td:nth-child(${colIndex + 1}) ${INPUT_SELECTOR}`
        )];
        const allSelected = inputs.length > 0 && inputs.every(i => selectedFields.has(i));
        inputs.forEach(i => allSelected ? deselectField(i) : selectField(i));
        updateBadge();
      }
    }
  }

  function onKeyDown(e) {
    if (e.key === "Escape" && selectedFields.size > 0) {
      clearSelection();
    }
  }

  // Clean up if DOM nodes are removed
  const observer = new MutationObserver(() => {
    for (const el of [...selectedFields]) {
      if (!document.contains(el)) deselectField(el);
    }
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
    initPanel();
  } else {
    document.addEventListener("DOMContentLoaded", initPanel, { once: true });
  }

  document.addEventListener("click",   onClick,   true);
  document.addEventListener("keydown", onKeyDown, true);

  // --- Listen for messages from popup ---
  browser.runtime.onMessage.addListener((message) => {
    if (message.type === "GET_STATUS") {
      return Promise.resolve({ enabled: isEnabled, count: selectedFields.size });
    }
    if (message.type === "TOGGLE_ENABLED") {
      isEnabled = message.value;
      if (!isEnabled) clearSelection();
      return Promise.resolve({ enabled: isEnabled });
    }
    if (message.type === "CLEAR_SELECTION") {
      clearSelection();
      return Promise.resolve({ count: 0 });
    }
    if (message.type === "FILL_ALL") {
      const value = message.value;
      for (const el of selectedFields) {
        setFieldValue(el, value);
      }
      return Promise.resolve({ filled: selectedFields.size });
    }
  });
})();
