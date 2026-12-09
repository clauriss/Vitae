import { createIcons, icons } from "https://esm.sh/lucide@0.469.0";

let toastTimeout = null;
let motionInitialized = false;
const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function getTheme() {
  return localStorage.getItem("hc_theme") || "light";
}

export function applyTheme(theme) {
  const valid = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", valid);
  localStorage.setItem("hc_theme", valid);
  const meta = document.getElementById("meta-theme-color");
  if (meta) meta.setAttribute("content", valid === "dark" ? "#0B0E14" : "#E5EAF1");
}

export function initTheme() {
  applyTheme(getTheme());
}

export function toggleTheme() {
  const next = getTheme() === "light" ? "dark" : "light";
  applyTheme(next);
  return next;
}

export function renderThemeToggleBtn() {
  const isDark = getTheme() === "dark";
  return `
    <button type="button" class="theme-toggle-btn tap-origin" data-toggle-theme title="Alternar tema">
      <i data-lucide="${isDark ? "sun" : "moon"}" width="16"></i>
      <span>${isDark ? "Claro" : "Escuro"}</span>
    </button>
  `;
}

export function refreshIcons() {
  createIcons({ icons });
}

/* ==========================================================================
   SISTEMA GLOBAL DE MICRO-INTERAÇÕES, SELETOR DE PERÍODO E SETAS DE GRÁFICO
   ========================================================================== */
export function initMotionSystem() {
  if (motionInitialized || typeof document === "undefined") return;
  motionInitialized = true;

  document.addEventListener("pointerdown", e => {
    const target = e.target.closest(".btn, .card-clickable, .option-card, .ios-date-trigger, .ios-nutri-pill");
    if (!target) return;
    target.classList.add("tap-origin");
    const rect = target.getBoundingClientRect();
    target.style.setProperty("--tap-x", `${e.clientX - rect.left}px`);
    target.style.setProperty("--tap-y", `${e.clientY - rect.top}px`);
  }, { passive: true });

  document.addEventListener("click", e => {
    const tip = e.target.closest(".info-tip");
    if (tip) {
      e.stopPropagation();
      const wasOpen = tip.classList.contains("tip-open");
      document.querySelectorAll(".info-tip.tip-open").forEach(t => t.classList.remove("tip-open"));
      if (!wasOpen) tip.classList.add("tip-open");
      return;
    }
    document.querySelectorAll(".info-tip.tip-open").forEach(t => t.classList.remove("tip-open"));

    const periodBtn = e.target.closest("[data-hc-period]");
    if (periodBtn) {
      e.stopPropagation();
      const widgetId = periodBtn.dataset.hcTarget;
      const widget = document.querySelector(`[data-hc-widget="${widgetId}"]`);
      if (!widget) return;

      const nextPeriod = periodBtn.dataset.hcPeriod;
      widget.dataset.period = nextPeriod;
      widget.dataset.offset = "0";

      document.querySelectorAll(`[data-hc-target="${widgetId}"]`).forEach(btn => {
        btn.classList.toggle("active", btn.dataset.hcPeriod === nextPeriod);
      });

      window.dispatchEvent(new CustomEvent("hc:rerender-widget", { detail: { widget } }));
      return;
    }

    const navBtn = e.target.closest("[data-hc-nav]");
    if (navBtn) {
      e.stopPropagation();
      const widget = navBtn.closest("[data-hc-widget]");
      if (!widget) return;
      const step = Number(navBtn.dataset.hcNav);
      const currentOffset = Number(widget.dataset.offset || 0);
      widget.dataset.offset = String(Math.max(0, currentOffset + step));
      window.dispatchEvent(new CustomEvent("hc:rerender-widget", { detail: { widget } }));
    }
  });
}

initMotionSystem();

export async function withButtonLoader(btn, asyncFn) {
  if (!btn || btn.classList.contains("is-loading")) return;
  btn.classList.add("is-loading");
  btn.disabled = true;
  try {
    return await asyncFn();
  } finally {
    btn.classList.remove("is-loading");
    btn.disabled = false;
  }
}

