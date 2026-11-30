import test from "node:test";
import assert from "node:assert/strict";
import {
  newRoom,
  joinRoom,
  enableSimpleFlow,
  apply,
  tick,
  snapshot,
} from "../server/engine.mjs";
import {
  MIN_PLAYERS,
  MAX_PLAYERS,
  GAME_LENGTHS,
  estimateMinutes,
  formatMinutes,
} from "../public/game-options.js";
import { encodeJingleWav } from "../public/audio-format.js";
const now = Date.now();
function group(n) {
  const { room, token } = newRoom("Player 1", false, now, null);
  enableSimpleFlow(room);
  const tokens = [token];
  for (let i = 1; i < n; i++)
    tokens.push(joinRoom(room, "Player " + (i + 1), now, null));
  return { room, tokens };
}
test("minimum three and maximum fifteen are enforced on the server", () => {
  assert.deepEqual([MIN_PLAYERS, MAX_PLAYERS], [3, 15]);
  const { room, tokens } = group(1);
  assert.throws(() => apply(room, tokens[0], "start", {}, now), /at least 3/);
  tokens.push(joinRoom(room, "Player 2", now, null));
  assert.throws(() => apply(room, tokens[0], "start", {}, now), /at least 3/);
  tokens.push(joinRoom(room, "Player 3", now, null));
  apply(room, tokens[0], "start", {}, now);
  assert.notEqual(room.phase, "lobby");
  const full = group(15);
  assert.throws(
    () => joinRoom(full.room, "Player 16", now, null),
    /full \(15 players\)/,
  );
});
test("time estimates scale through fifteen players with readable hour labels", () => {
  assert.deepEqual(
    GAME_LENGTHS.map((q) => estimateMinutes(q, 15)),
    [53, 105, 210, 315],
  );
  assert.deepEqual(
    GAME_LENGTHS.map((q) => formatMinutes(estimateMinutes(q, 15))),
    ["53 min", "1 hr 45 min", "3 hr 30 min", "5 hr 15 min"],
  );
  assert.equal(estimateMinutes(10, 3), 21);
});
for (const size of [3, 15])
  test(`${size}-player Christmas Party Mix completes every type, waits for all votes and advances after everyone's Next`, () => {
    const { room, tokens } = group(size);
    apply(
      room,
      tokens[0],
      "settings",
      { mode: "mixed", questionPack: "christmas", totalRounds: 30 },
      now,
    );
    apply(room, tokens[0], "start", {}, now);
    const image = "data:image/jpeg;base64,/9j/2Q==";
    const clip =
      "data:audio/wav;base64," +
      Buffer.from(encodeJingleWav([new Float32Array(60000)], 12000)).toString(
        "base64",
      );
    let clock = now;
    for (let index = 0; index < 30; index++) {
      const q = room.queue[index],
        author = room.players.find((p) => p.id === q.playerId);
      if (q.type === "truth")
        apply(
          room,
          author.token,
          "answers",
          {
            answers: [
              {
                promptId: q.promptId,
                truth: "A Christmas biscuit",
                lie: "An invisible reindeer",
              },
            ],
            submitted: true,
          },
          clock,
        );
      else if (q.type === "face") {
        apply(room, author.token, "photo", { questionId: q.id, image }, clock);
        for (const p of room.players.filter((p) => p.id !== author.id))
          apply(room, p.token, "photo", { questionId: q.id, image }, clock);
      } else
        for (const token of tokens)
          apply(
            room,
            token,
            q.type === "audio" ? "audio" : "photo",
            {
              questionId: q.id,
              ...(q.type === "audio" ? { clip } : { image }),
            },
            clock,
          );
      const voters =
        q.type === "truth"
          ? room.players.filter((p) => p.id !== author.id)
          : room.players;
      for (const [i, p] of voters.entries()) {
        const data =
          q.type === "truth"
            ? {
                questionId: q.id,
                optionId: q.options.find((o) => o.kind === "truth").id,
              }
            : {
                questionId: q.id,
                playerId: room.players.find(
                  (other) =>
                    other.id !== p.id &&
                    (q.type !== "face" || other.id !== author.id),
                ).id,
              };
        apply(
          room,
          p.token,
          q.type === "truth" ? "vote" : "face-vote",
          data,
          clock,
        );
        if (i < voters.length - 1) assert.equal(room.deadline, null);
      }
      assert.equal(room.deadline, clock + 3000);
      if (q.type === "audio" && size === 15)
        assert(
          JSON.stringify(room).length > 2000000,
          "exercise a full fifteen-person set of five-second recordings",
        );
      clock += 4000;
      tick(room, clock);
      assert.equal(room.phase, "reveal");
      assert.equal(room.results.length, index + 1);
      for (const [i, token] of tokens.entries()) {
        apply(room, token, "ready-next", {}, clock);
        if (i < tokens.length - 1) assert.equal(room.phase, "reveal");
      }
    }
    assert.equal(room.phase, "finished");
    assert.equal(snapshot(room, tokens[0], clock).history.length, 30);
    assert(
      room.players.every((p) =>
        room.queue.some((q) => q.type === "truth" && q.playerId === p.id),
      ),
    );
    assert.deepEqual(room.shots, {});
    assert.deepEqual(room.clips, {});
  });
