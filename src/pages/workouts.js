import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import {
  toast,
  openModal,
  closeModal,
  formatDateBR,
  renderThemeToggleBtn,
  refreshIcons,
  renderPageSkeleton,
  withButtonLoader,
  renderPeriodSwitch
} from "../utils/ui.js";
import { renderInteractiveChartWidget } from "../utils/charts.js";

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // Ignora bloqueio de áudio automático
  }
}

function startRestTimer(seconds) {
  clearInterval(store.restTimerId);
  store.restRemaining = seconds;
  const box = document.getElementById("rest-timer-box");
  const disp = document.getElementById("timer-display");
  if (box) box.classList.remove("hidden");
  if (disp) disp.textContent = `${store.restRemaining}s`;

  store.restTimerId = setInterval(() => {
    store.restRemaining--;
    const currentDisp = document.getElementById("timer-display");
    if (currentDisp) currentDisp.textContent = `${store.restRemaining}s`;

    if (store.restRemaining <= 0) {
      skipRestTimer();
      playBeep();
      toast("Descanso concluído! Inicie a próxima série.");
    }
  }, 1000);
}

function skipRestTimer() {
  clearInterval(store.restTimerId);
  store.restRemaining = 0;
  document.getElementById("rest-timer-box")?.classList.add("hidden");
}

