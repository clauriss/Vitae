import { formatShortDateBR } from "./ui.js";

/**
 * Anel circular SVG de progresso
 */
export function renderProgressRing({ percent = 0, color = "var(--emerald)", size = 68, stroke = 7, label = "" }) {
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return `
    <div class="ring-wrap" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle
          cx="${size / 2}" cy="${size / 2}" r="${r}"
          fill="none" stroke="var(--ring-track)" stroke-width="${stroke}"
        />
        <circle
          cx="${size / 2}" cy="${size / 2}" r="${r}"
          fill="none" stroke="${color}" stroke-width="${stroke}"
          stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})"
        />
      </svg>
      <div class="ring-center">${label || `${Math.round(clamped)}%`}</div>
    </div>
  `;
}

/**
 * Gráfico de área e linha suave para evolução de peso
 */
export function renderWeightChart(entriesDesc = [], targetWeight = null, compact = false) {
  const list = [...entriesDesc].reverse(); // ordem cronológica
  if (!list.length) {
    return `<div class="chart-empty">Registre pesagens para visualizar a curva de evolução.</div>`;
  }

  const gradId = `wgrad-${Math.random().toString(36).slice(2, 8)}`;
  const width = 520;
  const height = compact ? 115 : 195;
  const padX = compact ? 18 : 34;
  const padTop = compact ? 18 : 26;
  const padBottom = compact ? 22 : 32;

  const weights = list.map(e => Number(e.weight_kg));
  if (!compact && targetWeight) weights.push(Number(targetWeight));

  let minW = Math.min(...weights);
  let maxW = Math.max(...weights);
  if (maxW - minW < 1.2) {
    minW -= 0.8;
    maxW += 0.8;
  } else {
    const margin = (maxW - minW) * 0.18;
    minW -= margin;
    maxW += margin;
  }

  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const getY = val => padTop + ((maxW - val) / (maxW - minW)) * plotH;

  const points = list.map((item, idx) => {
    const x = list.length === 1
      ? width / 2
      : padX + (idx / (list.length - 1)) * plotW;
    const y = getY(Number(item.weight_kg));
    return { x, y, val: Number(item.weight_kg), date: item.log_date };
  });

  // Curva suave (Catmull-Rom para Bezier cúbica)
  let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const baseLineY = height - padBottom;
  const areaPath = points.length > 1
    ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseLineY} L ${points[0].x.toFixed(1)} ${baseLineY} Z`
    : "";

  const targetY = targetWeight ? getY(Number(targetWeight)) : null;
  const stepLabel = Math.max(1, Math.ceil(points.length / 6));

  return `
    <div class="svg-chart-wrap">
      <svg viewBox="0 0 ${width} ${height}" class="svg-chart" preserveAspectRatio="none">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--emerald)" stop-opacity="0.28" />
            <stop offset="100%" stop-color="var(--emerald)" stop-opacity="0.0" />
          </linearGradient>
        </defs>

        ${!compact && targetY !== null && targetY >= padTop && targetY <= baseLineY ? `
          <line x1="${padX}" y1="${targetY.toFixed(1)}" x2="${width - padX}" y2="${targetY.toFixed(1)}"
                stroke="var(--emerald)" stroke-width="1.3" stroke-dasharray="5 5" opacity="0.65" />
          <text x="${width - padX}" y="${(targetY - 5).toFixed(1)}" text-anchor="end" class="chart-target-label">
            Meta ${Number(targetWeight).toFixed(1)} kg
          </text>
        ` : ""}

        ${areaPath ? `<path d="${areaPath}" fill="url(#${gradId})" />` : ""}
        ${points.length > 1 ? `<path d="${linePath}" fill="none" stroke="var(--emerald)" stroke-width="3" stroke-linecap="round" />` : ""}

        ${points.map((pt, i) => {
          const showLabel = !compact && (i === 0 || i === points.length - 1 || i % stepLabel === 0);
          return `
            <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${compact ? 3.5 : 4.5}"
                    fill="var(--surface)" stroke="var(--emerald)" stroke-width="2.5" />
            ${showLabel ? `
              <text x="${pt.x.toFixed(1)}" y="${(pt.y - 10).toFixed(1)}" text-anchor="middle" class="chart-val-label">
                ${pt.val.toFixed(1)}
              </text>
              <text x="${pt.x.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="chart-axis-label">
                ${formatShortDateBR(pt.date)}
              </text>
            ` : ""}
          `;
        }).join("")}
      </svg>
    </div>
  `;
}

/**
 * Gráfico de barras dos últimos 7 dias para o Resumo Semanal
 */
export function renderWeeklyActivityBars(workoutLogs = []) {
  const days = [];
  const weekNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = d.toISOString().split("T")[0];
    const kcal = workoutLogs
      .filter(w => w.log_date === iso)
      .reduce((s, w) => s + Number(w.calories_burned), 0);
    days.push({
      iso,
      label: weekNames[d.getDay()],
      kcal: Math.round(kcal),
      active: kcal > 0
    });
  }

  const maxKcal = Math.max(300, ...days.map(d => d.kcal));

  return `
    <div class="weekly-bars">
      ${days.map(d => {
        const hPct = d.kcal > 0 ? Math.max(18, Math.round((d.kcal / maxKcal) * 100)) : 10;
        return `
          <div class="wbar-col" title="${d.kcal} kcal">
            <span class="wbar-val">${d.kcal > 0 ? d.kcal : ""}</span>
            <div class="wbar-track">
              <div class="wbar-fill ${d.active ? "active" : ""}" style="height:${hPct}%"></div>
            </div>
            <span class="wbar-day ${d.active ? "active" : ""}">${d.label}</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

/**
 * Gráfico de barras horizontais das últimas sessões de treino
 */
export function renderWorkoutHistoryChart(historyDesc = []) {
  const recent = [...historyDesc].slice(0, 6).reverse();
  if (!recent.length) return "";

  const maxCal = Math.max(200, ...recent.map(h => Number(h.calories_burned)));

  return `
    <div class="session-bars">
      ${recent.map(h => {
        const kcal = Math.round(Number(h.calories_burned));
        const pct = Math.max(15, Math.round((kcal / maxCal) * 100));
        return `
          <div class="sbar-col">
            <span class="sbar-top">${kcal}</span>
            <div class="sbar-track">
              <div class="sbar-fill" style="height:${pct}%"></div>
            </div>
            <span class="sbar-date">${formatShortDateBR(h.log_date)}</span>
          </div>
        `;
      }).join("")}
    </div>
  `;
}
