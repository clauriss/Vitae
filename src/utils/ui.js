import { createIcons, icons } from "lucide";

let toastTimeout = null;

export function getTheme() {
  return localStorage.getItem("hc_theme") || "light";
}

export function applyTheme(theme) {
  const valid = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", valid);
  localStorage.setItem("hc_theme", valid);
  const meta = document.getElementById("meta-theme-color");
  if (meta) meta.setAttribute("content", valid === "dark" ? "#0D1015" : "#F4F6F8");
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
    <button type="button" class="theme-toggle-btn" data-toggle-theme title="Alternar tema">
      <i data-lucide="${isDark ? "sun" : "moon"}" width="16"></i>
      <span>${isDark ? "Claro" : "Escuro"}</span>
    </button>
  `;
}

export function refreshIcons() {
  createIcons({ icons });
}

export function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add("hidden"), 3200);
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

export function getTodayISO() {
  return new Date().toISOString().split("T")[0];
}

export function formatDateBR(isoDate) {
  if (!isoDate) return "-";
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("pt-BR");
}

export function formatShortDateBR(isoDate) {
  if (!isoDate) return "";
  const [, m, d] = isoDate.split("-");
  return `${d}/${m}`;
}
