(function () {
  "use strict";

  const TOTAL_SHOTS = 15;
  const GRID_SIZE = 3;
  const ZONE_COUNT = GRID_SIZE * GRID_SIZE;
  const ANIM_DURATION = 500;
  const FAST_ANIM_DURATION = 280;
  const ANALYSIS_THRESHOLD = 5;
  const CREDITS_PER_GOAL = 1;

  const ZONE_NAMES = [
    "Верх-лево", "Верх-центр", "Верх-право",
    "Центр-лево", "Центр", "Центр-право",
    "Низ-лево", "Низ-центр", "Низ-право",
  ];

  const AI_LEVELS = {
    1: { name: "Новичок", smartChance: 0, topZones: 9 },
    2: { name: "Анализирует", smartChance: 0.45, topZones: 3 },
    3: { name: "Предсказывает", smartChance: 0.65, topZones: 2 },
    4: { name: "Почти непобедим", smartChance: 0.8, topZones: 1 },
  };

  const UPGRADES = [
    {
      id: "power",
      name: "Усиленный удар",
      description: "Пробивает блок — снижает шанс сейва на 50%",
      price: 3,
    },
    {
      id: "hidden",
      name: "Скрытый удар",
      description: "Скрывает намерение — AI хуже предсказывает зону",
      price: 4,
    },
    {
      id: "fake",
      name: "Ложное движение",
      description: "Обманный финт — 45% шанс увести вратаря не туда",
      price: 5,
    },
    {
      id: "superSpeed",
      name: "Суперскорость мяча",
      description: "Молниеносный удар — +40% к шансу гола и быстрый мяч",
      price: 6,
    },
  ];

  const UPGRADE_EFFECTS = {
    power: { saveOverrideChance: 0.5 },
    hidden: { aiSmartMultiplier: 0.35 },
    fake: { deceiveChance: 0.45 },
    superSpeed: { saveOverrideChance: 0.4 },
  };

  const EVENT_INTERVAL = 3;

  const EVENTS = [
    {
      id: "aiOverheat",
      name: "Перегрев ИИ",
      description: "AI перегрелся — предсказания временно слабее",
      cssClass: "event--overheat",
    },
    {
      id: "sensorFailure",
      name: "Сбой датчиков",
      description: "Датчики сбоили — вратарь прыгает вслепую",
      cssClass: "event--sensor",
    },
    {
      id: "turboKeeper",
      name: "Турборежим вратаря",
      description: "AI ускорен — точность прогнозов выше",
      cssClass: "event--turbo",
    },
    {
      id: "magneticBall",
      name: "Магнитный мяч",
      description: "Мяч намагничен — +40% шанс забить",
      cssClass: "event--magnetic",
    },
    {
      id: "energyShield",
      name: "Энергетический щит",
      description: "Щит активен — +35% шанс сейва",
      cssClass: "event--shield",
    },
  ];

  const EVENT_EFFECTS = {
    aiOverheat: { aiSmartMultiplier: 0.25 },
    turboKeeper: { aiSmartMultiplier: 1.45, aiSmartCap: 0.95 },
    magneticBall: { goalBoostChance: 0.4 },
    energyShield: { saveBoostChance: 0.35 },
  };

  const STORAGE_KEY = "penalty2050_records";

  const state = {
    shotsLeft: TOTAL_SHOTS,
    goals: 0,
    credits: 0,
    maxAILevelReached: 1,
    activeUpgrade: null,
    activeEvent: null,
    isAnimating: false,
    gameOver: false,
    shotHistory: [],
    zoneStats: Array(ZONE_COUNT).fill(0),
    aiPredictions: 0,
    aiCorrect: 0,
    lastKeeperUsedAI: false,
  };

  const els = {
    stadium: document.getElementById("stadium"),
    goalGrid: document.getElementById("goal-grid"),
    keeper: document.getElementById("keeper"),
    ball: document.getElementById("ball"),
    fxGoalFlash: document.getElementById("fx-goal-flash"),
    fxSaveBurst: document.getElementById("fx-save-burst"),
    message: document.getElementById("message"),
    activeUpgrade: document.getElementById("active-upgrade"),
    shotsLeft: document.getElementById("shots-left"),
    goalsCount: document.getElementById("goals-count"),
    creditsCount: document.getElementById("credits-count"),
    resultScreen: document.getElementById("result-screen"),
    finalGoals: document.getElementById("final-goals"),
    finalCredits: document.getElementById("final-credits"),
    finalAILevel: document.getElementById("final-ai-level"),
    resultPercent: document.getElementById("result-percent"),
    resultBadge: document.getElementById("result-badge"),
    resultBadgeIcon: document.getElementById("result-badge-icon"),
    resultPlayerTitle: document.getElementById("result-player-title"),
    newRecordMsg: document.getElementById("new-record-msg"),
    recordBestRow: document.getElementById("record-best-row"),
    recordBestGoals: document.getElementById("record-best-goals"),
    recordMaxAI: document.getElementById("record-max-ai"),
    recordTotalMatches: document.getElementById("record-total-matches"),
    btnRestart: document.getElementById("btn-restart"),
    btnResetRecords: document.getElementById("btn-reset-records"),
    aiLevel: document.getElementById("ai-level"),
    favoriteZone: document.getElementById("favorite-zone"),
    aiAccuracy: document.getElementById("ai-accuracy"),
    zoneHeatmap: document.getElementById("zone-heatmap"),
    shopGrid: document.getElementById("shop-grid"),
    eventBanner: document.getElementById("event-banner"),
    eventTitle: document.getElementById("event-title"),
    eventDesc: document.getElementById("event-desc"),
  };

  let zoneButtons = [];

  function init() {
    buildGoalGrid();
    buildHeatmap();
    buildShop();
    resetKeeperPosition();
    resetBallPosition();
    els.btnRestart.addEventListener("click", restartGame);
    els.btnResetRecords.addEventListener("click", resetAllRecords);
    els.message.textContent = `Выберите зону (${ANALYSIS_THRESHOLD} до анализа AI)`;
    updateHUD();
    updateAIPanel();
    updateShop();
    updateActiveUpgradeDisplay();
    updateEventBanner();
  }

  function buildGoalGrid() {
    els.goalGrid.innerHTML = "";
    zoneButtons = [];

    for (let i = 0; i < ZONE_COUNT; i++) {
      const btn = document.createElement("button");
      btn.className = "zone-btn";
      btn.dataset.zone = i;
      btn.setAttribute("aria-label", `Зона удара ${i + 1}`);
      btn.addEventListener("click", () => onZoneClick(i));
      els.goalGrid.appendChild(btn);
      zoneButtons.push(btn);
    }
  }

  function buildHeatmap() {
    els.zoneHeatmap.innerHTML = "";
    for (let i = 0; i < ZONE_COUNT; i++) {
      const cell = document.createElement("div");
      cell.className = "heatmap-cell";
      cell.dataset.zone = i;
      cell.textContent = "0";
      els.zoneHeatmap.appendChild(cell);
    }
  }

  function buildShop() {
    els.shopGrid.innerHTML = "";

    UPGRADES.forEach((upgrade) => {
      const card = document.createElement("article");
      card.className = "shop-item";
      card.dataset.upgradeId = upgrade.id;

      card.innerHTML = `
        <h3 class="shop-item-name">${upgrade.name}</h3>
        <p class="shop-item-desc">${upgrade.description}</p>
        <div class="shop-item-footer">
          <span class="shop-item-price">${upgrade.price} 💎</span>
          <button class="shop-buy-btn" data-upgrade-id="${upgrade.id}">
            Купить
          </button>
        </div>
      `;

      card.querySelector(".shop-buy-btn").addEventListener("click", () => {
        buyUpgrade(upgrade.id);
      });

      els.shopGrid.appendChild(card);
    });
  }

  function getUpgradeById(id) {
    return UPGRADES.find((u) => u.id === id);
  }

  function canBuyUpgrade() {
    return !state.gameOver && !state.isAnimating && !state.activeUpgrade;
  }

  function buyUpgrade(id) {
    if (!canBuyUpgrade()) {
      if (state.activeUpgrade) {
        els.message.textContent = "Сначала используйте купленное улучшение!";
        els.message.className = "message";
      }
      return;
    }

    const upgrade = getUpgradeById(id);
    if (!upgrade) return;

    if (state.credits < upgrade.price) {
      els.message.textContent = `Недостаточно кредитов! Нужно ${upgrade.price} 💎`;
      els.message.className = "message save";
      return;
    }

    state.credits -= upgrade.price;
    state.activeUpgrade = id;
    updateHUD();
    updateShop();
    updateActiveUpgradeDisplay();

    els.message.textContent = `${upgrade.name} активирован на следующий удар!`;
    els.message.className = "message goal";
  }

  function updateShop() {
    const cards = els.shopGrid.querySelectorAll(".shop-item");

    cards.forEach((card) => {
      const id = card.dataset.upgradeId;
      const upgrade = getUpgradeById(id);
      const btn = card.querySelector(".shop-buy-btn");
      const canBuy = canBuyUpgrade() && state.credits >= upgrade.price;

      btn.disabled = !canBuy;
      card.classList.toggle("shop-item--disabled", !canBuy);
      card.classList.toggle("shop-item--ready", canBuy);

      if (state.activeUpgrade === id) {
        card.classList.add("shop-item--active");
      } else {
        card.classList.remove("shop-item--active");
      }
    });
  }

  function updateActiveUpgradeDisplay() {
    if (state.activeUpgrade) {
      const upgrade = getUpgradeById(state.activeUpgrade);
      els.activeUpgrade.textContent = `⚡ Готово к удару: ${upgrade.name}`;
      els.activeUpgrade.classList.remove("hidden");
    } else {
      els.activeUpgrade.textContent = "";
      els.activeUpgrade.classList.add("hidden");
    }
  }

  function consumeActiveUpgrade() {
    const used = state.activeUpgrade;
    state.activeUpgrade = null;
    updateShop();
    updateActiveUpgradeDisplay();
    return used;
  }

  function getEventById(id) {
    return EVENTS.find((e) => e.id === id);
  }

  function pickRandomEvent() {
    return EVENTS[Math.floor(Math.random() * EVENTS.length)];
  }

  function shouldTriggerEventForNextShot() {
    const nextShotNumber = getShotsTaken() + 1;
    return nextShotNumber % EVENT_INTERVAL === 0 && state.shotsLeft > 0;
  }

  function triggerEvent(event) {
    state.activeEvent = event.id;
    updateEventBanner();
    playEventShake();
  }

  function playEventShake() {
    els.stadium.classList.remove("event-shake");
    void els.stadium.offsetWidth;
    els.stadium.classList.add("event-shake");
    setTimeout(() => els.stadium.classList.remove("event-shake"), 600);
  }

  function playGoalFlash() {
    els.fxGoalFlash.classList.remove("active");
    void els.fxGoalFlash.offsetWidth;
    els.fxGoalFlash.classList.add("active");
    setTimeout(() => els.fxGoalFlash.classList.remove("active"), 700);
  }

  function playSaveEffect() {
    els.fxSaveBurst.classList.remove("active");
    void els.fxSaveBurst.offsetWidth;
    els.fxSaveBurst.classList.add("active");
    setTimeout(() => els.fxSaveBurst.classList.remove("active"), 750);
  }

  function consumeActiveEvent() {
    const used = state.activeEvent;
    state.activeEvent = null;
    updateEventBanner();
    return used;
  }

  function updateEventBanner() {
    if (!state.activeEvent) {
      els.eventBanner.classList.add("hidden");
      els.eventBanner.className = "event-banner hidden";
      return;
    }

    const event = getEventById(state.activeEvent);
    if (!event) return;

    els.eventTitle.textContent = event.name;
    els.eventDesc.textContent = event.description;
    els.eventBanner.className = `event-banner ${event.cssClass}`;
  }

  function maybeScheduleNextEvent() {
    if (shouldTriggerEventForNextShot()) {
      triggerEvent(pickRandomEvent());
    }
  }

  function getAILevelName(level) {
    const config = AI_LEVELS[level];
    return config ? `${level} — ${config.name}` : `${level}`;
  }

  function getPlayerTitle(goals) {
    if (goals >= 12) return "Легенда RoboCup";
    if (goals >= 8) return "Звезда RoboCup";
    if (goals >= 4) return "Игрок Академии";
    return "Любитель";
  }

  function getTitleBadgeClass(goals) {
    if (goals >= 12) return "badge--legend";
    if (goals >= 8) return "badge--star";
    if (goals >= 4) return "badge--academy";
    return "badge--amateur";
  }

  function getTitleBadgeIcon(goals) {
    if (goals >= 12) return "👑";
    if (goals >= 8) return "⭐";
    if (goals >= 4) return "🎓";
    return "🎯";
  }

  function getDefaultRecords() {
    return { bestGoals: 0, maxAILevel: 0, totalMatches: 0 };
  }

  function loadRecords() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultRecords();
      const data = JSON.parse(raw);
      return {
        bestGoals: Number(data.bestGoals) || 0,
        maxAILevel: Number(data.maxAILevel) || 0,
        totalMatches: Number(data.totalMatches) || 0,
      };
    } catch {
      return getDefaultRecords();
    }
  }

  function saveRecords(records) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }

  function updateRecordsAfterMatch(goals, maxAILevel) {
    const records = loadRecords();
    records.bestGoals = Math.max(records.bestGoals, goals);
    records.maxAILevel = Math.max(records.maxAILevel, maxAILevel);
    records.totalMatches += 1;
    saveRecords(records);
    return records;
  }

  function resetAllRecords() {
    localStorage.removeItem(STORAGE_KEY);
    const records = getDefaultRecords();
    updateRecordsDisplay(records);
    els.newRecordMsg.classList.add("hidden");
    els.recordBestRow.classList.remove("result-row--highlight");
  }

  function updateRecordsDisplay(records) {
    els.recordBestGoals.textContent = records.bestGoals;
    els.recordMaxAI.textContent = records.maxAILevel > 0
      ? getAILevelName(records.maxAILevel)
      : "—";
    els.recordTotalMatches.textContent = records.totalMatches;
  }

  function updateResultScreen(goals, maxAILevel, credits, records, isNewRecord) {
    const percent = Math.round((goals / TOTAL_SHOTS) * 100);

    els.finalGoals.textContent = goals;
    els.resultPercent.textContent = `${percent}%`;
    els.finalAILevel.textContent = getAILevelName(maxAILevel);
    els.finalCredits.textContent = credits;
    els.resultPlayerTitle.textContent = getPlayerTitle(goals);
    els.resultBadge.className = `result-badge ${getTitleBadgeClass(goals)}`;
    els.resultBadgeIcon.textContent = getTitleBadgeIcon(goals);

    if (isNewRecord) {
      els.newRecordMsg.classList.remove("hidden");
      els.recordBestRow.classList.add("result-row--highlight");
    } else {
      els.newRecordMsg.classList.add("hidden");
      els.recordBestRow.classList.remove("result-row--highlight");
    }

    updateRecordsDisplay(records);
  }

  function trackMaxAILevel() {
    state.maxAILevelReached = Math.max(
      state.maxAILevelReached,
      getAILevel()
    );
  }

  function getShotsTaken() {
    return TOTAL_SHOTS - state.shotsLeft;
  }

  function getAILevel() {
    const taken = getShotsTaken();
    if (taken < ANALYSIS_THRESHOLD) return 1;
    if (taken < 8) return 2;
    if (taken < 11) return 3;
    return 4;
  }

  function getFavoriteZone() {
    let maxCount = 0;
    let favorite = -1;

    state.zoneStats.forEach((count, zone) => {
      if (count > maxCount) {
        maxCount = count;
        favorite = zone;
      }
    });

    return favorite;
  }

  function getRankedZones() {
    return state.zoneStats
      .map((count, zone) => ({ zone, count }))
      .sort((a, b) => b.count - a.count || a.zone - b.zone);
  }

  function randomZone() {
    return Math.floor(Math.random() * ZONE_COUNT);
  }

  function randomZoneExcept(except) {
    let zone = randomZone();
    while (zone === except && ZONE_COUNT > 1) {
      zone = randomZone();
    }
    return zone;
  }

  function pickWeightedZone(candidates) {
    const total = candidates.reduce((sum, c) => sum + c.weight, 0);
    let roll = Math.random() * total;

    for (const c of candidates) {
      roll -= c.weight;
      if (roll <= 0) return c.zone;
    }

    return candidates[candidates.length - 1].zone;
  }

  function getEffectiveSmartChance(baseChance) {
    let chance = baseChance;

    if (state.activeUpgrade === "hidden") {
      chance *= UPGRADE_EFFECTS.hidden.aiSmartMultiplier;
    }

    const eventId = state.activeEvent;
    if (eventId === "aiOverheat") {
      chance *= EVENT_EFFECTS.aiOverheat.aiSmartMultiplier;
    }
    if (eventId === "turboKeeper") {
      chance *= EVENT_EFFECTS.turboKeeper.aiSmartMultiplier;
      chance = Math.min(EVENT_EFFECTS.turboKeeper.aiSmartCap, chance);
    }

    return chance;
  }

  function chooseKeeperZone() {
    if (state.activeEvent === "sensorFailure") {
      state.lastKeeperUsedAI = false;
      return randomZone();
    }

    const level = getAILevel();
    const config = AI_LEVELS[level];

    if (level === 1 || getShotsTaken() < ANALYSIS_THRESHOLD) {
      state.lastKeeperUsedAI = false;
      return randomZone();
    }

    const smartChance = getEffectiveSmartChance(config.smartChance);

    if (Math.random() > smartChance) {
      state.lastKeeperUsedAI = false;
      return randomZone();
    }

    state.lastKeeperUsedAI = true;
    const ranked = getRankedZones();
    const top = ranked.slice(0, config.topZones);

    const candidates = top.map((entry, index) => ({
      zone: entry.zone,
      weight: Math.max(1, entry.count) * (config.topZones - index),
    }));

    return pickWeightedZone(candidates);
  }

  function resolveShotOutcome(playerZone, keeperZone, upgradeUsed, eventUsed) {
    let displayKeeperZone = keeperZone;
    let isSave = playerZone === keeperZone;
    let effectMessage = null;

    if (upgradeUsed === "fake" && isSave) {
      if (Math.random() < UPGRADE_EFFECTS.fake.deceiveChance) {
        displayKeeperZone = randomZoneExcept(playerZone);
        isSave = false;
        effectMessage = "Ложное движение! Вратарь обманут!";
      }
    }

    if (isSave && upgradeUsed === "power") {
      if (Math.random() < UPGRADE_EFFECTS.power.saveOverrideChance) {
        isSave = false;
        effectMessage = "Усиленный удар пробил блок!";
      }
    }

    if (isSave && upgradeUsed === "superSpeed") {
      if (Math.random() < UPGRADE_EFFECTS.superSpeed.saveOverrideChance) {
        isSave = false;
        effectMessage = "Суперскорость! Мяч не поймать!";
      }
    }

    if (isSave && eventUsed === "magneticBall") {
      if (Math.random() < EVENT_EFFECTS.magneticBall.goalBoostChance) {
        isSave = false;
        effectMessage = effectMessage || "Магнитный мяч притянул гол!";
      }
    }

    if (!isSave && eventUsed === "energyShield") {
      if (Math.random() < EVENT_EFFECTS.energyShield.saveBoostChance) {
        isSave = true;
        displayKeeperZone = playerZone;
        effectMessage = "Энергетический щит отбил мяч!";
      }
    }

    return { isSave, displayKeeperZone, effectMessage };
  }

  function recordShot(playerZone, keeperZone) {
    state.shotHistory.push(playerZone);
    state.zoneStats[playerZone]++;

    if (state.lastKeeperUsedAI) {
      state.aiPredictions++;
      if (playerZone === keeperZone) {
        state.aiCorrect++;
      }
    }
  }

  function awardGoalCredits() {
    state.credits += CREDITS_PER_GOAL;
  }

  function zoneToPosition(zone) {
    const col = zone % GRID_SIZE;
    const row = Math.floor(zone / GRID_SIZE);
    const cellW = 100 / GRID_SIZE;
    const cellH = 100 / GRID_SIZE;
    const padding = (6 / els.goalGrid.offsetWidth) * 100;

    return {
      left: padding + col * cellW + cellW / 2,
      top: padding + row * cellH + cellH / 2,
    };
  }

  function moveKeeperToZone(zone, animate) {
    const pos = zoneToPosition(zone);
    const frameRect = els.goalGrid.parentElement.getBoundingClientRect();
    const gridRect = els.goalGrid.getBoundingClientRect();

    const leftPx =
      (pos.left / 100) * gridRect.width -
      els.keeper.offsetWidth / 2 +
      (gridRect.left - frameRect.left);
    const topPx =
      (pos.top / 100) * gridRect.height -
      els.keeper.offsetHeight / 2 +
      (gridRect.top - frameRect.top);

    if (animate) {
      els.keeper.classList.add("jumping");
      setTimeout(() => els.keeper.classList.remove("jumping"), ANIM_DURATION);
    }

    els.keeper.style.left = `${leftPx}px`;
    els.keeper.style.top = `${topPx}px`;
  }

  function resetKeeperPosition() {
    els.keeper.classList.remove("jumping");
    moveKeeperToZone(4, false);
  }

  function resetBallPosition() {
    els.ball.classList.remove("flying", "scored", "saved", "super-speed");
    els.ball.style.bottom = "12%";
    els.ball.style.left = "50%";
    els.ball.style.marginLeft = "";
    els.ball.style.transform = "scale(1)";
    els.ball.style.transitionDuration = "";
  }

  function getBallTargetCoords(zone) {
    const gameArea = document.querySelector(".game-area");
    const gridRect = els.goalGrid.getBoundingClientRect();
    const areaRect = gameArea.getBoundingClientRect();

    const pos = zoneToPosition(zone);
    const targetX =
      gridRect.left + (pos.left / 100) * gridRect.width - areaRect.left;
    const targetY =
      areaRect.bottom -
      (gridRect.top + (pos.top / 100) * gridRect.height);

    return { x: targetX, y: targetY };
  }

  function flyBallToZone(zone, upgradeUsed) {
    const duration =
      upgradeUsed === "superSpeed" ? FAST_ANIM_DURATION : ANIM_DURATION;

    return new Promise((resolve) => {
      const coords = getBallTargetCoords(zone);
      const ballSize = els.ball.offsetWidth;

      els.ball.classList.add("flying");
      if (upgradeUsed === "superSpeed") {
        els.ball.classList.add("super-speed");
      }
      els.ball.style.marginLeft = "0";
      els.ball.style.transitionDuration = `${duration}ms`;
      els.ball.style.left = `${coords.x - ballSize / 2}px`;
      els.ball.style.bottom = `${coords.y - ballSize / 2}px`;
      els.ball.style.transform = "scale(0.85)";

      setTimeout(resolve, duration);
    });
  }

  function clearZoneHighlights() {
    zoneButtons.forEach((btn) => {
      btn.classList.remove("selected", "keeper-zone", "goal-zone");
    });
  }

  function updateHeatmap() {
    const maxCount = Math.max(...state.zoneStats, 1);
    const favorite = getFavoriteZone();
    const cells = els.zoneHeatmap.querySelectorAll(".heatmap-cell");

    cells.forEach((cell, i) => {
      const count = state.zoneStats[i];
      cell.textContent = count;
      cell.classList.toggle("favorite", i === favorite && count > 0);
      cell.style.setProperty("--heat", count / maxCount);
    });
  }

  function updateAIPanel() {
    const level = getAILevel();
    const config = AI_LEVELS[level];

    els.aiLevel.textContent = `${level} — ${config.name}`;
    els.aiLevel.dataset.level = level;

    const favorite = getFavoriteZone();
    if (favorite >= 0 && state.zoneStats[favorite] > 0) {
      els.favoriteZone.textContent = ZONE_NAMES[favorite];
    } else {
      els.favoriteZone.textContent = "—";
    }

    if (state.aiPredictions > 0) {
      const accuracy = Math.round(
        (state.aiCorrect / state.aiPredictions) * 100
      );
      els.aiAccuracy.textContent = `${accuracy}%`;
    } else if (getShotsTaken() >= ANALYSIS_THRESHOLD) {
      els.aiAccuracy.textContent = "0%";
    } else {
      els.aiAccuracy.textContent = "—";
    }

    updateHeatmap();
  }

  function onZoneClick(playerZone) {
    if (state.isAnimating || state.gameOver) return;

    state.isAnimating = true;
    clearZoneHighlights();
    zoneButtons.forEach((btn) => (btn.disabled = true));

    const upgradeUsed = state.activeUpgrade;
    const eventUsed = state.activeEvent;
    const keeperZone = chooseKeeperZone();
    const outcome = resolveShotOutcome(
      playerZone,
      keeperZone,
      upgradeUsed,
      eventUsed
    );

    zoneButtons[playerZone].classList.add("selected");

    const level = getAILevel();
    const event = eventUsed ? getEventById(eventUsed) : null;
    if (event) {
      els.message.textContent = `${event.name}!`;
    } else if (upgradeUsed === "hidden") {
      els.message.textContent = "Скрытый удар! AI ослеплён…";
    } else if (state.lastKeeperUsedAI) {
      els.message.textContent = "AI предсказывает…";
    } else if (level > 1) {
      els.message.textContent = "Удар! AI ошибся в выборе.";
    } else {
      els.message.textContent = "Удар!";
    }
    els.message.className = "message";

    moveKeeperToZone(outcome.displayKeeperZone, true);

    flyBallToZone(playerZone, upgradeUsed).then(() => {
      consumeActiveUpgrade();
      consumeActiveEvent();
      recordShot(playerZone, keeperZone);

      if (outcome.isSave) {
        zoneButtons[outcome.displayKeeperZone].classList.add("keeper-zone");
        els.ball.classList.add("saved");
        playSaveEffect();
        els.message.textContent = state.lastKeeperUsedAI
          ? "Сейв! AI угадал зону!"
          : "Сейв! Вратарь отбил!";
        els.message.className = "message save";
      } else {
        zoneButtons[playerZone].classList.add("goal-zone");
        els.ball.classList.add("scored");
        playGoalFlash();
        state.goals++;
        awardGoalCredits();
        els.message.textContent = outcome.effectMessage || "ГОЛ!";
        els.message.className = "message goal";
      }

      state.shotsLeft--;
      trackMaxAILevel();
      updateHUD();
      updateAIPanel();
      updateShop();

      setTimeout(() => {
        if (state.shotsLeft <= 0) {
          endGame();
        } else {
          nextRound();
        }
      }, 1200);
    });
  }

  function nextRound() {
    clearZoneHighlights();
    resetBallPosition();
    resetKeeperPosition();

    const taken = getShotsTaken();
    if (taken < ANALYSIS_THRESHOLD) {
      els.message.textContent = `Выберите зону (${ANALYSIS_THRESHOLD - taken} до анализа AI)`;
    } else {
      els.message.textContent = "Выберите зону удара";
    }
    els.message.className = "message";
    zoneButtons.forEach((btn) => (btn.disabled = false));
    state.isAnimating = false;
    updateShop();
    maybeScheduleNextEvent();
  }

  function updateHUD() {
    els.shotsLeft.textContent = state.shotsLeft;
    els.goalsCount.textContent = state.goals;
    els.creditsCount.textContent = state.credits;
  }

  function resetAIState() {
    state.shotHistory = [];
    state.zoneStats = Array(ZONE_COUNT).fill(0);
    state.aiPredictions = 0;
    state.aiCorrect = 0;
    state.lastKeeperUsedAI = false;
  }

  function resetShopState() {
    state.credits = 0;
    state.activeUpgrade = null;
    state.activeEvent = null;
  }

  function endGame() {
    state.gameOver = true;
    state.isAnimating = false;
    state.activeEvent = null;
    trackMaxAILevel();

    const prevRecords = loadRecords();
    const isNewRecord = state.goals > prevRecords.bestGoals;
    const records = updateRecordsAfterMatch(
      state.goals,
      state.maxAILevelReached
    );
    updateResultScreen(
      state.goals,
      state.maxAILevelReached,
      state.credits,
      records,
      isNewRecord
    );
    els.resultScreen.classList.remove("hidden");
    updateShop();
    updateEventBanner();
  }

  function restartGame() {
    state.shotsLeft = TOTAL_SHOTS;
    state.goals = 0;
    state.maxAILevelReached = 1;
    state.isAnimating = false;
    state.gameOver = false;
    resetAIState();
    resetShopState();

    els.resultScreen.classList.add("hidden");
    clearZoneHighlights();
    resetBallPosition();
    resetKeeperPosition();
    els.message.textContent = `Выберите зону (${ANALYSIS_THRESHOLD} до анализа AI)`;
    els.message.className = "message";
    zoneButtons.forEach((btn) => (btn.disabled = false));
    updateHUD();
    updateAIPanel();
    updateShop();
    updateActiveUpgradeDisplay();
    updateEventBanner();
  }

  init();
})();
