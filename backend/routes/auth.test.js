import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { verifyTelegramPayload } from "./auth.js";

const botToken = "test-telegram-bot-token";

function createSignedPayload(overrides = {}) {
  const payload = {
    id: 123456789,
    first_name: "Test",
    auth_date: Math.floor(Date.now() / 1000),
    ...overrides,
  };
  const checkString = Object.entries(payload)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHash("sha256").update(botToken).digest();
  payload.hash = createHmac("sha256", secretKey).update(checkString).digest("hex");
  return payload;
}

test("accepts a valid, recent Telegram login signature", () => {
  assert.equal(verifyTelegramPayload(createSignedPayload(), botToken), true);
});

test("rejects Telegram login data changed after signing", () => {
  const payload = createSignedPayload();
  payload.first_name = "Changed";
  assert.equal(verifyTelegramPayload(payload, botToken), false);
});

test("rejects a correctly signed but stale Telegram login", () => {
  const staleDate = Math.floor(Date.now() / 1000) - 301;
  assert.equal(verifyTelegramPayload(createSignedPayload({ auth_date: staleDate }), botToken), false);
});
