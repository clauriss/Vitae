import { createIcons, icons } from "lucide";

let toastTimeout = null;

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