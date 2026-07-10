"use strict";

const toggleEnabled = document.getElementById("toggleEnabled");
const countBadge    = document.getElementById("countBadge");
const fillValue     = document.getElementById("fillValue");
const btnFill       = document.getElementById("btnFill");
const btnClear      = document.getElementById("btnClear");
const mainControls  = document.getElementById("mainControls");

async function getActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessage(msg) {
  const tab = await getActiveTab();
  try {
    return await browser.tabs.sendMessage(tab.id, msg);
  } catch {
    return null;
  }
}

async function refreshStatus() {
  const status = await sendMessage({ type: "GET_STATUS" });
  if (!status) return;

  toggleEnabled.checked = status.enabled;
  countBadge.textContent = status.count;
  btnFill.disabled = status.count === 0 || fillValue.value === "";
  mainControls.classList.toggle("disabled-overlay", !status.enabled);
  btnClear.disabled = !status.enabled;
}

toggleEnabled.addEventListener("change", async () => {
  await sendMessage({ type: "TOGGLE_ENABLED", value: toggleEnabled.checked });
  await refreshStatus();
});

btnFill.addEventListener("click", async () => {
  const value = fillValue.value;
  if (value === "") return;
  await sendMessage({ type: "FILL_ALL", value });
  await refreshStatus();
});

btnClear.addEventListener("click", async () => {
  await sendMessage({ type: "CLEAR_SELECTION" });
  countBadge.textContent = "0";
  btnFill.disabled = true;
});

fillValue.addEventListener("input", () => {
  btnFill.disabled = fillValue.value === "" || parseInt(countBadge.textContent, 10) === 0;
});

refreshStatus();

const poller = setInterval(refreshStatus, 800);
window.addEventListener("unload", () => clearInterval(poller));

const fieldsTable   = document.getElementById("fieldsTable");
const fieldsBody    = document.getElementById("fieldsBody");
const emptyState    = document.getElementById("emptyState");
const savedToast    = document.getElementById("savedToast");

// fieldId → <input> element in the popup table
const popupInputs = {};

async function getActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessage(msg) {
  const tab = await getActiveTab();
  try { return await browser.tabs.sendMessage(tab.id, msg); }
  catch { return null; }
}

function renderFields(fields) {
  fieldsBody.innerHTML = "";
  Object.keys(popupInputs).forEach(k => delete popupInputs[k]);

  if (!fields || fields.length === 0) {
    emptyState.style.display = "";
    fieldsTable.style.display = "none";
    btnSave.disabled = true;
    return;
  }

  emptyState.style.display = "none";
  fieldsTable.style.display = "";
  btnSave.disabled = false;

  for (const field of fields) {
    const tr = document.createElement("tr");

    const tdDesc = document.createElement("td");
    tdDesc.className = "col-desc";
    tdDesc.title = field.description;
    tdDesc.textContent = field.description;

    const tdDay = document.createElement("td");
    tdDay.className = "col-day";
    tdDay.textContent = field.dayLabel;

    const tdVal = document.createElement("td");
    tdVal.className = "col-val";
    const inp = document.createElement("input");
    inp.type  = "text";
    inp.value = field.value;
    inp.dataset.fieldId = field.id;
    tdVal.appendChild(inp);

    popupInputs[field.id] = inp;

    tr.appendChild(tdDesc);
    tr.appendChild(tdDay);
    tr.appendChild(tdVal);
    fieldsBody.appendChild(tr);
  }
}

async function refreshStatus() {
  const status = await sendMessage({ type: "GET_STATUS" });
  if (!status) return;

  toggleEnabled.checked = status.enabled;
  countBadge.textContent = status.count;
  btnFill.disabled = fillValue.value === "" || status.count === 0;
  renderFields(status.fields || []);
}

// --- Toggle plugin on/off ---
toggleEnabled.addEventListener("change", async () => {
  await sendMessage({ type: "TOGGLE_ENABLED", value: toggleEnabled.checked });
  await refreshStatus();
});

// --- Quick fill all with one value (writes directly to page) ---
btnFill.addEventListener("click", async () => {
  const value = fillValue.value;
  if (!value) return;

  await sendMessage({ type: "FILL_ALL", value });

  // Also update popup inputs to reflect the new value
  for (const inp of Object.values(popupInputs)) {
    inp.value = value;
  }

  showToast();
});

fillValue.addEventListener("input", () => {
  btnFill.disabled = fillValue.value === "" || parseInt(countBadge.textContent, 10) === 0;
});

// --- Save individual edits to the page ---
btnSave.addEventListener("click", async () => {
  const values = {};
  for (const [id, inp] of Object.entries(popupInputs)) {
    values[id] = inp.value;
  }
  const result = await sendMessage({ type: "SAVE_VALUES", values });
  if (result) showToast();
});

// --- Clear selection ---
btnClear.addEventListener("click", async () => {
  await sendMessage({ type: "CLEAR_SELECTION" });
  countBadge.textContent = "0";
  renderFields([]);
  btnFill.disabled = true;
});

function showToast() {
  savedToast.classList.add("visible");
  setTimeout(() => savedToast.classList.remove("visible"), 2000);
}

// Initial load + poll while popup is open
refreshStatus();
const poller = setInterval(refreshStatus, 900);
window.addEventListener("unload", () => clearInterval(poller));
