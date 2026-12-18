/* Emberfall UI — renders engine state, handles mouse + keyboard. No network. */
(function () {
  "use strict";
  const E = window.EmberEngine;
  const app = document.getElementById("app");
  const params = new URLSearchParams(location.search);
  const shot = params.get("shot");

  let screen = "title"; // title | battle | end
  let difficulty = "normal";
  let state = null;
  let selectedHand = null;   // hand index awaiting a target / confirmation
  let selectedAlly = null;   // ally uid awaiting an attack target
  let aiBusy = false;
  let showHelp = false;
  let soundOn = true;
  let audioCtx = null;

  /* ---------- tiny synthesized sounds (original, no audio files) ---------- */
  function tone(freq, dur, type, gain) {
    if (!soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type || "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (err) { /* audio is optional */ }
  }
  const sfx = {
    play: () => { tone(520, 0.16, "triangle"); tone(780, 0.2, "sine", 0.04); },
    attack: () => tone(160, 0.18, "sawtooth", 0.05),
    hurt: () => tone(110, 0.25, "square", 0.04),
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, "triangle"), i * 140)),
    lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.45, "sine"), i * 170)),
    click: () => tone(660, 0.07, "sine", 0.03),
  };

  /* ---------- original inline SVG card art ---------- */
  const ART = {
    sprite: '<circle cx="38" cy="46" r="17" fill="#ffb254"/><path d="M38 12 Q50 30 44 44 Q38 34 32 44 Q26 28 38 12Z" fill="#ff7a45"/><circle cx="32" cy="44" r="3" fill="#40260f"/><circle cx="44" cy="44" r="3" fill="#40260f"/><path d="M32 54 Q38 59 44 54" stroke="#40260f" fill="none" stroke-width="2.4" stroke-linecap="round"/>',
    acolyte: '<path d="M38 10 Q56 34 56 48 a18 18 0 1 1 -36 0 Q20 34 38 10Z" fill="#4db8ff"/><path d="M28 50 Q38 58 48 50" stroke="#eaf7ff" fill="none" stroke-width="3" stroke-linecap="round"/><circle cx="38" cy="40" r="4" fill="#eaf7ff"/>',
    warden: '<path d="M38 66 V30" stroke="#4a7a3a" stroke-width="6" stroke-linecap="round"/><path d="M38 38 Q18 30 14 12 Q34 14 38 30Z" fill="#7ee081"/><path d="M38 44 Q58 36 62 18 Q42 20 38 36Z" fill="#57b95e"/><path d="M24 66 Q38 56 52 66" stroke="#4a7a3a" fill="none" stroke-width="4"/>',
    lancer: '<path d="M18 62 L52 18" stroke="#c792ff" stroke-width="5" stroke-linecap="round"/><path d="M52 8 L62 20 L46 24Z" fill="#e8d5ff"/><path d="M14 40 Q30 34 34 20 Q22 24 14 40Z" fill="#9a6ee0"/><circle cx="24" cy="56" r="5" fill="#e8d5ff"/>',
    revenant: '<path d="M24 66 V38 a14 14 0 0 1 28 0 V66 l-7-6-7 6-7-6Z" fill="#9fd8ef" opacity="0.92"/><circle cx="32" cy="38" r="3.4" fill="#17384a"/><circle cx="44" cy="38" r="3.4" fill="#17384a"/><path d="M32 50 Q38 46 44 50" stroke="#17384a" fill="none" stroke-width="2.4" stroke-linecap="round"/>',
    golem: '<rect x="22" y="26" width="32" height="34" rx="7" fill="#b08d57"/><rect x="28" y="12" width="20" height="17" rx="5" fill="#c9a66b"/><circle cx="34" cy="20" r="2.6" fill="#3a2a12"/><circle cx="42" cy="20" r="2.6" fill="#3a2a12"/><path d="M22 34 L10 48 M54 34 L66 48" stroke="#8a6a3b" stroke-width="8" stroke-linecap="round"/><path d="M30 60 V70 M46 60 V70" stroke="#8a6a3b" stroke-width="8" stroke-linecap="round"/>',
    elder: '<circle cx="38" cy="30" r="19" fill="#57b95e"/><circle cx="24" cy="40" r="12" fill="#7ee081"/><circle cx="52" cy="40" r="12" fill="#4a9e52"/><path d="M38 46 V68 M38 56 L28 64 M38 56 L48 64" stroke="#6b4a2a" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="30" r="2.6" fill="#17351c"/><circle cx="44" cy="30" r="2.6" fill="#17351c"/>',
    dragon: '<path d="M14 50 Q8 24 30 16 Q26 30 34 36 Q44 22 62 26 Q52 34 54 44 Q66 46 62 58 Q46 50 38 58 Q24 64 14 50Z" fill="#e06a2c"/><path d="M30 16 L24 6 L38 12Z" fill="#ffb254"/><circle cx="44" cy="38" r="3.4" fill="#fff3d6"/><path d="M52 48 Q60 52 66 48" stroke="#7a2e10" fill="none" stroke-width="3" stroke-linecap="round"/>',
    bolt: '<path d="M44 6 L22 44 H36 L30 70 L56 30 H41Z" fill="#ffd23e" stroke="#d98a1e" stroke-width="2"/>',
    rain: '<ellipse cx="38" cy="26" rx="20" ry="12" fill="#bfe6ff"/><path d="M24 46 l-4 10 M38 48 l-4 10 M52 46 l-4 10" stroke="#4db8ff" stroke-width="4" stroke-linecap="round"/>',
    hymn: '<path d="M30 62 V22 l24-6 v34" stroke="#c792ff" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="24" cy="62" r="8" fill="#9a6ee0"/><circle cx="48" cy="50" r="8" fill="#c792ff"/>',
    wildfire: '<path d="M38 70 Q14 56 20 34 Q26 46 30 40 Q28 20 42 8 Q44 24 52 30 Q62 20 58 40 Q66 58 38 70Z" fill="#ff7a45"/><path d="M38 66 Q26 56 31 42 Q36 50 38 44 Q42 34 47 42 Q52 56 38 66Z" fill="#ffd23e"/>',
  };
  const ART_BG = {
    ember: "linear-gradient(160deg,#5a2413,#a8431d)",
    tide: "linear-gradient(160deg,#123a5a,#1d6ea8)",
    thorn: "linear-gradient(160deg,#1d4423,#3a7d44)",
    stone: "linear-gradient(160deg,#4a3a1e,#8a6a3b)",
    star: "linear-gradient(160deg,#35205e,#6b3fa0)",
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function cardHTML(card, opts) {
    opts = opts || {};
    const el = E.ELEMENTS[card.element];
    const stats = card.kind === "ally"
      ? `<div class="stats"><span class="atk">⚔ ${opts.atk != null ? opts.atk : card.atk}</span>
           <span class="kw">${card.keywords.join(" · ")}</span>
           <span class="hp${opts.hurt ? " hurt" : ""}">♥ ${opts.hp != null ? opts.hp : card.hp}</span></div>`
      : `<div class="stats"><span class="kw">Spell</span><span class="kw">${esc(el.name)}</span></div>`;
    return `
      <span class="cost" title="Ember cost">${card.cost}</span>
      ${opts.ready ? '<span class="ready-tag">Ready</span>' : ""}
      <div class="cname">${esc(card.name)}</div>
      <div class="element" style="color:${el.color}">${el.glyph} ${el.name}</div>
      <div class="art" style="background:${ART_BG[card.element]}">
        <svg viewBox="0 0 76 76" role="img" aria-label="${esc(card.name)} artwork">${ART[card.art] || ""}</svg>
      </div>
      <div class="ctext">${esc(card.text)}</div>
      ${stats}`;
  }

  function heroHTML(side) {
    const s = state[side];
    const foe = side === "ai";
    const targetable = isTargetable({ kind: "hero", side });
    const pips = Array.from({ length: 10 }, (_, i) =>
      `<span class="pip${i < s.energy ? " on" : ""}"></span>`).join("");
    return `
    <div class="hero-row">
      <div class="hero${foe ? " foe" : ""}${targetable ? " targetable" : ""}"
           ${targetable ? `data-target-hero="${side}" role="button" tabindex="0" aria-label="Target ${esc(s.name)}"` : ""}>
        <div class="portrait">${foe ? "♞" : "♜"}</div>
        <div>
          <div class="name">${esc(s.name)}</div>
          <div class="life">♥ <b>${s.hp}</b> / ${s.maxHp} life</div>
        </div>
      </div>
      <div class="energy" title="Ember energy">${pips}<span>&nbsp;${s.energy}/${s.maxEnergy} ember</span></div>
      ${foe ? `<div class="opp-hand" title="Opponent hand">${s.hand.map(() => '<div class="card-back"></div>').join("")}</div>` : ""}
      <div class="deck-info">Deck ${s.deck.length} · Hand ${s.hand.length}<br>Damage dealt ${s.damageDealt}</div>
    </div>`;
  }

  function boardHTML(side) {
    const s = state[side];
    if (!s.board.length)
      return `<div class="board"><div class="board-empty">${side === "ai" ? "The court holds its breath…" : "Your allies will stand here."}</div></div>`;
    return `<div class="board">${s.board.map((ally) => {
      const card = E.CARD_BY_ID[ally.cardId];
      const targetable = isTargetable({ kind: "ally", side, id: ally.uid });
      const selectable = side === "player" && !aiBusy && state.active === "player"
        && ally.ready && !state.winner;
      const classes = ["card", "ally",
        ally.ready && side === "player" ? "ready" : "spent",
        targetable ? "targetable" : "",
        selectedAlly === ally.uid ? "selected" : ""].join(" ");
      const attrs = targetable ? `data-target-ally="${side}:${ally.uid}"`
        : selectable ? `data-ally="${ally.uid}"` : "";
      const tag = targetable || selectable ? "button" : "div";
      return `<${tag} class="${classes}" ${attrs} aria-label="${esc(ally.name)} ${ally.atk} attack ${ally.hp} health">
        ${cardHTML(card, { atk: ally.atk, hp: ally.hp, hurt: ally.hp < ally.maxHp, ready: selectable })}
      </${tag}>`;
    }).join("")}</div>`;
  }

  function handHTML() {
    const s = state.player;
    return `<div class="hand">${s.hand.map((id, i) => {
      const card = E.CARD_BY_ID[id];
      const playable = !aiBusy && state.active === "player" && !state.winner
        && E.canPlay(state, "player", i).ok;
      const classes = ["card", playable ? "playable" : "unplayable",
        selectedHand === i ? "selected" : ""].join(" ");
      return `<button class="${classes}" data-hand="${i}" ${playable ? "" : "disabled"}
        aria-label="Play ${esc(card.name)}, cost ${card.cost}">${cardHTML(card)}</button>`;
    }).join("")}</div>`;
  }

  function currentTargets() {
    if (selectedAlly != null) return E.attackTargets(state, "player");
    if (selectedHand != null) {
      const card = E.CARD_BY_ID[state.player.hand[selectedHand]];
      if (card && E.spellNeedsTarget(card)) return E.validSpellTargets(state, "player", card);
    }
    return [];
  }
  function isTargetable(target) {
    return currentTargets().some((t) =>
      t.kind === target.kind && t.side === target.side && t.id === target.id);
  }

  function hintText() {
    if (state.winner) return "";
    if (aiBusy) return "The Ashen Court is moving…";
    if (selectedAlly != null) return "Choose a target for your ally. (Esc to cancel)";
    if (selectedHand != null) {
      const card = E.CARD_BY_ID[state.player.hand[selectedHand]];
      if (card && E.spellNeedsTarget(card)) return `Choose a target for ${card.name}. (Esc to cancel)`;
      return "Click a highlighted target. (Esc to cancel)";
    }
    const anyPlay = state.player.hand.some((_, i) => E.canPlay(state, "player", i).ok);
    const anyAttack = state.player.board.some((a) => a.ready);
    if (anyPlay || anyAttack) return "Play a glowing card, or click a Ready ally to attack.";
    return "Nothing left to do — end your turn.";
  }

  function helpHTML() {
    if (!showHelp) return "";
    return `<div class="overlay" data-close-help>
      <div class="sheet" role="dialog" aria-label="How to play">
        <h2>How to play Emberfall</h2>
        <p>Break the <b>Ashen Court</b> hero (♥ life) before it breaks you. Each turn you gain
        one more <b>ember</b> (energy, up to 10), refill it, and draw a card.</p>
        <ul>
          <li><b>Play cards</b> from your hand by paying their ember cost (orange gem).</li>
          <li><b>Allies</b> wait a turn before attacking — unless they have <b>Swift</b>.
              Click a Ready ally, then click an enemy ally or the enemy hero.</li>
          <li><b>Guard</b> allies must be attacked before anything behind them.</li>
          <li><b>Drain</b> heals your hero; <b>Insight</b> draws; <b>Mend</b> restores life.</li>
          <li>Allies deal their ⚔ attack and take the defender's ⚔ back.</li>
          <li>Board limit 4 allies · hand limit 8 · an empty deck causes growing fatigue.</li>
        </ul>
        <p>Keyboard: <b>1–8</b> select a card, <b>E</b> end turn, <b>R</b> restart,
        <b>H</b> help, <b>Esc</b> cancel.</p>
        <button class="btn primary" data-close-help>Back to the duel</button>
      </div>
    </div>`;
  }

  function renderTitle() {
    const showcase = ["cinder-dragon", "mist-revenant", "thorn-warden"]
      .map((id) => `<div class="card">${cardHTML(E.CARD_BY_ID[id])}</div>`).join("");
    app.innerHTML = `
    <main class="title-screen">
      <div class="title-kicker">An original card duel</div>
      <h1>EMBERFALL</h1>
      <p class="title-sub">Summon sprites, wardens and a cinder dragon. Spend your ember wisely,
      out-trade the Ashen Court, and be the last hero standing.</p>
      <div class="title-cards">${showcase}</div>
      <div class="difficulty" role="group" aria-label="Difficulty">
        ${[["story", "Story · foe 24♥"], ["normal", "Normal · foe 30♥"], ["brutal", "Brutal · foe 36♥"]]
          .map(([d, label]) => `<button class="btn${difficulty === d ? " selected" : ""}" data-difficulty="${d}">${label}</button>`).join("")}
      </div>
      <div class="title-actions">
        <button class="btn primary" data-start>▶ &nbsp;Start the duel</button>
        <button class="btn" data-help>How to play</button>
      </div>
      <p class="title-foot">Offline · mouse &amp; keyboard · a full duel in about five minutes</p>
    </main>${helpHTML()}`;
  }

  function renderBattle() {
    const myTurn = state.active === "player" && !aiBusy && !state.winner;
    app.innerHTML = `
    <div class="topbar">
      <div class="brand">EMBER<span>FALL</span></div>
      <div class="tools">
        <button class="btn" data-sound>${soundOn ? "♪ Sound on" : "♪ Sound off"}</button>
        <button class="btn" data-help>How to play</button>
        <button class="btn" data-restart>↻ Restart</button>
      </div>
    </div>
    <main class="table">
      ${heroHTML("ai")}
      ${boardHTML("ai")}
      <div class="midline"><div class="turn-banner">
        Turn ${state.turn} · ${state.winner ? "Duel over" : aiBusy ? "Ashen Court's turn" : "Your turn"}
      </div></div>
      <div class="hint">${esc(hintText())}</div>
      ${boardHTML("player")}
      ${heroHTML("player")}
      <div class="controls">
        <button class="btn primary" data-end-turn ${myTurn ? "" : "disabled"}>End turn ⏎</button>
      </div>
      ${handHTML()}
      <div class="log" id="log">${state.log.slice(-8).map((l) => `<div>${esc(l)}</div>`).join("")}</div>
    </main>${helpHTML()}`;
    const log = document.getElementById("log");
    if (log) log.scrollTop = log.scrollHeight;
  }

  function renderEnd() {
    const won = state.winner === "player";
    const draw = state.winner === "draw";
    app.innerHTML = `
    <main class="title-screen end-screen${won || draw ? "" : " defeat"}">
      <div class="title-kicker">${draw ? "Both heroes fall" : won ? "The court crumbles" : "The embers go dark"}</div>
      <div class="verdict">${draw ? "DRAW" : won ? "VICTORY" : "DEFEAT"}</div>
      <p class="title-sub">${won
        ? "You out-played the Ashen Court. The ember crown is yours — this time."
        : draw ? "An honourable stalemate. Shuffle up and settle it."
        : "The Ashen Court keeps its throne. Rebuild your line and try again."}</p>
      <div class="end-stats">
        <div class="stat"><b>${state.turn}</b><span>Turns</span></div>
        <div class="stat"><b>${Math.max(0, state.player.hp)}♥</b><span>Your life</span></div>
        <div class="stat"><b>${state.player.damageDealt}</b><span>Damage dealt</span></div>
        <div class="stat"><b>${esc(state.difficulty)}</b><span>Difficulty</span></div>
      </div>
      <div class="title-actions">
        <button class="btn primary" data-start>↻ &nbsp;Play again</button>
        <button class="btn" data-title>Title screen</button>
      </div>
    </main>${helpHTML()}`;
  }

  function render() {
    if (screen === "title") renderTitle();
    else if (screen === "end") renderEnd();
    else renderBattle();
  }

  function finishIfOver() {
    if (!state.winner) return false;
    screen = "end";
    if (state.winner === "player") sfx.win(); else sfx.lose();
    render();
    return true;
  }

  function startGame(seed) {
    state = E.createGame(seed == null ? null : seed, difficulty);
    selectedHand = null; selectedAlly = null; aiBusy = false;
    screen = "battle";
    render();
  }

  function runAiTurn() {
    aiBusy = true;
    render();
    const step = () => {
      if (state.winner) { aiBusy = false; finishIfOver(); return; }
      const action = E.aiStep(state, "ai");
      if (action) {
        if (action.type === "attack") sfx.attack(); else sfx.play();
        render();
        setTimeout(step, shot ? 0 : 720);
        return;
      }
      E.endTurn(state);
      aiBusy = false;
      if (!finishIfOver()) render();
    };
    setTimeout(step, shot ? 0 : 650);
  }

  function chooseTarget(target) {
    if (selectedAlly != null) {
      const res = E.attack(state, "player", selectedAlly, target);
      selectedAlly = null;
      if (res.ok) sfx.attack();
      if (!finishIfOver()) render();
      return;
    }
    if (selectedHand != null) {
      const res = E.playCard(state, "player", selectedHand, target);
      selectedHand = null;
      if (res.ok) sfx.play();
      if (!finishIfOver()) render();
    }
  }

  app.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-start],[data-help],[data-close-help],[data-difficulty]," +
      "[data-restart],[data-title],[data-sound],[data-end-turn],[data-hand],[data-ally]," +
      "[data-target-hero],[data-target-ally]");
    if (!t) return;
    if (t.hasAttribute("data-close-help") && ev.target !== t
        && !ev.target.closest("button[data-close-help]")) return;

    if (t.dataset.difficulty) { difficulty = t.dataset.difficulty; sfx.click(); render(); return; }
    if (t.hasAttribute("data-start")) { sfx.click(); startGame(); return; }
    if (t.hasAttribute("data-title")) { screen = "title"; render(); return; }
    if (t.hasAttribute("data-help")) { showHelp = true; render(); return; }
    if (t.hasAttribute("data-close-help")) { showHelp = false; render(); return; }
    if (t.hasAttribute("data-sound")) { soundOn = !soundOn; render(); return; }
    if (t.hasAttribute("data-restart")) { startGame(); return; }
    if (aiBusy || !state || state.winner) return;

    if (t.hasAttribute("data-end-turn")) {
      selectedHand = null; selectedAlly = null;
      E.endTurn(state);
      if (!finishIfOver()) runAiTurn();
      return;
    }
    if (t.dataset.targetHero) {
      chooseTarget({ kind: "hero", side: t.dataset.targetHero });
      return;
    }
    if (t.dataset.targetAlly) {
      const [side, id] = t.dataset.targetAlly.split(":");
      chooseTarget({ kind: "ally", side, id: Number(id) });
      return;
    }
    if (t.dataset.ally) {
      const uid = Number(t.dataset.ally);
      selectedAlly = selectedAlly === uid ? null : uid;
      selectedHand = null;
      sfx.click(); render();
      return;
    }
    if (t.dataset.hand != null) {
      const i = Number(t.dataset.hand);
      const card = E.CARD_BY_ID[state.player.hand[i]];
      selectedAlly = null;
      if (!E.spellNeedsTarget(card)) {
        // Allies and untargeted spells play immediately on click.
        const res = E.playCard(state, "player", i);
        selectedHand = null;
        if (res.ok) sfx.play();
        if (!finishIfOver()) render();
        return;
      }
      // Targeted spells select first, then highlight their legal targets.
      selectedHand = selectedHand === i ? null : i;
      sfx.click(); render();
    }
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      if (showHelp) showHelp = false;
      selectedHand = null; selectedAlly = null;
      render();
      return;
    }
    if (screen === "title" && (ev.key === "Enter" || ev.key === " ")) { startGame(); return; }
    if (screen === "end" && ev.key === "Enter") { startGame(); return; }
    if (ev.key.toLowerCase() === "h") { showHelp = !showHelp; render(); return; }
    if (screen !== "battle" || aiBusy || !state || state.winner) return;
    if (ev.key.toLowerCase() === "e") {
      selectedHand = null; selectedAlly = null;
      E.endTurn(state);
      if (!finishIfOver()) runAiTurn();
    } else if (ev.key.toLowerCase() === "r") {
      startGame();
    } else if (/^[1-8]$/.test(ev.key)) {
      const i = Number(ev.key) - 1;
      if (i < state.player.hand.length && E.canPlay(state, "player", i).ok) {
        const card = E.CARD_BY_ID[state.player.hand[i]];
        selectedAlly = null;
        if (!E.spellNeedsTarget(card)) {
          E.playCard(state, "player", i);
          selectedHand = null; sfx.play();
          if (!finishIfOver()) render();
        } else {
          selectedHand = selectedHand === i ? null : i; render();
        }
      }
    }
  });

  /* ---------- deterministic demo states for screenshots ---------- */
  function demoBattle() {
    difficulty = "normal";
    state = E.createGame(224538976, "normal");
    // Play a few honest turns with the engine's own AI on both sides so the
    // screenshot shows a real mid-game table.
    let guard = 0;
    while (state.turn < 8 && !state.winner && guard++ < 60) {
      let steps = 0;
      while (E.aiStep(state, state.active) && steps++ < 30 && !state.winner) { /* act */ }
      if (!state.winner) E.endTurn(state);
    }
    if (state.active !== "player" && !state.winner) E.endTurn(state);
    // Make sure the table reads well: top up life display is left as played.
    screen = "battle";
    render();
  }

  if (shot === "title") { screen = "title"; render(); }
  else if (shot === "battle") { demoBattle(); }
  else if (shot === "victory" || shot === "defeat") {
    demoBattle();
    state.winner = shot === "victory" ? "player" : "ai";
    if (shot === "victory") { state.ai.hp = 0; state.player.hp = Math.max(state.player.hp, 14); }
    else { state.player.hp = 0; state.ai.hp = Math.max(state.ai.hp, 9); }
    screen = "end";
    render();
  } else if (params.get("selftest") === "1") {
    // Headless smoke test: play a full game through the UI state machine.
    startGame(424242);
    let guard = 0;
    while (!state.winner && guard++ < 400) {
      if (state.active === "player") {
        let steps = 0;
        while (E.aiStep(state, "player") && steps++ < 30 && !state.winner) { /* act */ }
        if (!state.winner) E.endTurn(state);
      } else {
        E.aiTakeTurn(state, "ai");
      }
    }
    screen = "end";
    render();
    document.title = "EMBERFALL_SELFTEST_" + (state.winner ? "PASS_" + state.winner : "FAIL");
    const marker = document.createElement("div");
    marker.id = "selftest-result";
    marker.textContent = document.title + " turns=" + state.turn;
    document.body.appendChild(marker);
  } else {
    render();
  }

  window.__ember = { get state() { return state; }, startGame, engine: E };
})();
