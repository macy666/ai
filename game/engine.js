/*
 * Emberfall — an original tactical card duel.
 * Pure game engine: no DOM, no network, deterministic with a seed.
 * Runs in the browser (window.EmberEngine) and in Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.EmberEngine = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ELEMENTS = {
    ember: { name: "Ember", glyph: "◆", color: "#ff7a45" },
    tide: { name: "Tide", glyph: "●", color: "#4db8ff" },
    thorn: { name: "Thorn", glyph: "▲", color: "#7ee081" },
    stone: { name: "Stone", glyph: "■", color: "#d9b26a" },
    star: { name: "Star", glyph: "★", color: "#c792ff" },
  };

  // Original card pool. kind: "ally" | "spell".
  // keywords: swift (can attack at once), guard (must be attacked first),
  // drain (heals your hero for damage dealt), insight (draw on play),
  // mend (heal your hero on play).
  const CARDS = [
    { id: "ember-sprite", name: "Ember Sprite", element: "ember", kind: "ally", cost: 1, atk: 2, hp: 1, keywords: ["swift"], text: "Swift. A spark with somewhere to be.", art: "sprite" },
    { id: "tide-acolyte", name: "Tide Acolyte", element: "tide", kind: "ally", cost: 2, atk: 2, hp: 3, keywords: ["insight"], text: "Insight: draw a card when played.", art: "acolyte" },
    { id: "thorn-warden", name: "Thorn Warden", element: "thorn", kind: "ally", cost: 2, atk: 1, hp: 5, keywords: ["guard"], text: "Guard. Enemies must strike it first.", art: "warden" },
    { id: "sky-lancer", name: "Sky Lancer", element: "star", kind: "ally", cost: 3, atk: 4, hp: 2, keywords: ["swift"], text: "Swift. It arrives like weather.", art: "lancer" },
    { id: "mist-revenant", name: "Mist Revenant", element: "tide", kind: "ally", cost: 3, atk: 3, hp: 3, keywords: ["drain"], text: "Drain. Its wounds close yours.", art: "revenant" },
    { id: "stone-golem", name: "Stone Golem", element: "stone", kind: "ally", cost: 4, atk: 4, hp: 6, keywords: ["guard"], text: "Guard. A wall that walks.", art: "golem" },
    { id: "grove-elder", name: "Grove Elder", element: "thorn", kind: "ally", cost: 5, atk: 4, hp: 6, keywords: ["mend"], text: "Mend: restore 4 life when played.", art: "elder" },
    { id: "cinder-dragon", name: "Cinder Dragon", element: "ember", kind: "ally", cost: 7, atk: 7, hp: 7, keywords: ["swift"], text: "Swift. The sky remembers fire.", art: "dragon" },
    { id: "spark-bolt", name: "Spark Bolt", element: "ember", kind: "spell", cost: 1, spell: "bolt", amount: 3, text: "Deal 3 damage to an enemy ally or hero.", art: "bolt" },
    { id: "healing-rain", name: "Healing Rain", element: "tide", kind: "spell", cost: 2, spell: "rain", amount: 6, text: "Restore 6 life. Draw a card.", art: "rain" },
    { id: "battle-hymn", name: "Battle Hymn", element: "star", kind: "spell", cost: 2, spell: "hymn", amount: 2, text: "Give a friendly ally +2/+2.", art: "hymn" },
    { id: "wildfire", name: "Wildfire", element: "ember", kind: "spell", cost: 4, spell: "wildfire", amount: 2, text: "Deal 2 damage to all enemy allies.", art: "wildfire" },
  ];
  const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

  const BOARD_CAP = 4;
  const HAND_CAP = 8;
  const HERO_HP = 30;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let uid = 1;
  function makeDeck(rng) {
    const deck = [];
    for (const card of CARDS) deck.push(card.id, card.id);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function makeSide(name, hp, deck) {
    return {
      name, hp, maxHp: hp, energy: 0, maxEnergy: 0,
      deck, hand: [], board: [], fatigue: 0, damageDealt: 0,
    };
  }

  function createGame(seed, difficulty) {
    const rng = mulberry32(seed == null ? (Math.random() * 2 ** 31) | 0 : seed);
    const diff = difficulty || "normal";
    const aiHp = diff === "story" ? 24 : diff === "brutal" ? 36 : HERO_HP;
    const state = {
      seed: seed == null ? null : seed,
      difficulty: diff,
      turn: 1,
      active: "player",
      winner: null,
      log: [],
      player: makeSide("You", HERO_HP, makeDeck(rng)),
      ai: makeSide("The Ashen Court", aiHp, makeDeck(rng)),
    };
    for (let i = 0; i < 4; i++) { drawCard(state, "player"); drawCard(state, "ai"); }
    startTurn(state, "player", true);
    pushLog(state, "The duel begins. Spend ember, summon allies, break the Ashen Court.");
    return state;
  }

  function other(side) { return side === "player" ? "ai" : "player"; }
  function pushLog(state, text) {
    state.log.push(text);
    if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
  }

  function drawCard(state, side) {
    const s = state[side];
    if (s.deck.length === 0) {
      s.fatigue += 1;
      damageHero(state, side, s.fatigue, "fatigue");
      pushLog(state, `${s.name} has no cards left — fatigue deals ${s.fatigue}.`);
      return null;
    }
    const id = s.deck.pop();
    if (s.hand.length >= HAND_CAP) {
      pushLog(state, `${s.name}'s hand is full; ${CARD_BY_ID[id].name} burns away.`);
      return null;
    }
    s.hand.push(id);
    return id;
  }

  function startTurn(state, side, first) {
    const s = state[side];
    state.active = side;
    s.maxEnergy = Math.min(10, s.maxEnergy + 1);
    s.energy = s.maxEnergy;
    for (const ally of s.board) ally.ready = true;
    if (!first) drawCard(state, side);
  }

  function damageHero(state, side, amount, source) {
    const s = state[side];
    s.hp -= amount;
    if (source !== "fatigue") state[other(side)].damageDealt += amount;
    checkWinner(state);
  }

  function healHero(state, side, amount) {
    const s = state[side];
    const healed = Math.min(amount, s.maxHp - s.hp);
    s.hp += healed;
    return healed;
  }

  function checkWinner(state) {
    if (state.winner) return state.winner;
    if (state.player.hp <= 0 && state.ai.hp <= 0) state.winner = "draw";
    else if (state.ai.hp <= 0) state.winner = "player";
    else if (state.player.hp <= 0) state.winner = "ai";
    if (state.winner) {
      pushLog(state, state.winner === "draw" ? "Both heroes fall. A draw."
        : state.winner === "player" ? "Victory! The Ashen Court crumbles."
        : "Defeat. The embers go dark.");
    }
    return state.winner;
  }

  function cleanupBoard(state) {
    for (const side of ["player", "ai"]) {
      const dead = state[side].board.filter((a) => a.hp <= 0);
      for (const ally of dead) pushLog(state, `${ally.name} is destroyed.`);
      state[side].board = state[side].board.filter((a) => a.hp > 0);
    }
  }

  function spellNeedsTarget(card) {
    return card.spell === "bolt" || card.spell === "hymn";
  }

  function validSpellTargets(state, side, card) {
    const foe = other(side);
    if (card.spell === "bolt") {
      return [
        { kind: "hero", side: foe },
        ...state[foe].board.map((a) => ({ kind: "ally", side: foe, id: a.uid })),
      ];
    }
    if (card.spell === "hymn") {
      return state[side].board.map((a) => ({ kind: "ally", side, id: a.uid }));
    }
    return [];
  }

  function canPlay(state, side, handIndex) {
    if (state.winner || state.active !== side) return { ok: false, error: "Not your turn." };
    const s = state[side];
    const card = CARD_BY_ID[s.hand[handIndex]];
    if (!card) return { ok: false, error: "No such card." };
    if (card.cost > s.energy) return { ok: false, error: `Needs ${card.cost} ember; you have ${s.energy}.` };
    if (card.kind === "ally" && s.board.length >= BOARD_CAP)
      return { ok: false, error: "Your board is full (4 allies)." };
    if (spellNeedsTarget(card) && validSpellTargets(state, side, card).length === 0)
      return { ok: false, error: "No valid target." };
    return { ok: true, card };
  }

  function playCard(state, side, handIndex, target) {
    const check = canPlay(state, side, handIndex);
    if (!check.ok) return check;
    const card = check.card;
    const s = state[side];
    const foe = other(side);

    if (spellNeedsTarget(card)) {
      const valid = validSpellTargets(state, side, card);
      const match = target && valid.some((t) =>
        t.kind === target.kind && t.side === target.side && t.id === target.id);
      if (!match) return { ok: false, error: "Choose a valid target." };
    }

    s.hand.splice(handIndex, 1);
    s.energy -= card.cost;

    if (card.kind === "ally") {
      const ally = {
        uid: uid++, cardId: card.id, name: card.name, element: card.element,
        atk: card.atk, hp: card.hp, maxHp: card.hp,
        keywords: card.keywords.slice(),
        ready: card.keywords.includes("swift"),
        art: card.art,
      };
      s.board.push(ally);
      pushLog(state, `${s.name} summons ${card.name} (${card.atk}/${card.hp}).`);
      if (card.keywords.includes("insight")) drawCard(state, side);
      if (card.keywords.includes("mend")) {
        const healed = healHero(state, side, 4);
        if (healed) pushLog(state, `${card.name} restores ${healed} life.`);
      }
      return { ok: true, card, ally };
    }

    // Spells
    if (card.spell === "bolt") {
      if (target.kind === "hero") {
        damageHero(state, foe, card.amount);
        pushLog(state, `${s.name} hurls Spark Bolt at the enemy hero for ${card.amount}.`);
      } else {
        const ally = state[foe].board.find((a) => a.uid === target.id);
        ally.hp -= card.amount;
        pushLog(state, `${s.name} hurls Spark Bolt at ${ally.name} for ${card.amount}.`);
      }
    } else if (card.spell === "rain") {
      const healed = healHero(state, side, card.amount);
      drawCard(state, side);
      pushLog(state, `${s.name} calls Healing Rain (+${healed} life, draw a card).`);
    } else if (card.spell === "hymn") {
      const ally = s.board.find((a) => a.uid === target.id);
      ally.atk += card.amount; ally.hp += card.amount; ally.maxHp += card.amount;
      pushLog(state, `Battle Hymn empowers ${ally.name} (+2/+2).`);
    } else if (card.spell === "wildfire") {
      for (const ally of state[foe].board) ally.hp -= card.amount;
      pushLog(state, `${s.name} unleashes Wildfire on all enemy allies.`);
    }
    cleanupBoard(state);
    checkWinner(state);
    return { ok: true, card };
  }

  function attackTargets(state, side) {
    const foe = other(side);
    const guards = state[foe].board.filter((a) => a.keywords.includes("guard"));
    if (guards.length) return guards.map((a) => ({ kind: "ally", side: foe, id: a.uid }));
    return [
      { kind: "hero", side: foe },
      ...state[foe].board.map((a) => ({ kind: "ally", side: foe, id: a.uid })),
    ];
  }

  function attack(state, side, allyUid, target) {
    if (state.winner || state.active !== side) return { ok: false, error: "Not your turn." };
    const s = state[side];
    const foe = other(side);
    const ally = s.board.find((a) => a.uid === allyUid);
    if (!ally) return { ok: false, error: "No such ally." };
    if (!ally.ready) return { ok: false, error: `${ally.name} cannot attack yet.` };
    const valid = attackTargets(state, side);
    const match = target && valid.some((t) =>
      t.kind === target.kind && t.side === target.side && t.id === target.id);
    if (!match) {
      const guards = state[foe].board.some((a) => a.keywords.includes("guard"));
      return { ok: false, error: guards ? "A Guard ally blocks the way." : "Choose a valid target." };
    }

    ally.ready = false;
    let dealt = ally.atk;
    if (target.kind === "hero") {
      damageHero(state, foe, dealt);
      pushLog(state, `${ally.name} strikes the enemy hero for ${dealt}.`);
    } else {
      const defender = state[foe].board.find((a) => a.uid === target.id);
      defender.hp -= ally.atk;
      ally.hp -= defender.atk;
      pushLog(state, `${ally.name} trades blows with ${defender.name} (${ally.atk} vs ${defender.atk}).`);
    }
    if (ally.keywords.includes("drain") && dealt > 0) {
      const healed = healHero(state, side, dealt);
      if (healed) pushLog(state, `${ally.name} drains ${healed} life.`);
    }
    cleanupBoard(state);
    checkWinner(state);
    return { ok: true };
  }

  function endTurn(state) {
    if (state.winner) return { ok: false, error: "The duel is over." };
    const next = other(state.active);
    if (next === "player") state.turn += 1;
    startTurn(state, next, false);
    pushLog(state, next === "player" ? `— Turn ${state.turn}: your move. —`
      : "— The Ashen Court moves. —");
    checkWinner(state);
    return { ok: true };
  }

  /* ---------------- AI ----------------
   * One action per call so the UI can animate the AI turn step by step.
   * Returns a description, or null when the AI has nothing left to do
   * (the caller then ends its turn).
   */
  function aiStep(state, side) {
    side = side || "ai";
    if (state.winner || state.active !== side) return null;
    const s = state[side];
    const foe = other(side);
    const smart = state.difficulty !== "story";

    // 1) Play the most expensive affordable card that makes sense.
    const playable = s.hand
      .map((id, i) => ({ card: CARD_BY_ID[id], i }))
      .filter(({ i }) => canPlay(state, side, i).ok)
      .sort((a, b) => b.card.cost - a.card.cost);

    for (const { card, i } of playable) {
      if (card.kind === "ally") {
        playCard(state, side, i);
        return { type: "play", card: card.id };
      }
      if (card.spell === "wildfire") {
        const kills = state[foe].board.filter((a) => a.hp <= card.amount).length;
        if (state[foe].board.length >= 2 || kills >= 1) {
          playCard(state, side, i);
          return { type: "play", card: card.id };
        }
        continue;
      }
      if (card.spell === "rain") {
        if (s.hp <= s.maxHp - 4 || s.hand.length <= 2) {
          playCard(state, side, i);
          return { type: "play", card: card.id };
        }
        continue;
      }
      if (card.spell === "hymn") {
        const best = s.board.slice().sort((a, b) => b.atk - a.atk)[0];
        if (best) {
          playCard(state, side, i, { kind: "ally", side, id: best.uid });
          return { type: "play", card: card.id };
        }
        continue;
      }
      if (card.spell === "bolt") {
        const lethal = state[foe].hp <= card.amount;
        const threat = state[foe].board
          .filter((a) => a.hp <= card.amount && a.atk >= 3)
          .sort((a, b) => b.atk - a.atk)[0];
        if (lethal) {
          playCard(state, side, i, { kind: "hero", side: foe });
          return { type: "play", card: card.id };
        }
        if (threat && smart) {
          playCard(state, side, i, { kind: "ally", side: foe, id: threat.uid });
          return { type: "play", card: card.id };
        }
        if (state[foe].board.length === 0 && s.energy >= card.cost && playable.length === 1) {
          playCard(state, side, i, { kind: "hero", side: foe });
          return { type: "play", card: card.id };
        }
        continue;
      }
    }

    // 2) Attack with each ready ally.
    const ready = s.board.filter((a) => a.ready && a.atk > 0);
    if (ready.length) {
      const ally = ready[0];
      const targets = attackTargets(state, side);
      let target = targets.find((t) => t.kind === "hero") || targets[0];
      if (smart) {
        // Take a favourable trade: kill a bigger threat and survive,
        // or remove a Guard that blocks lethal.
        const allyTargets = targets.filter((t) => t.kind === "ally");
        const favourable = allyTargets
          .map((t) => state[foe].board.find((a) => a.uid === t.id))
          .filter((d) => d && d.hp <= ally.atk && (d.atk < ally.hp || d.atk >= ally.atk + 2))
          .sort((a, b) => b.atk - a.atk)[0];
        const guardBlocking = allyTargets
          .map((t) => state[foe].board.find((a) => a.uid === t.id))
          .find((d) => d && d.keywords.includes("guard"));
        if (favourable) target = { kind: "ally", side: foe, id: favourable.uid };
        else if (guardBlocking && !targets.some((t) => t.kind === "hero"))
          target = { kind: "ally", side: foe, id: guardBlocking.uid };
      }
      attack(state, side, ally.uid, target);
      return { type: "attack", ally: ally.name };
    }

    return null;
  }

  function aiTakeTurn(state, side) {
    side = side || "ai";
    let guard = 0;
    while (!state.winner && guard++ < 100) {
      if (!aiStep(state, side)) break;
    }
    if (!state.winner) endTurn(state);
  }

  return {
    CARDS, CARD_BY_ID, ELEMENTS, BOARD_CAP, HAND_CAP, HERO_HP,
    createGame, canPlay, playCard, attack, attackTargets,
    validSpellTargets, spellNeedsTarget, endTurn, aiStep, aiTakeTurn,
    drawCard, other,
  };
});
