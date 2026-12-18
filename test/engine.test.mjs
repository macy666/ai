// Emberfall engine tests — run with: node --test
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../game/engine.js");

test("a new game deals hands, sets life totals and starts the player", () => {
  const s = E.createGame(1234, "normal");
  assert.equal(s.player.hp, 30);
  assert.equal(s.ai.hp, 30);
  assert.equal(s.player.hand.length, 4);
  assert.equal(s.ai.hand.length, 4);
  assert.equal(s.active, "player");
  assert.equal(s.player.energy, 1);
  assert.equal(s.winner, null);
});

test("difficulty changes the foe's life total", () => {
  assert.equal(E.createGame(1, "story").ai.hp, 24);
  assert.equal(E.createGame(1, "brutal").ai.hp, 36);
});

test("playing an ally pays ember and respects summoning sickness", () => {
  const s = E.createGame(7, "normal");
  s.player.hand = ["thorn-warden"];
  s.player.energy = 5; s.player.maxEnergy = 5;
  const res = E.playCard(s, "player", 0);
  assert.equal(res.ok, true);
  assert.equal(s.player.energy, 3);
  assert.equal(s.player.board.length, 1);
  assert.equal(s.player.board[0].ready, false);
  const atk = E.attack(s, "player", s.player.board[0].uid, { kind: "hero", side: "ai" });
  assert.equal(atk.ok, false);
});

test("swift allies can attack at once; guard blocks the hero", () => {
  const s = E.createGame(7, "normal");
  s.player.hand = ["ember-sprite"];
  s.player.energy = 5;
  E.playCard(s, "player", 0);
  const sprite = s.player.board[0];
  assert.equal(sprite.ready, true);

  // Enemy guard appears: hero is no longer a legal target.
  s.ai.hand = ["thorn-warden"];
  s.active = "ai"; s.ai.energy = 5;
  E.playCard(s, "ai", 0);
  s.active = "player";
  const blocked = E.attack(s, "player", sprite.uid, { kind: "hero", side: "ai" });
  assert.equal(blocked.ok, false);
  const warden = s.ai.board[0];
  const hit = E.attack(s, "player", sprite.uid, { kind: "ally", side: "ai", id: warden.uid });
  assert.equal(hit.ok, true);
  assert.equal(warden.hp, 3); // 5 - 2 attack
  assert.equal(s.player.board.length, 0); // sprite took 1 back and died
});

test("spells resolve: bolt, rain, hymn, wildfire", () => {
  const s = E.createGame(9, "normal");
  s.player.energy = 10; s.player.maxEnergy = 10;
  s.player.hp = 20;
  s.player.hand = ["spark-bolt", "healing-rain", "battle-hymn", "wildfire", "ember-sprite"];
  assert.equal(E.playCard(s, "player", 4).ok, true); // sprite
  assert.equal(E.playCard(s, "player", 0, { kind: "hero", side: "ai" }).ok, true);
  assert.equal(s.ai.hp, 27);
  assert.equal(E.playCard(s, "player", 0).ok, true); // rain (hand shifted)
  assert.equal(s.player.hp, 26);
  const sprite = s.player.board[0];
  assert.equal(E.playCard(s, "player", 0, { kind: "ally", side: "player", id: sprite.uid }).ok, true);
  assert.equal(sprite.atk, 4);
  assert.equal(sprite.hp, 3);
  // Wildfire with no enemy allies is legal but wasteful.
  assert.equal(E.playCard(s, "player", 0).ok, true);
});

test("illegal plays are rejected without mutating state", () => {
  const s = E.createGame(3, "normal");
  s.player.hand = ["cinder-dragon"];
  s.player.energy = 2;
  const before = JSON.stringify([s.player.hand, s.player.energy, s.player.board.length]);
  assert.equal(E.playCard(s, "player", 0).ok, false);
  assert.equal(JSON.stringify([s.player.hand, s.player.energy, s.player.board.length]), before);
});

test("turns alternate, energy grows, and cards are drawn", () => {
  const s = E.createGame(11, "normal");
  const handBefore = s.ai.hand.length;
  E.endTurn(s);
  assert.equal(s.active, "ai");
  assert.equal(s.ai.hand.length, handBefore + 1);
  assert.equal(s.ai.maxEnergy, 1);
  E.endTurn(s);
  assert.equal(s.active, "player");
  assert.equal(s.turn, 2);
  assert.equal(s.player.maxEnergy, 2);
});

test("lethal damage ends the game", () => {
  const s = E.createGame(5, "normal");
  s.ai.hp = 2;
  s.player.hand = ["ember-sprite"];
  s.player.energy = 3;
  E.playCard(s, "player", 0);
  E.attack(s, "player", s.player.board[0].uid, { kind: "hero", side: "ai" });
  assert.equal(s.winner, "player");
});

test("200 seeded AI-vs-AI games all finish with a winner", () => {
  let playerWins = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = E.createGame(seed * 7919, "normal");
    let guard = 0;
    while (!s.winner && guard++ < 300) {
      let steps = 0;
      while (E.aiStep(s, s.active) && steps++ < 40 && !s.winner) { /* act */ }
      if (!s.winner) E.endTurn(s);
    }
    assert.ok(s.winner, `seed ${seed} did not finish`);
    assert.ok(s.turn < 80, `seed ${seed} ran too long (${s.turn} turns)`);
    if (s.winner === "player") playerWins++;
  }
  // First-player advantage exists but neither side should be hopeless.
  assert.ok(playerWins > 40 && playerWins < 180, `player won ${playerWins}/200`);
});
