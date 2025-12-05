// app.js
// Основная логика WebApp для игры в мафию (фронтенд-демо с ролями, днём, ночью и победителем).

(function () {
  const tg = window.tg;

  const playerNameEl = document.getElementById("playerName");
  const gameStatusEl = document.getElementById("gameStatus");
  const sendReadyBtn = document.getElementById("sendReadyBtn");
  const voteBtn = document.getElementById("voteBtn");

  const roleBlock = document.getElementById("roleBlock");
  const roleNameEl = document.getElementById("roleName");
  const roleDescEl = document.getElementById("roleDesc");

  const playersBlock = document.getElementById("playersBlock");
  const playersCountEl = document.getElementById("playersCount");
  const playersListEl = document.getElementById("playersList");

  const phasePillEl = document.getElementById("phasePill");

  const NIGHT_ACTION_BTN_ID = "nightActionBtn";
  let nightActionBtn = document.getElementById(NIGHT_ACTION_BTN_ID);

  // Если кнопки ещё нет в html — создадим её программно под кнопкой голосования
  if (!nightActionBtn) {
    const actionsContainer = sendReadyBtn.parentElement;
    nightActionBtn = document.createElement("button");
    nightActionBtn.id = NIGHT_ACTION_BTN_ID;
    nightActionBtn.className = "btn btn--secondary";
    nightActionBtn.style.marginTop = "8px";
    nightActionBtn.textContent = "Сделать ночное действие";
    nightActionBtn.disabled = true;
    actionsContainer.appendChild(nightActionBtn);
  }

  // Особые роли, которые должны быть в партии хотя бы по одному
  const SPECIAL_ROLES = ["mafia", "don", "maniac", "sheriff", "doctor", "lawyer"];

  // Описания всех ролей
  const ROLE_DEFS = {
    mafia: {
      key: "mafia",
      name: "Мафия",
      description:
        "Ночью убиваешь мирных жителей, днём притворяешься простым горожанином.",
    },
    don: {
      key: "don",
      name: "Дон",
      description:
        "Глава мафии. Может выбрать окончательную цель для убийства ночью.",
    },
    maniac: {
      key: "maniac",
      name: "Маньяк",
      description:
        "Одиночный игрок. Каждую ночь убивает любого игрока и стремится остаться последним.",
    },
    sheriff: {
      key: "sheriff",
      name: "Комиссар",
      description:
        "Ночью проверяешь игроков и узнаёшь, являются ли они мафией.",
    },
    doctor: {
      key: "doctor",
      name: "Доктор",
      description:
        "Ночью можешь спасти одного игрока от убийства.",
    },
    lawyer: {
      key: "lawyer",
      name: "Адвокат",
      description:
        "Ночью может защитить одного игрока от убийства, обеспечив ему алиби.",
    },
    citizen: {
      key: "citizen",
      name: "Мирный житель",
      description:
        "У тебя нет специальных способностей. Днём обсуждаешь и голосуешь против подозреваемых.",
    },
  };

  const state = {
    user: null,
    role: null,         // роль текущего игрока (ROLE_DEFS[…])
    players: [],        // {id, name, alive, isYou, roleKey}
    phase: "lobby",     // 'lobby' | 'day' | 'night' | 'results' | 'game_over'
    dayNumber: 1,
    selectedTargetId: null, // используется и днём, и ночью как выбранная цель
    hasVoted: false,
    winner: null,       // 'mafia' | 'town' | 'maniac' | null
  };

  // ==== УТИЛИТЫ ====

  function getDisplayName(user) {
    if (!user) return "Неизвестный игрок";
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
    if (fullName) return fullName;
    if (user.username) return "@" + user.username;
    return "Игрок #" + user.id;
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function randomChoice(arr) {
  if (!arr || arr.length === 0) return null;
  const idx = Math.floor(Math.random() * arr.length);
  return arr[idx];
}

  function getAlivePlayers() {
    return state.players.filter((p) => p.alive);
  }

  function getPlayerById(id) {
    return state.players.find((p) => p.id === id) || null;
  }

  // ==== ФАЗЫ ====

  function renderPhase() {
    if (!phasePillEl) return;
    phasePillEl.className = "phase-pill";

    let text = "";
    let extraClass = "";

    switch (state.phase) {
      case "lobby":
        text = "Подготовка";
        extraClass = "phase-pill--lobby";
        break;
      case "day":
        text = "День " + state.dayNumber;
        extraClass = "phase-pill--day";
        break;
      case "night":
        text = "Ночь";
        extraClass = "phase-pill--night";
        break;
      case "results":
        text = "Результаты";
        extraClass = "phase-pill--results";
        break;
      case "game_over":
        text = "Игра окончена";
        extraClass = "phase-pill--results";
        break;
      default:
        text = "Неизвестно";
        extraClass = "phase-pill--lobby";
    }

    phasePillEl.textContent = text;
    phasePillEl.classList.add(extraClass);
  }

  function setPhase(newPhase) {
    state.phase = newPhase;
    renderPhase();
    updateVoteButtonState();
    updateNightActionButtonState();
  }

  // ==== ЮЗЕР / TELEGRAM ====

  function initUser() {
    const user = tg && tg.initDataUnsafe ? tg.initDataUnsafe.user : null;
    state.user = user;

    const displayName = getDisplayName(user);
    playerNameEl.textContent = displayName;

    if (!user) {
      gameStatusEl.innerHTML =
        "<p>Не удалось получить данные пользователя.</p><p class='small-muted'>Открой мини-приложение через Telegram-бота, чтобы авторизоваться.</p>";
      sendReadyBtn.disabled = true;
      if (voteBtn) voteBtn.disabled = true;
      if (nightActionBtn) nightActionBtn.disabled = true;
    }
  }

  function setupMainButton() {
    if (!tg || !tg.MainButton) return;

    try {
      tg.MainButton.setText("Готов играть");
      tg.MainButton.show();
      tg.MainButton.onClick(function () {
        sendReady("main_button");
      });
    } catch (e) {
      console.warn("MainButton error:", e);
    }
  }

  // ==== РОЛЬ И ИГРОКИ ====

  function renderRole(role) {
    if (!role) {
      roleBlock.classList.add("hidden");
      return;
    }

    roleBlock.classList.remove("hidden");
    roleNameEl.textContent = role.name;
    roleDescEl.textContent = role.description;

    roleNameEl.className = "role-pill";

    let pillClass = "role-pill--neutral";

    switch (role.key) {
      case "mafia":
      case "don":
        pillClass = "role-pill--mafia";
        break;
      case "maniac":
        pillClass = "role-pill--maniac";
        break;
      case "sheriff":
        pillClass = "role-pill--sheriff";
        break;
      case "doctor":
        pillClass = "role-pill--doctor";
        break;
      case "lawyer":
        pillClass = "role-pill--lawyer";
        break;
      default:
        pillClass = "role-pill--neutral";
    }

    roleNameEl.classList.add(pillClass);
  }

  function renderPlayers(players) {
    if (!players || !players.length) {
      playersBlock.classList.add("hidden");
      return;
    }

    playersBlock.classList.remove("hidden");
    playersCountEl.textContent = players.length + " чел.";
    playersListEl.innerHTML = "";

    players.forEach((p) => {
      const li = document.createElement("li");
      li.className = "players-list-item";

      const left = document.createElement("div");
      left.className = "player-name-main";

      const nameSpan = document.createElement("span");
      nameSpan.textContent = p.name;
      left.appendChild(nameSpan);

      if (p.isYou) {
        const youTag = document.createElement("span");
        youTag.className = "player-tag-you";
        youTag.textContent = "ты";
        left.appendChild(youTag);
      }

      const right = document.createElement("div");
      right.className = "player-status";

      if (p.alive) {
        right.classList.add("player-status--alive");
        right.textContent = "жив";
      } else {
        right.classList.add("player-status--dead");
        right.textContent = "мертв";
      }

      // кликабельность: днём для голосования, ночью для ночного действия
      const canSelectDay =
        p.alive && !p.isYou && !state.hasVoted && state.phase === "day";
      const canSelectNight =
        p.alive &&
        !p.isYou &&
        state.phase === "night" &&
        roleHasNightTarget(state.role);

      if (canSelectDay || canSelectNight) {
        li.classList.add("players-list-item--selectable");
        li.addEventListener("click", function () {
          setSelectedTarget(p.id);
        });
      }

      if (state.selectedTargetId === p.id) {
        li.classList.add("players-list-item--selected");
      }

      li.appendChild(left);
      li.appendChild(right);
      playersListEl.appendChild(li);
    });

    updateVoteButtonState();
    updateNightActionButtonState();
  }

  function setSelectedTarget(playerId) {
    if (state.selectedTargetId === playerId) {
      state.selectedTargetId = null;
    } else {
      state.selectedTargetId = playerId;
    }
    renderPlayers(state.players);
  }

  function roleHasNightTarget(role) {
    if (!role) return false;
    return ["mafia", "don", "maniac", "sheriff", "doctor", "lawyer"].includes(
      role.key
    );
  }

  // ==== КНОПКИ ====

  function updateVoteButtonState() {
    const canVote =
      !state.hasVoted &&
      state.phase === "day" &&
      !!state.selectedTargetId &&
      state.players.some(
        (p) => p.id === state.selectedTargetId && p.alive && !p.isYou
      );

    if (voteBtn) {
      voteBtn.disabled = !canVote || state.phase !== "day";
    }
  }

  function updateNightActionButtonState() {
    if (!nightActionBtn) return;

    if (state.phase !== "night" || !state.role || !roleHasNightTarget(state.role)) {
      nightActionBtn.style.display = "none";
      nightActionBtn.disabled = true;
      return;
    }

    nightActionBtn.style.display = "block";

    const needsTarget = roleHasNightTarget(state.role);
    const hasTarget =
      !needsTarget || (needsTarget && !!state.selectedTargetId);

    nightActionBtn.disabled = !hasTarget;

    let text = "Сделать ночное действие";
    switch (state.role.key) {
      case "mafia":
      case "don":
        text = "Выбрать жертву (мафия)";
        break;
      case "maniac":
        text = "Выбрать жертву (маньяк)";
        break;
      case "sheriff":
        text = "Проверить игрока";
        break;
      case "doctor":
        text = "Спасти игрока";
        break;
      case "lawyer":
        text = "Защитить игрока";
        break;
    }
    nightActionBtn.textContent = text;
  }

  // ==== МОКИ ИГРЫ (ФРОНТЕНД-ЛОГИКА) ====

  function createDemoPlayers() {
    const meName = getDisplayName(state.user);
    const demoNames = [
      "Алиса",
      "Борис",
      "Чёрный Джек",
      "Комиссар",
      "Доктор",
      "Адвокат",
      "Марина",
      "Лёха",
      "Инкогнито",
    ];

    const totalPlayers = Math.max(SPECIAL_ROLES.length + 2, 8);

    const players = [];

    players.push({
      id: 1,
      name: meName,
      alive: true,
      isYou: true,
      roleKey: null,
    });

    for (let i = 0; i < totalPlayers - 1; i++) {
      players.push({
        id: i + 2,
        name: demoNames[i % demoNames.length],
        alive: true,
        isYou: false,
        roleKey: null,
      });
    }

    if (players.length < SPECIAL_ROLES.length) {
      gameStatusEl.innerHTML =
        "<p>Недостаточно игроков для начала игры.</p><p class='small-muted'>Нужно минимум " +
        SPECIAL_ROLES.length +
        " игроков.</p>";
      return [];
    }

    assignRolesRandomly(players);
    return players;
  }

  function assignRolesRandomly(players) {
    const rolesPool = [...SPECIAL_ROLES];
    while (rolesPool.length < players.length) {
      rolesPool.push("citizen");
    }
    shuffleArray(rolesPool);
    players.forEach((p, index) => {
      p.roleKey = rolesPool[index];
    });
  }

  function simulateGameStart() {
    state.players = createDemoPlayers();
    if (!state.players.length) return;

    const me = state.players.find((p) => p.isYou) || state.players[0];
    const myRoleKey = me.roleKey || "citizen";
    state.role = ROLE_DEFS[myRoleKey] || ROLE_DEFS.citizen;

    state.selectedTargetId = null;
    state.hasVoted = false;
    state.dayNumber = 1;
    state.winner = null;

    setPhase("day");
    renderRole(state.role);
    renderPlayers(state.players);

    gameStatusEl.innerHTML =
      "<p>Партия началась! Сейчас день 1.</p><p class='small-muted'>Обсуждайте, кто мафия, и готовьтесь голосовать.</p>";
  }

  // === ПОБЕДИТЕЛЬ ===

  function checkWinner() {
    const alive = getAlivePlayers();
    const aliveMafia = alive.filter(
      (p) => p.roleKey === "mafia" || p.roleKey === "don"
    ).length;
    const aliveTown = alive.filter(
      (p) => !["mafia", "don", "maniac"].includes(p.roleKey)
    ).length;
    const aliveManiac = alive.filter((p) => p.roleKey === "maniac").length;

    if (aliveMafia === 0 && aliveManiac === 0) {
      return "town";
    }

    if (aliveMafia > 0 && aliveMafia >= aliveTown) {
      return "mafia";
    }

    if (aliveManiac === 1 && alive.length === 1) {
      return "maniac";
    }

    return null;
  }

  function showGameOver(winner) {
    state.phase = "game_over";
    state.winner = winner;
    renderPhase();
    renderPlayers(state.players);

    let title = "";
    let desc = "";

    if (winner === "mafia") {
      title = "Победила мафия";
      desc =
        "Мафия захватила город. Мирные больше не могут сопротивляться.";
    } else if (winner === "town") {
      title = "Победили мирные жители";
      desc =
        "Городу удалось вычислить мафию и остановить убийства.";
    } else if (winner === "maniac") {
      title = "Победил маньяк";
      desc =
        "Маньяк остался один в городе. Никто не смог его остановить.";
    } else {
      title = "Игра окончена";
      desc = "Партия завершена.";
    }

    const rolesList = state.players
      .map((p) => {
        const r = ROLE_DEFS[p.roleKey] || ROLE_DEFS.citizen;
        const aliveText = p.alive ? "жив" : "мертв";
        const youMark = p.isYou ? " (ты)" : "";
        return `${p.name}${youMark} — ${r.name} (${aliveText})`;
      })
      .join("<br>");

    gameStatusEl.innerHTML =
      "<p><strong>" +
      title +
      "</strong></p><p>" +
      desc +
      "</p><p class='small-muted'>Роли игроков:</p><p class='small-muted'>" +
      rolesList +
      "</p>";
  }

  // === ДЕНЬ: ГОЛОСОВАНИЕ ===

  function simulateVotingResults() {
    const targetId = state.selectedTargetId;
    const target = getPlayerById(targetId);

    if (!target || !target.alive) {
      setPhase("results");
      renderPlayers(state.players);
      gameStatusEl.innerHTML =
        "<p>По итогам голосования никто не выбыл.</p><p class='small-muted'>В реальной игре голосование обрабатывает сервер.</p>";
    } else {
      target.alive = false;
      setPhase("results");
      renderPlayers(state.players);
      gameStatusEl.innerHTML =
        "<p>По итогам голосования из игры выбывает: <strong>" +
        target.name +
        "</strong>.</p>" +
        "<p class='small-muted'>В реальной игре голоса всех игроков учитывает сервер.</p>";
    }

    const winner = checkWinner();
    if (winner) {
      setTimeout(() => {
        showGameOver(winner);
      }, 2500);
      return;
    }

    setTimeout(() => {
      simulateNightPhase();
    }, 3000);
  }

  // === НОЧЬ: ДЕЙСТВИЯ РОЛЕЙ ===

  function collectNightActions() {
    const alive = getAlivePlayers();

    const mafiaPlayers = alive.filter(
      (p) => p.roleKey === "mafia" || p.roleKey === "don"
    );
    const maniacPlayers = alive.filter((p) => p.roleKey === "maniac");
    const doctorPlayers = alive.filter((p) => p.roleKey === "doctor");
    const lawyerPlayers = alive.filter((p) => p.roleKey === "lawyer");
    const sheriffPlayers = alive.filter((p) => p.roleKey === "sheriff");

    const actions = [];

    function randomAliveTarget(excludeIds = []) {
      const candidates = alive.filter((p) => !excludeIds.includes(p.id));
      return randomChoice(candidates);
    }

    const me = state.players.find((p) => p.isYou);
    if (me && state.role && roleHasNightTarget(state.role) && state.selectedTargetId) {
      const target = getPlayerById(state.selectedTargetId);
      if (target && target.alive && target.id !== me.id) {
        switch (state.role.key) {
          case "mafia":
          case "don":
            actions.push({
              type: "mafia_kill",
              actorId: me.id,
              targetId: target.id,
            });
            break;
          case "maniac":
            actions.push({
              type: "maniac_kill",
              actorId: me.id,
              targetId: target.id,
            });
            break;
          case "doctor":
            actions.push({
              type: "heal",
              actorId: me.id,
              targetId: target.id,
            });
            break;
          case "lawyer":
            actions.push({
              type: "protect",
              actorId: me.id,
              targetId: target.id,
            });
            break;
          case "sheriff":
            actions.push({
              type: "investigate",
              actorId: me.id,
              targetId: target.id,
            });
            break;
        }
      }
    }

    mafiaPlayers
      .filter((p) => !p.isYou)
      .forEach((p) => {
        const target = randomAliveTarget([p.id, me ? me.id : null].filter(Boolean));
        if (target) {
          actions.push({
            type: p.roleKey === "don" ? "don_kill" : "mafia_kill",
            actorId: p.id,
            targetId: target.id,
          });
        }
      });

    maniacPlayers
      .filter((p) => !p.isYou)
      .forEach((p) => {
        const target = randomAliveTarget([p.id]);
        if (target) {
          actions.push({
            type: "maniac_kill",
            actorId: p.id,
            targetId: target.id,
          });
        }
      });

    doctorPlayers
      .filter((p) => !p.isYou)
      .forEach((p) => {
        const target = randomAliveTarget();
        if (target) {
          actions.push({
            type: "heal",
            actorId: p.id,
            targetId: target.id,
          });
        }
      });

    lawyerPlayers
      .filter((p) => !p.isYou)
      .forEach((p) => {
        const target = randomAliveTarget();
        if (target) {
          actions.push({
            type: "protect",
            actorId: p.id,
            targetId: target.id,
          });
        }
      });

    sheriffPlayers
      .filter((p) => !p.isYou)
      .forEach((p) => {
        const target = randomAliveTarget([p.id]);
        if (target) {
          actions.push({
            type: "investigate",
            actorId: p.id,
            targetId: target.id,
          });
        }
      });

    return actions;
  }

  function resolveNight(actions) {
    let mafiaTargetId = null;
    let maniacTargetId = null;
    const heals = new Set();
    const protects = new Set();
    const investigations = [];

    const donKills = actions.filter((a) => a.type === "don_kill");
    const mafiaKills = actions.filter((a) => a.type === "mafia_kill");
    const maniacKills = actions.filter((a) => a.type === "maniac_kill");

    if (donKills.length > 0) {
      mafiaTargetId = donKills[donKills.length - 1].targetId;
    } else if (mafiaKills.length > 0) {
      mafiaTargetId = mafiaKills[mafiaKills.length - 1].targetId;
    }

    if (maniacKills.length > 0) {
      maniacTargetId = maniacKills[maniacKills.length - 1].targetId;
    }

    actions.forEach((a) => {
      if (a.type === "heal") {
        heals.add(a.targetId);
      }
      if (a.type === "protect") {
        protects.add(a.targetId);
      }
      if (a.type === "investigate") {
        investigations.push(a);
      }
    });

    const diedTonight = [];
    const savedTonight = [];

    function attemptKill(targetId) {
      const player = getPlayerById(targetId);
      if (!player || !player.alive) return;

      const saved = heals.has(targetId) || protects.has(targetId);
      if (saved) {
        if (!savedTonight.includes(player)) savedTonight.push(player);
        return;
      }

      if (!diedTonight.includes(player)) diedTonight.push(player);
    }

    if (mafiaTargetId) attemptKill(mafiaTargetId);
    if (maniacTargetId) attemptKill(maniacTargetId);

    diedTonight.forEach((p) => {
      p.alive = false;
    });

    const me = state.players.find((p) => p.isYou);
    let sheriffInfo = "";

    if (me && state.role && state.role.key === "sheriff") {
      const myInvestigations = investigations.filter(
        (a) => a.actorId === me.id
      );
      if (myInvestigations.length > 0) {
        const last = myInvestigations[myInvestigations.length - 1];
        const target = getPlayerById(last.targetId);
        if (target) {
          const isMafiaSide =
            target.roleKey === "mafia" || target.roleKey === "don";
          sheriffInfo =
            "Ты проверил игрока " +
            target.name +
            ": он " +
            (isMafiaSide ? "на стороне мафии." : "НЕ мафия.");
        }
      }
    }

    let nightSummary = "";

    if (diedTonight.length === 0 && savedTonight.length === 0) {
      nightSummary = "Этой ночью никого не убили.";
    } else {
      const diedNames =
        diedTonight.length > 0
          ? diedTonight.map((p) => p.name).join(", ")
          : null;
      const savedNames =
        savedTonight.length > 0
          ? savedTonight.map((p) => p.name).join(", ")
          : null;

      if (diedNames) {
        nightSummary += "Этой ночью были убиты: <strong>" + diedNames + "</strong>.";
      }
      if (savedNames) {
        nightSummary +=
          (nightSummary ? "<br>" : "") +
          "Были спасены: <strong>" +
          savedNames +
          "</strong>.";
      }
    }

    if (sheriffInfo) {
      nightSummary +=
        (nightSummary ? "<br><br>" : "") +
        "<em>" +
        sheriffInfo +
        "</em>";
    }

    renderPlayers(state.players);

    const winner = checkWinner();
    if (winner) {
      gameStatusEl.innerHTML =
        "<p>" + nightSummary + "</p><p class='small-muted'>Игра завершилась по итогам этой ночи.</p>";
      setTimeout(() => {
        showGameOver(winner);
      }, 3000);
      return;
    }

    state.dayNumber += 1;
    state.phase = "day";
    state.selectedTargetId = null;
    state.hasVoted = false;

    renderPhase();
    renderPlayers(state.players);

    gameStatusEl.innerHTML =
      "<p>" +
      nightSummary +
      "</p><p>Наступил день " +
      state.dayNumber +
      ".</p><p class='small-muted'>Обсуждайте произошедшее ночью и готовьтесь к новому голосованию.</p>";
  }

  function simulateNightPhase() {
    setPhase("night");
    state.selectedTargetId = null;
    state.hasVoted = false;
    updateVoteButtonState();

    let text = "";
    if (!state.role) {
      text = "Наступила ночь. Город засыпает, мафия просыпается.";
    } else if (state.role.key === "mafia" || state.role.key === "don") {
      text =
        "Наступила ночь. Ты — на стороне мафии: выбери жертву, которую хотите убрать.";
    } else if (state.role.key === "maniac") {
      text =
        "Наступила ночь. Ты — маньяк: выбери любого игрока в качестве жертвы.";
    } else if (state.role.key === "sheriff") {
      text =
        "Наступила ночь. Ты — комиссар: выбери игрока, которого хочешь проверить.";
    } else if (state.role.key === "doctor") {
      text =
        "Наступила ночь. Ты — доктор: выбери игрока, которого хочешь спасти.";
    } else if (state.role.key === "lawyer") {
      text =
        "Наступила ночь. Ты — адвокат: выбери игрока, которого хочешь защитить.";
    } else {
      text =
        "Наступила ночь. Город засыпает, мафия просыпается. Жди, что произойдёт к утру.";
    }

    gameStatusEl.innerHTML =
      "<p>" +
      text +
      "</p><p class='small-muted'>Сделай выбор, если твоя роль имеет ночное действие, и нажми на кнопку.</p>";

    renderPlayers(state.players);
  }

  // ==== ОТПРАВКА ДАННЫХ В БОТА ====

  function sendReady(source) {
    if (!state.user || !tg || !tg.sendData) {
      simulateGameStart();
      sendReadyBtn.style.display = "none";
      return;
    }

    const payload = {
      type: "player_ready",
      source: source,
      user: {
        id: state.user.id,
        username: state.user.username,
        first_name: state.user.first_name,
        last_name: state.user.last_name,
        language_code: state.user.language_code,
      },
    };

    tg.sendData(JSON.stringify(payload));

    if (sendReadyBtn) {
      sendReadyBtn.style.display = "none";
    }

    if (tg.MainButton) {
      try {
        tg.MainButton.hide();
      } catch (e) {
        console.warn("MainButton.hide error:", e);
      }
    }

    simulateGameStart();
  }

  function sendVote() {
    if (!state.user || !state.selectedTargetId) return;

    if (tg && tg.sendData) {
      const payload = {
        type: "vote",
        voter_id: state.user.id,
        target_id: state.selectedTargetId,
      };
      tg.sendData(JSON.stringify(payload));
    }

    state.hasVoted = true;
    updateVoteButtonState();

    simulateVotingResults();
  }

  function sendNightAction() {
    if (tg && tg.sendData && state.role && roleHasNightTarget(state.role)) {
      const payload = {
        type: "night_action",
        role: state.role.key,
        actor_id: state.user ? state.user.id : null,
        target_id: state.selectedTargetId || null,
      };
      tg.sendData(JSON.stringify(payload));
    }

    const actions = collectNightActions();
    resolveNight(actions);
  }

  // ==== ИНИЦИАЛИЗАЦИЯ ====

  function initEvents() {
    sendReadyBtn.addEventListener("click", function () {
      sendReady("button");
    });

    voteBtn.addEventListener("click", function () {
      sendVote();
    });

    nightActionBtn.addEventListener("click", function () {
      sendNightAction();
    });
  }

  function init() {
    initUser();
    renderPhase();
    setupMainButton();
    initEvents();

    if (tg && typeof tg.ready === "function") {
      tg.ready();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
