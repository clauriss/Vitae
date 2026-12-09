import {
  formatShortDateBR,
  formatDayMonthBR,
  getDaysAgoISO,
  getMonthLabelPT,
  refreshIcons
} from "./ui.js";

/**
 * Formata saldo calórico (netDeficit = gasto - consumo) alinhado ao objetivo
 */
export function formatCalorieBalance(netDeficit, goal = "lose") {
  const val = Math.round(Number(netDeficit) || 0);
  const abs = Math.abs(val);

  if (val === 0) {
    const label = goal === "gain" ? "Superávit" : goal === "lose" ? "Déficit" : "Equilíbrio";
    return {
      status: label,
      shortText: "0 kcal",
      fullText: `${label} estimado de 0 kcal`,
      isFavorable: true,
      badgeClass: "badge-info",
      colorVar: "var(--emerald)"
    };
  }

  const isDeficit = val > 0;
  const status = isDeficit ? "Déficit" : "Superávit";
  const isFavorable = goal === "gain" ? !isDeficit : isDeficit;

  return {
    status,
    shortText: `${abs} kcal`,
    fullText: `${status} estimado de ${abs} kcal`,
    isFavorable,
    badgeClass: goal === "maintain" ? "badge-info" : isFavorable ? "badge-ok" : "badge-danger",
    colorVar: goal === "maintain" ? "var(--emerald)" : isFavorable ? "var(--emerald)" : "var(--delta-neg)"
  };
}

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

export function filterWeightByPeriod(entriesDesc = [], period = "all") {
  if (period === "all") return entriesDesc;
  const days = period === "week" ? 7 : period === "month" ? 30 : 365;
  const cutoff = getDaysAgoISO(days - 1);
  return entriesDesc.filter(e => e.log_date >= cutoff);
}

/**
 * Gráfico de área e linha suave para evolução de peso
 */
export function renderWeightChart(entriesDesc = [], targetWeight = null, compact = false, period = "all") {
  const filtered = filterWeightByPeriod(entriesDesc, period);
  const periodNames = { week: "nos últimos 7 dias", month: "nos últimos 30 dias", year: "no último ano", all: "" };

  if (!filtered.length) {
    return `<div class="chart-empty">Nenhuma pesagem registrada ${periodNames[period] || "ainda"}.</div>`;
  }

  const list = [...filtered].reverse();
  const insufficientNotice = list.length < 2
    ? `<div class="chart-notice"><i data-lucide="info" width="14"></i> Registre pelo menos 2 pesagens ${periodNames[period] || ""} para formar a linha de tendência.</div>`
    : "";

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
    ${insufficientNotice}
  `;
}

/**
 * Constrói buckets de período (Semana com offset de 7d | Mês = 5 blocos de 6d | Ano = 12 meses)
 */
export function buildPeriodBuckets(period = "week", weekOffset = 0) {
  const weekNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  const now = new Date();
  const buckets = [];

  if (period === "week") {
    for (let i = 6; i >= 0; i--) {
      const ago = weekOffset * 7 + i;
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago);
      const iso = getDaysAgoISO(ago);
      buckets.push({
        startISO: iso,
        endISO: iso,
        label: weekNames[d.getDay()],
        subLabel: formatShortDateBR(iso),
        fullLabel: `${weekNames[d.getDay()]}, ${formatDayMonthBR(iso)}`
      });
    }
  } else if (period === "month") {
    for (let b = 4; b >= 0; b--) {
      const startAgo = b * 6 + 5;
      const endAgo = b * 6;
      const startISO = getDaysAgoISO(startAgo);
      const endISO = getDaysAgoISO(endAgo);
      buckets.push({
        startISO,
        endISO,
        label: formatShortDateBR(startISO),
        subLabel: formatShortDateBR(endISO),
        fullLabel: `${formatDayMonthBR(startISO)} até ${formatDayMonthBR(endISO)}`
      });
    }
  } else {
    for (let m = 11; m >= 0; m--) {
      const first = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const last = new Date(now.getFullYear(), now.getMonth() - m + 1, 0);
      const startISO = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-01`;
      const endISO = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
      const mName = getMonthLabelPT(first.getMonth());
      buckets.push({
        startISO,
        endISO,
        label: mName,
        subLabel: String(first.getFullYear()).slice(2),
        fullLabel: `${mName}/${first.getFullYear()}`
      });
    }
  }

  return buckets;
}

/**
 * Renderiza o conteúdo interno de qualquer gráfico interativo
 */