export function animateRollingNumbers(root = document) {
  root.querySelectorAll("[data-roll]").forEach(el => {
    const target = Number(el.dataset.roll);
    if (Number.isNaN(target)) return;
    const decimals = Number(el.dataset.rollDec || 0);
    const prefix = el.dataset.rollPrefix || "";
    const suffix = el.dataset.rollSuffix || "";
    const duration = 460;
    const startTime = performance.now();

    const step = now => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = target * eased;
      const formatted = decimals > 0 ? val.toFixed(decimals) : Math.round(val).toString();
      el.textContent = `${prefix}${formatted}${suffix}`;
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

export function renderPageSkeleton(title = "Carregando...") {
  return `
    <div class="page-header">
      <div>
        <div class="subtitle">Sincronizando dados</div>
        <h1>${title}</h1>
      </div>
    </div>
    <div class="skeleton-card">
      <div class="skeleton skeleton-title"></div>
      <div class="skeleton skeleton-hero"></div>
      <div class="skeleton skeleton-line" style="width:82%"></div>
      <div class="skeleton skeleton-line" style="width:64%;margin-bottom:0"></div>
    </div>
    <div class="skeleton-card">
      <div class="skeleton skeleton-title" style="width:35%"></div>
      <div class="skeleton skeleton-line" style="width:90%"></div>
      <div class="skeleton skeleton-line" style="width:72%;margin-bottom:0"></div>
    </div>
  `;
}

export function renderTooltip(text) {
  return `<span class="info-tip" data-tooltip="${text}" aria-label="${text}">?</span>`;
}

export function renderPeriodSwitch(widgetId, active = "week") {
  const opts = [
    { key: "week", label: "Semana" },
    { key: "month", label: "Mês" },
    { key: "year", label: "Ano" }
  ];
  return `
    <div class="ios-period-tabs" role="tablist">
      ${opts.map(o => `
        <button type="button" class="ios-period-btn ${active === o.key ? "active" : ""}" data-hc-target="${widgetId}" data-hc-period="${o.key}">
          ${o.label}
        </button>
      `).join("")}
    </div>
  `;
}

/* ==========================================================================
   TOAST E MODAIS
   ========================================================================== */
export function toast(message) {
  const el = document.getElementById("toast");
  el.innerHTML = `<i data-lucide="check-circle-2" width="16" style="color:var(--emerald)"></i><span>${message}</span>`;
  el.classList.remove("hidden");
  refreshIcons();
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add("hidden"), 3000);
}

export function openModal(html, onReady) {
  const backdrop = document.getElementById("modal-backdrop");
  const body = document.getElementById("modal-body");
  body.innerHTML = html;
  backdrop.classList.remove("hidden");
  refreshIcons();
  if (onReady) onReady(body);
}

export function closeModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
}

/* ==========================================================================
   DATAS LOCAIS E WHEEL PICKER iOS
   ========================================================================== */
export function toLocalISO(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getTodayISO() {
  return toLocalISO(new Date());
}

export function getDaysAgoISO(daysAgo = 0) {
  const now = new Date();
  return toLocalISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo));
}

