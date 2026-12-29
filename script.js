(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;

  // UI elements
  const hud = document.getElementById("hud");
  const startOverlay = document.getElementById("startOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const startBtn = document.getElementById("startBtn");
  const restartBtn = document.getElementById("restartBtn");
  const muteBtn = document.getElementById("muteBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const closeInstructionsBtn = document.getElementById("closeInstructionsBtn");
  const instructionsModal = document.getElementById("instructionsModal");
  const levelCards = document.querySelectorAll(".level-card");

  const LEVELS = [
    { name: "Cloudbank Reef", speedMult: 0.8, spawnMult: 1.2, mineMult: 1.55, startDepth: 120, guided: true, trayTarget: 1, cycleDur: 4.5, driftMult: 1.0, shadowDelay: 3.0 },
    { name: "Brass Gale", speedMult: 1.12, spawnMult: 0.92, mineMult: 0.88, startDepth: 260, guided: false, trayTarget: 2, cycleDur: 5.4, driftMult: 1.55, shadowDelay: 2.6 },
    { name: "Leviathan Abyss", speedMult: 1.28, spawnMult: 0.8, mineMult: 0.74, startDepth: 480, guided: false, trayTarget: 3, cycleDur: 6.0, driftMult: 1.9, shadowDelay: 2.2 },
  ];
  let selectedLevel = 0;

  const scoreVal = document.getElementById("scoreVal");
  const comboVal = document.getElementById("comboVal");
  const depthVal = document.getElementById("depthVal");
  const pressureText = document.getElementById("pressureText");
  const pressureFill = document.getElementById("pressureFill");
  const zoneIndicator = document.getElementById("zoneIndicator");
  const trayStatusVal = document.getElementById("trayStatusVal");
  const cycleProgressVal = document.getElementById("cycleProgressVal");
  const hullPips = document.getElementById("hullPips");

  const finalScore = document.getElementById("finalScore");
  const bestScoreEl = document.getElementById("bestScore");
  const finalDepth = document.getElementById("finalDepth");
  const gameOverBadge = document.getElementById("gameOverBadge");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const levelCompleteOverlay = document.getElementById("levelCompleteOverlay");
  const completeScore = document.getElementById("completeScore");
  const completeBest = document.getElementById("completeBest");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const replayLevelBtn = document.getElementById("replayLevelBtn");
  const completeMenuBtn = document.getElementById("completeMenuBtn");

  const BEST_KEY = "harpoon_autoclave_best_v1";

  // Audio synthesizer (lightweight Web Audio API)
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playTone(freq, endFreq, duration, type = "triangle", gainPeak = 0.08) {
    if (muted || !audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + duration);
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  function playNoise(duration, gainPeak = 0.09) {
    if (muted || !audioCtx) return;
    const bufferSize = Math.floor(audioCtx.sampleRate * duration);
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 900;
    const gain = audioCtx.createGain();
    const t = audioCtx.currentTime;
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    src.start(t);
  }

  // Game state
  let state = "start"; // start | playing | paused | gameover
  let score = 0;
  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  let combo = 1;
  let comboTimer = 0;
  let depth = 120;
  let hull = 3;
  const maxHull = 3;
  let pressure = 0; // 0..100
  let shakeTime = 0;
  let shakeMag = 0;
  let pulseWave = null; // { x, y, r, maxR, alpha }
  let spawnTimer = 0;
  let mineTimer = 0;
  let lastTime = 0;
  let elapsed = 0;

  const keys = new Set();
  const mouse = { x: W / 2, y: H / 3 };

  const GROUND_Y = H - 68;
  const GRAVITY = 1280;
  const JUMP_VEL = -520;

  const platformsByLevel = [
    [
      { x: 110, y: H - 185, w: 190, h: 18 },
      { x: 385, y: H - 255, w: 190, h: 18 },
      { x: 660, y: H - 185, w: 190, h: 18 },
    ],
    [
      { x: 70, y: H - 165, w: 170, h: 18 },
      { x: 720, y: H - 165, w: 170, h: 18 },
      { x: 140, y: H - 300, w: 175, h: 18 },
      { x: 645, y: H - 300, w: 175, h: 18 },
      { x: 385, y: H - 255, w: 190, h: 18 },
    ],
    [
      { x: 90, y: H - 185, w: 165, h: 18 },
      { x: 385, y: H - 255, w: 190, h: 18 },
      { x: 705, y: H - 185, w: 165, h: 18 },
      { x: 230, y: H - 340, w: 150, h: 18 },
      { x: 580, y: H - 340, w: 150, h: 18 },
    ],
  ];

  function getPlatforms() {
    return platformsByLevel[selectedLevel] || platformsByLevel[0];
  }

  const gears = [
    { x: 96, y: H - 56, r: 26, speed: 0.9, teeth: 8 },
    { x: 864, y: H - 56, r: 30, speed: -0.7, teeth: 10 },
    { x: 480, y: H - 246, r: 18, speed: 1.4, teeth: 6 },
  ];

  const tether = {
    attached: false,
    anchorX: W / 2,
    anchorY: H - 255,
    length: 210,
    minLen: 70,
    maxLen: 340,
  };

  const rig = {
    x: W / 2,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    onGround: true,
    speed: 340,
    aimAngle: -Math.PI / 2,
    radius: 34,
    invuln: 0,
  };

  const harpoon = {
    active: false,
    returning: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    speed: 780,
    reelSpeed: 680,
    caught: null,
  };

  let entities = [];
  let particles = [];
  let bubbles = [];
  let floatingTexts = [];
  let sealedTrays = [];
  let trayRespawnTimer = 1.2;
  let carryingTray = false;
  let sterilization = { active: false, progress: 0, duration: 4.5, bonus: 300, tethered: false };
  const SHADOW_DELAY = 3.0;
  let pathHistory = [];
  let shadowPos = null;
  let lastFailureReason = "HULL BREACHED";
  let level1Completed = false;
  let traysSterilized = 0;

  function spawnSealedTray() {
    const activePlats = getPlatforms();
    const outer = activePlats.filter((p) => Math.abs(p.x + p.w / 2 - W / 2) > 120);
    const pool = outer.length > 0 ? outer : activePlats;
    const needed = Math.max(1, (LEVELS[selectedLevel]?.trayTarget || 1) - traysSterilized - (carryingTray ? 1 : 0) - (sterilization.active ? 1 : 0));
    const maxOnDock = Math.min(selectedLevel === 1 ? 2 : 1, needed);
    while (sealedTrays.length < maxOnDock) {
      const dock = pool[(sealedTrays.length + traysSterilized) % pool.length];
      sealedTrays.push({
        x: dock.x + dock.w / 2,
        y: dock.y - 12,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function initBubbles() {
    bubbles = [];
    for (let i = 0; i < 42; i++) {
      bubbles.push({
        x: Math.random() * W,
        y: Math.random() * H,
        r: 1.5 + Math.random() * 4.5,
        speed: 18 + Math.random() * 42,
        wobble: Math.random() * Math.PI * 2,
        alpha: 0.12 + Math.random() * 0.28,
      });
    }
  }

  function resetGame() {
    const lvl = LEVELS[selectedLevel] || LEVELS[0];
    score = 0;
    combo = 1;
    comboTimer = 0;
    depth = lvl.startDepth;
    hull = maxHull;
    pressure = 0;
    shakeTime = 0;
    pulseWave = null;
    spawnTimer = 0.2;
    mineTimer = 2.0;
    elapsed = 0;

    rig.x = W / 2;
    rig.y = GROUND_Y;
    rig.vx = 0;
    rig.vy = 0;
    rig.onGround = true;
    rig.invuln = 0;
    tether.attached = false;
    tether.length = 210;

    harpoon.active = false;
    harpoon.returning = false;
    harpoon.caught = null;

    entities = [];
    particles = [];
    floatingTexts = [];
    sealedTrays = [];
    carryingTray = false;
    sterilization = { active: false, progress: 0, duration: 4.5, bonus: 300, tethered: false };
    trayRespawnTimer = LEVELS[selectedLevel]?.guided ? 0.15 : 0.8;
    pathHistory = [];
    shadowPos = null;
    lastFailureReason = "HULL BREACHED";
    level1Completed = false;
    traysSterilized = 0;
    updateHUD();
  }

  function updateHUD() {
    scoreVal.textContent = Math.floor(score);
    comboVal.textContent = `x${combo}`;
    depthVal.textContent = `${Math.floor(depth)}m`;
    const pct = Math.min(100, Math.round(pressure));
    pressureText.textContent = `${pct}%`;
    pressureFill.style.width = `${pct}%`;
    pressureFill.classList.toggle("ready", pct >= 100);

    if (zoneIndicator) {
      if (pct >= 80) {
        zoneIndicator.textContent = "WARN";
        zoneIndicator.style.color = "#ff6b6b";
      } else if (pct >= 35 && pct <= 70) {
        zoneIndicator.textContent = "SAFE";
        zoneIndicator.style.color = "#3fe0d0";
      } else {
        zoneIndicator.textContent = pct < 35 ? "LOW" : "HIGH";
        zoneIndicator.style.color = "#f2cf7e";
      }
    }

    if (trayStatusVal) {
      if (sterilization.active) {
        trayStatusVal.textContent = "CHAMBER";
        trayStatusVal.style.color = "#3fe0d0";
      } else if (carryingTray) {
        trayStatusVal.textContent = "CARRYING";
        trayStatusVal.style.color = "#f2cf7e";
      } else if (sealedTrays.length > 0) {
        trayStatusVal.textContent = "ON DOCK";
        trayStatusVal.style.color = "#eef6ff";
      } else {
        trayStatusVal.textContent = "WAIT";
        trayStatusVal.style.color = "#9db6c9";
      }
    }

    if (cycleProgressVal) {
      if (sterilization.active) {
        cycleProgressVal.textContent = `${Math.round(sterilization.progress * 100)}%`;
      } else {
        cycleProgressVal.textContent = "IDLE";
      }
    }

    hullPips.innerHTML = "";
    for (let i = 0; i < maxHull; i++) {
      const pip = document.createElement("span");
      pip.className = i < hull ? "hull-pip" : "hull-pip lost";
      hullPips.appendChild(pip);
    }
  }

  function addShake(duration, mag) {
    shakeTime = Math.max(shakeTime, duration);
    shakeMag = Math.max(shakeMag, mag);
  }

  function spawnParticles(x, y, color, count = 12, speed = 140) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.9) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        r: 2 + Math.random() * 4,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
        color,
      });
    }
  }

  function spawnText(x, y, text, color = "#f2cf7e") {
    floatingTexts.push({ x, y, text, color, life: 0.95, vy: -48 });
  }

  function spawnSpecimen() {
    const roll = Math.random();
    let type = "nautilus";
    let r = 20;
    let points = 100;
    let press = 14;
    let color = "#3fe0d0";

    if (roll > 0.72 && roll <= 0.92) {
      type = "alembic";
      r = 18;
      points = 160;
      press = 22;
      color = "#f2cf7e";
    } else if (roll > 0.92) {
      type = "pearl";
      r = 14;
      points = 260;
      press = 30;
      color = "#ff9ff3";
    }

    const lvl = LEVELS[selectedLevel] || LEVELS[0];
    const fromLeft = Math.random() < 0.5;
    const y = 78 + Math.random() * (H * 0.56);
    const speedScale = (1 + Math.min(1.4, elapsed / 75)) * lvl.speedMult;
    const vx = (fromLeft ? 1 : -1) * (65 + Math.random() * 85) * speedScale;

    entities.push({
      kind: "specimen",
      type,
      x: fromLeft ? -r - 10 : W + r + 10,
      y,
      baseY: y,
      vx,
      vy: 0,
      r,
      points,
      pressure: press,
      color,
      phase: Math.random() * Math.PI * 2,
      caught: false,
    });
  }

  function spawnMine() {
    const lvl = LEVELS[selectedLevel] || LEVELS[0];
    const speedScale = (1 + Math.min(1.5, elapsed / 70)) * lvl.speedMult;
    const x = 60 + Math.random() * (W - 120);
    entities.push({
      kind: "mine",
      x,
      y: -30,
      vx: (Math.random() - 0.5) * 32,
      vy: (78 + Math.random() * 52) * speedScale,
      r: 20,
      phase: Math.random() * Math.PI * 2,
      caught: false,
    });
  }

  function fireHarpoon() {
    if (state !== "playing" || harpoon.active) return;
    ensureAudio();
    const angle = rig.aimAngle;
    harpoon.active = true;
    harpoon.returning = false;
    harpoon.caught = null;
    harpoon.x = rig.x + Math.cos(angle) * 34;
    harpoon.y = rig.y - 16 + Math.sin(angle) * 34;
    harpoon.vx = Math.cos(angle) * harpoon.speed;
    harpoon.vy = Math.sin(angle) * harpoon.speed;
    playTone(340, 120, 0.14, "sawtooth", 0.07);
    spawnParticles(harpoon.x, harpoon.y, "#f2cf7e", 5, 90);
  }

  const valveFeedback = { left: 0, right: 0 };

  function operateValve(side) {
    if (state !== "playing") return;
    ensureAudio();
    const vx = tether.anchorX + (side === "left" ? -48 : 48);
    const vy = tether.anchorY - 48;
    if (side === "left") {
      // Vent valve: release pressure
      const prev = pressure;
      pressure = Math.max(0, pressure - 18);
      valveFeedback.left = 0.45;
      playNoise(0.2, 0.09);
      playTone(520, 260, 0.14, "sine", 0.06);
      spawnParticles(vx, vy, "#c7f2ff", 10, 120);
      spawnText(vx, vy - 18, prev > 0 ? "VENT -18%" : "EMPTY", "#9fe8ff");
    } else {
      // Boost valve: build pressure
      const prev = pressure;
      pressure = Math.min(100, pressure + 18);
      valveFeedback.right = 0.45;
      playTone(260, 480, 0.14, "triangle", 0.07);
      spawnParticles(vx, vy, "#ffbe76", 10, 120);
      spawnText(vx, vy - 18, prev < 100 ? "PRESS +18%" : "MAX!", "#ffcf70");
    }
    updateHUD();
  }

  function triggerSteamPulse() {
    if (state !== "playing" || pressure < 100) return;
    ensureAudio();
    pressure = 0;
    pulseWave = { x: rig.x, y: rig.y - 10, r: 24, maxR: 340, alpha: 1 };
    addShake(0.32, 8);
    playNoise(0.45, 0.14);
    playTone(220, 620, 0.28, "triangle", 0.08);
    spawnText(rig.x, rig.y - 68, "STEAM PULSE!", "#fff099");

    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      const d = Math.hypot(e.x - rig.x, e.y - rig.y);
      if (d <= pulseWave.maxR) {
        if (e.kind === "mine") {
          spawnParticles(e.x, e.y, "#ff7b54", 16, 200);
          spawnText(e.x, e.y, "+75", "#ffbe76");
          score += 75;
          entities.splice(i, 1);
        } else if (e.kind === "specimen" && !e.caught) {
          score += e.points * combo;
          spawnParticles(e.x, e.y, e.color, 14, 170);
          spawnText(e.x, e.y, `+${e.points * combo}`, e.color);
          entities.splice(i, 1);
        }
      }
    }
    updateHUD();
  }

  function damageRig(reason = "HULL HIT!", color = "#ff5b5b") {
    if (rig.invuln > 0 || state !== "playing") return;
    hull -= 1;
    combo = 1;
    comboTimer = 0;
    rig.invuln = 1.4;
    lastFailureReason = reason;
    addShake(0.38, 11);
    playTone(150, 48, 0.32, "square", 0.11);
    playNoise(0.24, 0.1);
    spawnParticles(rig.x, rig.y - 10, color, 24, 220);
    spawnText(rig.x, rig.y - 62, `${reason} -1 HULL`, color);
    updateHUD();

    if (hull <= 0) {
      endGame();
    }
  }

  function endGame() {
    state = "gameover";
    playTone(220, 62, 0.45, "sawtooth", 0.11);
    playNoise(0.32, 0.08);
    if (score > bestScore) {
      bestScore = Math.floor(score);
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    finalScore.textContent = Math.floor(score);
    bestScoreEl.textContent = bestScore;
    finalDepth.textContent = `${Math.floor(depth)}m`;
    if (gameOverBadge) gameOverBadge.textContent = lastFailureReason;
    hud.classList.add("hidden");
    gameOverOverlay.classList.remove("hidden");
  }

  function startGame() {
    ensureAudio();
    resetGame();
    state = "playing";
    startOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    if (levelCompleteOverlay) levelCompleteOverlay.classList.add("hidden");
    hud.classList.remove("hidden");
  }

  function showLevelComplete() {
    state = "complete";
    if (score > bestScore) {
      bestScore = Math.floor(score);
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    if (completeScore) completeScore.textContent = Math.floor(score);
    if (completeBest) completeBest.textContent = bestScore;
    const heading = levelCompleteOverlay ? levelCompleteOverlay.querySelector("h2") : null;
    if (heading) heading.textContent = `${LEVELS[selectedLevel].name.toUpperCase()} CLEARED!`;
    if (nextLevelBtn) {
      const hasNext = selectedLevel < LEVELS.length - 1;
      nextLevelBtn.classList.toggle("hidden", !hasNext);
      if (hasNext) nextLevelBtn.textContent = `PROCEED TO LEVEL ${selectedLevel + 2}`;
    }
    hud.classList.add("hidden");
    if (levelCompleteOverlay) levelCompleteOverlay.classList.remove("hidden");
  }

  function update(dt) {
    elapsed += dt;

    // Background bubbles always drift
    for (const b of bubbles) {
      b.y -= b.speed * dt;
      b.wobble += dt * 1.8;
      if (b.y < -12) {
        b.y = H + 12;
        b.x = Math.random() * W;
      }
    }

    if (state !== "playing") return;

    depth += dt * 4.5;
    // Dynamic pressure drift scaled by level difficulty
    const driftMult = LEVELS[selectedLevel]?.driftMult || 1.0;
    if (pressure < 35) {
      pressure = Math.min(100, pressure + 2.2 * driftMult * dt);
    } else if (pressure > 70 && pressure < 100) {
      pressure = Math.max(0, pressure - 1.2 * driftMult * dt);
    }
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (rig.invuln > 0) rig.invuln = Math.max(0, rig.invuln - dt);
    if (valveFeedback.left > 0) valveFeedback.left = Math.max(0, valveFeedback.left - dt);
    if (valveFeedback.right > 0) valveFeedback.right = Math.max(0, valveFeedback.right - dt);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 1;
      }
    }

    // Rig horizontal movement
    let move = 0;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) move -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) move += 1;
    rig.vx = move * rig.speed;
    rig.x += rig.vx * dt;
    rig.x = Math.max(54, Math.min(W - 54, rig.x));

    // Jump & gravity with platform + ground collision boundaries
    const prevBottom = rig.y + 24;
    if ((keys.has("ArrowUp") || keys.has("KeyW")) && rig.onGround) {
      rig.vy = JUMP_VEL;
      rig.onGround = false;
      playTone(190, 360, 0.12, "triangle", 0.06);
      spawnParticles(rig.x, rig.y + 20, "#f2cf7e", 6, 80);
    }

    rig.vy += GRAVITY * dt;
    rig.y += rig.vy * dt;
    rig.onGround = false;

    // Platform one-way top collisions
    const newBottom = rig.y + 24;
    if (rig.vy >= 0) {
      for (const p of getPlatforms()) {
        const withinX = rig.x > p.x - 24 && rig.x < p.x + p.w + 24;
        if (withinX && prevBottom <= p.y + 8 && newBottom >= p.y) {
          rig.y = p.y - 24;
          rig.vy = 0;
          rig.onGround = true;
          break;
        }
      }
    }

    // Seafloor / lower sky-deck boundary + upper clamp
    if (rig.y >= GROUND_Y) {
      rig.y = GROUND_Y;
      rig.vy = 0;
      rig.onGround = true;
    } else if (rig.y < 54) {
      rig.y = 54;
      rig.vy = 0;
    }

    // Controllable winch-tether constraint (T: attach/release, Q: reel in, R: pay out)
    if (tether.attached) {
      if (keys.has("KeyQ")) {
        tether.length = Math.max(tether.minLen, tether.length - 220 * dt);
      }
      if (keys.has("KeyR")) {
        tether.length = Math.min(tether.maxLen, tether.length + 220 * dt);
      }
      const tx = rig.x - tether.anchorX;
      const ty = (rig.y - 12) - tether.anchorY;
      const dist = Math.hypot(tx, ty);
      if (dist > tether.length && dist > 0.001) {
        const nx = tx / dist;
        const ny = ty / dist;
        rig.x = tether.anchorX + nx * tether.length;
        rig.y = tether.anchorY + ny * tether.length + 12;
        const radialVel = rig.vx * nx + rig.vy * ny;
        if (radialVel > 0) {
          rig.vx -= radialVel * nx;
          rig.vy -= radialVel * ny;
        }
      }
      rig.x = Math.max(54, Math.min(W - 54, rig.x));
    }

    // Trailing shadow hazard (retraces player path with level-tuned delay)
    const activeDelay = LEVELS[selectedLevel]?.shadowDelay || SHADOW_DELAY;
    pathHistory.push({ t: elapsed, x: rig.x, y: rig.y });
    const targetTime = elapsed - activeDelay;
    while (pathHistory.length > 2 && pathHistory[1].t <= targetTime) {
      pathHistory.shift();
    }
    if (elapsed >= activeDelay && pathHistory.length > 0) {
      const s = pathHistory[0];
      shadowPos = { x: s.x, y: s.y };
      if (Math.hypot(rig.x - shadowPos.x, rig.y - shadowPos.y) < 34) {
        damageRig("SHADOW STRIKE!", "#d966ff");
      }
    } else {
      shadowPos = null;
    }

    // Aim toward mouse
    const turretX = rig.x;
    const turretY = rig.y - 16;
    const dx = mouse.x - turretX;
    const dy = Math.min(-24, mouse.y - turretY);
    rig.aimAngle = Math.atan2(dy, dx);

    // Sealed trays pickup & delivery to central Autoclave
    if (sealedTrays.length === 0 && !carryingTray && !sterilization.active) {
      trayRespawnTimer -= dt;
      if (trayRespawnTimer <= 0) spawnSealedTray();
    }
    for (let i = sealedTrays.length - 1; i >= 0; i--) {
      const tr = sealedTrays[i];
      tr.phase += dt * 3;
      if (Math.hypot(rig.x - tr.x, rig.y - tr.y) < 52) {
        carryingTray = true;
        sealedTrays.splice(i, 1);
        playTone(420, 640, 0.14, "triangle", 0.08);
        spawnParticles(tr.x, tr.y, "#f2cf7e", 10, 110);
        spawnText(rig.x, rig.y - 54, "TRAY PICKED UP!", "#f2cf7e");
      }
    }
    if (carryingTray && !sterilization.active) {
      const distAuto = Math.hypot(rig.x - tether.anchorX, (rig.y - 12) - tether.anchorY);
      if (distAuto < 82) {
        carryingTray = false;
        sterilization = {
          active: true,
          progress: 0,
          duration: LEVELS[selectedLevel]?.cycleDur || 4.5,
          bonus: tether.attached ? 450 : 300,
          tethered: tether.attached,
        };
        playTone(360, 520, 0.16, "triangle", 0.08);
        spawnParticles(tether.anchorX, tether.anchorY - 24, "#f2cf7e", 12, 120);
        spawnText(tether.anchorX, tether.anchorY - 82, "HOLD 35-70%!", "#3fe0d0");
      }
    }

    // Active sterilization cycle: requires safe pressure band (35%..70%)
    if (sterilization.active) {
      const inSafeBand = pressure >= 35 && pressure <= 70;
      if (inSafeBand) {
        sterilization.progress += dt / sterilization.duration;
      } else {
        sterilization.progress = Math.max(0, sterilization.progress - dt * 0.08);
      }
      if (sterilization.progress >= 1) {
        score += sterilization.bonus;
        trayRespawnTimer = 2.8;
        playTone(520, 980, 0.24, "sine", 0.1);
        spawnParticles(tether.anchorX, tether.anchorY - 24, "#3fe0d0", 20, 180);
        spawnText(
          tether.anchorX,
          tether.anchorY - 84,
          sterilization.tethered
            ? `STERILIZED +${sterilization.bonus}`
            : `COMPLETE +${sterilization.bonus}`,
          "#3fe0d0"
        );
        sterilization.active = false;
        sterilization.progress = 0;
        traysSterilized += 1;
        updateHUD();
        const target = LEVELS[selectedLevel]?.trayTarget || 1;
        if (traysSterilized >= target && selectedLevel < LEVELS.length - 1) {
          level1Completed = true;
          showLevelComplete();
        }
      }
    }

    // Spawners
    const lvl = LEVELS[selectedLevel] || LEVELS[0];
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnSpecimen();
      spawnTimer = Math.max(0.65, 1.85 - elapsed * 0.012) * lvl.spawnMult;
    }

    mineTimer -= dt;
    if (mineTimer <= 0) {
      spawnMine();
      mineTimer = Math.max(0.75, 2.5 - elapsed * 0.018) * lvl.mineMult;
    }

    // Harpoon logic
    if (harpoon.active) {
      if (!harpoon.returning) {
        harpoon.x += harpoon.vx * dt;
        harpoon.y += harpoon.vy * dt;

        // Check bounds
        if (harpoon.x < 10 || harpoon.x > W - 10 || harpoon.y < 10 || harpoon.y > H - 10) {
          harpoon.returning = true;
        }

        // Check hit on specimens/mines
        for (const e of entities) {
          if (e.caught) continue;
          const dist = Math.hypot(e.x - harpoon.x, e.y - harpoon.y);
          if (dist < e.r + 12) {
            if (e.kind === "specimen") {
              e.caught = true;
              harpoon.caught = e;
              harpoon.returning = true;
              playTone(520, 780, 0.09, "triangle", 0.08);
              spawnParticles(e.x, e.y, e.color, 10, 120);
              break;
            } else if (e.kind === "mine") {
              // Deflecting a mine bounces harpoon back and pops mine for small risk
              harpoon.returning = true;
              addShake(0.18, 5);
              playTone(210, 90, 0.16, "sawtooth", 0.09);
              spawnParticles(e.x, e.y, "#ff7b54", 14, 150);
              e.remove = true;
              break;
            }
          }
        }
      } else {
        // Reel back to rig
        const tx = rig.x;
        const ty = rig.y - 16;
        const rx = tx - harpoon.x;
        const ry = ty - harpoon.y;
        const dist = Math.hypot(rx, ry);
        const step = harpoon.reelSpeed * dt;
        if (dist <= step + 18) {
          if (harpoon.caught) {
            const c = harpoon.caught;
            const gained = c.points * combo;
            score += gained;
            pressure = Math.min(100, pressure + c.pressure);
            combo = Math.min(8, combo + 1);
            comboTimer = 4.2;
            playTone(440, 880, 0.18, "sine", 0.09);
            spawnParticles(rig.x, rig.y - 16, c.color, 16, 155);
            spawnText(rig.x, rig.y - 54, `+${gained}`, c.color);
            c.remove = true;
          }
          harpoon.active = false;
          harpoon.returning = false;
          harpoon.caught = null;
        } else {
          harpoon.x += (rx / dist) * step;
          harpoon.y += (ry / dist) * step;
          if (harpoon.caught) {
            harpoon.caught.x = harpoon.x;
            harpoon.caught.y = harpoon.y;
          }
        }
      }
    }

    // Update entities
    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      if (e.remove) {
        entities.splice(i, 1);
        continue;
      }
      if (!e.caught) {
        e.phase += dt * 2.2;
        if (e.kind === "specimen") {
          e.x += e.vx * dt;
          e.y = e.baseY + Math.sin(e.phase) * 14;
          if (e.x < -80 || e.x > W + 80) {
            entities.splice(i, 1);
          }
        } else {
          e.x += Math.sin(e.phase) * 26 * dt + e.vx * dt;
          e.y += e.vy * dt;
          // Collision with rig
          if (Math.hypot(e.x - rig.x, e.y - (rig.y - 4)) < e.r + rig.radius - 4) {
            entities.splice(i, 1);
            damageRig("MINE BLAST!", "#ff5b5b");
          } else if (e.y > H + 40) {
            entities.splice(i, 1);
          }
        }
      }
    }

    // Pulse wave expansion
    if (pulseWave) {
      pulseWave.r += 760 * dt;
      pulseWave.alpha = Math.max(0, 1 - pulseWave.r / pulseWave.maxR);
      if (pulseWave.r >= pulseWave.maxR) pulseWave = null;
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Floating texts
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const ft = floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) floatingTexts.splice(i, 1);
    }

    updateHUD();
  }

  function drawBackground() {
    // Level-specific twilight sky-whale steampunk sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (selectedLevel === 1) {
      // Brass Gale: sunset copper & storm-plum split-lane atmosphere
      grad.addColorStop(0, "#1e1326");
      grad.addColorStop(0.48, "#3d2236");
      grad.addColorStop(0.82, "#7a3f28");
      grad.addColorStop(1, "#2a1610");
    } else if (selectedLevel === 2) {
      // Leviathan Abyss: deep storm teal & midnight indigo
      grad.addColorStop(0, "#09121e");
      grad.addColorStop(0.55, "#112838");
      grad.addColorStop(1, "#060c14");
    } else {
      // Cloudbank Reef: calm twilight sky-whale blue & warm horizon
      grad.addColorStop(0, "#10213d");
      grad.addColorStop(0.5, "#1f3b5c");
      grad.addColorStop(0.82, "#4a3b3c");
      grad.addColorStop(1, "#241920");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle golden sunbeam shafts
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const x = 140 + i * 230 + Math.sin(elapsed * 0.4 + i) * 28;
      const g = ctx.createLinearGradient(x, 0, x - 60, H * 0.85);
      g.addColorStop(0, "rgba(255, 224, 150, 0.09)");
      g.addColorStop(1, "rgba(255, 190, 110, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - 36, 0);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x + 120, H * 0.85);
      ctx.lineTo(x - 110, H * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Distant drifting cloudbanks
    ctx.save();
    ctx.fillStyle = "rgba(242, 212, 178, 0.08)";
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 210 + elapsed * (8 + (i % 3) * 4)) % (W + 260)) - 130;
      const cy = H - 80 - (i % 3) * 70;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 110, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Distant sky-whale silhouette drifting in background
    ctx.save();
    const wx = ((elapsed * 18) % (W + 320)) - 160;
    const wy = 110 + Math.sin(elapsed * 0.5) * 18;
    ctx.translate(wx, wy);
    ctx.fillStyle = "rgba(18, 48, 72, 0.42)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-64, 0);
    ctx.lineTo(-96, -18);
    ctx.lineTo(-88, 0);
    ctx.lineTo(-96, 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(63, 224, 208, 0.45)";
    ctx.beginPath();
    ctx.arc(46, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Seafloor silhouette
    ctx.fillStyle = "#020b14";
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - 42);
    for (let x = 0; x <= W; x += 60) {
      const y = H - 36 - Math.sin(x * 0.015) * 14 - Math.cos(x * 0.04) * 6;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // Decorative steampunk machinery (spinning brass gears)
    for (const g of gears) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(elapsed * g.speed);
      ctx.fillStyle = "rgba(125, 89, 30, 0.55)";
      ctx.strokeStyle = "rgba(242, 207, 126, 0.42)";
      ctx.lineWidth = 2;
      for (let i = 0; i < g.teeth; i++) {
        ctx.save();
        ctx.rotate((i / g.teeth) * Math.PI * 2);
        ctx.fillRect(-4, -g.r - 5, 8, 8);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, g.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#061f33";
      ctx.beginPath();
      ctx.arc(0, 0, g.r * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating sky-whale cloud docks (riveted brass platforms + trusses + lanterns + chains)
    for (const p of getPlatforms()) {
      ctx.save();

      // Hanging mooring chains
      ctx.strokeStyle = "rgba(212, 164, 74, 0.35)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p.x + 22, p.y + p.h);
      ctx.lineTo(p.x + 22, p.y + p.h + 46);
      ctx.moveTo(p.x + p.w - 22, p.y + p.h);
      ctx.lineTo(p.x + p.w - 22, p.y + p.h + 46);
      ctx.stroke();
      ctx.setLineDash([]);

      // Cloud cushion beneath dock
      ctx.fillStyle = "rgba(242, 216, 186, 0.14)";
      ctx.beginPath();
      ctx.ellipse(p.x + p.w / 2, p.y + p.h + 10, p.w * 0.48, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Support truss struts
      ctx.strokeStyle = "rgba(180, 128, 52, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x + 14, p.y + p.h);
      ctx.lineTo(p.x + p.w * 0.35, p.y + p.h + 14);
      ctx.lineTo(p.x + p.w * 0.65, p.y + p.h + 14);
      ctx.lineTo(p.x + p.w - 14, p.y + p.h);
      ctx.stroke();

      // Glowing amber dock lanterns
      const lanternPulse = 0.75 + Math.sin(elapsed * 3.5 + p.x) * 0.25;
      for (const lx of [p.x + 22, p.x + p.w - 22]) {
        const lg = ctx.createRadialGradient(lx, p.y + p.h + 48, 1, lx, p.y + p.h + 48, 16);
        lg.addColorStop(0, `rgba(255, 224, 130, ${lanternPulse})`);
        lg.addColorStop(1, "rgba(255, 160, 60, 0)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, p.y + p.h + 48, 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main brass dock deck
      const pGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
      pGrad.addColorStop(0, "#e5b963");
      pGrad.addColorStop(0.45, "#7d591e");
      pGrad.addColorStop(1, "#3d2a0d");
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = "#f2cf7e";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();
      ctx.stroke();

      // Corner rivets
      ctx.fillStyle = "#fff0b3";
      for (let rx = p.x + 12; rx < p.x + p.w - 8; rx += 38) {
        ctx.beginPath();
        ctx.arc(rx, p.y + p.h / 2, 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Bubbles
    for (const b of bubbles) {
      const bx = b.x + Math.sin(b.wobble) * 5;
      ctx.beginPath();
      ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(170, 235, 255, ${b.alpha})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawEntity(e) {
    ctx.save();
    ctx.translate(e.x, e.y);

    if (e.kind === "specimen") {
      // Soft bioluminescent glow
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r * 1.9);
      glow.addColorStop(0, `${e.color}66`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, e.r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      if (e.type === "nautilus") {
        ctx.fillStyle = "#184e5e";
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Spiral shell lines
        ctx.beginPath();
        ctx.arc(2, 1, e.r * 0.56, 0, Math.PI * 1.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(4, 2, e.r * 0.28, 0, Math.PI * 1.5);
        ctx.stroke();
      } else if (e.type === "alembic") {
        // Brass alembic flask
        ctx.fillStyle = "#7d591e";
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 4, e.r * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.color;
        ctx.fillRect(-5, -e.r * 0.95, 10, 12);
        ctx.beginPath();
        ctx.arc(0, 6, e.r * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 240, 160, 0.85)";
        ctx.fill();
      } else {
        // Glowing pearl
        const pg = ctx.createRadialGradient(-4, -4, 2, 0, 0, e.r);
        pg.addColorStop(0, "#ffffff");
        pg.addColorStop(0.5, e.color);
        pg.addColorStop(1, "#6c2bd9");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Abyssal mine
      ctx.rotate(Math.sin(e.phase) * 0.16);
      ctx.fillStyle = "#2b1920";
      ctx.strokeStyle = "#ff5b5b";
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (e.r - 4), Math.sin(a) * (e.r - 4));
        ctx.lineTo(Math.cos(a) * (e.r + 7), Math.sin(a) * (e.r + 7));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Blinking core
      const blink = 0.55 + Math.sin(e.phase * 4) * 0.45;
      ctx.fillStyle = `rgba(255, 91, 91, ${blink})`;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawRig() {
    ctx.save();
    const bob = rig.onGround ? Math.sin(elapsed * 4) * 1.5 : 0;
    const tilt = Math.max(-0.12, Math.min(0.12, rig.vx / 2800));
    ctx.translate(rig.x, rig.y + bob);
    ctx.rotate(tilt);

    if (rig.invuln > 0 && Math.floor(rig.invuln * 14) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Harpoon turret barrel
    ctx.save();
    ctx.translate(0, -16);
    ctx.rotate(rig.aimAngle);
    ctx.fillStyle = "#c9973e";
    ctx.strokeStyle = "#f2cf7e";
    ctx.lineWidth = 1.5;
    ctx.fillRect(0, -6, 36, 12);
    ctx.strokeRect(0, -6, 36, 12);
    ctx.restore();

    // Base chassis
    ctx.fillStyle = "#5c4117";
    ctx.strokeStyle = "#d4a44a";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-38, -8, 76, 32, 10);
    ctx.fill();
    ctx.stroke();

    // Autoclave dome
    const domeGrad = ctx.createLinearGradient(-22, -30, 22, 6);
    domeGrad.addColorStop(0, "#f2cf7e");
    domeGrad.addColorStop(0.55, "#b37f2a");
    domeGrad.addColorStop(1, "#5c3f12");
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, -8, 26, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Glowing porthole
    ctx.fillStyle = pressure >= 100 ? "#fff099" : "#3fe0d0";
    ctx.beginPath();
    ctx.arc(0, 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f2cf7e";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Carried sealed tray riding on the rig
    if (carryingTray) {
      ctx.fillStyle = "#c9973e";
      ctx.strokeStyle = "#3fe0d0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -42, 36, 12, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3fe0d0";
      ctx.fillRect(-6, -39, 12, 6);
    }

    ctx.restore();
  }

  function drawHarpoon() {
    if (!harpoon.active) return;
    const sx = rig.x;
    const sy = rig.y - 16;

    // Cable
    ctx.strokeStyle = "rgba(242, 207, 126, 0.8)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(harpoon.x, harpoon.y);
    ctx.stroke();

    // Spear tip
    const ang = Math.atan2(harpoon.y - sy, harpoon.x - sx);
    ctx.save();
    ctx.translate(harpoon.x, harpoon.y);
    ctx.rotate(ang);
    ctx.fillStyle = "#f2cf7e";
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function togglePause() {
    if (state === "playing") {
      state = "paused";
    } else if (state === "paused") {
      state = "playing";
      lastTime = performance.now();
    }
  }

  function returnToTitle() {
    state = "start";
    hud.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    if (levelCompleteOverlay) levelCompleteOverlay.classList.add("hidden");
    startOverlay.classList.remove("hidden");
    if (instructionsModal) instructionsModal.classList.add("hidden");
  }

  function drawPauseOverlay() {
    ctx.save();
    ctx.fillStyle = "rgba(4, 14, 24, 0.58)";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f2cf7e";
    ctx.font = "900 42px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PAUSED", W / 2, H / 2 - 12);
    ctx.fillStyle = "#9db6c9";
    ctx.font = "600 16px Segoe UI, sans-serif";
    ctx.fillText("Press P or Esc to Resume", W / 2, H / 2 + 24);
    ctx.restore();
  }

  function drawAutoclave() {
    const ax = tether.anchorX;
    const ay = tether.anchorY;
    const ratio = Math.max(0, Math.min(1, pressure / 100));
    const ready = ratio >= 1;
    const jitter = ready ? Math.sin(elapsed * 42) * 1.4 : 0;

    ctx.save();
    ctx.translate(ax + jitter, ay - 36);

    // Side steam pipes & venting valves
    ctx.strokeStyle = "#b57c3c";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-30, 8);
    ctx.lineTo(-48, 8);
    ctx.lineTo(-48, -10);
    ctx.moveTo(30, 8);
    ctx.lineTo(48, 8);
    ctx.lineTo(48, -10);
    ctx.stroke();

    // Spinning interactive valve wheels (V / click left = Vent, B / click right = Boost)
    for (const side of ["left", "right"]) {
      const vx = side === "left" ? -48 : 48;
      const fb = valveFeedback[side];
      const activeGlow = fb > 0;
      const scale = 1 + fb * 0.45;
      ctx.save();
      ctx.translate(vx, -12);
      ctx.scale(scale, scale);
      ctx.rotate(elapsed * (0.6 + ratio * 4) + fb * 18 * (side === "left" ? -1 : 1));
      ctx.strokeStyle = activeGlow
        ? (side === "left" ? "#9fe8ff" : "#ffcf70")
        : (ready ? "#fff099" : "#f2cf7e");
      ctx.lineWidth = activeGlow ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 8);
      ctx.stroke();
      ctx.restore();
    }

    // Live steam puffs rising from valves when pressure builds
    if (ratio > 0.35) {
      const puffAlpha = 0.14 + ratio * 0.25;
      ctx.fillStyle = ready
        ? `rgba(255, 240, 170, ${puffAlpha})`
        : `rgba(220, 245, 255, ${puffAlpha * 0.7})`;
      for (const vx of [-48, 48]) {
        const lift = (elapsed * 34 + (vx > 0 ? 12 : 0)) % 28;
        ctx.beginPath();
        ctx.arc(vx + Math.sin(elapsed * 5 + vx) * 3, -22 - lift, 4 + lift * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Main brass boiler / sterilization chamber body
    const bodyGrad = ctx.createLinearGradient(-32, -26, 32, 32);
    bodyGrad.addColorStop(0, "#7d591e");
    bodyGrad.addColorStop(0.5, "#d4a44a");
    bodyGrad.addColorStop(1, "#4d3410");
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = ready ? "#fff099" : "#f2cf7e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-30, -24, 60, 56, 12);
    ctx.fill();
    ctx.stroke();

    // Sterilization chamber glass viewport
    if (sterilization.active) {
      const inSafe = pressure >= 35 && pressure <= 70;
      const gRad = ctx.createRadialGradient(0, 1, 4, 0, 1, 34);
      gRad.addColorStop(0, inSafe ? "rgba(63, 224, 208, 0.55)" : "rgba(255, 91, 91, 0.55)");
      gRad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = gRad;
      ctx.beginPath();
      ctx.arc(0, 1, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#081b29";
    ctx.beginPath();
    ctx.roundRect(-18, -14, 36, 30, 8);
    ctx.fill();

    // Chamber fill level & glow connected to pressure
    const fillH = Math.max(2, Math.floor(26 * ratio));
    const chamberColor = ready ? "#fff099" : ratio > 0.65 ? "#ff9f43" : "#3fe0d0";
    ctx.fillStyle = chamberColor;
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.roundRect(-16, 14 - fillH, 32, fillH, 5);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = "#f2cf7e";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-18, -14, 36, 30, 8);
    ctx.stroke();

    // Analog pressure gauge mounted above boiler
    ctx.save();
    ctx.translate(0, -34);
    ctx.fillStyle = "#162433";
    ctx.strokeStyle = ready ? "#fff099" : "#f2cf7e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gauge arc zones: Safe band (35-70% green/teal), Red warning zone (80-100% red)
    const startAng = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, 10, startAng, startAng + sweep);
    ctx.stroke();

    ctx.strokeStyle = "#3fe0d0";
    ctx.beginPath();
    ctx.arc(0, 0, 10, startAng + sweep * 0.35, startAng + sweep * 0.7);
    ctx.stroke();

    ctx.strokeStyle = "#ff5b5b";
    ctx.beginPath();
    ctx.arc(0, 0, 10, startAng + sweep * 0.8, startAng + sweep);
    ctx.stroke();

    // Rotating gauge needle tied directly to pressure (0..100%)
    const needleAng = startAng + ratio * sweep;
    ctx.strokeStyle = ready ? "#fff099" : ratio >= 0.8 ? "#ff5b5b" : "#f2cf7e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(needleAng) * 10, Math.sin(needleAng) * 10);
    ctx.stroke();
    ctx.restore();

    // Sterilization cycle progress bar when a tray is inside the chamber
    if (sterilization.active) {
      const inSafe = pressure >= 35 && pressure <= 70;
      const bw = 66;
      const bh = 7;
      ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -62, bw, bh, 4);
      ctx.fill();
      ctx.fillStyle = inSafe ? "#3fe0d0" : "#ff5b5b";
      ctx.beginPath();
      ctx.roundRect(-bw / 2 + 1, -61, Math.max(2, (bw - 2) * Math.min(1, sterilization.progress)), bh - 2, 3);
      ctx.fill();
      ctx.font = "800 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = inSafe ? "#3fe0d0" : "#ff8585";
      ctx.fillText(inSafe ? "STERILIZING..." : "HOLD 35-70%!", 0, -68);
    }

    ctx.restore();
  }

  function drawTether() {
    // Autoclave winch anchor hub on central dock
    ctx.save();
    ctx.translate(tether.anchorX, tether.anchorY);
    ctx.fillStyle = "#5c4117";
    ctx.strokeStyle = tether.attached ? "#3fe0d0" : "#f2cf7e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tether.attached ? "#3fe0d0" : "#f2cf7e";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (!tether.attached) return;

    const dx = rig.x - tether.anchorX;
    const dy = (rig.y - 12) - tether.anchorY;
    const dist = Math.hypot(dx, dy);
    const taut = dist >= tether.length - 4;

    ctx.save();
    ctx.strokeStyle = taut ? "#3fe0d0" : "rgba(242, 207, 126, 0.85)";
    ctx.lineWidth = taut ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(tether.anchorX, tether.anchorY);
    if (!taut) {
      const mx = (tether.anchorX + rig.x) / 2;
      const my = (tether.anchorY + rig.y - 12) / 2 + 18;
      ctx.quadraticCurveTo(mx, my, rig.x, rig.y - 12);
    } else {
      ctx.lineTo(rig.x, rig.y - 12);
    }
    ctx.stroke();
    // Winch movement pulse traveling along cable when reeling in (Q) or paying out (R)
    const reeling = keys.has("KeyQ") || keys.has("KeyR");
    if (reeling) {
      const u = keys.has("KeyQ")
        ? 1 - ((elapsed * 2.4) % 1)
        : (elapsed * 2.4) % 1;
      const px = tether.anchorX + (rig.x - tether.anchorX) * u;
      const py = tether.anchorY + ((rig.y - 12) - tether.anchorY) * u;
      ctx.fillStyle = "#fff099";
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShadowHazard() {
    if (!shadowPos) return;
    ctx.save();
    // Subtle spectral ribbon along upcoming delayed path
    if (pathHistory.length > 1) {
      ctx.strokeStyle = "rgba(186, 85, 255, 0.25)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      const step = Math.max(1, Math.floor(pathHistory.length / 24));
      for (let i = 0; i < pathHistory.length; i += step) {
        const pt = pathHistory[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y - 6);
        else ctx.lineTo(pt.x, pt.y - 6);
      }
      ctx.stroke();
    }

    // Shadow rig silhouette
    ctx.translate(shadowPos.x, shadowPos.y);
    const pulse = 0.65 + Math.sin(elapsed * 8) * 0.2;
    const glow = ctx.createRadialGradient(0, -4, 4, 0, -4, 40);
    glow.addColorStop(0, `rgba(186, 85, 255, ${pulse * 0.6})`);
    glow.addColorStop(1, "rgba(186, 85, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -4, 40, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(38, 12, 56, ${pulse + 0.15})`;
    ctx.strokeStyle = "#d966ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-28, -8, 56, 26, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ff4d94";
    ctx.beginPath();
    ctx.arc(0, 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shakeTime > 0) {
      const dx = (Math.random() - 0.5) * shakeMag * 2;
      const dy = (Math.random() - 0.5) * shakeMag * 2;
      ctx.translate(dx, dy);
    }

    drawBackground();

    // Steam pulse ring
    if (pulseWave) {
      ctx.beginPath();
      ctx.arc(pulseWave.x, pulseWave.y, pulseWave.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 240, 153, ${pulseWave.alpha})`;
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    for (const tr of sealedTrays) {
      const bob = Math.sin(tr.phase) * 3;
      ctx.save();
      ctx.translate(tr.x, tr.y + bob);
      ctx.fillStyle = "#c9973e";
      ctx.strokeStyle = "#3fe0d0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-18, -7, 36, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3fe0d0";
      ctx.fillRect(-6, -3, 12, 6);
      ctx.restore();
    }

    for (const e of entities) drawEntity(e);
    drawAutoclave();
    drawTether();
    drawHarpoon();
    drawShadowHazard();
    drawRig();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating texts
    ctx.font = "800 16px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    for (const ft of floatingTexts) {
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Red pressure warning edge vignette (80%+)
    if (state === "playing" && pressure >= 80) {
      const warnAlpha = (0.14 + Math.sin(elapsed * 9) * 0.08) * Math.min(1, (pressure - 78) / 22);
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, W * 0.62);
      vg.addColorStop(0, "rgba(255, 60, 60, 0)");
      vg.addColorStop(1, `rgba(255, 60, 60, ${warnAlpha})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    if (state === "playing" && LEVELS[selectedLevel]?.guided) {
      let guideText = "STEP 1: Collect the Sealed Tray on the dock";
      if (level1Completed) {
        guideText = "GREAT JOB! Keep sterilizing or pause to switch stages.";
      } else if (sterilization.active) {
        guideText = "STEP 3: Hold pressure in 35-70% SAFE band (V = Vent, B = Boost)";
      } else if (carryingTray) {
        guideText = "STEP 2: Press T for Winch-Tether & deliver Tray to the Autoclave";
      }
      ctx.save();
      ctx.fillStyle = "rgba(6, 20, 34, 0.78)";
      ctx.strokeStyle = "rgba(242, 207, 126, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 270, H - 36, 540, 26, 8);
      ctx.fill();
      ctx.stroke();
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = level1Completed ? "#3fe0d0" : "#f2cf7e";
      ctx.fillText(guideText, W / 2, H - 19);
      ctx.restore();
    }

    if (state === "paused") {
      drawPauseOverlay();
    }

    ctx.restore();
  }

  function loop(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Event listeners
  window.addEventListener("keydown", (e) => {
    if (["Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);

    if (e.code === "KeyP") {
      togglePause();
      return;
    }

    if (e.code === "Escape") {
      if (instructionsModal && !instructionsModal.classList.contains("hidden")) {
        instructionsModal.classList.add("hidden");
      } else if (state === "playing" || state === "paused") {
        togglePause();
      } else if (state === "gameover") {
        returnToTitle();
      }
      return;
    }

    if (e.code === "Space" && state === "playing") {
      fireHarpoon();
    } else if (e.code === "KeyR" && state === "gameover") {
      startGame();
    } else if (e.code === "KeyV" && state === "playing") {
      operateValve("left");
    } else if (e.code === "KeyB" && state === "playing") {
      operateValve("right");
    } else if (e.code === "KeyT" && state === "playing") {
      tether.attached = !tether.attached;
      if (tether.attached) {
        const d = Math.hypot(rig.x - tether.anchorX, (rig.y - 12) - tether.anchorY);
        tether.length = Math.max(tether.minLen, Math.min(tether.maxLen, d));
        playTone(300, 520, 0.1, "triangle", 0.07);
        spawnText(rig.x, rig.y - 54, "TETHER LOCKED", "#3fe0d0");
      } else {
        playTone(460, 220, 0.1, "triangle", 0.06);
        spawnText(rig.x, rig.y - 54, "TETHER RELEASED", "#f2cf7e");
      }
    } else if ((e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight") && state === "playing") {
      triggerSteamPulse();
    } else if (e.code === "Enter" && state === "gameover") {
      startGame();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && state === "playing") {
      state = "paused";
    } else {
      lastTime = performance.now();
    }
  });

  window.addEventListener("keyup", (e) => keys.delete(e.code));

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * W;
    mouse.y = ((e.clientY - rect.top) / rect.height) * H;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (state !== "playing") return;
    if (e.button === 0) {
      const rect = canvas.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * W;
      const cy = ((e.clientY - rect.top) / rect.height) * H;
      const vy = tether.anchorY - 48;
      if (Math.hypot(cx - (tether.anchorX - 48), cy - vy) <= 22) {
        operateValve("left");
        return;
      }
      if (Math.hypot(cx - (tether.anchorX + 48), cy - vy) <= 22) {
        operateValve("right");
        return;
      }
      fireHarpoon();
    }
    if (e.button === 2) triggerSteamPulse();
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  startBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);
  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
  });

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      selectedLevel = Number(card.dataset.level) || 0;
      levelCards.forEach((c) => c.classList.toggle("active", c === card));
      playTone(360 + selectedLevel * 80, 480 + selectedLevel * 80, 0.08, "triangle", 0.05);
    });
  });

  if (instructionsBtn && instructionsModal) {
    instructionsBtn.addEventListener("click", () => {
      instructionsModal.classList.remove("hidden");
    });
  }
  if (closeInstructionsBtn && instructionsModal) {
    closeInstructionsBtn.addEventListener("click", () => {
      instructionsModal.classList.add("hidden");
    });
  }

  if (nextLevelBtn) {
    nextLevelBtn.addEventListener("click", () => {
      selectedLevel = Math.min(LEVELS.length - 1, selectedLevel + 1);
      levelCards.forEach((c) => c.classList.toggle("active", Number(c.dataset.level) === selectedLevel));
      startGame();
    });
  }
  if (replayLevelBtn) {
    replayLevelBtn.addEventListener("click", startGame);
  }
  if (completeMenuBtn) {
    completeMenuBtn.addEventListener("click", returnToTitle);
  }
  if (gameOverMenuBtn) {
    gameOverMenuBtn.addEventListener("click", returnToTitle);
  }

  initBubbles();
  updateHUD();
  requestAnimationFrame(loop);
})();
