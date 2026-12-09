import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import { getTodayISO, formatDateBR, renderThemeToggleBtn, refreshIcons } from "../utils/ui.js";
import { renderProgressRing, renderWeightChart, renderWeeklyActivityBars } from "../utils/charts.js";

export async function renderDashboard() {
  const container = document.getElementById("page-content");
  const p = store.profile;
  const met = HealthCalc.calculateMetabolics(p);
  const today = getTodayISO();

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  const sevenDaysAgoISO = sevenDaysAgo.toISOString().split("T")[0];

  const [
    { data: weightLogs },
    { data: foods },
    { data: waters },
    { data: routines },
    { data: workouts }
  ] = await Promise.all([
    supabase
      .from("weight_logs")
      .select("weight_kg, log_date")
      .eq("user_id", store.user.id)
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("food_logs")
      .select("calories")
      .eq("user_id", store.user.id)
      .eq("log_date", today),
    supabase
      .from("water_logs")
      .select("amount_ml")
      .eq("user_id", store.user.id)
      .eq("log_date", today),
    supabase
      .from("workout_routines")
      .select("id, name")
      .eq("user_id", store.user.id)
      .order("created_at"),
    supabase
      .from("workout_logs")
      .select("routine_name, log_date, calories_burned")
      .eq("user_id", store.user.id)
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false })
  ]);

  const entries = weightLogs || [];
  const curW = entries.length ? Number(entries[0].weight_kg) : Number(p.current_weight_kg);
  const initW = entries.length ? Number(entries[entries.length - 1].weight_kg) : Number(p.initial_weight_kg || curW);
  const tarW = Number(p.target_weight_kg || curW);
  const diffToGoal = Number((curW - tarW).toFixed(1));
  const absRemaining = Math.abs(diffToGoal);

  let progressPct = 100;
  if (initW !== tarW) {
    progressPct = Math.min(100, Math.max(0, Math.round(((initW - curW) / (initW - tarW)) * 100)));
  }

  let remainingLabel = "Meta alcançada";
  if (p.goal === "lose" && diffToGoal > 0) {
    remainingLabel = `Faltam ${absRemaining.toFixed(1)} kg para perder`;
  } else if (p.goal === "gain" && diffToGoal < 0) {
    remainingLabel = `Faltam ${absRemaining.toFixed(1)} kg para ganhar`;
  } else if (absRemaining > 0) {
    remainingLabel = `Diferença de ${absRemaining.toFixed(1)} kg`;
  }

  // Ritmo semanal dinâmico
  let paceHeadline = "Aguardando histórico";
  let paceText = "Registre pelo menos 2 pesagens em datas diferentes para calcular sua média semanal e previsão de chegada.";
  if (entries.length >= 2) {
    const newest = new Date(`${entries[0].log_date}T00:00:00`);
    const oldest = new Date(`${entries[entries.length - 1].log_date}T00:00:00`);
    const daysSpan = Math.max(1, (newest - oldest) / 86400000);
    const weeklyRate = ((curW - initW) / daysSpan) * 7;
    const remaining = tarW - curW;

    if (remaining < 0 && weeklyRate < 0) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      paceHeadline = `${Math.abs(weeklyRate).toFixed(2)} kg / semana`;
      paceText = `Você está perdendo em média <strong>${Math.abs(weeklyRate).toFixed(2)} kg por semana</strong>. Se continuar assim, atingirá seu peso em até <strong>${estDays} dias</strong>.`;
    } else if (remaining > 0 && weeklyRate > 0) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      paceHeadline = `+${Math.abs(weeklyRate).toFixed(2)} kg / semana`;
      paceText = `Você está ganhando em média <strong>${Math.abs(weeklyRate).toFixed(2)} kg por semana</strong>. Se continuar assim, atingirá seu peso em até <strong>${estDays} dias</strong>.`;
    } else if (remaining === 0) {
      paceHeadline = "Meta atingida";
      paceText = "Você já alcançou o peso definido como meta.";
    } else {
      paceHeadline = `${weeklyRate > 0 ? "+" : ""}${weeklyRate.toFixed(2)} kg / semana`;
      paceText = "Seu ritmo atual está oscilando em direção oposta à meta.";
    }
  }

  // Calorias e Água
  const calIn = Math.round((foods || []).reduce((s, f) => s + Number(f.calories), 0));
  const calRemaining = Math.round(met.dailyCalorieGoal - calIn);
  const calPct = Math.min(100, Math.round((calIn / Math.max(1, met.dailyCalorieGoal)) * 100));
  const calOver = calIn > met.dailyCalorieGoal;

  const waterIn = Math.round((waters || []).reduce((s, w) => s + Number(w.amount_ml), 0));
  const waterRemaining = Math.max(0, met.waterMl - waterIn);
  const waterPct = Math.min(100, Math.round((waterIn / Math.max(1, met.waterMl)) * 100));

  // Treino sugerido (diferente do último feito)
  const allRoutines = routines || [];
  const allWorkouts = workouts || [];
  const lastWorkout = allWorkouts[0] || null;
  let suggestedRoutine = null;

  if (allRoutines.length > 0) {
    if (!lastWorkout) {
      suggestedRoutine = allRoutines[0];
    } else {
      const lastIdx = allRoutines.findIndex(r => r.name === lastWorkout.routine_name);
      if (lastIdx !== -1 && allRoutines.length > 1) {
        suggestedRoutine = allRoutines[(lastIdx + 1) % allRoutines.length];
      } else {
        suggestedRoutine = allRoutines.find(r => r.name !== lastWorkout.routine_name) || allRoutines[0];
      }
    }
  }

  // Resumo da semana (últimos 7 dias)
  const weeklyLogs = allWorkouts.filter(w => w.log_date >= sevenDaysAgoISO);
  const weeklyWorkoutCount = weeklyLogs.length;
  const weeklyCaloriesBurned = Math.round(weeklyLogs.reduce((s, w) => s + Number(w.calories_burned), 0));
  const lastWorkoutDateText = lastWorkout ? formatDateBR(lastWorkout.log_date) : "Nenhum registro";

  const goalLabel = p.goal === "lose" ? "Perder peso" : p.goal === "gain" ? "Ganhar peso" : "Manter peso";

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="subtitle">Olá, ${p.full_name.split(" ")[0]}</div>
        <h1>Painel Geral</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- Card 1: Peso Atual, Meta, Gráfico Sparkline e Progresso -->
      <div class="card card-clickable col-7" data-goto="weight">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-emerald"><i data-lucide="scale" width="18"></i></div>
              <div>
                <h3>Peso Corporal</h3>
                <div class="subtitle">Objetivo: ${goalLabel}</div>
              </div>
            </div>
            <span class="badge badge-ok">${progressPct}% concluído</span>
          </div>

          <div class="hero-metric-row">
            <div>
              <div class="hero-number">${curW.toFixed(1)} <span class="hero-unit">kg</span></div>
              <div class="subtitle mt-1">Meta: <strong>${tarW.toFixed(1)} kg</strong> • ${remainingLabel}</div>
            </div>
          </div>

          ${renderWeightChart(entries.slice(0, 8), tarW, true)}
        </div>

        <div class="mt-1">
          <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
        </div>
      </div>

      <!-- Card 2: Ritmo Semanal e Estimativa -->
      <div class="card card-clickable col-5" data-goto="weight">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-emerald"><i data-lucide="trending-down" width="18"></i></div>
              <div>
                <h3>Ritmo e Projeção</h3>
                <div class="subtitle">${paceHeadline}</div>
              </div>
            </div>
          </div>
          <div class="pace-highlight">
            ${paceText}
          </div>
        </div>
        <div class="inline-stats">
          <div class="inline-stat-item">
            <span class="stat-label">Peso Inicial</span>
            <span class="stat-value">${initW.toFixed(1)} kg</span>
          </div>
          <div class="inline-stat-item">
            <span class="stat-label">Variação</span>
            <span class="stat-value" style="color:var(--emerald)">${(curW - initW) > 0 ? "+" : ""}${(curW - initW).toFixed(1)} kg</span>
          </div>
        </div>
      </div>

      <!-- Card 3: Calorias Hoje com Anel Circular -->
      <div class="card card-clickable col-6" data-goto="nutrition">
        <div class="card-head">
          <div class="card-title-group">
            <div class="icon-pill icon-coral"><i data-lucide="flame" width="18"></i></div>
            <div>
              <h3>Calorias Hoje</h3>
              <div class="subtitle">Meta diária: ${met.dailyCalorieGoal} kcal</div>
            </div>
          </div>
          ${calOver ? '<span class="badge badge-danger">Excedido</span>' : '<span class="badge badge-ok">No plano</span>'}
        </div>

        <div class="hero-metric-row">
          <div>
            <div class="hero-number">${calIn} <span class="hero-unit">kcal</span></div>
            <div class="subtitle mt-1">
              ${calRemaining >= 0
                ? `Restantes hoje: <strong style="color:var(--coral)">${calRemaining} kcal</strong>`
                : `Excedido em <strong style="color:var(--danger)">${Math.abs(calRemaining)} kcal</strong>`}
            </div>
          </div>
          ${renderProgressRing({
            percent: calPct,
            color: calOver ? "var(--danger)" : "var(--coral)",
            size: 66
          })}
        </div>
      </div>

      <!-- Card 4: Hidratação Hoje com Anel Circular -->
      <div class="card card-clickable col-6" data-goto="nutrition">
        <div class="card-head">
          <div class="card-title-group">
            <div class="icon-pill icon-sky"><i data-lucide="droplets" width="18"></i></div>
            <div>
              <h3>Ingestão de Água</h3>
              <div class="subtitle">Meta diária: ${met.waterMl} ml</div>
            </div>
          </div>
          <span class="badge badge-info">${waterPct}%</span>
        </div>

        <div class="hero-metric-row">
          <div>
            <div class="hero-number">${waterIn} <span class="hero-unit">ml</span></div>
            <div class="subtitle mt-1">Faltam beber: <strong style="color:var(--sky)">${waterRemaining} ml</strong></div>
          </div>
          ${renderProgressRing({
            percent: waterPct,
            color: "var(--sky)",
            size: 66
          })}
        </div>
      </div>

      <!-- Card 5: Treino Sugerido para Hoje -->
      <div class="card col-5">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-indigo"><i data-lucide="dumbbell" width="18"></i></div>
              <div>
                <h3>Treino Sugerido</h3>
                <div class="subtitle">${lastWorkout ? `Último: ${lastWorkout.routine_name}` : "Sugestão do dia"}</div>
              </div>
            </div>
          </div>

          <div class="suggestion-strip">
            <div class="stat-label" style="color:var(--indigo)">Ficha recomendada para hoje</div>
            <div class="stat-value mt-1">${suggestedRoutine ? suggestedRoutine.name : "Nenhuma ficha cadastrada"}</div>
            <div class="subtitle mt-1">
              ${suggestedRoutine
                ? "Alternada automaticamente com base no seu último treino."
                : "Cadastre suas fichas para receber recomendações."}
            </div>
          </div>
        </div>

        <button class="btn btn-indigo btn-block mt-2" data-goto="workouts">
          <span>Ver meus treinos</span>
          <i data-lucide="arrow-right" width="16"></i>
        </button>
      </div>

      <!-- Card 6: Resumo da Semana com Gráfico de 7 Dias -->
      <div class="card card-clickable col-7" data-goto="workouts">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-amber"><i data-lucide="activity" width="18"></i></div>
              <div>
                <h3>Resumo da Semana</h3>
                <div class="subtitle">Últimos 7 dias • Último treino: ${lastWorkoutDateText}</div>
              </div>
            </div>
            <i data-lucide="chevron-right" class="text-muted"></i>
          </div>

          ${renderWeeklyActivityBars(allWorkouts)}
        </div>

        <div class="inline-stats">
          <div class="inline-stat-item">
            <span class="stat-label">Treinos (7 dias)</span>
            <span class="stat-value">${weeklyWorkoutCount}</span>
          </div>
          <div class="inline-stat-item">
            <span class="stat-label">Kcal Perdidas (7 dias)</span>
            <span class="stat-value" style="color:var(--amber)">${weeklyCaloriesBurned} kcal</span>
          </div>
          <div class="inline-stat-item">
            <span class="stat-label">Último Treino</span>
            <span class="stat-value">${lastWorkoutDateText}</span>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-goto]").forEach(el => {
    el.addEventListener("click", () => store.navigate(el.dataset.goto));
  });

  refreshIcons();
}