export function formatDateBR(isoDate) {
  if (!isoDate) return "-";
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

export function formatShortDateBR(isoDate) {
  if (!isoDate) return "";
  const [, m, d] = isoDate.split("-");
  return `${d}/${m}`;
}

export function formatPrettyDateBR(isoDate) {
  if (!isoDate) return "Selecionar data";
  const [y, m, d] = isoDate.split("-");
  return `${d} de ${MONTHS_PT[Number(m) - 1]}. de ${y}`;
}

export function formatDayMonthBR(isoDate) {
  if (!isoDate) return "";
  const [, m, d] = isoDate.split("-");
  return `${d} de ${MONTHS_PT[Number(m) - 1]}`;
}

export function getMonthLabelPT(monthIndex0) {
  return MONTHS_PT[monthIndex0] || "";
}

export function renderIOSWheelPicker(prefix, initialISO = "2002-06-15", { minYear = 1935, maxYear = new Date().getFullYear() + 5 } = {}) {
  const [initY, initM, initD] = (initialISO || getTodayISO()).split("-");
  const days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => String(maxYear - i));

  return `
    <div class="ios-wheel-container" id="${prefix}-wheel">
      <div class="ios-wheel-highlight"></div>
      <div class="ios-wheel-mask"></div>
      <div class="ios-wheel-col" data-part="day">
        <div class="ios-wheel-spacer"></div>
        ${days.map(d => `<div class="ios-wheel-item ${d === initD ? "selected" : ""}" data-val="${d}">${Number(d)}</div>`).join("")}
        <div class="ios-wheel-spacer"></div>
      </div>
      <div class="ios-wheel-col" data-part="month">
        <div class="ios-wheel-spacer"></div>
        ${MONTHS_PT.map((label, idx) => {
          const val = String(idx + 1).padStart(2, "0");
          return `<div class="ios-wheel-item ${val === initM ? "selected" : ""}" data-val="${val}">${label}</div>`;
        }).join("")}
        <div class="ios-wheel-spacer"></div>
      </div>
      <div class="ios-wheel-col" data-part="year">
        <div class="ios-wheel-spacer"></div>
        ${years.map(y => `<div class="ios-wheel-item ${y === initY ? "selected" : ""}" data-val="${y}">${y}</div>`).join("")}
        <div class="ios-wheel-spacer"></div>
      </div>
    </div>
  `;
}

export function syncIOSWheelToISO(rootEl, prefix, isoDate) {
  const wheel = rootEl.querySelector(`#${prefix}-wheel`);
  if (!wheel || !isoDate) return;
  const [y, m, d] = isoDate.split("-");
  const map = { year: y, month: m, day: d };
  const ITEM_H = 36;

  wheel.querySelectorAll(".ios-wheel-col").forEach(col => {
    const part = col.dataset.part;
    const targetVal = map[part];
    const items = [...col.querySelectorAll(".ios-wheel-item")];
    const idx = Math.max(0, items.findIndex(el => el.dataset.val === targetVal));
    col.scrollTop = idx * ITEM_H;
    items.forEach(el => el.classList.toggle("selected", el.dataset.val === targetVal));
  });
}

export function bindIOSWheelPicker(rootEl, prefix, initialISO, onChange) {
  const wheel = rootEl.querySelector(`#${prefix}-wheel`);
  if (!wheel) return;

  const [y, m, d] = (initialISO || getTodayISO()).split("-");
  const state = { year: y, month: m, day: d };
  const ITEM_H = 36;

  const syncVisual = (col, val) => {
    col.querySelectorAll(".ios-wheel-item").forEach(el => {
      el.classList.toggle("selected", el.dataset.val === val);
    });
  };

  wheel.querySelectorAll(".ios-wheel-col").forEach(col => {
    const part = col.dataset.part;
    const items = [...col.querySelectorAll(".ios-wheel-item")];
    const startIdx = Math.max(0, items.findIndex(el => el.dataset.val === state[part]));
    col.scrollTop = startIdx * ITEM_H;

    let clampTimer = null;
    col.addEventListener("scroll", () => {
      const idx = Math.min(items.length - 1, Math.max(0, Math.round(col.scrollTop / ITEM_H)));
      const chosen = items[idx]?.dataset.val;
      if (chosen && chosen !== state[part]) {
        state[part] = chosen;
        syncVisual(col, chosen);
        onChange?.(`${state.year}-${state.month}-${state.day}`, { ...state });
      }

      clearTimeout(clampTimer);
      clampTimer = setTimeout(() => {
        const maxDays = new Date(Number(state.year), Number(state.month), 0).getDate();
        if (Number(state.day) > maxDays) {
          state.day = String(maxDays).padStart(2, "0");
          const dayCol = wheel.querySelector('[data-part="day"]');
          dayCol.scrollTo({ top: (maxDays - 1) * ITEM_H, behavior: "smooth" });
          syncVisual(dayCol, state.day);
          onChange?.(`${state.year}-${state.month}-${state.day}`, { ...state });
        }
      }, 90);
    });

    items.forEach((item, idx) => {
      item.addEventListener("click", () => {
        col.scrollTo({ top: idx * ITEM_H, behavior: "smooth" });
      });
    });
  });
}

