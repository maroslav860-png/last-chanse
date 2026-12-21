import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  createVkAuthorizationRequest,
  parseVkCallback,
} from "./vk-auth.js";

test("VK authorization request includes PKCE and a state nonce", () => {
  const request = createVkAuthorizationRequest({
    clientId: "12345",
    redirectUri: "http://localhost/auth/vk/callback",
  });
  const url = new URL(request.authorizationUrl);

  assert.equal(url.origin, "https://id.vk.ru");
  assert.equal(url.pathname, "/authorize");
  assert.equal(url.searchParams.get("client_id"), "12345");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.equal(url.searchParams.get("code_challenge"), createHash("sha256")
    .update(request.codeVerifier).digest("base64url"));
  assert.equal(url.searchParams.get("state"), request.state);
  assert.equal(request.state.length, 32);
  assert.equal(request.codeVerifier.length, 43);
});

test("VK callback parser accepts a payload and direct callback parameters", () => {
  const expected = {
    code: "authorization-code",
    state: "state-token",
    deviceId: "device-token",
    error: "",
  };
  assert.deepEqual(parseVkCallback({
    payload: JSON.stringify({
      code: expected.code,
      state: expected.state,
      device_id: expected.deviceId,
    }),
  }), expected);
  assert.deepEqual(parseVkCallback({
    code: expected.code,
    state: expected.state,
    device_id: expected.deviceId,
  }), expected);
});
