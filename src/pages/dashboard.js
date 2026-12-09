import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import {
  getTodayISO,
  getDaysAgoISO,
  formatDayMonthBR,
  formatPrettyDateBR,
  renderThemeToggleBtn,
  refreshIcons,
  renderPageSkeleton,
  animateRollingNumbers,
  renderTooltip,
  renderPeriodSwitch,
  openModal,
  closeModal
} from "../utils/ui.js";
import {
  renderProgressRing,
  renderInteractiveChartWidget,
  filterWeightByPeriod,
  formatCalorieBalance
} from "../utils/charts.js";

export async function renderDashboard() {
  const container = document.getElementById("page-content");
  container.innerHTML = renderPageSkeleton("Vitae");

  const p = store.profile;
  const met = HealthCalc.calculateMetabolics(p);
  const today = getTodayISO();
  const oneYearAgoISO = getDaysAgoISO(365);
  const sevenDaysAgoISO = getDaysAgoISO(6);

  const [
    { data: weightLogs },
    { data: foodsYear },
    { data: watersToday },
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
      .select("calories, protein, carbs, fat, fiber, log_date")
      .eq("user_id", store.user.id)
      .gte("log_date", oneYearAgoISO),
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
  const allFoods = foodsYear || [];
  const allWorkouts = workouts || [];
  const allRoutines = routines || [];

  // 1. Peso e IMC
  const curW = entries.length ? Number(entries[0].weight_kg) : Number(p.current_weight_kg);
  const initW = entries.length ? Number(entries[entries.length - 1].weight_kg) : Number(p.initial_weight_kg || curW);
  const tarW = Number(p.target_weight_kg || curW);
  const bmi = HealthCalc.calculateBMI(curW, Number(p.height_cm));
  const diffToGoal = Number((curW - tarW).toFixed(1));
  const absRemaining = Math.abs(diffToGoal);

  let progressPct = 100;
  if (initW !== tarW) {
    progressPct = Math.min(100, Math.max(0, Math.round(((initW - curW) / (initW - tarW)) * 100)));
  }

  let remainingLabel = "Meta alcançada";
  if (p.goal === "lose" && diffToGoal > 0) remainingLabel = `Faltam ${absRemaining.toFixed(1)} kg`;
  else if (p.goal === "gain" && diffToGoal < 0) remainingLabel = `Faltam ${absRemaining.toFixed(1)} kg`;
  else if (absRemaining > 0) remainingLabel = `Diferença de ${absRemaining.toFixed(1)} kg`;

  // Ritmo semanal humanizado
  let weeklyRate = 0;
  let paceHeadline = "Sem histórico suficiente";
  let paceText = "Registre pelo menos 2 pesagens em dias diferentes para estimarmos quando você chega à sua meta.";
  if (entries.length >= 2) {
    const newest = new Date(`${entries[0].log_date}T00:00:00`);
    const oldest = new Date(`${entries[entries.length - 1].log_date}T00:00:00`);
    const daysSpan = Math.max(1, (newest - oldest) / 86400000);
    weeklyRate = ((curW - initW) / daysSpan) * 7;
    const remaining = tarW - curW;

    if ((remaining < 0 && weeklyRate < 0) || (remaining > 0 && weeklyRate > 0)) {
      const estDays = Math.ceil((Math.abs(remaining) / Math.abs(weeklyRate)) * 7);
      const verb = weeklyRate < 0 ? "eliminando" : "ganhando";
      paceHeadline = `${weeklyRate > 0 ? "+" : ""}${weeklyRate.toFixed(2)} kg / semana`;
      paceText = `Você está ${verb} cerca de <strong>${Math.abs(weeklyRate).toFixed(2)} kg por semana</strong>. Mantendo esse ritmo, deve alcançar sua meta em aproximadamente <strong>${estDays} ${estDays === 1 ? "dia" : "dias"}</strong>.`;
    } else if (remaining === 0) {
      paceHeadline = "Meta atingida";
      paceText = "Parabéns! Você já chegou ao peso desejado.";
    } else {
      paceHeadline = `${weeklyRate > 0 ? "+" : ""}${weeklyRate.toFixed(2)} kg / semana`;
      paceText = "Seu peso oscilou no sentido oposto à meta nos últimos registros. Tudo bem, cada semana é uma nova chance de ajustar a rotina.";
    }
  }

  // 2. Calorias e Macros de Hoje
  const todayFoods = allFoods.filter(f => f.log_date === today);
  const todayMacros = todayFoods.reduce((acc, f) => ({
    cal: acc.cal + Number(f.calories || 0),
    p: acc.p + Number(f.protein || 0),
    c: acc.c + Number(f.carbs || 0),
    g: acc.g + Number(f.fat || 0),
    fib: acc.fib + Number(f.fiber || 0)
  }), { cal: 0, p: 0, c: 0, g: 0, fib: 0 });

  const calIn = Math.round(todayMacros.cal);
  const calRemaining = Math.round(met.dailyCalorieGoal - calIn);
  const calPct = Math.min(100, Math.round((calIn / Math.max(1, met.dailyCalorieGoal)) * 100));
  const calOver = calIn > met.dailyCalorieGoal;

  // 3. Hidratação de Hoje
  const waterIn = Math.round((watersToday || []).reduce((s, w) => s + Number(w.amount_ml), 0));
  const waterRemaining = Math.max(0, met.waterMl - waterIn);
  const waterPct = Math.min(100, Math.round((waterIn / Math.max(1, met.waterMl)) * 100));

  // 4. Balanço Calórico (Alimentação + Treinos) adaptado ao objetivo
  const foodByDay = {};
  allFoods.forEach(f => {
    foodByDay[f.log_date] = (foodByDay[f.log_date] || 0) + Number(f.calories || 0);
  });

  const workoutByDay = {};
  allWorkouts.forEach(w => {
    workoutByDay[w.log_date] = (workoutByDay[w.log_date] || 0) + Number(w.calories_burned || 0);
  });

  const sumPeriodMetrics = cutoffISO => {
    let dietNet = 0;
    let loggedFoodDays = 0;
    Object.entries(foodByDay).forEach(([iso, intake]) => {
      if (iso >= cutoffISO && intake > 0) {
        dietNet += Math.round(met.tdee - intake);
        loggedFoodDays++;
      }
    });
    let workoutBurn = 0;
    Object.entries(workoutByDay).forEach(([iso, burn]) => {
      if (iso >= cutoffISO) workoutBurn += Math.round(burn);
    });
    return {
      dietNet,
      workoutBurn,
      totalNet: dietNet + workoutBurn,
      loggedFoodDays
    };
  };

  const last7Stats = sumPeriodMetrics(sevenDaysAgoISO);
  const last30Stats = sumPeriodMetrics(getDaysAgoISO(29));
  const overall7Info = formatCalorieBalance(last7Stats.totalNet, p.goal);
  const diet7Info = formatCalorieBalance(last7Stats.dietNet, p.goal);

  // Treino Sugerido
  const lastWorkout = allWorkouts[0] || null;
  let suggestedRoutine = null;
  if (allRoutines.length > 0) {
    if (!lastWorkout) {
      suggestedRoutine = allRoutines[0];
    } else {
      const lastIdx = allRoutines.findIndex(r => r.name === lastWorkout.routine_name);
      suggestedRoutine = lastIdx !== -1 && allRoutines.length > 1
        ? allRoutines[(lastIdx + 1) % allRoutines.length]
        : allRoutines.find(r => r.name !== lastWorkout.routine_name) || allRoutines[0];
    }
  }

  const lastWorkoutDateText = lastWorkout ? formatDayMonthBR(lastWorkout.log_date) : "Nenhum";
  const goalLabel = p.goal === "lose" ? "Perder peso" : p.goal === "gain" ? "Ganhar peso" : "Manter peso";

  const sharedPayload = {
    tdee: met.tdee,
    goal: p.goal,
    foodByDay,
    workoutByDay,
    workoutLogs: allWorkouts.map(w => ({ log_date: w.log_date, calories_burned: Number(w.calories_burned) || 0 }))
  };

  const weightPayload = {
    entries: entries.map(e => ({ weight_kg: Number(e.weight_kg), log_date: e.log_date })),
    targetWeight: tarW,
    compact: true
  };

  container.innerHTML = `
    <div class="page-header">
      <div class="brand-left">
        <img src="./images/logovitae.png" alt="Vitae" class="brand-logo" />
        <div>
          <div class="brand-title">Vitae</div>
          <div class="user-greeting">Olá, <strong>${p.full_name.split(" ")[0]}</strong></div>
        </div>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- 1. PESO CORPORAL -->
      <div class="card card-clickable col-7 stagger-item" style="--stagger:0" data-card-detail="weight">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-emerald"><i data-lucide="scale" width="18"></i></div>
              <div>
                <h3>Peso Corporal</h3>
                <div class="subtitle">Meta: ${tarW.toFixed(1)} kg (${progressPct}%)</div>
              </div>
            </div>
            ${renderPeriodSwitch("dash-weight", "month")}
          </div>

          <div class="hero-metric-row">
            <div>
              <div class="hero-number"><span data-roll="${curW}" data-roll-dec="1">${curW.toFixed(1)}</span> <span class="hero-unit">kg</span></div>
              <div class="subtitle mt-1">${remainingLabel} — IMC <strong>${bmi.value}</strong> (${bmi.label})</div>
            </div>
          </div>

          ${renderInteractiveChartWidget({
            widgetId: "dash-weight",
            type: "weight",
            period: "month",
            payload: weightPayload
          })}
        </div>

        <div class="mt-1">
          <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
        </div>
      </div>

      <!-- 2. RITMO E PREVISÃO -->
      <div class="card card-clickable col-5 stagger-item" style="--stagger:1" data-card-detail="pace">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-emerald"><i data-lucide="trending-down" width="18"></i></div>
              <div>
                <h3>Ritmo e Previsão</h3>
                <div class="subtitle">${paceHeadline}</div>
              </div>
            </div>
            <span class="badge badge-info">Estimativa</span>
          </div>
          <div class="pace-highlight">
            ${paceText}
          </div>
        </div>
        <div class="inline-stats">
          <div class="inline-stat-item">
            <span class="stat-label">Inicial</span>
            <span class="stat-value">${initW.toFixed(1)} kg</span>
          </div>
          <div class="inline-stat-item">
            <span class="stat-label">Variação</span>
            <span class="stat-value" style="color:var(--emerald)">${(curW - initW) > 0 ? "+" : ""}${(curW - initW).toFixed(1)} kg</span>
          </div>
        </div>
      </div>

      <!-- 3. CALORIAS HOJE (ACIMA DE BALANÇO GERAL) -->
      <div class="card card-clickable col-6 stagger-item" style="--stagger:2" data-card-detail="calories">
        <div class="card-head">
          <div class="card-title-group">
            <div class="icon-pill icon-violet"><i data-lucide="flame" width="18"></i></div>
            <div>
              <h3>Calorias Hoje</h3>
              <div class="subtitle">Meta: ${met.dailyCalorieGoal} kcal</div>
            </div>
          </div>
          ${calOver ? '<span class="badge badge-danger">Acima</span>' : '<span class="badge badge-ok">No plano</span>'}
        </div>

        <div class="hero-metric-row">
          <div>
            <div class="hero-number"><span data-roll="${calIn}">${calIn}</span> <span class="hero-unit">kcal</span></div>
            <div class="subtitle mt-1">
              ${calRemaining >= 0
                ? `Restam <strong style="color:var(--violet)">${calRemaining} kcal</strong>`
                : `Passou <strong style="color:var(--danger)">${Math.abs(calRemaining)} kcal</strong>`}
            </div>
          </div>
          ${renderProgressRing({
            percent: calPct,
            color: calOver ? "var(--danger)" : "var(--violet)",
            size: 66
          })}
        </div>
      </div>

      <!-- 4. HIDRATAÇÃO HOJE (ACIMA DE BALANÇO GERAL) -->
      <div class="card card-clickable col-6 stagger-item" style="--stagger:3" data-card-detail="water">
        <div class="card-head">
          <div class="card-title-group">
            <div class="icon-pill icon-sky"><i data-lucide="droplets" width="18"></i></div>
            <div>
              <h3>Hidratação</h3>
              <div class="subtitle">Meta: ${met.waterMl} ml</div>
            </div>
          </div>
          <span class="badge badge-info">${waterPct}%</span>
        </div>

        <div class="hero-metric-row">
          <div>
            <div class="hero-number"><span data-roll="${waterIn}">${waterIn}</span> <span class="hero-unit">ml</span></div>
            <div class="subtitle mt-1">Faltam <strong style="color:var(--sky)">${waterRemaining} ml</strong></div>
          </div>
          ${renderProgressRing({
            percent: waterPct,
            color: "var(--sky)",
            size: 66
          })}
        </div>
      </div>

      <!-- 5. BALANÇO GERAL (DIETA + TREINOS) -->
      <div class="card card-hero-deficit card-clickable col-12 stagger-item" style="--stagger:4" data-card-detail="totalDeficit">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-emerald"><i data-lucide="zap" width="18"></i></div>
              <div>
                <h3>Balanço Geral ${renderTooltip("Estimativa que soma o resultado da alimentação com as calorias gastas nos treinos.")}</h3>
                <div class="subtitle">Dieta + Treinos (${goalLabel})</div>
              </div>
            </div>
            ${renderPeriodSwitch("dash-total-deficit", "week")}
          </div>

          <div class="hero-metric-row">
            <div>
              <span class="badge ${overall7Info.badgeClass}">${overall7Info.status} (7 dias)</span>
              <div class="hero-number mt-1" style="color:${overall7Info.colorVar}">
                <span data-roll="${Math.abs(last7Stats.totalNet)}">${Math.abs(last7Stats.totalNet)}</span> <span class="hero-unit">kcal est.</span>
              </div>
            </div>
            <div class="inline-stats" style="border-top:none;padding-top:0;margin-top:0">
              <div class="inline-stat-item">
                <span class="stat-label">Dieta (${diet7Info.status})</span>
                <span class="stat-value" style="color:var(--violet)">${diet7Info.shortText}</span>
              </div>
              <div class="inline-stat-item">
                <span class="stat-label">Treinos</span>
                <span class="stat-value" style="color:var(--indigo)">${last7Stats.workoutBurn} kcal</span>
              </div>
            </div>
          </div>

          <div class="mt-2">
            ${renderInteractiveChartWidget({
              widgetId: "dash-total-deficit",
              type: "totalDeficit",
              period: "week",
              payload: sharedPayload
            })}
          </div>
        </div>
      </div>

      <!-- 6. BALANÇO DA ALIMENTAÇÃO -->
      <div class="card card-clickable col-6 stagger-item" style="--stagger:5" data-card-detail="dietDeficit">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-violet"><i data-lucide="utensils" width="18"></i></div>
              <div>
                <h3>Dieta ${renderTooltip("Comparamos o seu gasto diário estimado (" + met.tdee + " kcal) com as calorias registradas nas refeições.")}</h3>
                <div class="subtitle">${p.goal === "gain" ? "Superávit alimentar" : p.goal === "lose" ? "Déficit alimentar" : "Equilíbrio alimentar"}</div>
              </div>
            </div>
            ${renderPeriodSwitch("dash-diet-deficit", "week")}
          </div>

          ${renderInteractiveChartWidget({
            widgetId: "dash-diet-deficit",
            type: "dietDeficit",
            period: "week",
            payload: sharedPayload
          })}
        </div>
      </div>

      <!-- 7. GASTO EM TREINOS -->
      <div class="card card-clickable col-6 stagger-item" style="--stagger:6" data-card-detail="workouts">
        <div>
          <div class="card-head">
            <div class="card-title-group">
              <div class="icon-pill icon-indigo"><i data-lucide="activity" width="18"></i></div>
              <div>
                <h3>Treinos ${renderTooltip("Calorias gastas nas sessões de treino registradas.")}</h3>
                <div class="subtitle">Último: ${lastWorkoutDateText}</div>
              </div>
            </div>
            ${renderPeriodSwitch("dash-workouts", "week")}
          </div>

          ${renderInteractiveChartWidget({
            widgetId: "dash-workouts",
            type: "workouts",
            period: "week",
            payload: sharedPayload
          })}
        </div>
      </div>

      <!-- 8. TREINO SUGERIDO -->
      <div class="card card-clickable col-12 stagger-item" style="--stagger:7" data-card-detail="suggestedWorkout">
        <div class="row-between" style="flex-wrap:wrap;gap:14px">
          <div class="card-title-group">
            <div class="icon-pill icon-indigo"><i data-lucide="dumbbell" width="18"></i></div>
            <div>
              <span class="stat-label" style="color:var(--indigo)">Treino Sugerido</span>
              <div class="stat-value">${suggestedRoutine ? suggestedRoutine.name : "Nenhuma ficha criada"}</div>
              <div class="subtitle">${lastWorkout ? `Último: ${lastWorkout.routine_name} (${lastWorkoutDateText})` : "Crie suas fichas na aba Treinos."}</div>
            </div>
          </div>

          <button type="button" class="btn btn-indigo" data-direct-goto="workouts">
            <span>Abrir treinos</span>
            <i data-lucide="arrow-right" width="16"></i>
          </button>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-direct-goto]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      store.navigate(btn.dataset.directGoto);
    });
  });

  const openCardDetailModal = type => {
    const goBtn = (page, label) => `
      <button type="button" class="btn btn-primary btn-block mt-2" data-modal-nav="${page}">
        <span>${label}</span>
        <i data-lucide="arrow-right" width="16"></i>
      </button>
    `;

    let html = "";
    if (type === "totalDeficit") {
      const info30 = formatCalorieBalance(last30Stats.totalNet, p.goal);
      const diet30Info = formatCalorieBalance(last30Stats.dietNet, p.goal);
      html = `
        <h3>Balanço Geral (Estimativa)</h3>
        <p class="subtitle">Objetivo atual: ${goalLabel}</p>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">Últimos 7 dias</span><div class="stat-value">${overall7Info.fullText}</div></div>
          <div class="bmi-box"><span class="stat-label">Últimos 30 dias</span><div class="stat-value">${info30.fullText}</div></div>
          <div class="bmi-box"><span class="stat-label">Dieta (30d)</span><div class="stat-value">${diet30Info.fullText}</div></div>
          <div class="bmi-box"><span class="stat-label">Treinos (30d)</span><div class="stat-value">${last30Stats.workoutBurn} kcal</div></div>
        </div>
        ${goBtn("nutrition", "Abrir Diário Alimentar")}
      `;
    } else if (type === "dietDeficit") {
      const info30 = formatCalorieBalance(last30Stats.dietNet, p.goal);
      html = `
        <h3>Balanço da Alimentação</h3>
        <p class="subtitle">Gasto diário estimado: ${met.tdee} kcal/dia</p>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">Últimos 7 dias</span><div class="stat-value">${diet7Info.fullText}</div></div>
          <div class="bmi-box"><span class="stat-label">Últimos 30 dias</span><div class="stat-value">${info30.fullText}</div></div>
        </div>
        ${goBtn("nutrition", "Abrir Alimentação")}
      `;
    } else if (type === "workouts") {
      const w7Count = allWorkouts.filter(w => w.log_date >= sevenDaysAgoISO).length;
      const w30Count = allWorkouts.filter(w => w.log_date >= getDaysAgoISO(29)).length;
      html = `
        <h3>Resumo de Treinos</h3>
        <p class="subtitle">Gasto calórico registrado nas sessões</p>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">7 dias (${w7Count} treinos)</span><div class="stat-value">${last7Stats.workoutBurn} kcal</div></div>
          <div class="bmi-box"><span class="stat-label">30 dias (${w30Count} treinos)</span><div class="stat-value">${last30Stats.workoutBurn} kcal</div></div>
        </div>
        ${goBtn("workouts", "Abrir Treinos")}
      `;
    } else if (type === "weight") {
      const w30 = filterWeightByPeriod(entries, "month");
      const var30 = w30.length >= 2 ? Number((Number(w30[0].weight_kg) - Number(w30[w30.length - 1].weight_kg)).toFixed(2)) : 0;
      html = `
        <h3>Detalhes de Peso</h3>
        <p class="subtitle">Objetivo: ${goalLabel}</p>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">Peso Atual</span><div class="stat-value">${curW.toFixed(1)} kg</div></div>
          <div class="bmi-box"><span class="stat-label">Peso Meta</span><div class="stat-value">${tarW.toFixed(1)} kg</div></div>
          <div class="bmi-box"><span class="stat-label">IMC Atual</span><div class="stat-value">${bmi.value} (${bmi.label})</div></div>
          <div class="bmi-box"><span class="stat-label">Variação (30d)</span><div class="stat-value">${var30 > 0 ? "+" : ""}${var30} kg</div></div>
        </div>
        ${goBtn("weight", "Abrir Controle de Peso")}
      `;
    } else if (type === "pace") {
      html = `
        <h3>Ritmo e Previsão</h3>
        <p class="subtitle">Projeção baseada nas suas pesagens</p>
        <div class="pace-highlight mt-2">${paceText}</div>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">Peso Inicial</span><div class="stat-value">${initW.toFixed(1)} kg</div></div>
          <div class="bmi-box"><span class="stat-label">Ritmo Semanal</span><div class="stat-value">${weeklyRate > 0 ? "+" : ""}${weeklyRate.toFixed(2)} kg</div></div>
        </div>
        ${goBtn("weight", "Ver Histórico de Peso")}
      `;
    } else if (type === "calories") {
      html = `
        <h3>Balanço Calórico de Hoje</h3>
        <p class="subtitle">Repouso: ${met.tmb} kcal | Gasto diário: ${met.tdee} kcal</p>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">Consumido</span><div class="stat-value">${calIn} kcal</div></div>
          <div class="bmi-box"><span class="stat-label">Meta Diária</span><div class="stat-value">${met.dailyCalorieGoal} kcal</div></div>
          <div class="bmi-box"><span class="stat-label">Proteínas</span><div class="stat-value">${Math.round(todayMacros.p)} / ${met.protein} g</div></div>
          <div class="bmi-box"><span class="stat-label">Carboidratos</span><div class="stat-value">${Math.round(todayMacros.c)} / ${met.carbs} g</div></div>
          <div class="bmi-box"><span class="stat-label">Gorduras</span><div class="stat-value">${Math.round(todayMacros.g)} / ${met.fat} g</div></div>
          <div class="bmi-box"><span class="stat-label">Fibras</span><div class="stat-value">${Math.round(todayMacros.fib)} / ${met.fiber} g</div></div>
        </div>
        ${goBtn("nutrition", "Abrir Diário Alimentar")}
      `;
    } else if (type === "water") {
      html = `
        <h3>Hidratação de Hoje</h3>
        <p class="subtitle">Meta diária: 35 ml por kg corporal</p>
        <div class="grid-2 mt-2">
          <div class="bmi-box"><span class="stat-label">Ingerido</span><div class="stat-value">${waterIn} ml</div></div>
          <div class="bmi-box"><span class="stat-label">Meta Diária</span><div class="stat-value">${met.waterMl} ml</div></div>
        </div>
        ${goBtn("nutrition", "Registrar Água")}
      `;
    } else if (type === "suggestedWorkout") {
      html = `
        <h3>Treino Sugerido</h3>
        <p class="subtitle">Alternância automática das suas fichas</p>
        <div class="suggestion-strip mt-2">
          <div class="stat-label" style="color:var(--indigo)">Próxima ficha</div>
          <div class="stat-value mt-1">${suggestedRoutine ? suggestedRoutine.name : "Nenhuma ficha criada"}</div>
          <div class="subtitle mt-1">${lastWorkout ? `Último: ${lastWorkout.routine_name} (${formatPrettyDateBR(lastWorkout.log_date)})` : "Nenhum treino concluído ainda."}</div>
        </div>
        ${goBtn("workouts", "Ir para Treinos")}
      `;
    }

    openModal(html, body => {
      body.querySelector("[data-modal-nav]")?.addEventListener("click", e => {
        const page = e.currentTarget.dataset.modalNav;
        closeModal();
        store.navigate(page);
      });
    });
  };

  container.querySelectorAll("[data-card-detail]").forEach(card => {
    card.addEventListener("click", e => {
      if (e.target.closest("button, .ios-period-tabs, .info-tip, [data-hc-nav], [data-hc-period]")) return;
      openCardDetailModal(card.dataset.cardDetail);
    });
  });

  animateRollingNumbers(container);
  refreshIcons();
}
