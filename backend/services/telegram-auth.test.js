import assert from "node:assert/strict";
import test from "node:test";
import {
  claimTelegramChallenge,
  completeTelegramChallenge,
  consumeTelegramChallenge,
  createTelegramChallenge,
  getTelegramChallenge,
  releaseTelegramChallenge,
} from "./telegram-auth.js";

test("Telegram login challenge is limited to the session that created it", () => {
  const challenge = createTelegramChallenge("session-a", "/booking");
  assert.equal(getTelegramChallenge(challenge, "session-b"), null);
  assert.deepEqual(getTelegramChallenge(challenge, "session-a"), {
    status: "pending",
    next: "/booking",
    user: null,
  });
});

test("Telegram login challenge can be completed and consumed once", () => {
  const challenge = createTelegramChallenge("session-a", "/profile");
  const user = { id: "12345", name: "Test User" };

  assert.equal(completeTelegramChallenge(challenge, user), true);
  assert.deepEqual(getTelegramChallenge(challenge, "session-a"), {
    status: "complete",
    next: "/profile",
    user,
  });
  assert.deepEqual(claimTelegramChallenge(challenge, "session-a"), {
    next: "/profile",
    user,
  });
  assert.equal(getTelegramChallenge(challenge, "session-a").status, "processing");
  releaseTelegramChallenge(challenge, "session-a");
  assert.equal(getTelegramChallenge(challenge, "session-a").status, "complete");
  assert.deepEqual(claimTelegramChallenge(challenge, "session-a"), {
    next: "/profile",
    user,
  });
  assert.equal(consumeTelegramChallenge(challenge, "session-a"), true);
  assert.equal(getTelegramChallenge(challenge, "session-a"), null);
});
