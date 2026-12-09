export const HealthCalc = {
  getAge(birthDateStr) {
    if (!birthDateStr) return 25;
    const today = new Date();
    const birth = new Date(`${birthDateStr}T00:00:00`);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return Math.max(12, age);
  },

  calculateBMI(weightKg, heightCm) {
    if (!weightKg || !heightCm) {
      return { value: 0, label: "-", badge: "badge-info", percent: 0 };
    }
    const h = heightCm / 100;
    const bmi = weightKg / (h * h);
    let label = "Saudável";
    let badge = "badge-ok";

    if (bmi < 18.5) {
      label = "Abaixo do peso";
      badge = "badge-info";
    } else if (bmi < 25) {
      label = "Saudável";
      badge = "badge-ok";
    } else if (bmi < 30) {
      label = "Sobrepeso";
      badge = "badge-warn";
    } else {
      label = "Obesidade";
      badge = "badge-danger";
    }

    const percent = Math.min(100, Math.max(0, ((bmi - 15) / 20) * 100));
    return { value: Number(bmi.toFixed(1)), label, badge, percent };
  },

  validateTargetWeight(targetWeight, heightCm, goal, currentWeight = null) {
    if (goal === "gain" && currentWeight && targetWeight <= currentWeight) {
      return {
        valid: false,
        blockSubmit: true,
        message: `Seu objetivo é ganhar peso, mas ${targetWeight} kg é menor ou igual ao seu peso atual (${currentWeight} kg). Por favor, informe um valor maior.`
      };
    }

    if (goal === "lose" && currentWeight && targetWeight >= currentWeight) {
      return {
        valid: false,
        blockSubmit: true,
        message: `Seu objetivo é perder peso, mas ${targetWeight} kg é maior ou igual ao seu peso atual (${currentWeight} kg). Por favor, informe um valor menor.`
      };
    }

    const h = heightCm / 100;
    const targetBmi = targetWeight / (h * h);

    if (goal === "lose" && targetBmi < 18.5) {
      const suggested = Math.ceil(18.5 * h * h * 10) / 10;
      return {
        valid: false,
        suggested,
        message: `O peso desejado (${targetWeight} kg) gera IMC ${targetBmi.toFixed(1)} (abaixo do saudável). O mínimo saudável para sua altura é ${suggested.toFixed(1)} kg (IMC 18.5).`
      };
    }

    if (goal === "gain" && targetBmi > 24.9) {
      const suggested = Math.floor(24.9 * h * h * 10) / 10;
      return {
        valid: false,
        suggested,
        message: `O peso desejado (${targetWeight} kg) gera IMC ${targetBmi.toFixed(1)} (acima do saudável). O máximo saudável para sua altura é ${suggested.toFixed(1)} kg (IMC 24.9).`
      };
    }

    return { valid: true };
  },

  validateTargetDate(currentWeight, targetWeight, targetDateStr, goal) {
    if (!targetDateStr || goal === "maintain") return { valid: true };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${targetDateStr}T00:00:00`);
    const days = Math.round((target - today) / 86400000);
    const diff = Math.abs(currentWeight - targetWeight);
    if (diff === 0) return { valid: true };

    const safeWeeklyRate = goal === "lose" ? 0.75 : 0.45;
    const maxWeeklyRate = goal === "lose" ? 1.0 : 0.6;
    const minDays = Math.ceil((diff / maxWeeklyRate) * 7);
    const idealDays = Math.ceil((diff / safeWeeklyRate) * 7);

    if (days < minDays) {
      const suggestedDate = new Date(today.getTime() + idealDays * 86400000);
      const iso = suggestedDate.toISOString().split("T")[0];
      const br = suggestedDate.toLocaleDateString("pt-BR");
      return {
        valid: false,
        suggestedDate: iso,
        message: `Prazo muito curto para variar ${diff.toFixed(1)} kg com segurança. Sugerimos como data meta: ${br}.`
      };
    }

    return { valid: true };
  },

  calculateMetabolics(profile) {
    const weight = Number(profile.current_weight_kg) || 70;
    const height = Number(profile.height_cm) || 170;
    const age = this.getAge(profile.birth_date);
    const factor = Number(profile.activity_level) || 1.2;

    const base = 10 * weight + 6.25 * height - 5 * age;
    const tmb = Math.round(profile.sex === "F" ? base - 161 : base + 5);
    const tdee = Math.round(tmb * factor);

    let dailyCalorieGoal = tdee;
    if (profile.goal === "lose") {
      let deficit = 500;
      if (profile.target_date && profile.target_weight_kg) {
        const days = Math.max(14, Math.round((new Date(profile.target_date) - new Date()) / 86400000));
        const totalKcalDiff = Math.max(0, (weight - Number(profile.target_weight_kg)) * 7700);
        deficit = Math.min(900, Math.max(250, Math.round(totalKcalDiff / days)));
      }
      const floor = profile.sex === "F" ? 1200 : 1500;
      dailyCalorieGoal = Math.max(floor, tdee - deficit);
    } else if (profile.goal === "gain") {
      dailyCalorieGoal = tdee + 350;
    }

    const protein = Math.round(weight * (profile.goal === "lose" ? 1.9 : 1.6));
    const fat = Math.round(weight * 0.8);
    const remainingKcal = Math.max(200, dailyCalorieGoal - (protein * 4 + fat * 9));
    const carbs = Math.round(remainingKcal / 4);
    const fiber = Math.round((dailyCalorieGoal / 1000) * 14);
    const waterMl = Math.round(weight * 35);

    return { tmb, tdee, dailyCalorieGoal, protein, carbs, fat, fiber, waterMl };
  },

  calculateWorkoutCalories({ weightKg, durationMin, totalVolumeKg, cardio }) {
    const w = Number(weightKg) || 70;
    const mins = Math.max(1, Number(durationMin) || 1);
    const strengthKcal = ((5.0 * 3.5 * w) / 200) * mins + totalVolumeKg * 0.012;

    let cardioKcal = 0;
    if (cardio?.type === "esteira") {
      const speedMMin = (Number(cardio.speed) * 1000) / 60;
      const grade = Number(cardio.incline || 0) / 100;
      const vo2 = Number(cardio.speed) > 6.4
        ? 3.5 + 0.2 * speedMMin + 0.9 * speedMMin * grade
        : 3.5 + 0.1 * speedMMin + 1.8 * speedMMin * grade;
      cardioKcal = ((vo2 * w) / 200) * Number(cardio.minutes);
    } else if (cardio?.type === "caminhada") {
      const hours = Number(cardio.minutes) / 60;
      const speedKmh = hours > 0 ? Number(cardio.distance) / hours : 4.5;
      const speedMMin = (speedKmh * 1000) / 60;
      const vo2 = 3.5 + 0.1 * speedMMin;
      cardioKcal = ((vo2 * w) / 200) * Number(cardio.minutes);
    }

    return Math.round(strengthKcal + cardioKcal);
  }
};
