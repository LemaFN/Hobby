(() => {
  // Smartphone-Modelle mit physikalischen Eigenschaften
  const MODELS = {
    note: {
      name: "Note 7 Pro",
      threshold: 87.0,
      hasStylus: true,
      cssClass: "model-note",
      dissipation: 0.055,
      maxCpuHeat: 64.0
    },
    flagship: {
      name: "Titan Pro",
      threshold: 95.0,
      hasStylus: false,
      cssClass: "model-flagship",
      dissipation: 0.068,
      maxCpuHeat: 58.0
    },
    gaming: {
      name: "ROG Vapor",
      threshold: 102.0,
      hasStylus: false,
      cssClass: "model-gaming",
      dissipation: 0.082,
      maxCpuHeat: 55.0
    },
    fold: {
      name: "Flip Z",
      threshold: 84.0,
      hasStylus: false,
      cssClass: "model-fold",
      dissipation: 0.046,
      maxCpuHeat: 68.0
    }
  };

  // Simulationszustand
  const state = {
    modelKey: "note",
    coreTemp: 24.0,
    targetCpu: 20,
    effectiveCpu: 20,
    ambientTemp: 22,
    throttling: true,
    fastCharge: false,
    directSun: false,
    thickCase: false,
    fanActive: false,
    exploded: false,
    soundEnabled: true,
    history: Array(90).fill(24.0),
    particles: []
  };

  // DOM-Elemente
  const el = {
    modelSelect: document.getElementById("model-select"),
    cpuSlider: document.getElementById("cpu-slider"),
    cpuSliderVal: document.getElementById("cpu-slider-val"),
    ambientSlider: document.getElementById("ambient-slider"),
    ambientSliderVal: document.getElementById("ambient-slider-val"),
    toggleThrottling: document.getElementById("toggle-throttling"),
    toggleFastCharge: document.getElementById("toggle-fastcharge"),
    toggleSun: document.getElementById("toggle-sun"),
    toggleCase: document.getElementById("toggle-case"),
    coolFanBtn: document.getElementById("cool-fan-btn"),
    coolIceBtn: document.getElementById("cool-ice-btn"),
    resetBtn: document.getElementById("reset-btn"),
    soundToggle: document.getElementById("sound-toggle"),
    statusBadge: document.getElementById("status-badge"),
    deviceWrapper: document.getElementById("device-wrapper"),
    phoneBody: document.getElementById("phone-body"),
    stylus: document.getElementById("stylus"),
    screenModelLabel: document.getElementById("screen-model-label"),
    screenTempVal: document.getElementById("screen-temp-val"),
    screenStateText: document.getElementById("screen-state-text"),
    screenCpuBar: document.getElementById("screen-cpu-bar"),
    screenVoltBar: document.getElementById("screen-volt-bar"),
    screenGlow: document.getElementById("screen-glow"),
    thermalWarning: document.getElementById("thermal-warning"),
    batteryBulge: document.getElementById("battery-bulge"),
    ambientOverlay: document.getElementById("ambient-overlay"),
    thermoMercury: document.getElementById("thermo-mercury"),
    thermoBulb: document.getElementById("thermo-bulb"),
    thermoThresholdLine: document.getElementById("thermo-threshold-line"),
    thermoThreshLabel: document.getElementById("thermo-thresh-label"),
    valTemp: document.getElementById("val-temp"),
    valThreshold: document.getElementById("val-threshold"),
    valEffCpu: document.getElementById("val-eff-cpu"),
    valWatt: document.getElementById("val-watt"),
    valBattery: document.getElementById("val-battery"),
    valEqTemp: document.getElementById("val-eq-temp"),
    fxCanvas: document.getElementById("fx-canvas"),
    chartCanvas: document.getElementById("telemetry-chart")
  };

  const fxCtx = el.fxCanvas.getContext("2d");
  const chartCtx = el.chartCanvas.getContext("2d");

  // Web Audio Synthesizer für Soundeffekte (ohne externe Audiodateien)
  let audioCtx = null;
  function playTone(type) {
    if (!state.soundEnabled) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();

      const now = audioCtx.currentTime;
      if (type === "explosion") {
        // Weißes Rauschen + tiefer Bass-Drop
        const bufferSize = audioCtx.sampleRate * 1.1;
        const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.25));
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buffer;

        const filter = audioCtx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(900, now);
        filter.frequency.exponentialRampToValueAtTime(60, now + 1.0);

        noise.connect(filter);
        filter.connect(audioCtx.destination);
        noise.start(now);
      } else if (type === "spark") {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1400 + Math.random() * 900, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (type === "ice") {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.exponentialRampToValueAtTime(1600, now + 0.22);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.22);
      }
    } catch (e) {
      // Audio-Fallback falls Browser blockiert
    }
  }

  // Partikelsystem (Rauch, Funken, Explosion, Eisnebel)
  function spawnParticle(type, count = 1) {
    const cx = el.fxCanvas.width / 2;
    const cy = el.fxCanvas.height / 2;

    for (let i = 0; i < count; i++) {
      if (type === "smoke") {
        state.particles.push({
          type: "smoke",
          x: cx + (Math.random() - 0.5) * 70,
          y: cy + (Math.random() - 0.5) * 90,
          vx: (Math.random() - 0.5) * 0.7,
          vy: -1.1 - Math.random() * 1.2,
          size: 10 + Math.random() * 14,
          alpha: 0.55,
          life: 1.0,
          decay: 0.012 + Math.random() * 0.01
        });
      } else if (type === "spark") {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 4.5;
        state.particles.push({
          type: "spark",
          x: cx + (Math.random() - 0.5) * 60,
          y: cy + (Math.random() - 0.5) * 80,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 2.5 + Math.random() * 2,
          alpha: 1.0,
          life: 1.0,
          decay: 0.04 + Math.random() * 0.03
        });
      } else if (type === "explosion") {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2 + Math.random() * 9;
        state.particles.push({
          type: Math.random() > 0.35 ? "fire" : "smoke",
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 60,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 14 + Math.random() * 24,
          alpha: 1.0,
          life: 1.0,
          decay: 0.015 + Math.random() * 0.015
        });
      } else if (type === "ice") {
        state.particles.push({
          type: "ice",
          x: cx + (Math.random() - 0.5) * 120,
          y: cy + (Math.random() - 0.5) * 180,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 0.6 + Math.random() * 1.2,
          size: 6 + Math.random() * 10,
          alpha: 0.7,
          life: 1.0,
          decay: 0.025
        });
      }
    }
  }

  function updateAndRenderParticles() {
    fxCtx.clearRect(0, 0, el.fxCanvas.width, el.fxCanvas.height);

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;

      if (p.type === "spark") {
        p.vy += 0.18; // Schwerkraft für Funken
      } else if (p.type === "smoke") {
        p.size += 0.25;
      }

      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }

      fxCtx.save();
      fxCtx.globalAlpha = Math.max(0, p.life * p.alpha);

      if (p.type === "smoke") {
        fxCtx.fillStyle = "#64748b";
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fxCtx.fill();
      } else if (p.type === "spark") {
        fxCtx.fillStyle = "#fde047";
        fxCtx.shadowColor = "#f97316";
        fxCtx.shadowBlur = 8;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fxCtx.fill();
      } else if (p.type === "fire") {
        fxCtx.fillStyle = p.life > 0.5 ? "#f97316" : "#ef4444";
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fxCtx.fill();
      } else if (p.type === "ice") {
        fxCtx.fillStyle = "#bae6fd";
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.restore();
    }
  }

  // Live-Telemetrie-Chart zeichnen
  function renderChart() {
    const w = el.chartCanvas.width;
    const h = el.chartCanvas.height;
    const model = MODELS[state.modelKey];

    chartCtx.clearRect(0, 0, w, h);

    const minT = -15;
    const maxT = 115;
    const mapY = (t) => h - ((t - minT) / (maxT - minT)) * h;

    // Gitterlinien
    chartCtx.strokeStyle = "rgba(148, 163, 184, 0.12)";
    chartCtx.lineWidth = 1;
    [0, 40, 80].forEach((deg) => {
      const y = mapY(deg);
      chartCtx.beginPath();
      chartCtx.moveTo(0, y);
      chartCtx.lineTo(w, y);
      chartCtx.stroke();
    });

    // Kritische Schwellenlinie
    const threshY = mapY(model.threshold);
    chartCtx.save();
    chartCtx.strokeStyle = "#ef4444";
    chartCtx.setLineDash([5, 5]);
    chartCtx.beginPath();
    chartCtx.moveTo(0, threshY);
    chartCtx.lineTo(w, threshY);
    chartCtx.stroke();
    chartCtx.restore();

    // Temperaturkurve
    chartCtx.strokeStyle = state.coreTemp >= model.threshold - 10 ? "#ef4444" : "#38bdf8";
    chartCtx.lineWidth = 2.2;
    chartCtx.beginPath();
    state.history.forEach((val, idx) => {
      const x = (idx / (state.history.length - 1)) * w;
      const y = mapY(val);
      if (idx === 0) chartCtx.moveTo(x, y);
      else chartCtx.lineTo(x, y);
    });
    chartCtx.stroke();
  }

  // Physik-Berechnung (Newtonsches Abkühlungsgesetz + Wärmequellen)
  function stepPhysics(dt) {
    const model = MODELS[state.modelKey];

    if (state.exploded) {
      // Nach Explosion kühlt das zerstörte Gerät langsam auf Umgebungstemperatur ab
      state.effectiveCpu = 0;
      state.coreTemp += (state.ambientTemp - state.coreTemp) * 0.04 * dt;
      if (Math.random() < 0.25) spawnParticle("smoke", 1);
      return;
    }

    // 1. Thermal Throttling berechnen
    let effCpu = state.targetCpu;
    if (state.throttling && state.coreTemp > 72) {
      const over = state.coreTemp - 72;
      const throttleFactor = Math.max(0.25, 1 - over * 0.032);
      effCpu = Math.round(state.targetCpu * throttleFactor);
    }
    state.effectiveCpu = effCpu;

    // 2. Wärmeeintrag & Gleichgewichtstemperatur berechnen
    // Nichtlineare Heizkurve für CPU (hohe Last erzeugt überproportional Wärme)
    const cpuHeatDelta = Math.pow(effCpu / 100, 1.35) * model.maxCpuHeat;
    const chargeHeatDelta = state.fastCharge ? 19.0 : 0.0;
    const sunHeatDelta = state.directSun ? 14.0 : 0.0;
    const fanCoolingDelta = state.fanActive ? -28.0 : 0.0;

    // Schutzhülle reduziert Wärmeabfuhr und erhöht dadurch die Zieltemperatur
    const caseFactor = state.thickCase ? 1.22 : 1.0;

    const equilibriumTemp =
      state.ambientTemp +
      (cpuHeatDelta + chargeHeatDelta + sunHeatDelta) * caseFactor +
      fanCoolingDelta;

    // 3. Thermische Trägheit (Newtonsches Abkühlungsgesetz)
    let rate = model.dissipation;
    if (state.thickCase) rate *= 0.65;
    if (state.fanActive) rate *= 1.85;

    state.coreTemp += (equilibriumTemp - state.coreTemp) * rate * dt * 4.5;

    // 4. Warn-Effekte vor Explosion (Rauch & Funken)
    const diffToCrit = model.threshold - state.coreTemp;
    if (diffToCrit <= 14 && diffToCrit > 0) {
      if (Math.random() < 0.35) spawnParticle("smoke", 1);
    }
    if (diffToCrit <= 6 && diffToCrit > 0) {
      if (Math.random() < 0.28) {
        spawnParticle("spark", 2);
        if (Math.random() < 0.35) playTone("spark");
      }
    }

    // 5. Explosion auslösen
    if (state.coreTemp >= model.threshold) {
      triggerExplosion();
    }

    return equilibriumTemp;
  }

  function triggerExplosion() {
    state.exploded = true;
    el.phoneBody.classList.add("exploded");
    spawnParticle("explosion", 55);
    spawnParticle("spark", 30);
    playTone("explosion");
  }

  function resetDevice() {
    state.exploded = false;
    state.coreTemp = Math.max(15, state.ambientTemp + 2);
    state.particles = [];
    el.phoneBody.classList.remove("exploded");
    el.batteryBulge.style.opacity = "0";
  }

  // UI-Aktualisierung
  function updateUI(eqTemp) {
    const model = MODELS[state.modelKey];
    const t = state.coreTemp;
    const thresh = model.threshold;

    // Werte anzeigen
    el.valTemp.textContent = `${t.toFixed(1)} °C`;
    el.valThreshold.textContent = `${thresh.toFixed(1)} °C`;
    el.valEffCpu.textContent = state.exploded ? "0 %" : `${state.effectiveCpu} %`;

    const watts = state.exploded
      ? 0
      : 1.2 + Math.pow(state.effectiveCpu / 100, 1.3) * 14.5 + (state.fastCharge ? 18.0 : 0);
    el.valWatt.textContent = `${watts.toFixed(1)} W`;

    el.valEqTemp.textContent = state.exploded
      ? `${state.ambientTemp.toFixed(1)} °C`
      : `${(eqTemp ?? t).toFixed(1)} °C`;

    // Display auf dem Smartphone
    el.screenModelLabel.textContent = model.name;
    el.screenTempVal.textContent = state.exploded ? "ERR" : `${t.toFixed(1)}°C`;
    el.screenCpuBar.style.width = `${state.effectiveCpu}%`;
    el.screenVoltBar.style.width = state.fastCharge ? "95%" : "45%";

    // Thermometer (-10°C bis 110°C => 120 Grad Spanne)
    const clampPercent = (deg) => Math.max(0, Math.min(100, ((deg + 10) / 120) * 100));
    el.thermoMercury.style.height = `${clampPercent(t)}%`;
    el.thermoThresholdLine.style.bottom = `${clampPercent(thresh)}%`;
    el.thermoThreshLabel.textContent = `${thresh.toFixed(0)}°`;

    // Akku-Aufblähen (ab 16 °C unter Schwelle)
    const bulgeStart = thresh - 16;
    if (!state.exploded && t > bulgeStart) {
      const ratio = Math.min(1, (t - bulgeStart) / 16);
      el.batteryBulge.style.opacity = (0.25 + ratio * 0.75).toFixed(2);
      el.batteryBulge.style.transform = `translate(-50%, -50%) scale(${0.85 + ratio * 0.45})`;
    } else if (!state.exploded) {
      el.batteryBulge.style.opacity = "0";
    }

    // Status & Warnungen
    el.deviceWrapper.classList.toggle("shake", !state.exploded && t >= thresh - 8);
    el.thermalWarning.classList.toggle("active", !state.exploded && t >= thresh - 10);

    if (state.exploded) {
      el.valBattery.textContent = "EXPLODIERT";
      el.valBattery.className = "tele-val danger-text";
      el.screenStateText.textContent = "FAILURE";
      el.statusBadge.textContent = "GERÄT ZERSTÖRT";
      el.statusBadge.className = "badge crit";
      el.thermoBulb.style.background = "#ef4444";
    } else if (t >= thresh - 12) {
      el.valBattery.textContent = "Aufgebläht / Kritisch";
      el.valBattery.className = "tele-val danger-text";
      el.screenStateText.textContent = "OVERHEAT";
      el.statusBadge.textContent = "KRITISCHE HITZE";
      el.statusBadge.className = "badge crit";
      el.thermoBulb.style.background = "#ef4444";
    } else if (t >= 60) {
      el.valBattery.textContent = "Erhöht";
      el.valBattery.className = "tele-val";
      el.screenStateText.textContent = state.throttling && t > 72 ? "THROTTLED" : "WARM";
      el.statusBadge.textContent = "HOHE LAST";
      el.statusBadge.className = "badge warn";
      el.thermoBulb.style.background = "#f59e0b";
    } else {
      el.valBattery.textContent = "Normal";
      el.valBattery.className = "tele-val";
      el.screenStateText.textContent = "NORMAL";
      el.statusBadge.textContent = "SYSTEM NOMINAL";
      el.statusBadge.className = "badge";
      el.thermoBulb.style.background = "#3b82f6";
    }

    // Sonnen-Overlay & Hülle
    el.ambientOverlay.style.background = state.directSun
      ? "radial-gradient(circle at top right, rgba(251, 191, 36, 0.22), transparent 65%)"
      : "none";
    el.phoneBody.classList.toggle("has-case", state.thickCase);
  }

  // Event-Listener
  el.modelSelect.addEventListener("change", (e) => {
    state.modelKey = e.target.value;
    const model = MODELS[state.modelKey];
    el.phoneBody.className = `phone-body ${model.cssClass}`;
    if (state.exploded) el.phoneBody.classList.add("exploded");
    el.stylus.classList.toggle("hidden", !model.hasStylus);
  });

  el.cpuSlider.addEventListener("input", (e) => {
    state.targetCpu = Number(e.target.value);
    el.cpuSliderVal.textContent = `${state.targetCpu} %`;
  });

  el.ambientSlider.addEventListener("input", (e) => {
    state.ambientTemp = Number(e.target.value);
    el.ambientSliderVal.textContent = `${state.ambientTemp} °C`;
  });

  el.toggleThrottling.addEventListener("change", (e) => (state.throttling = e.target.checked));
  el.toggleFastCharge.addEventListener("change", (e) => (state.fastCharge = e.target.checked));
  el.toggleSun.addEventListener("change", (e) => (state.directSun = e.target.checked));
  el.toggleCase.addEventListener("change", (e) => (state.thickCase = e.target.checked));

  // Presets
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.preset;
      if (p === "idle") {
        state.targetCpu = 10;
        state.fastCharge = false;
        state.directSun = false;
        state.throttling = true;
      } else if (p === "gaming") {
        state.targetCpu = 78;
        state.fastCharge = false;
        state.throttling = true;
      } else if (p === "benchmark") {
        state.targetCpu = 100;
        state.fastCharge = true;
        state.throttling = true;
      } else if (p === "runaway") {
        state.targetCpu = 100;
        state.fastCharge = true;
        state.directSun = true;
        state.thickCase = true;
        state.throttling = false;
      }
      el.cpuSlider.value = state.targetCpu;
      el.cpuSliderVal.textContent = `${state.targetCpu} %`;
      el.toggleFastCharge.checked = state.fastCharge;
      el.toggleSun.checked = state.directSun;
      el.toggleCase.checked = state.thickCase;
      el.toggleThrottling.checked = state.throttling;
    });
  });

  // Lüfter (Halten)
  const startFan = () => {
    state.fanActive = true;
    el.coolFanBtn.classList.add("active");
  };
  const stopFan = () => {
    state.fanActive = false;
    el.coolFanBtn.classList.remove("active");
  };
  el.coolFanBtn.addEventListener("mousedown", startFan);
  el.coolFanBtn.addEventListener("touchstart", (e) => { e.preventDefault(); startFan(); });
  window.addEventListener("mouseup", stopFan);
  window.addEventListener("touchend", stopFan);

  // Kältespray (Sofort-Abkühlung)
  el.coolIceBtn.addEventListener("click", () => {
    if (state.exploded) return;
    state.coreTemp = Math.max(-10, state.coreTemp - 15);
    spawnParticle("ice", 28);
    playTone("ice");
  });

  el.resetBtn.addEventListener("click", resetDevice);

  el.soundToggle.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    el.soundToggle.textContent = state.soundEnabled ? "🔊 Audio: AN" : "🔇 Audio: AUS";
  });

  // Haupt-Loop
  let lastTime = performance.now();
  let historyTimer = 0;

  function loop(now) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;

    if (state.fanActive && Math.random() < 0.45) {
      spawnParticle("ice", 1);
    }

    const eqTemp = stepPhysics(dt);
    updateUI(eqTemp);
    updateAndRenderParticles();

    historyTimer += dt;
    if (historyTimer >= 0.25) {
      historyTimer = 0;
      state.history.push(state.coreTemp);
      if (state.history.length > 90) state.history.shift();
      renderChart();
    }

    requestAnimationFrame(loop);
  }

  renderChart();
  requestAnimationFrame(loop);
})();
