import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import {
  toast,
  openModal,
  closeModal,
  getTheme,
  applyTheme,
  renderThemeToggleBtn,
  refreshIcons,
  openIOSDateModal,
  formatPrettyDateBR,
  withButtonLoader
} from "../utils/ui.js";

export function renderProfile() {
  const p = store.profile;
  const container = document.getElementById("page-content");
  const currentTheme = getTheme();
  const currentSex = p.sex || "F";

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="subtitle">Preferências e medidas</div>
        <h1>Meu Perfil</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
      </div>
    </div>

    <!-- Aparência do Aplicativo -->
    <div class="card stagger-item" style="--stagger:0">
      <h3>Aparência</h3>
      <div class="grid-2 mt-1">
        <div class="option-card ${currentTheme === "light" ? "active" : ""}" data-set-theme="light">
          <div style="display:flex;align-items:center;gap:8px">
            <i data-lucide="sun" width="17"></i>
            <strong>Modo Claro</strong>
          </div>
          <span class="badge ${currentTheme === "light" ? "badge-ok" : "badge-info"}">${currentTheme === "light" ? "Ativo" : "Usar"}</span>
        </div>
        <div class="option-card ${currentTheme === "dark" ? "active" : ""}" data-set-theme="dark">
          <div style="display:flex;align-items:center;gap:8px">
            <i data-lucide="moon" width="17"></i>
            <strong>Modo Escuro</strong>
          </div>
          <span class="badge ${currentTheme === "dark" ? "badge-ok" : "badge-info"}">${currentTheme === "dark" ? "Ativo" : "Usar"}</span>
        </div>
      </div>
    </div>

    <form class="card stagger-item" style="--stagger:1" id="profile-form">
      <h3>Medidas e Objetivo</h3>
      <div class="form-group mt-2"><label>Nome completo</label><input id="p-name" value="${p.full_name}" required /></div>
      <div class="grid-2">
        <div class="form-group">
          <label>Data de nascimento</label>
          <button type="button" class="ios-date-trigger" id="btn-p-birth">
            <span id="p-birth-label" class="${p.birth_date ? "" : "text-muted"}">${p.birth_date ? formatPrettyDateBR(p.birth_date) : "Selecionar"}</span>
            <i data-lucide="calendar" width="16"></i>
          </button>
          <input type="hidden" id="p-birth" value="${p.birth_date || ""}" />
        </div>
        <div class="form-group">
          <label>Sexo biológico</label>
          <input type="hidden" id="p-sex" value="${currentSex}" />
          <div class="ios-segmented" id="p-sex-segmented">
            <button type="button" class="ios-segmented-btn ${currentSex === "F" ? "active" : ""}" data-sex-val="F">
              Feminino
            </button>
            <button type="button" class="ios-segmented-btn ${currentSex === "M" ? "active" : ""}" data-sex-val="M">
              Masculino
            </button>
          </div>
        </div>
        <div class="form-group"><label>Altura (cm)</label><input type="number" id="p-height" value="${p.height_cm}" required /></div>
        <div class="form-group"><label>Peso atual (kg)</label><input type="number" step="0.1" id="p-weight" value="${p.current_weight_kg}" required /></div>
        <div class="form-group"><label>Peso meta (kg)</label><input type="number" step="0.1" id="p-target" value="${p.target_weight_kg}" required /></div>
        <div class="form-group">
          <label>Data meta</label>
          <button type="button" class="ios-date-trigger" id="btn-p-date">
            <span id="p-date-label" class="${p.target_date ? "" : "text-muted"}">${p.target_date ? formatPrettyDateBR(p.target_date) : "Opcional"}</span>
            <i data-lucide="calendar" width="16"></i>
          </button>
          <input type="hidden" id="p-date" value="${p.target_date || ""}" />
        </div>
      </div>
      <div class="form-group">
        <label>Objetivo</label>
        <select id="p-goal">
          <option value="lose" ${p.goal === "lose" ? "selected" : ""}>Perder peso</option>
          <option value="maintain" ${p.goal === "maintain" ? "selected" : ""}>Manter peso</option>
          <option value="gain" ${p.goal === "gain" ? "selected" : ""}>Ganhar peso</option>
        </select>
      </div>
      <div class="form-group">
        <label>Nível de atividade</label>
        <select id="p-act">
          <option value="1.2" ${Number(p.activity_level) === 1.2 ? "selected" : ""}>Sedentário (1.2)</option>
          <option value="1.375" ${Number(p.activity_level) === 1.375 ? "selected" : ""}>Levemente ativo (1.375)</option>
          <option value="1.55" ${Number(p.activity_level) === 1.55 ? "selected" : ""}>Moderadamente ativo (1.55)</option>
          <option value="1.725" ${Number(p.activity_level) === 1.725 ? "selected" : ""}>Muito ativo (1.725)</option>
        </select>
      </div>
      <button type="submit" class="btn btn-primary btn-block" id="btn-save-profile">Salvar alterações</button>
    </form>

    <div class="card stagger-item" style="--stagger:2">
      <button class="btn btn-secondary btn-block" id="btn-logout">
        <i data-lucide="log-out" width="16"></i> Sair da conta
      </button>
      <button class="btn btn-danger btn-block mt-1" id="btn-delete-account">
        <i data-lucide="trash-2" width="16"></i> Excluir minha conta
      </button>
    </div>
  `;

  container.querySelectorAll("[data-set-theme]").forEach(card => {
    card.addEventListener("click", () => {
      applyTheme(card.dataset.setTheme);
      renderProfile();
    });
  });

  container.querySelectorAll("#p-sex-segmented .ios-segmented-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.sexVal;
      document.getElementById("p-sex").value = val;
      container.querySelectorAll("#p-sex-segmented .ios-segmented-btn").forEach(b => {
        b.classList.toggle("active", b.dataset.sexVal === val);
      });
    });
  });

  document.getElementById("btn-p-birth").addEventListener("click", () => {
    const curYear = new Date().getFullYear();
    openIOSDateModal({
      title: "Data de nascimento",
      value: document.getElementById("p-birth").value || "2002-06-15",
      minYear: 1935,
      maxYear: curYear - 12,
      onConfirm: iso => {
        document.getElementById("p-birth").value = iso;
        const lbl = document.getElementById("p-birth-label");
        lbl.textContent = formatPrettyDateBR(iso);
        lbl.classList.remove("text-muted");
      }
    });
  });

  document.getElementById("btn-p-date").addEventListener("click", () => {
    const curYear = new Date().getFullYear();
    openIOSDateModal({
      title: "Data meta",
      value: document.getElementById("p-date").value || new Date().toISOString().split("T")[0],
      minYear: curYear - 1,
      maxYear: curYear + 5,
      onConfirm: iso => {
        document.getElementById("p-date").value = iso;
        const lbl = document.getElementById("p-date-label");
        lbl.textContent = formatPrettyDateBR(iso);
        lbl.classList.remove("text-muted");
      }
    });
  });

  document.getElementById("profile-form").addEventListener("submit", e => {
    e.preventDefault();
    const saveBtn = document.getElementById("btn-save-profile");
    withButtonLoader(saveBtn, async () => {
      const birthDate = document.getElementById("p-birth").value;
      if (!birthDate) return toast("Informe a data de nascimento.");

      const { data, error } = await supabase
        .from("profiles")
        .update({
          full_name: document.getElementById("p-name").value.trim(),
          birth_date: birthDate,
          sex: document.getElementById("p-sex").value,
          height_cm: Number(document.getElementById("p-height").value),
          current_weight_kg: Number(document.getElementById("p-weight").value),
          target_weight_kg: Number(document.getElementById("p-target").value),
          target_date: document.getElementById("p-date").value || null,
          goal: document.getElementById("p-goal").value,
          activity_level: Number(document.getElementById("p-act").value)
        })
        .eq("id", store.user.id)
        .select()
        .single();

      if (error) return toast("Erro ao salvar perfil.");
      store.profile = data;
      toast("Perfil atualizado.");
    });
  });

  document.getElementById("btn-logout").addEventListener("click", () => supabase.auth.signOut());

  document.getElementById("btn-delete-account").addEventListener("click", () => {
    openModal(`
      <h3>Excluir Conta</h3>
      <p class="subtitle mt-1">Essa ação apagará permanentemente seus dados, pesagens, refeições e treinos.</p>
      <div class="grid-2 mt-2">
        <button class="btn btn-secondary" id="btn-cancel-del">Cancelar</button>
        <button class="btn btn-danger" id="btn-confirm-del">Excluir tudo</button>
      </div>
    `, body => {
      body.querySelector("#btn-cancel-del").addEventListener("click", closeModal);
      const delBtn = body.querySelector("#btn-confirm-del");
      delBtn.addEventListener("click", () => withButtonLoader(delBtn, async () => {
        const { error } = await supabase.rpc("delete_own_account");
        closeModal();
        if (error) return toast("Erro ao excluir conta.");
        await supabase.auth.signOut();
      }));
    });
  });

  refreshIcons();
}
