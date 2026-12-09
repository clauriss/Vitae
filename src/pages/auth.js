import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { toast, refreshIcons } from "../utils/ui.js";
import { HealthCalc } from "../utils/calculations.js";

const obData = {
  day: "15",
  month: "06",
  year: "2002",
  sex: "F",
  activity: 1.2,
  goal: "maintain",
  ignoreWeightWarning: false,
  ignoreDateWarning: false
};

export function renderAuthScreen(initialView = "landing") {
  const container = document.getElementById("auth-screen");
  const months = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const curYear = new Date().getFullYear();

  const dayOpts = Array.from({ length: 31 }, (_, i) => {
    const v = String(i + 1).padStart(2, "0");
    return `<option value="${v}" ${v === obData.day ? "selected" : ""}>${i + 1}</option>`;
  }).join("");

  const monthOpts = months.map((m, i) => {
    const v = String(i + 1).padStart(2, "0");
    return `<option value="${v}" ${v === obData.month ? "selected" : ""}>${m}</option>`;
  }).join("");

  const yearOpts = Array.from({ length: curYear - 1934 }, (_, i) => {
    const y = String(curYear - 12 - i);
    return `<option value="${y}" ${y === obData.year ? "selected" : ""}>${y}</option>`;
  }).join("");

  container.innerHTML = `
    <div class="auth-card">
      <div class="brand-header">
        <div class="brand-mark"><i data-lucide="heart-pulse"></i></div>
        <div>
          <div class="brand-title">Health<span>&amp;</span>Care</div>
          <div class="subtitle">Saúde, nutrição e performance</div>
        </div>
      </div>

      <div id="view-landing" class="${initialView === "landing" ? "" : "hidden"}">
        <h2>Bem-vindo ao seu painel de saúde</h2>
        <p class="subtitle">Controle metabolismo, peso, macronutrientes e treinos com métricas clínicas.</p>
        <div class="mt-2">
          <button class="btn btn-primary btn-block" data-view="login">
            <i data-lucide="log-in"></i> Entrar na conta
          </button>
          <button class="btn btn-secondary btn-block mt-1" data-view="signup">
            <i data-lucide="user-plus"></i> Criar conta
          </button>
        </div>
      </div>

      <form id="view-login" class="${initialView === "login" ? "" : "hidden"}">
        <h2>Entrar</h2>
        <p class="subtitle">Acesse diretamente seu dashboard</p>
        <div class="form-group mt-2">
          <label>E-mail</label>
          <input type="email" id="login-email" required placeholder="voce@email.com" />
        </div>
        <div class="form-group">
          <label>Senha</label>
          <input type="password" id="login-password" required placeholder="Sua senha" />
        </div>
        <button type="submit" class="btn btn-primary btn-block">Entrar</button>
        <button type="button" class="btn btn-secondary btn-block mt-1" data-view="landing">Voltar</button>
      </form>

      <form id="view-signup" class="${initialView === "signup" ? "" : "hidden"}">
        <span class="badge badge-info">Passo 1 de 5</span>
        <h2 class="mt-1">Criar sua conta</h2>
        <div class="form-group mt-2">
          <label>Nome completo</label>
          <input type="text" id="signup-name" required placeholder="Seu nome" />
        </div>
        <div class="form-group">
          <label>E-mail</label>
          <input type="email" id="signup-email" required placeholder="voce@email.com" />
        </div>
        <div class="form-group">
          <label>Senha (mín. 6 caracteres)</label>
          <input type="password" id="signup-pass1" minlength="6" required />
        </div>
        <div class="form-group">
          <label>Confirmar senha</label>
          <input type="password" id="signup-pass2" minlength="6" required />
        </div>
        <button type="submit" class="btn btn-primary btn-block">Continuar</button>
        <button type="button" class="btn btn-secondary btn-block mt-1" data-view="landing">Voltar</button>
      </form>

      <div id="view-verify-email" class="${initialView === "verify-email" ? "" : "hidden"}">
        <span class="badge badge-ok">Confirmação enviada</span>
        <h2 class="mt-1">Verifique seu e-mail</h2>
        <p class="subtitle mt-1">
          Enviamos um link para <strong id="verify-email-display"></strong>.
          Ao clicar no link do e-mail, sua conta será confirmada e retornará automaticamente para concluir o questionário.
        </p>
        <button class="btn btn-secondary btn-block mt-2" data-view="login">Já confirmei / Fazer login</button>
      </div>

      <div id="view-step-2" class="${initialView === "step-2" ? "" : "hidden"}">
        <span class="badge badge-info">Passo 2 de 5</span>
        <h2 class="mt-1">Dados biológicos</h2>
        <p class="subtitle">Base para o cálculo da Taxa Metabólica Basal.</p>
        <div class="form-group mt-2">
          <label>Data de nascimento</label>
          <div class="date-select-grid">
            <select id="ob-day">${dayOpts}</select>
            <select id="ob-month">${monthOpts}</select>
            <select id="ob-year">${yearOpts}</select>
          </div>
        </div>
        <div class="form-group">
          <label>Sexo biológico</label>
          <div class="grid-2" id="ob-sex-grid">
            <div class="option-card ${obData.sex === "F" ? "active" : ""}" data-sex="F">
              <span>Feminino</span>
              <span class="sex-indicator"><i data-lucide="${obData.sex === "F" ? "check-circle-2" : "circle"}"></i></span>
            </div>
            <div class="option-card ${obData.sex === "M" ? "active" : ""}" data-sex="M">
              <span>Masculino</span>
              <span class="sex-indicator"><i data-lucide="${obData.sex === "M" ? "check-circle-2" : "circle"}"></i></span>
            </div>
          </div>
        </div>
        <button class="btn btn-primary btn-block mt-2" id="btn-to-step-3">Próximo</button>
      </div>

      <div id="view-step-3" class="${initialView === "step-3" ? "" : "hidden"}">
        <span class="badge badge-info">Passo 3 de 5</span>
        <h2 class="mt-1">Medidas atuais</h2>
        <div class="grid-2 mt-2">
          <div class="form-group">
            <label>Altura (cm)</label>
            <input type="number" id="ob-height" placeholder="170" />
          </div>
          <div class="form-group">
            <label>Peso atual (kg)</label>
            <input type="number" step="0.1" id="ob-weight" placeholder="57.0" />
          </div>
        </div>
        <div id="ob-bmi-card" class="bmi-box hidden">
          <div class="row-between">
            <span>Seu IMC: <strong id="ob-bmi-val">0</strong></span>
            <span id="ob-bmi-badge" class="badge badge-ok">Saudável</span>
          </div>
          <div class="bmi-track"><div id="ob-bmi-dot" class="bmi-dot" style="left: 50%"></div></div>
          <div class="bmi-labels"><span>Abaixo</span><span>Saudável</span><span>Sobrepeso</span><span>Obesidade</span></div>
        </div>
        <div class="grid-2 mt-2">
          <button class="btn btn-secondary" data-view="step-2">Voltar</button>
          <button class="btn btn-primary" id="btn-to-step-4">Próximo</button>
        </div>
      </div>

      <div id="view-step-4" class="${initialView === "step-4" ? "" : "hidden"}">
        <span class="badge badge-info">Passo 4 de 5</span>
        <h2 class="mt-1">Nível de atividade diária</h2>
        <div class="option-grid mt-2" id="ob-activity-list">
          <div class="option-card active" data-val="1.2">
            <div><strong>Sedentário</strong><div class="text-muted">Pouco ou nenhum exercício</div></div>
            <span class="badge badge-info">1.2x</span>
          </div>
          <div class="option-card" data-val="1.375">
            <div><strong>Levemente ativo</strong><div class="text-muted">Exercício leve 1-3 dias/sem</div></div>
            <span class="badge badge-info">1.37x</span>
          </div>
          <div class="option-card" data-val="1.55">
            <div><strong>Moderadamente ativo</strong><div class="text-muted">Treino moderado 3-5 dias/sem</div></div>
            <span class="badge badge-info">1.55x</span>
          </div>
          <div class="option-card" data-val="1.725">
            <div><strong>Muito ativo</strong><div class="text-muted">Treino intenso 6-7 dias/sem</div></div>
            <span class="badge badge-info">1.72x</span>
          </div>
        </div>
        <div class="grid-2 mt-2">
          <div class="stat-box"><div class="stat-label">TMB Basal</div><div class="stat-value" id="ob-tmb-preview">0 kcal</div></div>
          <div class="stat-box"><div class="stat-label">Gasto Diário (GET)</div><div class="stat-value" id="ob-tdee-preview">0 kcal</div></div>
        </div>
        <div class="grid-2 mt-2">
          <button class="btn btn-secondary" data-view="step-3">Voltar</button>
          <button class="btn btn-primary" data-view="step-5">Próximo</button>
        </div>
      </div>

      <div id="view-step-5" class="${initialView === "step-5" ? "" : "hidden"}">
        <span class="badge badge-info">Passo 5 de 5</span>
        <h2 class="mt-1">Qual é o seu objetivo?</h2>
        <div class="grid-3 mt-2" id="ob-goal-grid">
          <div class="option-card" data-goal="lose"><span>Perder peso</span></div>
          <div class="option-card active" data-goal="maintain"><span>Manter</span></div>
          <div class="option-card" data-goal="gain"><span>Ganhar peso</span></div>
        </div>

        <div id="ob-goal-details" class="hidden mt-2">
          <div class="form-group">
            <label>Peso desejado (kg)</label>
            <input type="number" step="0.1" id="ob-target-weight" />
            <div id="ob-weight-alert" class="alert-box hidden"></div>
          </div>
          <div class="form-group">
            <label>Data meta para alcançar</label>
            <input type="date" id="ob-target-date" />
            <div id="ob-date-alert" class="alert-box hidden"></div>
          </div>
        </div>

        <div class="grid-2 mt-2">
          <button class="btn btn-secondary" data-view="step-4">Voltar</button>
          <button class="btn btn-primary" id="btn-finish-ob">Concluir</button>
        </div>
      </div>
    </div>
  `;

  bindAuthEvents(container);
  refreshIcons();
}

