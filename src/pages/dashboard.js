import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import { getTodayISO, refreshIcons } from "../utils/ui.js";

export async function renderDashboard() {
  const container = document.getElementById("page-content");
  const p = store.profile;
  const met = HealthCalc.calculateMetabolics(p);
  const today = getTodayISO();

  const [{ data: foods }, { data: waters }, { data: workouts }] = await Promise.all([
    supabase.from("food_logs").select("calories").eq("user_id", store.user.id).eq("log_date", today),
    supabase.from("water_logs").select("amount_ml").eq("user_id", store.user.id).eq("log_date", today),
    supabase.from("workout_logs").select("duration_minutes").eq("user_id", store.user.id)
  ]);

  const calIn = (foods || []).reduce((s, f) => s + Number(f.calories), 0);
  const waterIn = (waters || []).reduce((s, w) => s + Number(w.amount_ml), 0);
  const waterPct = Math.min(100, Math.round((waterIn / met.waterMl) * 100));
  const deficit = Math.round(met.tdee - calIn);

  const workoutCount = (workouts || []).length;
  const avgDuration = workoutCount
    ? Math.round(workouts.reduce((s, w) => s + w.duration_minutes, 0) / workoutCount)
    : 0;

  const initW = Number(p.initial_weight_kg || p.current_weight_kg);
  const curW = Number(p.current_weight_kg);
  const tarW = Number(p.target_weight_kg || curW);
  let progressPct = 100;
  if (initW !== tarW) {
    progressPct = Math.min(100, Math.max(0, Math.round(((initW - curW) / (initW - tarW)) * 100)));
  }

  container.innerHTML = `
    <div class="row-between">
      <div>
        <div class="subtitle">Olá, ${p.full_name.split(" ")[0]}</div>
        <h1>Painel Geral</h1>
      </div>
      <span class="badge badge-ok">${p.goal === "lose" ? "Emagrecimento" : p.goal === "gain" ? "Ganho de Peso" : "Manutenção"}</span>
    </div>

    <!-- Card de Peso -->
    <div class="card card-clickable mt-2" data-goto="weight">
      <div class="row-between">
        <h3>Gerenciamento de Peso</h3>
        <i data-lucide="chevron-right" class="text-muted"></i>
      </div>
      <div class="grid-2 mt-1">
        <div class="stat-box">
          <div class="stat-label">Peso Atual</div>
          <div class="stat-value">${curW.toFixed(1)} kg</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Meta de Peso</div>
          <div class="stat-value">${tarW.toFixed(1)} kg</div>
        </div>
      </div>
      <div class="row-between mt-1 text-muted">
        <span>Progresso até a meta</span>
        <strong>${progressPct}%</strong>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
    </div>

    <!-- Card de Alimentação e Água -->
    <div class="card card-clickable" data-goto="nutrition">
      <div class="row-between">
        <h3>Energia e Hidratação Hoje</h3>
        <i data-lucide="chevron-right" class="text-muted"></i>
      </div>
      <div class="grid-2 mt-1">
        <div class="stat-box">
          <div class="stat-label">Gasto Diário (GET)</div>
          <div class="stat-value">${met.tdee} kcal</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Ingestão Sugerida</div>
          <div class="stat-value">${met.dailyCalorieGoal} kcal</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Ingerido Hoje</div>
          <div class="stat-value">${Math.round(calIn)} kcal</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">${deficit >= 0 ? "Déficit do Dia" : "Superávit"}</div>
          <div class="stat-value" style="color:${deficit >= 0 ? "var(--primary)" : "var(--warning)"}">${Math.abs(deficit)} kcal</div>
        </div>
      </div>
      <div class="stat-box mt-1">
        <div class="row-between">
          <span class="stat-label"><i data-lucide="droplets"></i> Água bebida hoje</span>
          <strong>${waterIn} / ${met.waterMl} ml (${waterPct}%)</strong>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${waterPct}%"></div></div>
      </div>
    </div>

    <!-- Card de Treinos -->
    <div class="card card-clickable" data-goto="workouts">
      <div class="row-between">
        <h3>Treinos</h3>
        <i data-lucide="chevron-right" class="text-muted"></i>
      </div>
      <div class="grid-2 mt-1">
        <div class="stat-box">
          <div class="stat-label">Vezes que Treinou</div>
          <div class="stat-value">${workoutCount}</div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Média de Tempo</div>
          <div class="stat-value">${avgDuration} min</div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-goto]").forEach(card => {
    card.addEventListener("click", () => store.navigate(card.dataset.goto));
  });
  refreshIcons();
}