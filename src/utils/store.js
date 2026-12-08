export const store = {
  user: null,
  profile: null,
  currentPage: "dashboard",
  selectedDate: new Date().toISOString().split("T")[0],
  activeWorkout: JSON.parse(localStorage.getItem("hc_active_workout") || "null"),
  restTimerId: null,
  restRemaining: 0,
  navigate: null,

  saveActiveWorkout() {
    if (this.activeWorkout) {
      localStorage.setItem("hc_active_workout", JSON.stringify(this.activeWorkout));
    } else {
      localStorage.removeItem("hc_active_workout");
    }
  }
};