function switchAuthView(viewName) {
  ["landing", "login", "signup", "verify-email", "step-2", "step-3", "step-4", "step-5"].forEach(v => {
    document.getElementById(`view-${v}`)?.classList.add("hidden");
  });
  document.getElementById(`view-${viewName}`)?.classList.remove("hidden");
  refreshIcons();
}

function updateMetabolicPreview() {
  const birth = `${document.getElementById("ob-year").value}-${document.getElementById("ob-month").value}-${document.getElementById("ob-day").value}`;
  const met = HealthCalc.calculateMetabolics({
    birth_date: birth,
    sex: obData.sex,
    height_cm: Number(document.getElementById("ob-height").value),
    current_weight_kg: Number(document.getElementById("ob-weight").value),
    activity_level: obData.activity,
    goal: "maintain"
  });
  document.getElementById("ob-tmb-preview").textContent = `${met.tmb} kcal`;
  document.getElementById("ob-tdee-preview").textContent = `${met.tdee} kcal`;
}

function validateGoalInputs() {
  const curW = Number(document.getElementById("ob-weight").value);
  const h = Number(document.getElementById("ob-height").value);
  const targetW = Number(document.getElementById("ob-target-weight").value);
  const targetD = document.getElementById("ob-target-date").value;
  const wAlert = document.getElementById("ob-weight-alert");
  const dAlert = document.getElementById("ob-date-alert");

  if (targetW && h) {
    const wCheck = HealthCalc.validateTargetWeight(targetW, h, obData.goal, curW);
    if (!wCheck.valid) {
      if (wCheck.blockSubmit) {
        wAlert.classList.remove("hidden");
        wAlert.innerHTML = `<div>${wCheck.message}</div>`;
      } else if (!obData.ignoreWeightWarning) {
        wAlert.classList.remove("hidden");
        wAlert.innerHTML = `
          <div>${wCheck.message}</div>
          <div class="grid-2 mt-1">
            <button type="button" class="btn btn-sm btn-primary" id="btn-accept-w">Usar ${wCheck.suggested.toFixed(1)} kg</button>
            <button type="button" class="btn btn-sm btn-secondary" id="btn-keep-w">Manter ${targetW} kg</button>
          </div>
        `;
        document.getElementById("btn-accept-w").onclick = () => {
          document.getElementById("ob-target-weight").value = wCheck.suggested.toFixed(1);
          wAlert.classList.add("hidden");
          validateGoalInputs();
        };
        document.getElementById("btn-keep-w").onclick = () => {
          obData.ignoreWeightWarning = true;
          wAlert.classList.add("hidden");
        };
      } else {
        wAlert.classList.add("hidden");
      }
    } else {
      wAlert.classList.add("hidden");
    }
  } else {
    wAlert.classList.add("hidden");
  }

  if (targetW && targetD && !obData.ignoreDateWarning) {
    const dCheck = HealthCalc.validateTargetDate(curW, targetW, targetD, obData.goal);
    if (!dCheck.valid) {
      dAlert.classList.remove("hidden");
      dAlert.innerHTML = `
        <div>${dCheck.message}</div>
        <div class="grid-2 mt-1">
          <button type="button" class="btn btn-sm btn-primary" id="btn-accept-d">Usar data sugerida</button>
          <button type="button" class="btn btn-sm btn-secondary" id="btn-keep-d">Manter minha data</button>
        </div>
      `;
      document.getElementById("btn-accept-d").onclick = () => {
        document.getElementById("ob-target-date").value = dCheck.suggestedDate;
        dAlert.classList.add("hidden");
      };
      document.getElementById("btn-keep-d").onclick = () => {
        obData.ignoreDateWarning = true;
        dAlert.classList.add("hidden");
      };
    } else {
      dAlert.classList.add("hidden");
    }
  } else {
    dAlert.classList.add("hidden");
  }
}

