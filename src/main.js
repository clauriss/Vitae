import "./styles.css";
import { supabase } from "./services/supabase.js";
import { store } from "./utils/store.js";
import { initTheme, toggleTheme, closeModal, refreshIcons, initMotionSystem } from "./utils/ui.js";
import { renderAuthScreen } from "./pages/auth.js";
import { renderDashboard } from "./pages/dashboard.js";
import { renderWeight } from "./pages/weight.js";
import { renderNutrition } from "./pages/nutrition.js";
import { renderWorkouts } from "./pages/workouts.js";
import { renderProfile } from "./pages/profile.js";

initTheme();
initMotionSystem();

function navigate(page) {
  store.currentPage = page;
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.nav === page);
  });

  if (page === "dashboard") renderDashboard();
  if (page === "weight") renderWeight();
  if (page === "nutrition") renderNutrition();
  if (page === "workouts") renderWorkouts();
  if (page === "profile") renderProfile();
}

store.navigate = navigate;

async function handleAuthenticatedUser(user) {
  store.user = user;
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  store.profile = profile;

  if (!profile || !profile.onboarding_completed) {
    document.getElementById("main-app").classList.add("hidden");
    document.getElementById("auth-screen").classList.remove("hidden");
    renderAuthScreen("step-2");
  } else {
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("main-app").classList.remove("hidden");
    navigate("dashboard");
  }
}

async function bootstrap() {
  document.getElementById("auth-screen").classList.remove("hidden");
  renderAuthScreen("landing");
  refreshIcons();

  document.addEventListener("click", e => {
    const themeBtn = e.target.closest("[data-toggle-theme]");
    if (themeBtn) {
      toggleTheme();
      if (store.user && store.profile?.onboarding_completed) {
        navigate(store.currentPage);
      } else {
        document.querySelectorAll("[data-toggle-theme]").forEach(btn => {
          const isDark = document.documentElement.getAttribute("data-theme") === "dark";
          btn.innerHTML = `<i data-lucide="${isDark ? "sun" : "moon"}" width="16"></i><span>${isDark ? "Claro" : "Escuro"}</span>`;
        });
        refreshIcons();
      }
    }
  });

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => navigate(btn.dataset.nav));
  });

  document.getElementById("modal-backdrop").addEventListener("click", e => {
    if (e.target.id === "modal-backdrop") closeModal();
  });

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) {
      await handleAuthenticatedUser(session.user);
    }
  } catch (err) {
    console.error("Erro ao verificar sessão:", err);
  }

  supabase.auth.onAuthStateChange(async (event, session) => {
    if ((event === "SIGNED_IN" || event === "USER_UPDATED") && session?.user) {
      if (!store.user || store.user.id !== session.user.id) {
        await handleAuthenticatedUser(session.user);
      }
    } else if (event === "SIGNED_OUT") {
      store.user = null;
      store.profile = null;
      document.getElementById("main-app").classList.add("hidden");
      document.getElementById("auth-screen").classList.remove("hidden");
      renderAuthScreen("landing");
    }
  });
}

bootstrap();
