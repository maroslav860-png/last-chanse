import { createHash, randomBytes } from "node:crypto";

const authorizationUrl = "https://id.vk.ru/authorize";
const tokenUrl = "https://id.vk.ru/oauth2/auth";
const userInfoUrl = "https://id.vk.ru/oauth2/user_info";

export function createVkAuthorizationRequest({ clientId, redirectUri }) {
  const codeVerifier = randomBytes(32).toString("base64url");
  const state = randomBytes(24).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const url = new URL(authorizationUrl);

  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("scope", "vkid.personal_info");
  url.searchParams.set("lang_id", "0");

  return { authorizationUrl: url.toString(), codeVerifier, state };
}

function parsePayload(payload) {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) return payload;
  if (typeof payload !== "string") return null;

  try {
    return JSON.parse(payload);
  } catch {
    try {
      return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    } catch {
      return null;
    }
  }
}

export function parseVkCallback(query) {
  const payload = parsePayload(query.payload) || query;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;

  return {
    code: typeof payload.code === "string" ? payload.code : "",
    state: typeof payload.state === "string" ? payload.state : "",
    deviceId: typeof payload.device_id === "string" ? payload.device_id : "",
    error: typeof payload.error === "string" ? payload.error : "",
  };
}

async function postForm(url, values, failureCode) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(values),
    });
  } catch {
    throw new Error(`${failureCode}_NETWORK`);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(`${failureCode}_INVALID_RESPONSE`);
  }
  if (!response.ok || result?.error) {
    throw new Error(`${failureCode}_REJECTED`);
  }
  return result;
}

export async function exchangeVkAuthorizationCode({
  clientId,
  redirectUri,
  serviceToken,
  code,
  codeVerifier,
  deviceId,
  state,
}) {
  const values = {
    grant_type: "authorization_code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code,
    code_verifier: codeVerifier,
    device_id: deviceId,
    state,
  };
  if (serviceToken) values.service_token = serviceToken;

  const result = await postForm(tokenUrl, values, "VK_TOKEN_EXCHANGE");
  if (result.state !== state || typeof result.access_token !== "string" || !result.access_token) {
    throw new Error("VK_TOKEN_RESPONSE_INVALID");
  }
  return result;
}

export async function getVkUserInfo(clientId, accessToken) {
  const result = await postForm(userInfoUrl, {
    client_id: clientId,
    access_token: accessToken,
  }, "VK_USER_INFO");
  const user = result.user;
  if (!user || !/^\d+$/.test(String(user.user_id || ""))) {
    throw new Error("VK_USER_INFO_INVALID");
  }
  return user;
}
