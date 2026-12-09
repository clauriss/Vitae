import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import {
  toast,
  openModal,
  closeModal,
  getTodayISO,
  renderThemeToggleBtn,
  refreshIcons,
  openIOSDateModal,
  formatPrettyDateBR,
  renderIOSInlineDateField,
  bindIOSInlineDateField,
  renderPageSkeleton,
  animateRollingNumbers,
  withButtonLoader,
  renderPeriodSwitch
} from "../utils/ui.js";
import { renderInteractiveChartWidget } from "../utils/charts.js";

async function syncProfileCurrentWeight() {
  const { data: latest } = await supabase
    .from("weight_logs")
    .select("weight_kg")
    .eq("user_id", store.user.id)
    .order("log_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (latest) {
    const { data } = await supabase
      .from("profiles")
      .update({ current_weight_kg: latest.weight_kg })
      .eq("id", store.user.id)
      .select()
      .single();
    if (data) store.profile = data;
  }
}

export async function renderWeight() {
  const container = document.getElementById("page-content");
  container.innerHTML = renderPageSkeleton("Controle de Peso");

  const p = store.profile;
  const today = getTodayISO();

  const [{ data: logs }, { data: tags }] = await Promise.all([
    supabase
      .from("weight_logs")
      .select("*")
      .eq("user_id", store.user.id)
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("weight_tags").select("*").eq("user_id", store.user.id).order("created_at")
  ]);

  const entries = logs || [];
  const curW = entries.length ? Number(entries[0].weight_kg) : Number(p.current_weight_kg);
  const initW = entries.length ? Number(entries[entries.length - 1].weight_kg) : Number(p.initial_weight_kg || curW);
  const tarW = Number(p.target_weight_kg || curW);
  const totalDiff = Number((curW - initW).toFixed(2));
  const avgW = entries.length
    ? (entries.reduce((s, e) => s + Number(e.weight_kg), 0) / entries.length).toFixed(1)
    : curW.toFixed(1);

  let weeklyRate = 0;
  let forecastText = "Registre pelo menos 2 pesagens em dias diferentes para estimarmos quando você chega à sua meta.";
  if (entries.length >= 2) {
    const newest = new Date(`${entries[0].log_date}T00:00:00`);
    const oldest = new Date(`${entries[entries.length - 1].log_date}T00:00:00`);
    const daysSpan = Math.max(1, (newest - oldest) / 86400000);
    weeklyRate = ((curW - initW) / daysSpan) * 7;
    const remaining = tarW - curW;

    if ((remaining < 0 && weeklyRate < 0) || (remaining > 0 && weeklyRate > 0)) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      const verb = weeklyRate < 0 ? "eliminando" : "ganhando";
      forecastText = `Você está ${verb} cerca de <strong>${Math.abs(weeklyRate).toFixed(2)} kg por semana</strong>. Mantendo esse ritmo, deve alcançar sua meta em aproximadamente <strong>${estDays} ${estDays === 1 ? "dia" : "dias"}</strong>.`;
    } else if (remaining === 0) {
      forecastText = "Parabéns! Você já chegou ao peso desejado.";
    }
  }

  const tagList = tags?.length ? tags : [{ label: "Em jejum" }];
  const weightPayload = {
    entries: entries.map(e => ({ weight_kg: Number(e.weight_kg), log_date: e.log_date })),
    targetWeight: tarW,
    compact: false
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="subtitle">Evolução corporal</div>
        <h1>Controle de Peso</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
      </div>
    </div>

    <div class="card stagger-item" style="--stagger:0">
      <div class="hero-metric-row">
        <div>
          <span class="stat-label">Peso Atual</span>
          <div class="hero-number mt-1"><span data-roll="${curW}" data-roll-dec="1">${curW.toFixed(1)}</span> <span class="hero-unit">kg</span></div>
          <span class="badge badge-ok mt-1">Meta: ${tarW.toFixed(1)} kg</span>
        </div>
        ${renderPeriodSwitch("weight-page-chart", "month")}
      </div>

      ${renderInteractiveChartWidget({
        widgetId: "weight-page-chart",
        type: "weight",
        period: "month",
        payload: weightPayload
      })}

      <div class="inline-stats">
        <div class="inline-stat-item">
          <span class="stat-label">Variação Total</span>
          <span class="stat-value">${totalDiff > 0 ? "+" : ""}${totalDiff} kg</span>
        </div>
        <div class="inline-stat-item">
          <span class="stat-label">Média Geral</span>
          <span class="stat-value">${avgW} kg</span>
        </div>
        <div class="inline-stat-item">
          <span class="stat-label">Média Semanal</span>
          <span class="stat-value" style="color:var(--emerald)">${weeklyRate > 0 ? "+" : ""}${weeklyRate.toFixed(2)} kg/sem</span>
        </div>
      </div>

      <div class="pace-highlight mt-2">${forecastText}</div>
    </div>

    <div class="card stagger-item" style="--stagger:1">
      <h3>Nova pesagem</h3>
      <div class="grid-2 mt-2">
        <div class="form-group">
          <label>Peso (kg)</label>
          <input type="number" step="0.05" id="w-input" placeholder="${curW.toFixed(2)}" />
        </div>
        <div class="form-group">
          <label>Data da medição</label>
          <button type="button" class="ios-date-trigger" id="btn-w-date">
            <span id="w-date-label">${formatPrettyDateBR(today)}</span>
            <i data-lucide="calendar" width="16"></i>
          </button>
          <input type="hidden" id="w-date" value="${today}" />
        </div>
      </div>
      <div class="form-group">
        <label>Momento da pesagem</label>
        <input type="hidden" id="w-tag" value="${tagList[0].label}" />
        <div class="chip-row" id="w-tag-chips">
          ${tagList.map((t, i) => `<span class="chip ${i === 0 ? "active" : ""}" data-tag="${t.label}">${t.label}</span>`).join("")}
          <span class="chip" id="btn-new-tag">+ Novo momento</span>
        </div>
      </div>
      <button class="btn btn-primary btn-block" id="btn-save-weight">Salvar pesagem</button>
    </div>

    <div class="card stagger-item" style="--stagger:2">
      <div class="row-between">
        <h3>Histórico</h3>
        <span class="subtitle">Toque para editar</span>
      </div>
      <div class="mt-1">
        ${entries.length === 0 ? '<p class="text-muted">Nenhuma pesagem registrada.</p>' : entries.map((item, idx) => {
          const prev = entries[idx + 1];
          let diffHtml = '<span class="badge badge-info">Inicial</span>';
          if (prev) {
            const d = Number((Number(item.weight_kg) - Number(prev.weight_kg)).toFixed(2));
            const badgeClass = d > 0 ? "badge-delta-pos" : d < 0 ? "badge-delta-neg" : "badge-info";
            diffHtml = `<span class="badge ${badgeClass}">${d > 0 ? "+" : ""}${d.toFixed(2)} kg</span>`;
          }
          return `
            <div class="weight-row-clickable" data-edit-id="${item.id}" title="Toque para editar">
              <div class="weight-row-main">
                <div class="weight-row-header">
                  <div>
                    <div class="weight-entry-top">
                      <strong style="font-size:1.06rem">${Number(item.weight_kg).toFixed(2)} kg</strong>
                      <span class="badge badge-info">${item.tag || "Em jejum"}</span>
                    </div>
                    <div class="weight-entry-meta">
                      <span>${formatPrettyDateBR(item.log_date)}</span>
                    </div>
                  </div>
                  <div style="flex-shrink:0;text-align:right">
                    ${diffHtml}
                  </div>
                </div>
              </div>
              <button type="button" class="btn-icon" data-del-w="${item.id}" title="Excluir" style="flex-shrink:0">
                <i data-lucide="trash-2" width="15"></i>
              </button>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;

  document.getElementById("btn-w-date").addEventListener("click", () => {
    openIOSDateModal({
      title: "Data da medição",
      value: document.getElementById("w-date").value || today,
      minYear: 2015,
      maxYear: new Date().getFullYear() + 1,
      showTodayBtn: true,
      onConfirm: iso => {
        document.getElementById("w-date").value = iso;
        document.getElementById("w-date-label").textContent = formatPrettyDateBR(iso);
      }
    });
  });

  container.querySelectorAll("[data-tag]").forEach(chip => {
    chip.addEventListener("click", () => {
      document.getElementById("w-tag").value = chip.dataset.tag;
      container.querySelectorAll("[data-tag]").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
    });
  });

  document.getElementById("btn-new-tag").addEventListener("click", () => {
    openModal(`
      <h3>Novo Momento</h3>
      <div class="form-group mt-2"><label>Descrição</label><input id="new-tag-name" placeholder="Ex: Pós-treino, Antes de dormir" /></div>
      <button class="btn btn-primary btn-block" id="btn-confirm-tag">Adicionar</button>
    `, body => {
      const btn = body.querySelector("#btn-confirm-tag");
      btn.addEventListener("click", () => withButtonLoader(btn, async () => {
        const label = body.querySelector("#new-tag-name").value.trim();
        if (!label) return;
        await supabase.from("weight_tags").insert({ user_id: store.user.id, label });
        closeModal();
        renderWeight();
      }));
    });
  });

  const saveWeightBtn = document.getElementById("btn-save-weight");
  saveWeightBtn.addEventListener("click", () => withButtonLoader(saveWeightBtn, async () => {
    const weight = Number(document.getElementById("w-input").value);
    const date = document.getElementById("w-date").value;
    const tag = document.getElementById("w-tag").value;
    if (!weight || !date) return toast("Informe peso e data.");

    await supabase.from("weight_logs").insert({
      user_id: store.user.id,
      weight_kg: weight,
      log_date: date,
      tag
    });
    await syncProfileCurrentWeight();
    toast("Pesagem salva.");
    renderWeight();
  }));

  const openEditWeightModal = item => {
    openModal(`
      <h3>Editar pesagem</h3>
      <div class="form-group mt-2"><label>Peso (kg)</label><input type="number" step="0.05" id="ed-w" value="${item.weight_kg}" /></div>
      <div class="form-group">
        <label>Data da medição</label>
        ${renderIOSInlineDateField({
          id: "ed-d",
          value: item.log_date,
          minYear: 2015,
          maxYear: new Date().getFullYear() + 1
        })}
      </div>
      <div class="form-group"><label>Momento</label><input type="text" id="ed-t" value="${item.tag || "Em jejum"}" /></div>
      <button class="btn btn-primary btn-block" id="btn-upd-w">Salvar alterações</button>
    `, body => {
      bindIOSInlineDateField(body, "ed-d");
      const updBtn = body.querySelector("#btn-upd-w");
      updBtn.addEventListener("click", () => withButtonLoader(updBtn, async () => {
        await supabase.from("weight_logs").update({
          weight_kg: Number(body.querySelector("#ed-w").value),
          log_date: body.querySelector("#ed-d").value,
          tag: body.querySelector("#ed-t").value.trim()
        }).eq("id", item.id);
        await syncProfileCurrentWeight();
        closeModal();
        toast("Registro atualizado.");
        renderWeight();
      }));
    });
  };

  container.querySelectorAll("[data-edit-id]").forEach(row => {
    row.addEventListener("click", e => {
      if (e.target.closest("[data-del-w]")) return;
      const item = entries.find(entry => String(entry.id) === String(row.dataset.editId));
      if (item) openEditWeightModal(item);
    });
  });

  container.querySelectorAll("[data-del-w]").forEach(btn => {
    btn.addEventListener("click", async e => {
      e.stopPropagation();
      await supabase.from("weight_logs").delete().eq("id", btn.dataset.delW);
      await syncProfileCurrentWeight();
      toast("Registro removido.");
      renderWeight();
    });
  });

  animateRollingNumbers(container);
  refreshIcons();
}
