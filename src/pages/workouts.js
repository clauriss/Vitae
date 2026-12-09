import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { HealthCalc } from "../utils/calculations.js";
import { toast, openModal, closeModal, formatDateBR, renderThemeToggleBtn, refreshIcons } from "../utils/ui.js";
import { renderWorkoutHistoryChart } from "../utils/charts.js";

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
        <div class="subtitle">Fichas e desempenho</div>
        <h1>Treinos</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
        <button class="btn btn-primary btn-sm" id="btn-new-routine"><i data-lucide="plus" width="15"></i> Nova Ficha</button>
      </div>
    </div>

    ${rList.length === 0 ? '<div class="card"><p class="text-muted">Crie sua primeira ficha de treino (ex: Peito, Perna).</p></div>' : ""}

    ${rList.map(r => {
      const rEx = exList.filter(e => e.routine_id === r.id);
      return `
        <div class="card">
          <div class="row-between">
            <div class="card-title-group">
              <div class="icon-pill icon-indigo"><i data-lucide="dumbbell" width="17"></i></div>
              <h3>${r.name}</h3>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm btn-secondary" data-add-ex="${r.id}">+ Exercício</button>
              <button class="btn-icon" data-del-routine="${r.id}"><i data-lucide="trash-2" width="15"></i></button>
            </div>
          </div>
          <div class="mt-1">
            ${rEx.length === 0 ? '<p class="text-muted">Nenhum exercício cadastrado.</p>' : rEx.map(ex => `
              <div class="list-item">
                <div>
                  <strong>${ex.name}</strong>
                  <div class="text-muted">${ex.sets} séries × ${ex.reps} reps • ${ex.weight_kg} kg • Descanso ${ex.rest_seconds}s</div>
                </div>
                <button class="btn-icon" data-del-ex="${ex.id}"><i data-lucide="trash-2" width="14"></i></button>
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

    <div class="card">
      <div class="row-between">
        <div>
          <h3>Histórico de Treinos</h3>
          <div class="subtitle">Gasto calórico (kcal) por sessão</div>
        </div>
        <span class="badge badge-indigo">${hList.length} sessões</span>
      </div>

      ${renderWorkoutHistoryChart(hList)}

      <div class="mt-2">
        ${hList.length === 0 ? '<p class="text-muted">Nenhum treino registrado.</p>' : hList.map(h => `
          <div class="list-item">
            <div>
              <strong>${h.routine_name}</strong> <span class="badge badge-ok">${Math.round(h.calories_burned)} kcal</span>
              <div class="text-muted">${formatDateBR(h.log_date)} • ${h.duration_minutes} min • ${h.sets_completed} séries ${h.cardio_summary ? `• ${h.cardio_summary}` : ""}</div>
            </div>
            <button class="btn-icon" data-del-wlog="${h.id}"><i data-lucide="trash-2" width="14"></i></button>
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
      body.querySelector("#btn-save-routine").addEventListener("click", async () => {
        const name = body.querySelector("#r-name").value.trim();
        if (!name) return;
        await supabase.from("workout_routines").insert({ user_id: store.user.id, name });
        closeModal();
        renderWorkouts();
      });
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
        body.querySelector("#btn-save-ex").addEventListener("click", async () => {
          const name = body.querySelector("#ex-name").value.trim();
          if (!name) return;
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
          renderWorkouts();
        });
      });
    });
  });

  container.querySelectorAll("[data-del-routine]").forEach(btn => {
    btn.addEventListener("click", async () => {
      await supabase.from("workout_routines").delete().eq("id", btn.dataset.delRoutine);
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

  container.innerHTML = `
    <div class="page-header">
      <div>
        <span class="badge badge-ok">Treino em andamento</span>
        <h1 class="mt-1">${aw.routineName}</h1>
      </div>
      <button class="btn btn-danger btn-sm" id="btn-finish-workout">Finalizar Treino</button>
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
        <span class="chip ${i === aw.currentExIndex ? "active" : ""}" data-ex-idx="${i}">
          ${ex.finished ? "[Concluído] " : ""}${ex.name}
        </span>
      `).join("")}
    </div>

    <div class="card mt-2">
      <div class="row-between">
        <h3>${curEx.name}</h3>
        <span class="text-muted">Descanso: ${curEx.restSeconds}s</span>
      </div>

      <div class="set-row" style="font-size:0.75rem;color:var(--text-muted)">
        <span>Série</span><span>Repetições</span><span>Carga (kg)</span><span>Concluir</span>
      </div>

      ${curEx.setsData.map((s, sIdx) => `
        <div class="set-row ${s.done ? "done" : ""}">
          <strong>#${sIdx + 1}</strong>
          <input type="number" data-set-reps="${sIdx}" value="${s.reps}" />
          <input type="number" step="0.5" data-set-weight="${sIdx}" value="${s.weight}" />
          <button class="btn ${s.done ? "btn-primary" : "btn-secondary"} btn-sm" data-set-done="${sIdx}">
            <i data-lucide="check" width="15"></i>
          </button>
        </div>
      `).join("")}

      <button class="btn btn-secondary btn-block mt-2" id="btn-finish-ex">Finalizar Exercício</button>
    </div>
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
      store.saveActiveWorkout();
      if (curEx.setsData[idx].done) {
        startRestTimer(curEx.restSeconds);
      }
      renderActiveWorkout();
    });
  });

  document.getElementById("btn-finish-ex").addEventListener("click", () => {
    curEx.finished = true;
    const nextIdx = aw.exercises.findIndex(e => !e.finished);
    if (nextIdx !== -1) aw.currentExIndex = nextIdx;
    store.saveActiveWorkout();
    renderActiveWorkout();
  });

  document.getElementById("btn-finish-workout").addEventListener("click", () => {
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

      body.querySelector("#btn-confirm-finish").addEventListener("click", async () => {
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
      });
    });
  });

  refreshIcons();
}
