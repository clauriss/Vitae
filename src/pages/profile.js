import { supabase } from "../services/supabase.js";
import { store } from "../utils/store.js";
import { toast, openModal, closeModal, getTheme, applyTheme, renderThemeToggleBtn, refreshIcons } from "../utils/ui.js";

export function renderProfile() {
  const p = store.profile;
  const container = document.getElementById("page-content");
  const currentTheme = getTheme();

  container.innerHTML = `
    <div class="page-header">
      <div>
        <div class="subtitle">Preferências e dados</div>
        <h1>Meu Perfil</h1>
      </div>
      <div class="header-actions">
        ${renderThemeToggleBtn()}
      </div>
    </div>

    <!-- Aparência do Aplicativo -->
    <div class="card">
      <h3>Aparência do aplicativo</h3>
      <div class="grid-2 mt-1">
        <div class="option-card ${currentTheme === "light" ? "active" : ""}" data-set-theme="light">
          <div style="display:flex;align-items:center;gap:8px">
            <i data-lucide="sun" width="17"></i>
            <strong>Modo Claro</strong>
          </div>
          <span class="badge ${currentTheme === "light" ? "badge-ok" : "badge-info"}">${currentTheme === "light" ? "Ativo" : "Selecionar"}</span>
        </div>
        <div class="option-card ${currentTheme === "dark" ? "active" : ""}" data-set-theme="dark">
          <div style="display:flex;align-items:center;gap:8px">
            <i data-lucide="moon" width="17"></i>
            <strong>Modo Escuro</strong>
          </div>
          <span class="badge ${currentTheme === "dark" ? "badge-ok" : "badge-info"}">${currentTheme === "dark" ? "Ativo" : "Selecionar"}</span>
        </div>
      </div>
    </div>

    <form class="card" id="profile-form">
      <h3>Dados biométricos e metas</h3>
      <div class="form-group mt-2"><label>Nome completo</label><input id="p-name" value="${p.full_name}" required /></div>
      <div class="grid-2">
        <div class="form-group"><label>Data de nascimento</label><input type="date" id="p-birth" value="${p.birth_date || ""}" required /></div>
        <div class="form-group">
          <label>Sexo biológico</label>
          <select id="p-sex">
            <option value="F" ${p.sex === "F" ? "selected" : ""}>Feminino</option>
            <option value="M" ${p.sex === "M" ? "selected" : ""}>Masculino</option>
          </select>
        </div>
        <div class="form-group"><label>Altura (cm)</label><input type="number" id="p-height" value="${p.height_cm}" required /></div>
        <div class="form-group"><label>Peso atual (kg)</label><input type="number" step="0.1" id="p-weight" value="${p.current_weight_kg}" required /></div>
        <div class="form-group"><label>Peso meta (kg)</label><input type="number" step="0.1" id="p-target" value="${p.target_weight_kg}" required /></div>
        <div class="form-group"><label>Data meta</label><input type="date" id="p-date" value="${p.target_date || ""}" /></div>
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
      <button type="submit" class="btn btn-primary btn-block">Salvar alterações</button>
    </form>

    <div class="card">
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

  document.getElementById("profile-form").addEventListener("submit", async e => {
    e.preventDefault();
    const { data, error } = await supabase
      .from("profiles")
      .update({
        full_name: document.getElementById("p-name").value.trim(),
        birth_date: document.getElementById("p-birth").value,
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
    toast("Informações atualizadas e metas recalculadas.");
  });

  document.getElementById("btn-logout").addEventListener("click", () => supabase.auth.signOut());

  document.getElementById("btn-delete-account").addEventListener("click", () => {
    openModal(`
      <h3>Excluir Conta</h3>
      <p class="subtitle mt-1">Essa ação apagará permanentemente seu perfil, pesagens, refeições e treinos.</p>
      <div class="grid-2 mt-2">
        <button class="btn btn-secondary" id="btn-cancel-del">Cancelar</button>
        <button class="btn btn-danger" id="btn-confirm-del">Excluir tudo</button>
      </div>
    `, body => {
      body.querySelector("#btn-cancel-del").addEventListener("click", closeModal);
      body.querySelector("#btn-confirm-del").addEventListener("click", async () => {
        const { error } = await supabase.rpc("delete_own_account");
        closeModal();
        if (error) return toast("Erro ao excluir conta.");
        await supabase.auth.signOut();
      });
    });
  });

  refreshIcons();
}
