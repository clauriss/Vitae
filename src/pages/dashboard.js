import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import { getTodayISO, formatDateBR, refreshIcons } from "../utils/ui.js";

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

  // 1. Peso, Meta e Faltante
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
    remainingLabel = `Diferença de ${absRemaining.toFixed(1)} kg para a meta`;
  }

  // 2. Ritmo Semanal e Estimativa de Dias (sincronizado com a aba de Peso)
  let paceHeadline = "Aguardando histórico";
  let paceText = "Registre pelo menos 2 pesagens em datas diferentes para calcular sua média semanal e estimativa de chegada.";
  if (entries.length >= 2) {
    const newest = new Date(`${entries[0].log_date}T00:00:00`);
    const oldest = new Date(`${entries[entries.length - 1].log_date}T00:00:00`);
    const daysSpan = Math.max(1, (newest - oldest) / 86400000);
    const weeklyRate = ((curW - initW) / daysSpan) * 7;
    const remaining = tarW - curW;

    if (remaining < 0 && weeklyRate < 0) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      paceHeadline = `${Math.abs(weeklyRate).toFixed(2)} kg / semana`;
      paceText = `Você está perdendo em média <strong>${Math.abs(weeklyRate).toFixed(2)} kg por semana</strong>. Se continuar assim, atingirá seu peso desejado em até <strong>${estDays} dias</strong>.`;
    } else if (remaining > 0 && weeklyRate > 0) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      paceHeadline = `+${Math.abs(weeklyRate).toFixed(2)} kg / semana`;
      paceText = `Você está ganhando em média <strong>${Math.abs(weeklyRate).toFixed(2)} kg por semana</strong>. Se continuar assim, atingirá seu peso desejado em até <strong>${estDays} dias</strong>.`;
    } else if (remaining === 0) {
      paceHeadline = "Meta atingida";
      paceText = "Você já alcançou o peso definido como meta. Mantenha seus registros para acompanhar a estabilidade.";
    } else {
      paceHeadline = `${weeklyRate > 0 ? "+" : ""}${weeklyRate.toFixed(2)} kg / semana`;
      paceText = "Seu ritmo atual está oscilando em direção oposta à meta. Ajuste o saldo calórico para retomar a tendência.";
    }
  }

  // 3. Calorias Hoje
  const calIn = Math.round((foods || []).reduce((s, f) => s + Number(f.calories), 0));
  const calRemaining = Math.round(met.dailyCalorieGoal - calIn);
  const calPct = Math.min(100, Math.round((calIn / Math.max(1, met.dailyCalorieGoal)) * 100));
  const calOver = calIn > met.dailyCalorieGoal;

  // 4. Hidratação Hoje
  const waterIn = Math.round((waters || []).reduce((s, w) => s + Number(w.amount_ml), 0));
  const waterRemaining = Math.max(0, met.waterMl - waterIn);
  const waterPct = Math.min(100, Math.round((waterIn / Math.max(1, met.waterMl)) * 100));

  // 5. Treino Sugerido para Hoje (diferente do último realizado)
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

  // 6. Resumo da Semana (Últimos 7 dias)
  const weeklyLogs = allWorkouts.filter(w => w.log_date >= sevenDaysAgoISO);
  const weeklyWorkoutCount = weeklyLogs.length;
  const weeklyCaloriesBurned = Math.round(weeklyLogs.reduce((s, w) => s + Number(w.calories_burned), 0));
  const lastWorkoutDateText = lastWorkout ? formatDateBR(lastWorkout.log_date) : "Nenhum treino";

  const goalLabel = p.goal === "lose" ? "Perder peso" : p.goal === "gain" ? "Ganhar peso" : "Manter peso";

  container.innerHTML = `
    <div class="row-between">
      <div>
        <div class="subtitle">Bem-vindo de volta, ${p.full_name.split(" ")[0]}</div>
        <h1>Painel Geral</h1>
      </div>
      <span class="badge badge-ok">${goalLabel}</span>
    </div>

    <div class="dashboard-bento">
      <!-- Card 1: Peso Atual, Meta e Quanto Falta -->
      <div class="card card-clickable bento-span-7" data-goto="weight">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-mint"><i data-lucide="scale" width="18"></i></div>
              <div>
                <h3>Controle de Peso</h3>
                <div class="stat-hint">Objetivo: ${goalLabel}</div>
              </div>
            </div>
            <i data-lucide="chevron-right" class="text-muted"></i>
          </div>

          <div class="grid-3">
            <div class="stat-box">
              <div class="stat-label">Peso Atual</div>
              <div class="stat-value">${curW.toFixed(1)} kg</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Peso Meta</div>
              <div class="stat-value">${tarW.toFixed(1)} kg</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Restante</div>
              <div class="stat-value" style="color:var(--mint)">${absRemaining.toFixed(1)} kg</div>
            </div>
          </div>
        </div>

        <div class="mt-2">
          <div class="row-between">
            <span class="text-muted">${remainingLabel}</span>
            <strong>${progressPct}%</strong>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
        </div>
      </div>

      <!-- Card 2: Ritmo Semanal e Previsão de Chegada -->
      <div class="card card-clickable bento-span-5" data-goto="weight">
        <div class="card-head">
          <div class="card-title-group">
            <div class="icon-pill icon-mint"><i data-lucide="trending-down" width="18"></i></div>
            <div>
              <h3>Ritmo e Previsão</h3>
              <div class="stat-hint">${paceHeadline}</div>
            </div>
          </div>
          <span class="badge badge-ok">Dinâmico</span>
        </div>
        <div class="forecast-banner">
          ${paceText}
        </div>
      </div>

      <!-- Card 3: Calorias Consumidas Hoje e Restantes -->
      <div class="card card-clickable bento-span-6" data-goto="nutrition">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-coral"><i data-lucide="flame" width="18"></i></div>
              <div>
                <h3>Calorias Hoje</h3>
                <div class="stat-hint">Meta diária: ${met.dailyCalorieGoal} kcal</div>
              </div>
            </div>
            ${calOver ? '<span class="badge badge-danger">Excedido</span>' : '<span class="badge badge-ok">No plano</span>'}
          </div>

          <div class="grid-2">
            <div class="stat-box">
              <div class="stat-label">Consumidas Hoje</div>
              <div class="stat-value">${calIn} kcal</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Calorias Restantes</div>
              <div class="stat-value" style="color:${calOver ? "var(--danger)" : "var(--coral)"}">${calRemaining} kcal</div>
            </div>
          </div>
        </div>

        <div class="mt-2">
          <div class="row-between text-muted">
            <span>Consumo energético do dia</span>
            <strong>${calPct}%</strong>
          </div>
          <div class="progress-track"><div class="progress-fill ${calOver ? "over" : "coral"}" style="width:${calPct}%"></div></div>
        </div>
      </div>

      <!-- Card 4: Progresso de Ingestão de Água -->
      <div class="card card-clickable bento-span-6" data-goto="nutrition">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-sky"><i data-lucide="droplets" width="18"></i></div>
              <div>
                <h3>Ingestão de Água</h3>
                <div class="stat-hint">Meta recomendada: ${met.waterMl} ml</div>
              </div>
            </div>
            <span class="badge badge-info">${waterPct}%</span>
          </div>

          <div class="grid-2">
            <div class="stat-box">
              <div class="stat-label">Bebida Hoje</div>
              <div class="stat-value">${waterIn} ml</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Faltam Beber</div>
              <div class="stat-value" style="color:var(--sky)">${waterRemaining} ml</div>
            </div>
          </div>
        </div>

        <div class="mt-2">
          <div class="row-between text-muted">
            <span>Hidratação diária</span>
            <strong>${waterIn} / ${met.waterMl} ml</strong>
          </div>
          <div class="progress-track"><div class="progress-fill sky" style="width:${waterPct}%"></div></div>
        </div>
      </div>

      <!-- Card 5: Treino Sugerido para Hoje -->
      <div class="card bento-span-6">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-violet"><i data-lucide="dumbbell" width="18"></i></div>
              <div>
                <h3>Treino Sugerido Hoje</h3>
                <div class="stat-hint">${lastWorkout ? `Último feito: ${lastWorkout.routine_name}` : "Baseado nas suas fichas"}</div>
              </div>
            </div>
            <span class="badge badge-violet">Sugestão</span>
          </div>

          <div class="stat-box">
            <div class="stat-label">Ficha Recomendada</div>
            <div class="stat-value" style="font-size:1.1rem">
              ${suggestedRoutine ? suggestedRoutine.name : "Nenhuma ficha cadastrada ainda"}
            </div>
            <div class="stat-hint mt-1">
              ${suggestedRoutine
                ? "Alternado automaticamente em relação à sua última sessão."
                : "Cadastre suas fichas de treino para receber sugestões diárias."}
            </div>
          </div>
        </div>

        <button class="btn btn-violet btn-block mt-2" data-goto="workouts">
          <i data-lucide="arrow-right" width="16"></i> Ver meus treinos
        </button>
      </div>

      <!-- Card 6: Resumo da Semana (Últimos 7 dias) -->
      <div class="card card-clickable bento-span-6" data-goto="workouts">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-amber"><i data-lucide="calendar-range" width="18"></i></div>
              <div>
                <h3>Resumo da Semana</h3>
                <div class="stat-hint">Atividade nos últimos 7 dias</div>
              </div>
            </div>
            <i data-lucide="chevron-right" class="text-muted"></i>
          </div>

          <div class="grid-2">
            <div class="stat-box">
              <div class="stat-label">Treinos (7 dias)</div>
              <div class="stat-value">${weeklyWorkoutCount}</div>
            </div>
            <div class="stat-box">
              <div class="stat-label">Gasto (7 dias)</div>
              <div class="stat-value" style="color:var(--amber)">${weeklyCaloriesBurned} kcal</div>
            </div>
          </div>
        </div>

        <div class="stat-box mt-2">
          <div class="row-between">
            <span class="stat-label">Data do último treino</span>
            <strong>${lastWorkoutDateText}</strong>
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