export async function renderWorkouts() {
  if (store.activeWorkout) return renderActiveWorkout();

  const container = document.getElementById("page-content");
  container.innerHTML = renderPageSkeleton("Treinos");

  const [{ data: routines }, { data: exercises }, { data: history }] = await Promise.all([
    supabase.from("workout_routines").select("*").eq("user_id", store.user.id).order("created_at"),
    supabase.from("workout_routine_exercises").select("*").eq("user_id", store.user.id).order("position"),
    supabase.from("workout_logs").select("*").eq("user_id", store.user.id).order("log_date", { ascending: false }).order("created_at", { ascending: false })
  ]);

  const rList = routines || [];
  const exList = exercises || [];
  const hList = history || [];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="subtitle">Fichas e movimento</div>
        <h1>Treinos</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
        <button class="btn btn-primary btn-sm" id="btn-new-routine"><i data-lucide="plus" width="15"></i> Nova Ficha</button>
      </div>
    </div>

    ${rList.length === 0 ? '<div class="card stagger-item" style="--stagger:0"><p class="text-muted">Crie sua primeira ficha de treino (ex: Ficha A - Perna).</p></div>' : ""}

    ${rList.map((r, rIdx) => {
      const rEx = exList.filter(e => e.routine_id === r.id);
      return `
        <div class="card stagger-item" style="--stagger:${rIdx}">
          <div class="row-between">
            <div class="card-title-group">
              <div class="icon-pill icon-indigo"><i data-lucide="dumbbell" width="17"></i></div>
              <h3>${r.name}</h3>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm btn-secondary" data-add-ex="${r.id}">+ Exercício</button>
              <button class="btn-icon" data-del-routine="${r.id}" title="Excluir ficha"><i data-lucide="trash-2" width="15"></i></button>
            </div>
          </div>
          <div class="mt-1">
            ${rEx.length === 0 ? '<p class="text-muted">Nenhum exercício cadastrado.</p>' : rEx.map(ex => `
              <div class="list-item">
                <div>
                  <strong>${ex.name}</strong>
                  <div class="text-muted">${ex.sets} séries × ${ex.reps} reps | ${ex.weight_kg} kg | Descanso ${ex.rest_seconds}s</div>
                </div>
                <button class="btn-icon" data-del-ex="${ex.id}" title="Remover exercício"><i data-lucide="trash-2" width="14"></i></button>
              </div>
            `).join("")}
          </div>
          ${rEx.length ? `
            <button class="btn btn-primary btn-block mt-2" data-start-routine="${r.id}">
              <i data-lucide="play" width="16"></i> Começar Treino
            </button>
          ` : ""}
        </div>
      `;
    }).join("")}

    <div class="card stagger-item" style="--stagger:${rList.length + 1}">
      <div class="card-head">
        <div>
          <h3>Histórico de Treinos</h3>
          <div class="subtitle">Gasto calórico por sessão</div>
        </div>
        ${renderPeriodSwitch("workouts-history-chart", "week")}
      </div>

      ${renderInteractiveChartWidget({
        widgetId: "workouts-history-chart",
        type: "workouts",
        period: "week",
        payload: {
          workoutLogs: hList.map(h => ({ log_date: h.log_date, calories_burned: Number(h.calories_burned) || 0 }))
        }
      })}

      <div class="mt-2">
        ${hList.length === 0 ? '<p class="text-muted">Nenhum treino registrado.</p>' : hList.map(h => `
          <div class="list-item">
            <div>
              <strong>${h.routine_name}</strong> <span class="badge badge-ok">${Math.round(h.calories_burned)} kcal</span>
              <div class="text-muted">${formatDateBR(h.log_date)} | ${h.duration_minutes} min | ${h.sets_completed} séries${h.cardio_summary ? ` | ${h.cardio_summary}` : ""}</div>
            </div>
            <button class="btn-icon" data-del-wlog="${h.id}" title="Excluir registro"><i data-lucide="trash-2" width="14"></i></button>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  document.getElementById("btn-new-routine").addEventListener("click", () => {
    openModal(`
      <h3>Nova Ficha de Treino</h3>
      <div class="form-group mt-2"><label>Nome da ficha</label><input id="r-name" placeholder="Ex: Ficha A - Perna" /></div>
      <button class="btn btn-primary btn-block" id="btn-save-routine">Criar Ficha</button>
    `, body => {
      const saveBtn = body.querySelector("#btn-save-routine");
      saveBtn.addEventListener("click", () => withButtonLoader(saveBtn, async () => {
        const name = body.querySelector("#r-name").value.trim();
        if (!name) return toast("Informe o nome da ficha.");
        await supabase.from("workout_routines").insert({ user_id: store.user.id, name });
        closeModal();
        toast("Ficha criada.");
        renderWorkouts();
      }));
    });
  });

  container.querySelectorAll("[data-add-ex]").forEach(btn => {
    btn.addEventListener("click", () => {
      const routineId = btn.dataset.addEx;
      openModal(`
        <h3>Adicionar Exercício</h3>
        <div class="form-group mt-2"><label>Exercício</label><input id="ex-name" placeholder="Ex: Hip Thrust" /></div>
        <div class="grid-2">
          <div class="form-group"><label>Séries</label><input type="number" id="ex-sets" value="3" /></div>
          <div class="form-group"><label>Repetições sugeridas</label><input type="number" id="ex-reps" value="10" /></div>
          <div class="form-group"><label>Peso sugerido (kg)</label><input type="number" step="0.5" id="ex-weight" value="20" /></div>
          <div class="form-group"><label>Descanso (segundos)</label><input type="number" id="ex-rest" value="60" /></div>
        </div>
        <button class="btn btn-primary btn-block" id="btn-save-ex">Salvar Exercício</button>
      `, body => {
        const saveExBtn = body.querySelector("#btn-save-ex");
        saveExBtn.addEventListener("click", () => withButtonLoader(saveExBtn, async () => {
          const name = body.querySelector("#ex-name").value.trim();
          if (!name) return toast("Informe o nome do exercício.");
          await supabase.from("workout_routine_exercises").insert({
            routine_id: routineId,
            user_id: store.user.id,
            name,
            sets: Number(body.querySelector("#ex-sets").value) || 3,
            reps: Number(body.querySelector("#ex-reps").value) || 10,
            weight_kg: Number(body.querySelector("#ex-weight").value) || 0,
            rest_seconds: Number(body.querySelector("#ex-rest").value) || 60
          });
          closeModal();
          toast("Exercício adicionado.");
          renderWorkouts();
        }));
      });
    });
  });

  container.querySelectorAll("[data-del-routine]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("workout_routines").delete().eq("id", btn.dataset.delRoutine);
      toast("Ficha removida.");
      renderWorkouts();
    });
  });

  container.querySelectorAll("[data-del-ex]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("workout_routine_exercises").delete().eq("id", btn.dataset.delEx);
      renderWorkouts();
    });
  });

  container.querySelectorAll("[data-del-wlog]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("workout_logs").delete().eq("id", btn.dataset.delWlog);
      toast("Registro excluído.");
      renderWorkouts();
    });
  });

  container.querySelectorAll("[data-start-routine]").forEach(btn => {
    btn.addEventListener("click", () => {
      const routine = rList.find(r => r.id === btn.dataset.startRoutine);
      const rEx = exList.filter(e => e.routine_id === routine.id);
      store.activeWorkout = {
        routineName: routine.name,
        startedAt: Date.now(),
        currentExIndex: 0,
        exercises: rEx.map(ex => ({
          name: ex.name,
          restSeconds: ex.rest_seconds,
          finished: false,
          setsData: Array.from({ length: ex.sets }, () => ({
            reps: ex.reps,
            weight: ex.weight_kg,
            done: false
          }))
        }))
      };
      store.saveActiveWorkout();
      renderActiveWorkout();
    });
  });

  refreshIcons();
}

function renderActiveWorkout() {
  const container = document.getElementById("page-content");
  const aw = store.activeWorkout;
  const curEx = aw.exercises[aw.currentExIndex];

  const totalEx = aw.exercises.length;
  const finishedExCount = aw.exercises.filter(e => e.finished).length;
  const totalSets = aw.exercises.reduce((s, e) => s + e.setsData.length, 0);
  const doneSets = aw.exercises.reduce((s, e) => s + e.setsData.filter(st => st.done).length, 0);
  const workoutPct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <span class="badge badge-ok">Treino em andamento</span>
        <h1 class="mt-1">${aw.routineName}</h1>
      </div>
      <span class="badge badge-indigo">${finishedExCount}/${totalEx} exercícios</span>
    </div>

    <div class="card">
      <div class="row-between">
        <span style="font-size:0.84rem;font-weight:700">Progresso da sessão</span>
        <strong style="font-size:0.84rem;color:var(--emerald)">${doneSets} de ${totalSets} séries (${workoutPct}%)</strong>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${workoutPct}%"></div>
      </div>
    </div>

    <div id="rest-timer-box" class="rest-banner ${store.restRemaining > 0 ? "" : "hidden"}">
      <div>
        <div class="stat-label">Descanso sugerido</div>
        <div class="timer-digits" id="timer-display">${store.restRemaining}s</div>
      </div>
      <button class="btn btn-secondary btn-sm" id="btn-skip-timer">Pular Timer</button>
    </div>

    <div class="chip-row">
      ${aw.exercises.map((ex, i) => `
        <span class="chip ${i === aw.currentExIndex ? "active" : ""}" data-ex-idx="${i}" style="display:inline-flex;align-items:center;gap:6px">
          ${ex.finished ? `<i data-lucide="check-circle-2" width="15" style="color:var(--emerald)"></i>` : ""}
          <span>${ex.name}</span>
        </span>
      `).join("")}
    </div>

    <div class="card mt-2">
      <div class="row-between">
        <div style="display:flex;align-items:center;gap:8px">
          ${curEx.finished ? `<span class="exercise-done-check"><i data-lucide="check" width="14"></i></span>` : ""}
          <h3>${curEx.name}</h3>
        </div>
        <span class="text-muted">Descanso: ${curEx.restSeconds}s</span>
      </div>

      <div class="set-row mt-1" style="font-size:0.75rem;color:var(--text-muted)">
        <span>Série</span><span>Repetições</span><span>Carga (kg)</span><span>OK</span>
      </div>

      ${curEx.setsData.map((s, sIdx) => `
        <div class="set-row ${s.done ? "done" : ""}">
          <strong>#${sIdx + 1}</strong>
          <input type="number" data-set-reps="${sIdx}" value="${s.reps}" />
          <input type="number" step="0.5" data-set-weight="${sIdx}" value="${s.weight}" />
          <button type="button" class="btn-icon" data-set-done="${sIdx}" title="${s.done ? "Desmarcar série" : "Concluir série"}">
            <i data-lucide="check" width="15"></i>
          </button>
        </div>
      `).join("")}

      <button type="button" class="btn ${curEx.finished ? "btn-secondary" : "btn-indigo"} btn-block mt-2" id="btn-finish-ex">
        <i data-lucide="${curEx.finished ? "check-circle-2" : "arrow-right-circle"}" width="16"></i>
        <span>${curEx.finished ? "Exercício Concluído" : "Concluir Exercício"}</span>
      </button>
    </div>

    <button type="button" class="btn btn-finish-workout mt-2" id="btn-finish-workout">
      <i data-lucide="flag" width="18"></i>
      <span>Finalizar Treino</span>
    </button>
  `;

  document.getElementById("btn-skip-timer").addEventListener("click", skipRestTimer);

  container.querySelectorAll("[data-ex-idx]").forEach(chip => {
    chip.addEventListener("click", () => {
      aw.currentExIndex = Number(chip.dataset.exIdx);
      store.saveActiveWorkout();
      renderActiveWorkout();
    });
  });

  container.querySelectorAll("[data-set-reps]").forEach(inp => {
    inp.addEventListener("change", () => {
      curEx.setsData[Number(inp.dataset.setReps)].reps = Number(inp.value) || 0;
      store.saveActiveWorkout();
    });
  });

  container.querySelectorAll("[data-set-weight]").forEach(inp => {
    inp.addEventListener("change", () => {
      curEx.setsData[Number(inp.dataset.setWeight)].weight = Number(inp.value) || 0;
      store.saveActiveWorkout();
    });
  });

  container.querySelectorAll("[data-set-done]").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.setDone);
      curEx.setsData[idx].done = !curEx.setsData[idx].done;
      curEx.finished = curEx.setsData.every(s => s.done);
      store.saveActiveWorkout();
      if (curEx.setsData[idx].done) startRestTimer(curEx.restSeconds);
      renderActiveWorkout();
    });
  });

  document.getElementById("btn-finish-ex").addEventListener("click", () => {
    curEx.finished = true;
    curEx.setsData.forEach(s => { s.done = true; });
    const nextIdx = aw.exercises.findIndex(e => !e.finished);
    if (nextIdx !== -1) aw.currentExIndex = nextIdx;
    else toast("Todos os exercícios foram concluídos!");
    store.saveActiveWorkout();
    renderActiveWorkout();
  });

  const openFinishSummaryModal = () => {
    openModal(`
      <h3>Finalizar Treino</h3>
      <p class="subtitle mt-1">Deseja adicionar cardio ao treino antes de calcular as calorias gastas?</p>
      <div class="form-group mt-2">
        <label>Adicionar Cardio</label>
        <select id="cardio-type">
          <option value="none">Não adicionar cardio</option>
          <option value="esteira">Esteira</option>
          <option value="caminhada">Caminhada</option>
        </select>
      </div>
      <div id="cardio-esteira" class="hidden">
        <div class="grid-3">
          <div class="form-group"><label>Tempo (min)</label><input type="number" id="c-est-min" value="20" /></div>
          <div class="form-group"><label>Veloc. (km/h)</label><input type="number" step="0.1" id="c-est-spd" value="6.0" /></div>
          <div class="form-group"><label>Inclinação (%)</label><input type="number" step="0.5" id="c-est-inc" value="2" /></div>
        </div>
      </div>
      <div id="cardio-caminhada" class="hidden">
        <div class="grid-2">
          <div class="form-group"><label>Tempo (min)</label><input type="number" id="c-cam-min" value="30" /></div>
          <div class="form-group"><label>Distância (km)</label><input type="number" step="0.1" id="c-cam-dist" value="2.5" /></div>
        </div>
      </div>
      <button class="btn btn-primary btn-block mt-1" id="btn-confirm-finish">Concluir e Salvar Treino</button>
    `, body => {
      body.querySelector("#cardio-type").addEventListener("change", e => {
        body.querySelector("#cardio-esteira").classList.toggle("hidden", e.target.value !== "esteira");
        body.querySelector("#cardio-caminhada").classList.toggle("hidden", e.target.value !== "caminhada");
      });

      const confirmBtn = body.querySelector("#btn-confirm-finish");
      confirmBtn.addEventListener("click", () => withButtonLoader(confirmBtn, async () => {
        const type = body.querySelector("#cardio-type").value;
        let cardio = null;
        let cardioSummary = null;
        let cardioMins = 0;

        if (type === "esteira") {
          const minutes = Number(body.querySelector("#c-est-min").value) || 0;
          const speed = Number(body.querySelector("#c-est-spd").value) || 0;
          const incline = Number(body.querySelector("#c-est-inc").value) || 0;
          cardio = { type: "esteira", minutes, speed, incline };
          cardioSummary = `Esteira ${minutes}min (${speed}km/h, ${incline}%)`;
          cardioMins = minutes;
        } else if (type === "caminhada") {
          const minutes = Number(body.querySelector("#c-cam-min").value) || 0;
          const distance = Number(body.querySelector("#c-cam-dist").value) || 0;
          cardio = { type: "caminhada", minutes, distance };
          cardioSummary = `Caminhada ${minutes}min (${distance}km)`;
          cardioMins = minutes;
        }

        let setsCompleted = 0;
        let totalVolumeKg = 0;
        aw.exercises.forEach(ex => {
          ex.setsData.forEach(s => {
            if (s.done) {
              setsCompleted++;
              totalVolumeKg += s.reps * s.weight;
            }
          });
        });

        const strengthMins = Math.max(1, Math.round((Date.now() - aw.startedAt) / 60000));
        const caloriesBurned = HealthCalc.calculateWorkoutCalories({
          weightKg: store.profile.current_weight_kg,
          durationMin: strengthMins,
          totalVolumeKg,
          cardio
        });

        await supabase.from("workout_logs").insert({
          user_id: store.user.id,
          routine_name: aw.routineName,
          duration_minutes: strengthMins + cardioMins,
          sets_completed: setsCompleted,
          cardio_summary: cardioSummary,
          calories_burned: caloriesBurned
        });

        skipRestTimer();
        store.activeWorkout = null;
        store.saveActiveWorkout();
        closeModal();
        toast(`Treino finalizado! Gasto estimado: ${caloriesBurned} kcal.`);
        renderWorkouts();
      }));
    });
  };

  document.getElementById("btn-finish-workout").addEventListener("click", () => {
    const pendingExercises = aw.exercises.filter(ex => !ex.finished);
    if (pendingExercises.length > 0) {
      const namesList = pendingExercises.map(e => e.name).join(", ");
      openModal(`
        <h3>Tem certeza?</h3>
        <p class="subtitle mt-1">Você ainda não concluiu todos os exercícios desta ficha.</p>
        <div class="alert-box mt-2">
          <strong>Pendentes (${pendingExercises.length}):</strong> ${namesList}
        </div>
        <div class="grid-2 mt-2">
          <button type="button" class="btn btn-secondary" id="btn-keep-training">Continuar treino</button>
          <button type="button" class="btn btn-primary" id="btn-force-finish">Finalizar assim</button>
        </div>
      `, body => {
        body.querySelector("#btn-keep-training").addEventListener("click", closeModal);
        body.querySelector("#btn-force-finish").addEventListener("click", () => {
          closeModal();
          openFinishSummaryModal();
        });
      });
      return;
    }

    openFinishSummaryModal();
  });

  refreshIcons();
}