export function renderIOSInlineDateField({ id, value = "", placeholder = "Selecionar data", minYear = 1935, maxYear = new Date().getFullYear() + 5 }) {
  const initialWheel = value || getTodayISO();
  return `
    <div class="ios-inline-date-field" data-ios-date-field="${id}">
      <button type="button" class="ios-date-trigger" id="${id}-trigger">
        <span id="${id}-label" class="${value ? "" : "text-muted"}">${value ? formatPrettyDateBR(value) : placeholder}</span>
        <i data-lucide="calendar" width="16"></i>
      </button>
      <input type="hidden" id="${id}" value="${value}" />
      <div class="ios-inline-wheel-wrap hidden" id="${id}-panel">
        ${renderIOSWheelPicker(`${id}-picker`, initialWheel, { minYear, maxYear })}
      </div>
    </div>
  `;
}

export function bindIOSInlineDateField(rootEl, id, onChange) {
  const trigger = rootEl.querySelector(`#${id}-trigger`);
  const panel = rootEl.querySelector(`#${id}-panel`);
  const input = rootEl.querySelector(`#${id}`);
  const label = rootEl.querySelector(`#${id}-label`);
  if (!trigger || !panel || !input) return;

  const startISO = input.value || getTodayISO();
  bindIOSWheelPicker(rootEl, `${id}-picker`, startISO, iso => {
    input.value = iso;
    label.textContent = formatPrettyDateBR(iso);
    label.classList.remove("text-muted");
    input.dispatchEvent(new Event("change", { bubbles: true }));
    onChange?.(iso);
  });

  trigger.addEventListener("click", () => {
    const isOpening = panel.classList.contains("hidden");
    panel.classList.toggle("hidden");
    if (isOpening) {
      if (!input.value) {
        input.value = startISO;
        label.textContent = formatPrettyDateBR(startISO);
        label.classList.remove("text-muted");
        onChange?.(startISO);
      }
      syncIOSWheelToISO(rootEl, `${id}-picker`, input.value);
    }
  });
}

export function setIOSInlineDateValue(rootEl, id, isoDate) {
  const input = rootEl.querySelector(`#${id}`);
  const label = rootEl.querySelector(`#${id}-label`);
  if (!input || !label) return;
  input.value = isoDate || "";
  if (isoDate) {
    label.textContent = formatPrettyDateBR(isoDate);
    label.classList.remove("text-muted");
    syncIOSWheelToISO(rootEl, `${id}-picker`, isoDate);
  }
}

export function openIOSDateModal({ title = "Selecionar Data", value, minYear, maxYear, showTodayBtn = false, onConfirm }) {
  let current = value || getTodayISO();
  openModal(`
    <div class="row-between">
      <h3>${title}</h3>
      ${showTodayBtn ? `<button type="button" class="btn btn-sm btn-secondary" id="ios-modal-today">Hoje</button>` : ""}
    </div>
    <div class="mt-2">
      ${renderIOSWheelPicker("modal-ios-date", current, { minYear, maxYear })}
    </div>
    <button type="button" class="btn btn-primary btn-block mt-2" id="ios-modal-confirm">Confirmar</button>
  `, body => {
    bindIOSWheelPicker(body, "modal-ios-date", current, iso => {
      current = iso;
    });
    body.querySelector("#ios-modal-today")?.addEventListener("click", () => {
      closeModal();
      onConfirm(getTodayISO());
    });
    body.querySelector("#ios-modal-confirm").addEventListener("click", () => {
      closeModal();
      onConfirm(current);
    });
  });
}
