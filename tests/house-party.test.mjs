import test from "node:test";
import assert from "node:assert/strict";
import {
  HOUSE_PARTY_PROMPTS,
  HOUSE_PARTY_PHOTOS,
  HOUSE_PARTY_DOODLES,
  HOUSE_PARTY_AUDIO,
} from "../server/house-party-prompts.mjs";
import {
  ALL_PROMPTS,
  normalisePromptHistory,
  promptPoolForPlayer,
} from "../server/prompts.mjs";
import {
  newRoom,
  enableSimpleFlow,
  joinRoom,
  apply,
  snapshot,
  tick,
} from "../server/engine.mjs";
import { encodeJingleWav } from "../public/audio-format.js";
const at = Date.now();
const image = "data:image/jpeg;base64," + "A".repeat(400);
const clip =
  "data:audio/wav;base64," +
  Buffer.from(encodeJingleWav([new Float32Array(12000)], 12000)).toString(
    "base64",
  );
function setup(mode, size = 3) {
  const { room, token } = newRoom("Sam", false, at, null);
  enableSimpleFlow(room);
  for (let i = 1; i < size; i++) joinRoom(room, `Player ${i}`, at, null);
  apply(
    room,
    token,
    "settings",
    { questionPack: "house-party", mode, totalRounds: 30 },
    at,
  );
  return { room, token };
}
test("House Party has 40 unique active family questions and distinct creative banks", () => {
  assert.equal(HOUSE_PARTY_PROMPTS.length, 40);
  assert.equal(new Set(ALL_PROMPTS.map((p) => p.id)).size, ALL_PROMPTS.length);
  assert.equal(new Set(HOUSE_PARTY_PROMPTS.map((p) => p.title)).size, 40);
  for (const p of HOUSE_PARTY_PROMPTS) {
    assert(p.family && p.activity.length > 15 && p.title.endsWith("?"));
    assert.equal(p.decoys.length, 4);
    assert.equal(p.wildcards.length, 4);
    const options = [...p.decoys, ...p.wildcards];
    assert.equal(new Set(options.map((a) => a.toLowerCase())).size, 8);
    assert(options.every((a) => a.length >= 2 && a.length <= 120));
  }
  for (const bank of [
    HOUSE_PARTY_PHOTOS,
    HOUSE_PARTY_DOODLES,
    HOUSE_PARTY_AUDIO,
  ]) {
    assert.equal(bank.length, 10);
    assert.equal(new Set(bank).size, 10);
  }
  assert.deepEqual(
    normalisePromptHistory(["house-party-001", "house-party-040", "fake"]),
    ["house-party-001", "house-party-040"],
  );
});
test("House Party shares only the activity while the featured player's answer stays private", () => {
  const { room, token } = setup("classic", 15);
  const pool = promptPoolForPlayer(room.players[0], room);
  room.players.forEach(
    (p) => (p.promptHistory = pool.slice(0, 10).map((q) => q.id)),
  );
  apply(room, token, "start", {}, at);
  assert.equal(room.queue.length, 30);
  assert.equal(new Set(room.queue.map((q) => q.promptId)).size, 30);
  assert(
    room.queue.every(
      (q) => q.promptId.startsWith("house-party-") && q.activity,
    ),
  );
  assert(
    room.queue.every(
      (q) => !pool.slice(0, 10).some((p) => p.id === q.promptId),
    ),
  );
  const q = room.queue[0];
  for (const p of room.players) {
    const view = snapshot(room, p.token, at);
    assert.equal(view.question.activity, q.activity);
    assert.equal(view.prompts.length, p.id === q.playerId ? 1 : 0);
    assert.deepEqual(view.question.options, []);
    assert.deepEqual(view.ownAnswers, []);
  }
  assert.throws(() =>
    apply(
      room,
      room.players[1].token,
      "settings",
      { questionPack: "original" },
      at,
    ),
  );
});
for (const mode of ["classic", "mixed"])
  test(`House Party completes a 30-round ${mode} game with voting, scores and replay`, () => {
    const { room, token } = setup(mode);
    apply(room, token, "start", {}, at);
    const by = (type) => room.queue.filter((q) => q.type === type);
    if (mode === "mixed") {
      assert.deepEqual(
        ["truth", "face", "doodle", "audio"].map((t) => by(t).length),
        [21, 3, 3, 3],
      );
      for (const [type, bank] of [
        ["face", HOUSE_PARTY_PHOTOS],
        ["doodle", HOUSE_PARTY_DOODLES],
        ["audio", HOUSE_PARTY_AUDIO],
      ])
        assert(
          by(type).every((q) =>
            bank.some(
              (t) =>
                t.replace(
                  "{name}",
                  room.players.find((p) => p.id === q.playerId).name,
                ) === q.title,
            ),
          ),
        );
    }
    let clock = at;
    for (const q of room.queue) {
      const author = room.players.find((p) => p.id === q.playerId);
      if (q.type === "truth") {
        const prompt = HOUSE_PARTY_PROMPTS.find((p) => p.id === q.promptId);
        apply(
          room,
          author.token,
          "answers",
          {
            answers: [
              {
                promptId: q.promptId,
                truth: prompt.decoys[0],
                lie: prompt.wildcards[0],
              },
            ],
            submitted: true,
          },
          clock,
        );
      } else if (q.type === "face") {
        apply(room, author.token, "photo", { questionId: q.id, image }, clock);
        for (const p of room.players.filter((p) => p.id !== author.id))
          apply(room, p.token, "photo", { questionId: q.id, image }, clock);
      } else
        for (const p of room.players)
          apply(
            room,
            p.token,
            q.type === "audio" ? "audio" : "photo",
            {
              questionId: q.id,
              ...(q.type === "audio" ? { clip } : { image }),
            },
            clock,
          );
      for (const p of room.players.filter(
        (p) => q.type !== "truth" || p.id !== author.id,
      )) {
        const target = room.players.find(
          (other) =>
            other.id !== p.id && (q.type !== "face" || other.id !== author.id),
        );
        apply(
          room,
          p.token,
          q.type === "truth" ? "vote" : "face-vote",
          {
            questionId: q.id,
            ...(q.type === "truth"
              ? { optionId: q.options.find((o) => o.kind === "truth").id }
              : { playerId: target.id }),
          },
          clock,
        );
      }
      clock += 4000;
      tick(room, clock);
      assert.equal(room.phase, "reveal");
      for (const p of room.players)
        apply(room, p.token, "ready-next", {}, clock);
    }
    assert.equal(room.phase, "finished");
    assert(room.players.every((p) => p.score > 0));
    assert.equal(snapshot(room, token, clock).history.length, 30);
    apply(room, token, "replay", {}, clock);
    assert.equal(room.settings.questionPack, "house-party");
  });
