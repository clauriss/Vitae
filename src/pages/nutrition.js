import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import { toast, openModal, closeModal, getTodayISO, refreshIcons } from "../utils/ui.js";

function shiftDate(offset) {
  const d = new Date(`${store.selectedDate}T00:00:00`);
  d.setDate(d.getDate() + offset);
  store.selectedDate = d.toISOString().split("T")[0];
  renderNutrition();
}

export async function renderNutrition() {
  const container = document.getElementById("page-content");
  const met = HealthCalc.calculateMetabolics(store.profile);
  const date = store.selectedDate;
  const today = getTodayISO();

  const [{ data: foods }, { data: waters }, { data: favs }] = await Promise.all([
    supabase.from("food_logs").select("*").eq("user_id", store.user.id).eq("log_date", date).order("created_at"),
    supabase.from("water_logs").select("*").eq("user_id", store.user.id).eq("log_date", date).order("created_at"),
    supabase.from("food_favorites").select("*").eq("user_id", store.user.id).order("name")
  ]);

  const list = foods || [];
  const favorites = favs || [];
  const totals = list.reduce((acc, f) => ({
    cal: acc.cal + Number(f.calories),
    p: acc.p + Number(f.protein),
    c: acc.c + Number(f.carbs),
    g: acc.g + Number(f.fat),
    fib: acc.fib + Number(f.fiber)
  }), { cal: 0, p: 0, c: 0, g: 0, fib: 0 });

  const remainingCal = Math.round(met.dailyCalorieGoal - totals.cal);
  const calOver = totals.cal > met.dailyCalorieGoal;

  const waterList = waters || [];
  const totalWater = waterList.reduce((s, w) => s + Number(w.amount_ml), 0);
  const waterPct = Math.min(100, Math.round((totalWater / met.waterMl) * 100));

  const renderMacro = (label, cur, target) => {
    const over = cur > target;
    const pct = Math.min(100, Math.round((cur / Math.max(1, target)) * 100));
    return `
      <div class="mt-1">
        <div class="row-between">
          <span style="font-size:0.84rem">${label} ${over ? '<span class="badge badge-danger">Excedeu o recomendado</span>' : ""}</span>
          <strong style="font-size:0.84rem">${Math.round(cur)} / ${target} g</strong>
        </div>
        <div class="progress-track"><div class="progress-fill ${over ? "over" : ""}" style="width:${pct}%"></div></div>
      </div>
    `;
  };

  const meals = [
    { key: "cafe", title: "Café da Manhã" },
    { key: "almoco", title: "Almoço" },
    { key: "jantar", title: "Jantar" },
    { key: "lanches", title: "Lanches" }
  ];

  container.innerHTML = `
    <div class="row-between">
      <h1>Alimentação</h1>
      <div style="display:flex;align-items:center;gap:6px">
        <button class="btn-icon" id="btn-prev-day" title="Dia anterior"><i data-lucide="chevron-left" width="16"></i></button>
        <input type="date" id="nutri-date-picker" value="${date}" style="width:auto;padding:6px 10px;font-size:0.82rem" />
        <button class="btn-icon" id="btn-next-day" title="Próximo dia"><i data-lucide="chevron-right" width="16"></i></button>
      </div>
    </div>

    <div class="card mt-2">
      <div class="row-between">
        <h3>Calorias e Macros ${date === today ? "(Hoje)" : ""}</h3>
        ${calOver ? '<span class="badge badge-danger">Calorias ultrapassadas</span>' : '<span class="badge badge-ok">Dentro da meta</span>'}
      </div>
      <div class="grid-3 mt-1">
        <div class="stat-box"><div class="stat-label">Meta</div><div class="stat-value">${met.dailyCalorieGoal}</div></div>
        <div class="stat-box"><div class="stat-label">Consumidas</div><div class="stat-value">${Math.round(totals.cal)}</div></div>
        <div class="stat-box"><div class="stat-label">Restantes</div><div class="stat-value" style="color:${calOver ? "var(--danger)" : "var(--primary)"}">${remainingCal}</div></div>
      </div>
      <div class="mt-2">
        ${renderMacro("Proteínas", totals.p, met.protein)}
        ${renderMacro("Carboidratos", totals.c, met.carbs)}
        ${renderMacro("Gorduras", totals.g, met.fat)}
        ${renderMacro("Fibras", totals.fib, met.fiber)}
      </div>
    </div>

    ${meals.map(m => {
      const mealItems = list.filter(i => i.meal_type === m.key);
      const mealCal = mealItems.reduce((s, i) => s + Number(i.calories), 0);
      return `
        <div class="card">
          <div class="row-between">
            <div><strong>${m.title}</strong> <span class="text-muted">• ${Math.round(mealCal)} kcal</span></div>
            <button class="btn btn-sm btn-primary" data-add-meal="${m.key}"><i data-lucide="plus" width="14"></i> Adicionar</button>
          </div>
          <div class="mt-1">
            ${mealItems.length === 0 ? '<p class="text-muted">Nenhum alimento registrado.</p>' : mealItems.map(item => `
              <details class="food-item">
                <summary>
                  <span>${item.name}</span>
                  <strong>${Math.round(item.calories)} kcal</strong>
                </summary>
                <div class="food-details-body">
                  <span>P: ${item.protein}g | C: ${item.carbs}g | G: ${item.fat}g | Fib: ${item.fiber}g</span>
                  <div style="display:flex;gap:6px">
                    <button class="btn-icon" data-edit-food='${JSON.stringify(item)}'><i data-lucide="pencil" width="14"></i></button>
                    <button class="btn-icon" data-del-food="${item.id}"><i data-lucide="trash-2" width="14"></i></button>
                  </div>
                </div>
              </details>
            `).join("")}
          </div>
        </div>
      `;
    }).join("")}

    <!-- Ingestão de Água -->
    <div class="card">
      <div class="row-between">
        <h3>Ingestão de Água</h3>
        <strong>${totalWater} / ${met.waterMl} ml (${waterPct}%)</strong>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${waterPct}%"></div></div>
      <div class="grid-3 mt-2">
        <button class="btn btn-secondary btn-sm" data-water="250">+ 250 ml</button>
        <button class="btn btn-secondary btn-sm" data-water="500">+ 500 ml</button>
        <button class="btn btn-primary btn-sm" id="btn-custom-water">Outro valor</button>
      </div>
      ${waterList.length ? `
        <div class="mt-2">
          ${waterList.map(w => `
            <div class="list-item">
              <span>${w.amount_ml} ml</span>
              <div style="display:flex;gap:6px">
                <button class="btn-icon" data-edit-water="${w.id}" data-val="${w.amount_ml}"><i data-lucide="pencil" width="14"></i></button>
                <button class="btn-icon" data-del-water="${w.id}"><i data-lucide="trash-2" width="14"></i></button>
              </div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    </div>
  `;

  // Eventos de Data
  document.getElementById("btn-prev-day").addEventListener("click", () => shiftDate(-1));
  document.getElementById("btn-next-day").addEventListener("click", () => shiftDate(1));
  document.getElementById("nutri-date-picker").addEventListener("change", e => {
    store.selectedDate = e.target.value;
    renderNutrition();
  });

  // Modal Adicionar / Editar Alimento
  const openFoodForm = (mealType, editItem = null) => {
    openModal(`
      <h3>${editItem ? "Editar Alimento" : "Adicionar Alimento"}</h3>
      ${!editItem && favorites.length ? `
        <div class="form-group mt-1">
          <label>Lista de Favoritos</label>
          <select id="fav-select">
            <option value="">-- Selecione um favorito --</option>
            ${favorites.map((f, i) => `<option value="${i}">${f.name} (${Math.round(f.calories)} kcal)</option>`).join("")}
          </select>
        </div>
      ` : ""}
      <div class="form-group mt-1"><label>Alimento</label><input id="f-name" value="${editItem ? editItem.name : ""}" placeholder="Ex: Peito de frango 120g" /></div>
      <div class="grid-2">
        <div class="form-group"><label>Calorias (kcal)</label><input type="number" step="0.1" id="f-cal" value="${editItem ? editItem.calories : ""}" /></div>
        <div class="form-group"><label>Proteínas (g)</label><input type="number" step="0.1" id="f-prot" value="${editItem ? editItem.protein : 0}" /></div>
        <div class="form-group"><label>Carboidratos (g)</label><input type="number" step="0.1" id="f-carb" value="${editItem ? editItem.carbs : 0}" /></div>
        <div class="form-group"><label>Gorduras (g)</label><input type="number" step="0.1" id="f-fat" value="${editItem ? editItem.fat : 0}" /></div>
      </div>
      <div class="form-group"><label>Fibras (g)</label><input type="number" step="0.1" id="f-fib" value="${editItem ? editItem.fiber : 0}" /></div>
      ${!editItem ? `
        <label style="display:flex;align-items:center;gap:8px;margin-bottom:14px;cursor:pointer">
          <input type="checkbox" id="f-fav" style="width:auto" /> Salvar nos favoritos
        </label>
      ` : ""}
      <button class="btn btn-primary btn-block" id="btn-save-food">Salvar</button>
    `, body => {
      body.querySelector("#fav-select")?.addEventListener("change", e => {
        if (e.target.value === "") return;
        const f = favorites[Number(e.target.value)];
        body.querySelector("#f-name").value = f.name;
        body.querySelector("#f-cal").value = f.calories;
        body.querySelector("#f-prot").value = f.protein;
        body.querySelector("#f-carb").value = f.carbs;
        body.querySelector("#f-fat").value = f.fat;
        body.querySelector("#f-fib").value = f.fiber;
      });

      body.querySelector("#btn-save-food").addEventListener("click", async () => {
        const payload = {
          user_id: store.user.id,
          log_date: store.selectedDate,
          meal_type: mealType,
          name: body.querySelector("#f-name").value.trim(),
          calories: Number(body.querySelector("#f-cal").value) || 0,
          protein: Number(body.querySelector("#f-prot").value) || 0,
          carbs: Number(body.querySelector("#f-carb").value) || 0,
          fat: Number(body.querySelector("#f-fat").value) || 0,
          fiber: Number(body.querySelector("#f-fib").value) || 0
        };
        if (!payload.name) return toast("Informe o nome do alimento.");

        if (editItem) {
          await supabase.from("food_logs").update(payload).eq("id", editItem.id);
        } else {
          await supabase.from("food_logs").insert(payload);
          if (body.querySelector("#f-fav")?.checked) {
            const { log_date, meal_type, ...favPayload } = payload;
            await supabase.from("food_favorites").insert(favPayload);
          }
        }
        closeModal();
        renderNutrition();
      });
    });
  };

  container.querySelectorAll("[data-add-meal]").forEach(btn => {
    btn.addEventListener("click", () => openFoodForm(btn.dataset.addMeal));
  });

  container.querySelectorAll("[data-edit-food]").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = JSON.parse(btn.dataset.editFood);
      openFoodForm(item.meal_type, item);
    });
  });

  container.querySelectorAll("[data-del-food]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("food_logs").delete().eq("id", btn.dataset.delFood);
      renderNutrition();
    });
  });

  // Eventos de Água
  const logWater = async ml => {
    await supabase.from("water_logs").insert({
      user_id: store.user.id,
      log_date: store.selectedDate,
      amount_ml: ml
    });
    renderNutrition();
  };

  container.querySelectorAll("[data-water]").forEach(btn => {
    btn.addEventListener("click", () => logWater(Number(btn.dataset.water)));
  });

  document.getElementById("btn-custom-water").addEventListener("click", () => {
    openModal(`
      <h3>Registrar Água</h3>
      <div class="form-group mt-2"><label>Quantidade (ml)</label><input type="number" id="custom-ml" placeholder="350" /></div>
      <button class="btn btn-primary btn-block" id="btn-save-ml">Adicionar</button>
    `, body => {
      body.querySelector("#btn-save-ml").addEventListener("click", () => {
        const val = Number(body.querySelector("#custom-ml").value);
        if (val > 0) {
          closeModal();
          logWater(val);
        }
      });
    });
  });

  container.querySelectorAll("[data-edit-water]").forEach(btn => {
    btn.addEventListener("click", () => {
      openModal(`
        <h3>Editar Água</h3>
        <div class="form-group mt-2"><label>Quantidade (ml)</label><input type="number" id="ed-ml" value="${btn.dataset.val}" /></div>
        <button class="btn btn-primary btn-block" id="btn-upd-ml">Atualizar</button>
      `, body => {
        body.querySelector("#btn-upd-ml").addEventListener("click", async () => {
          const val = Number(body.querySelector("#ed-ml").value);
          if (val > 0) {
            await supabase.from("water_logs").update({ amount_ml: val }).eq("id", btn.dataset.editWater);
            closeModal();
            renderNutrition();
          }
        });
      });
    });
  });

  container.querySelectorAll("[data-del-water]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("water_logs").delete().eq("id", btn.dataset.delWater);
      renderNutrition();
    });
  });

  refreshIcons();
}