function buildInteractiveWidgetHTML(type, period, offset, payload) {
  if (type === "weight") {
    return renderWeightChart(payload.entries || [], payload.targetWeight || null, Boolean(payload.compact), period);
  }

  const buckets = buildPeriodBuckets(period, offset);
  const startLabel = period === "year" ? buckets[0].fullLabel : formatDayMonthBR(buckets[0].startISO);
  const endLabel = period === "year" ? buckets[buckets.length - 1].fullLabel : formatDayMonthBR(buckets[buckets.length - 1].endISO);
  const rangeTitle = `${startLabel} até ${endLabel}`;

  const foodByDay = payload.foodByDay || {};
  const workoutByDay = payload.workoutByDay || {};
  const tdee = Number(payload.tdee || 0);
  const goal = payload.goal || "lose";

  let values = [];
  let subtitleText = "";
  let emptyNotice = "";

  if (type === "dietDeficit") {
    values = buckets.map(b => {
      let sum = 0;
      Object.entries(foodByDay).forEach(([iso, intake]) => {
        if (iso >= b.startISO && iso <= b.endISO && intake > 0) {
          sum += Math.round(tdee - Number(intake));
        }
      });
      return sum;
    });
    const total = values.reduce((s, v) => s + v, 0);
    const bal = formatCalorieBalance(total, goal);
    subtitleText = bal.fullText;
    emptyNotice = `Sem refeições registradas entre ${startLabel} e ${endLabel}.`;
  } else if (type === "totalDeficit") {
    values = buckets.map(b => {
      let bDiet = 0;
      let bWork = 0;
      Object.entries(foodByDay).forEach(([iso, intake]) => {
        if (iso >= b.startISO && iso <= b.endISO && intake > 0) {
          bDiet += Math.round(tdee - Number(intake));
        }
      });
      Object.entries(workoutByDay).forEach(([iso, burn]) => {
        if (iso >= b.startISO && iso <= b.endISO) {
          bWork += Math.round(Number(burn));
        }
      });
      return bDiet + bWork;
    });
    subtitleText = "";
    emptyNotice = `Sem registros entre ${startLabel} e ${endLabel}.`;
  } else if (type === "workouts") {
    let sessions = 0;
    const rawLogs = payload.workoutLogs || [];
    values = buckets.map(b => {
      let burn = 0;
      rawLogs.forEach(w => {
        if (w.log_date >= b.startISO && w.log_date <= b.endISO) {
          burn += Math.round(Number(w.calories_burned || 0));
          sessions++;
        }
      });
      return burn;
    });
    const total = values.reduce((s, v) => s + v, 0);
    subtitleText = sessions === 1
      ? `Estimativa de ${total} calorias queimadas no último treino`
      : `Estimativa de ${total} calorias queimadas nos últimos ${sessions} treinos`;
    emptyNotice = `Sem treinos entre ${startLabel} e ${endLabel}.`;
  }

  const colsClass = period === "month" ? "bars-cols-5" : period === "year" ? "bars-cols-12" : "";
  const nonZeroCount = values.filter(v => v !== 0).length;
  const maxAbs = Math.max(250, ...values.map(v => Math.abs(v)));

  return `
    <div class="wchart-header">
      ${period === "week" ? `
        <button type="button" class="btn-icon" data-hc-nav="1" title="7 dias anteriores">
          <i data-lucide="chevron-left" width="16"></i>
        </button>
      ` : `<span style="width:34px"></span>`}

      <div class="wchart-range-info">
        <div class="wchart-range-title">${rangeTitle}</div>
        ${subtitleText ? `<div class="wchart-range-sub">${subtitleText}</div>` : ""}
      </div>

      ${period === "week" ? `
        <button type="button" class="btn-icon" data-hc-nav="-1" ${offset === 0 ? "disabled" : ""} title="Avançar 7 dias">
          <i data-lucide="chevron-right" width="16"></i>
        </button>
      ` : `<span style="width:34px"></span>`}
    </div>

    <div class="weekly-bars ${colsClass}">
      ${buckets.map((b, idx) => {
        const val = Math.round(values[idx] || 0);
        const absVal = Math.abs(val);
        const hPct = absVal > 0 ? Math.max(16, Math.round((absVal / maxAbs) * 100)) : 8;

        let barColor = "";
        let tipLabel = `${val} kcal`;
        if (val !== 0) {
          if (type === "workouts") {
            barColor = "active";
            tipLabel = `-${val} kcal`;
          } else {
            const bInfo = formatCalorieBalance(val, goal);
            tipLabel = bInfo.fullText;
            barColor = bInfo.isFavorable
              ? (type === "dietDeficit" ? "violet-active" : "emerald-active")
              : "neg-active";
          }
        }

        const displayVal = val !== 0
          ? (period === "year" && absVal >= 1000 ? `${(absVal / 1000).toFixed(1)}k` : `${absVal}`)
          : "";

        return `
          <div class="wbar-col" title="${b.fullLabel}: ${tipLabel}">
            <span class="wbar-val">${displayVal}</span>
            <div class="wbar-track">
              <div class="wbar-fill ${barColor}" style="height:${hPct}%"></div>
            </div>
            <span class="wbar-day ${val !== 0 ? "active" : ""}">${b.label}${period === "week" ? `<br/>${b.subLabel}` : ""}</span>
          </div>
        `;
      }).join("")}
    </div>

    ${nonZeroCount === 0
      ? `<div class="chart-notice"><i data-lucide="info" width="14"></i> ${emptyNotice}</div>`
      : ""}
  `;
}

/**
 * Cria um widget de gráfico interativo autônomo
 */
export function renderInteractiveChartWidget({ widgetId, type, period = "week", payload = {} }) {
  const encoded = encodeURIComponent(JSON.stringify(payload));
  return `
    <div class="hc-chart-widget" data-hc-widget="${widgetId}" data-hc-type="${type}" data-period="${period}" data-offset="0" data-payload="${encoded}">
      ${buildInteractiveWidgetHTML(type, period, 0, payload)}
    </div>
  `;
}

if (typeof window !== "undefined" && !window.__hcWidgetBound) {
  window.__hcWidgetBound = true;
  window.addEventListener("hc:rerender-widget", e => {
    const widget = e.detail?.widget;
    if (!widget) return;
    const type = widget.dataset.hcType;
    const period = widget.dataset.period || "week";
    const offset = Number(widget.dataset.offset || 0);
    const payload = JSON.parse(decodeURIComponent(widget.dataset.payload || "%7B%7D"));
    widget.innerHTML = buildInteractiveWidgetHTML(type, period, offset, payload);
    refreshIcons();
  });
}
