import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { toast, openModal, closeModal, getTodayISO, formatDateBR, renderThemeToggleBtn, refreshIcons } from "../utils/ui.js";
import { renderWeightChart } from "../utils/charts.js";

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
  const p = store.profile;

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
  const kgsLost = Number((initW - curW).toFixed(2));
  const avgW = entries.length
    ? (entries.reduce((s, e) => s + Number(e.weight_kg), 0) / entries.length).toFixed(1)
    : curW.toFixed(1);

  let weeklyRate = 0;
  let forecastText = "Registre pelo menos 2 pesagens em datas diferentes para projetar o prazo.";
  if (entries.length >= 2) {
    const newest = new Date(`${entries[0].log_date}T00:00:00`);
    const oldest = new Date(`${entries[entries.length - 1].log_date}T00:00:00`);
    const daysSpan = Math.max(1, (newest - oldest) / 86400000);
    weeklyRate = ((curW - initW) / daysSpan) * 7;
    const remaining = tarW - curW;

    if ((remaining < 0 && weeklyRate < 0) || (remaining > 0 && weeklyRate > 0)) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      forecastText = `Nesse ritmo (${Math.abs(weeklyRate).toFixed(2)} kg/semana), você chegará ao peso desejado em até ${estDays} dias.`;
    } else if (remaining === 0) {
      forecastText = "Você atingiu a sua meta de peso.";
    }
  }

  const tagList = tags?.length ? tags : [{ label: "Em jejum" }];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="subtitle">Evolução corporal</div>
        <h1>Gerenciamento de Peso</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
      </div>
    </div>

    <!-- Card Principal com Gráfico de Evolução -->
    <div class="card">
      <div class="hero-metric-row">
        <div>
          <span class="stat-label">Peso Atual</span>
          <div class="hero-number mt-1">${curW.toFixed(1)} <span class="hero-unit">kg</span></div>
        </div>
        <span class="badge badge-ok">Meta: ${tarW.toFixed(1)} kg</span>
      </div>

      ${renderWeightChart(entries, tarW, false)}

      <div class="inline-stats">
        <div class="inline-stat-item">
          <span class="stat-label">Kgs Perdidos</span>
          <span class="stat-value">${kgsLost >= 0 ? kgsLost : `+${Math.abs(kgsLost)}`} kg</span>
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

    <!-- Formulário de Nova Pesagem -->
    <div class="card">
      <h3>Registrar nova pesagem</h3>
      <div class="grid-2 mt-2">
        <div class="form-group">
          <label>Peso (kg)</label>
          <input type="number" step="0.05" id="w-input" placeholder="${curW.toFixed(2)}" />
        </div>
        <div class="form-group">
          <label>Data da medição</label>
          <input type="date" id="w-date" value="${getTodayISO()}" />
        </div>
      </div>
      <div class="form-group">
        <label>Banner de contexto</label>
        <input type="hidden" id="w-tag" value="${tagList[0].label}" />
        <div class="chip-row" id="w-tag-chips">
          ${tagList.map((t, i) => `<span class="chip ${i === 0 ? "active" : ""}" data-tag="${t.label}">${t.label}</span>`).join("")}
          <span class="chip" id="btn-new-tag">+ Criar banner</span>
        </div>
      </div>
      <button class="btn btn-primary btn-block" id="btn-save-weight">Salvar pesagem</button>
    </div>

    <!-- Histórico -->
    <div class="card">
      <h3>Histórico de entradas</h3>
      <div class="mt-1">
        ${entries.length === 0 ? '<p class="text-muted">Nenhuma pesagem registrada.</p>' : entries.map((item, idx) => {
          const prev = entries[idx + 1];
          let diffHtml = '<span class="badge badge-info">Registro inicial</span>';
          if (prev) {
            const d = Number((Number(item.weight_kg) - Number(prev.weight_kg)).toFixed(2));
            const good = (p.goal === "lose" && d <= 0) || (p.goal === "gain" && d >= 0);
            diffHtml = `<span class="badge ${good ? "badge-ok" : "badge-warn"}">${d > 0 ? "+" : ""}${d.toFixed(2)} kg desde a última pesagem</span>`;
          }
          return `
            <div class="list-item">
              <div>
                <div class="weight-entry-top">
                  <strong style="font-size:1.05rem">${Number(item.weight_kg).toFixed(2)} kg</strong>
                  <span class="badge badge-info">${item.tag || "Em jejum"}</span>
                </div>
                <div class="weight-entry-meta">
                  <span>${formatDateBR(item.log_date)}</span>
                  ${diffHtml}
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-shrink:0">
                <button class="btn-icon" data-edit-w='${JSON.stringify(item)}' title="Editar"><i data-lucide="pencil" width="15"></i></button>
                <button class="btn-icon" data-del-w="${item.id}" title="Excluir"><i data-lucide="trash-2" width="15"></i></button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;

  container.querySelectorAll("[data-tag]").forEach(chip => {
    chip.addEventListener("click", () => {
      document.getElementById("w-tag").value = chip.dataset.tag;
      container.querySelectorAll("[data-tag]").forEach(c => c.classList.remove("active"));
      chip.classList.add("active");
    });
  });

  document.getElementById("btn-new-tag").addEventListener("click", () => {
    openModal(`
      <h3>Novo Banner</h3>
      <div class="form-group mt-2"><label>Nome do banner</label><input id="new-tag-name" placeholder="Ex: Pós-treino, Antes de dormir" /></div>
      <button class="btn btn-primary btn-block" id="btn-confirm-tag">Adicionar</button>
    `, body => {
      body.querySelector("#btn-confirm-tag").addEventListener("click", async () => {
        const label = body.querySelector("#new-tag-name").value.trim();
        if (!label) return;
        await supabase.from("weight_tags").insert({ user_id: store.user.id, label });
        closeModal();
        renderWeight();
      });
    });
  });

  document.getElementById("btn-save-weight").addEventListener("click", async () => {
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
  });

  container.querySelectorAll("[data-edit-w]").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = JSON.parse(btn.dataset.editW);
      openModal(`
        <h3>Editar pesagem</h3>
        <div class="form-group mt-2"><label>Peso (kg)</label><input type="number" step="0.05" id="ed-w" value="${item.weight_kg}" /></div>
        <div class="form-group"><label>Data da medição</label><input type="date" id="ed-d" value="${item.log_date}" /></div>
        <div class="form-group"><label>Banner</label><input type="text" id="ed-t" value="${item.tag || "Em jejum"}" /></div>
        <button class="btn btn-primary btn-block" id="btn-upd-w">Salvar alterações</button>
      `, body => {
        body.querySelector("#btn-upd-w").addEventListener("click", async () => {
          await supabase.from("weight_logs").update({
            weight_kg: Number(body.querySelector("#ed-w").value),
            log_date: body.querySelector("#ed-d").value,
            tag: body.querySelector("#ed-t").value.trim()
          }).eq("id", item.id);
          await syncProfileCurrentWeight();
          closeModal();
          toast("Registro atualizado.");
          renderWeight();
        });
      });
    });
  });

  container.querySelectorAll("[data-del-w]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("weight_logs").delete().eq("id", btn.dataset.delW);
      await syncProfileCurrentWeight();
      toast("Registro removido.");
      renderWeight();
    });
  });

  refreshIcons();
}