function bindAuthEvents(container) {
  container.querySelectorAll("[data-view]").forEach(btn => {
    btn.addEventListener("click", () => switchAuthView(btn.dataset.view));
  });

  document.getElementById("view-login").addEventListener("submit", async e => {
    e.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) toast("E-mail ou senha inválidos.");
  });

  document.getElementById("view-signup").addEventListener("submit", async e => {
    e.preventDefault();
    const name = document.getElementById("signup-name").value.trim();
    const email = document.getElementById("signup-email").value.trim();
    const p1 = document.getElementById("signup-pass1").value;
    const p2 = document.getElementById("signup-pass2").value;

    if (p1 !== p2) return toast("As senhas não coincidem.");

    const { data, error } = await supabase.auth.signUp({
      email,
      password: p1,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: name }
      }
    });

    if (error) return toast(error.message);
    if (!data.session) {
      document.getElementById("verify-email-display").textContent = email;
      switchAuthView("verify-email");
    }
  });

  document.querySelectorAll("#ob-sex-grid .option-card").forEach(card => {
    card.addEventListener("click", () => {
      obData.sex = card.dataset.sex;
      document.querySelectorAll("#ob-sex-grid .option-card").forEach(c => {
        c.classList.remove("active");
        const indicator = c.querySelector(".sex-indicator");
        if (indicator) indicator.innerHTML = '<i data-lucide="circle"></i>';
      });
      card.classList.add("active");
      const activeIndicator = card.querySelector(".sex-indicator");
      if (activeIndicator) activeIndicator.innerHTML = '<i data-lucide="check-circle-2"></i>';
      refreshIcons();
    });
  });

  document.getElementById("btn-to-step-3").addEventListener("click", () => switchAuthView("step-3"));

  const updateBmi = () => {
    const h = Number(document.getElementById("ob-height").value);
    const w = Number(document.getElementById("ob-weight").value);
    const card = document.getElementById("ob-bmi-card");
    if (!h || !w) return card.classList.add("hidden");

    const bmi = HealthCalc.calculateBMI(w, h);
    card.classList.remove("hidden");
    document.getElementById("ob-bmi-val").textContent = bmi.value;
    const badge = document.getElementById("ob-bmi-badge");
    badge.textContent = bmi.label;
    badge.className = `badge ${bmi.badge}`;
    document.getElementById("ob-bmi-dot").style.left = `${bmi.percent}%`;
  };
  document.getElementById("ob-height").addEventListener("input", updateBmi);
  document.getElementById("ob-weight").addEventListener("input", updateBmi);

  document.getElementById("btn-to-step-4").addEventListener("click", () => {
    const h = Number(document.getElementById("ob-height").value);
    const w = Number(document.getElementById("ob-weight").value);
    if (!h || !w) return toast("Informe altura e peso atual.");
    updateMetabolicPreview();
    switchAuthView("step-4");
  });

  document.querySelectorAll("#ob-activity-list .option-card").forEach(card => {
    card.addEventListener("click", () => {
      obData.activity = Number(card.dataset.val);
      document.querySelectorAll("#ob-activity-list .option-card").forEach(c => c.classList.remove("active"));
      card.classList.add("active");
      updateMetabolicPreview();
    });
  });

  document.querySelectorAll("#ob-goal-grid .option-card").forEach(card => {
    card.addEventListener("click", () => {
      obData.goal = card.dataset.goal;
      obData.ignoreWeightWarning = false;
      obData.ignoreDateWarning = false;
      document.querySelectorAll("#ob-goal-grid .option-card").forEach(c => c.classList.remove("active"));
      card.classList.add("active");
      document.getElementById("ob-goal-details").classList.toggle("hidden", obData.goal === "maintain");
      validateGoalInputs();
    });
  });

  document.getElementById("ob-target-weight").addEventListener("input", () => {
    obData.ignoreWeightWarning = false;
    validateGoalInputs();
  });
  document.getElementById("ob-target-date").addEventListener("change", () => {
    obData.ignoreDateWarning = false;
    validateGoalInputs();
  });

  document.getElementById("btn-finish-ob").addEventListener("click", async () => {
    const birth = `${document.getElementById("ob-year").value}-${document.getElementById("ob-month").value}-${document.getElementById("ob-day").value}`;
    const height = Number(document.getElementById("ob-height").value);
    const weight = Number(document.getElementById("ob-weight").value);
    const rawTarget = Number(document.getElementById("ob-target-weight").value);

    if (obData.goal !== "maintain") {
      if (!rawTarget) return toast("Informe o peso desejado.");
      if (obData.goal === "gain" && rawTarget <= weight) {
        validateGoalInputs();
        return toast(`Para ganhar peso, informe um valor maior que ${weight} kg.`);
      }
      if (obData.goal === "lose" && rawTarget >= weight) {
        validateGoalInputs();
        return toast(`Para perder peso, informe um valor menor que ${weight} kg.`);
      }
    }

    const targetWeight = obData.goal === "maintain" ? weight : rawTarget;
    const targetDate = obData.goal === "maintain"
      ? null
      : document.getElementById("ob-target-date").value || null;

    const fullName = store.user.user_metadata?.full_name || store.profile?.full_name || "Usuário";

    const { data, error } = await supabase
      .from("profiles")
      .upsert({
        id: store.user.id,
        full_name: fullName,
        birth_date: birth,
        sex: obData.sex,
        height_cm: height,
        initial_weight_kg: weight,
        current_weight_kg: weight,
        target_weight_kg: targetWeight,
        activity_level: obData.activity,
        goal: obData.goal,
        target_date: targetDate,
        onboarding_completed: true
      })
      .select()
      .single();

    if (error) {
      console.error("Erro Supabase profiles:", error);
      return toast(`Erro ao salvar: ${error.message}`);
    }

    await supabase.from("weight_logs").insert({
      user_id: store.user.id,
      weight_kg: weight,
      tag: "Em jejum"
    });

    store.profile = data;
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("main-app").classList.remove("hidden");
    store.navigate("dashboard");
  });
}
