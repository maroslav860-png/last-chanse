import bcrypt from "bcryptjs";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readData, writeData } from "../services/storage.js";
import {
  claimTelegramChallenge,
  consumeTelegramChallenge,
  createTelegramChallenge,
  getTelegramChallenge,
  releaseTelegramChallenge,
} from "../services/telegram-auth.js";
import {
  createVkAuthorizationRequest,
  exchangeVkAuthorizationCode,
  getVkUserInfo,
  parseVkCallback,
} from "../services/vk-auth.js";
import { getAdminUrl } from "../services/urls.js";

function getSocialProviders() {
  const telegramBotUsername = String(process.env.TELEGRAM_BOT_USERNAME || "").replace(/^@/, "");
  const vkClientId = String(process.env.VK_CLIENT_ID || "").trim();
  const vkRedirectUri = String(process.env.VK_REDIRECT_URI || "").trim();
  let validVkRedirectUri = false;
  try {
    const url = new URL(vkRedirectUri);
    validVkRedirectUri = ["http:", "https:"].includes(url.protocol) &&
      !url.username && !url.password;
  } catch {
    validVkRedirectUri = false;
  }

  return {
    telegramBotUsername,
    telegramEnabled: /^[A-Za-z0-9_]{5,32}$/.test(telegramBotUsername) &&
      Boolean(process.env.TELEGRAM_BOT_TOKEN),
    vkClientId,
    vkRedirectUri,
    vkEnabled: /^\d+$/.test(vkClientId) && validVkRedirectUri,
  };
}

function renderAuth(res, { mode, error = null, values = {}, next = "" }, status = 200) {
  return res.status(status).render("auth", {
    mode,
    title: mode === "register" ? "Регистрация" : "Вход",
    error,
    values,
    next,
    socialProviders: getSocialProviders(),
  });
}

function redirectVkError(res, error, next = "") {
  const query = new URLSearchParams({ authError: error });
  query.set("next", safeNext(next));
  return res.redirect(303, `/login?${query}`);
}

function safeNext(value) {
  const next = String(value || "");
  return next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/";
}

function getAuthMode(value) {
  return value === "register" ? "register" : "login";
}

function createOrFindSocialUser(provider, providerId, name, email = "") {
  const users = readData("users");
  const existingUser = users.find(
    (user) => String(user.authProviders?.[provider] || "") === providerId,
  );
  if (existingUser) return existingUser;

  const normalizedEmail = String(email).trim().toLowerCase();
  if (normalizedEmail && users.some((user) => user.email === normalizedEmail)) {
    throw new Error("EMAIL_ALREADY_REGISTERED");
  }

  const user = {
    id: `${Date.now()}-${randomBytes(8).toString("hex")}`,
    name: String(name || "").trim() || (provider === "vk" ? "Пользователь VK" : "Пользователь Telegram"),
    email: normalizedEmail,
    passwordHash: null,
    role: "client",
    authProviders: { [provider]: providerId },
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeData("users", users);
  return user;
}

function regenerateSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      resolve();
    });
  });
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((error) => {
      if (error) return reject(error);
      resolve();
    });
  });
}

export function verifyTelegramPayload(payload, botToken) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const { hash, auth_date: authDate, id } = payload;
  if (typeof hash !== "string" || !/^[a-f0-9]{64}$/i.test(hash)) return false;
  if (!/^\d+$/.test(String(id || ""))) return false;

  const timestamp = Number(authDate);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestamp) || timestamp > now + 30 || now - timestamp > 300) {
    return false;
  }

  const checkString = Object.entries(payload)
    .filter(([key, value]) => key !== "hash" && (typeof value === "string" || typeof value === "number"))
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secretKey = createHash("sha256").update(botToken).digest();
  const expectedHash = createHmac("sha256", secretKey).update(checkString).digest();
  const receivedHash = Buffer.from(hash, "hex");
  return receivedHash.length === expectedHash.length && timingSafeEqual(receivedHash, expectedHash);
}

export function registerAuthRoutes(app) {
  app.get("/register", (req, res) => {
    if (req.user) return res.redirect("/");
    const next = String(req.query.next || "");
    renderAuth(res, {
      mode: "register",
      values: { name: "", email: "" },
      next,
    });
  });

  app.post("/register", async (req, res) => {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const confirmPassword = String(req.body.confirmPassword || "");

    if (name.length < 2) {
      return renderAuth(res, {
        mode: "register",
        error: "Введите имя длиной не менее 2 символов.",
        values: { name, email },
        next: String(req.body.next || ""),
      }, 400);
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return renderAuth(res, {
        mode: "register",
        error: "Введите корректный адрес электронной почты.",
        values: { name, email },
        next: String(req.body.next || ""),
      }, 400);
    }

    if (password.length < 6) {
      return renderAuth(res, {
        mode: "register",
        error: "Пароль должен содержать не менее 6 символов.",
        values: { name, email },
        next: String(req.body.next || ""),
      }, 400);
    }

    if (password !== confirmPassword) {
      return renderAuth(res, {
        mode: "register",
        error: "Пароли не совпадают.",
        values: { name, email },
        next: String(req.body.next || ""),
      }, 400);
    }

    const users = readData("users");
    if (users.some((user) => user.email === email)) {
      return renderAuth(res, {
        mode: "register",
        error: "Пользователь с такой почтой уже зарегистрирован.",
        values: { name, email },
        next: String(req.body.next || ""),
      }, 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      name,
      email,
      passwordHash,
      role: "client",
      createdAt: new Date().toISOString(),
    };

    users.push(user);
    writeData("users", users);
    req.session.userId = user.id;
    const nextUrl = String(req.body.next || "");
    res.redirect(nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : "/");
  });

  app.get("/login", (req, res) => {
    if (req.user) {
      return res.redirect(req.user.role === "admin" ? `${getAdminUrl(req)}login` : "/");
    }
    const next = String(req.query.next || "");
    const errors = {
      vk: "Не удалось выполнить вход через VK ID. Попробуйте ещё раз.",
      "vk-cancelled": "Вход через VK ID отменён или не завершён.",
      "vk-email": "Этот адрес почты уже связан с другим аккаунтом. Войдите обычным способом.",
      "vk-state": "Не удалось подтвердить ответ VK ID. Начните вход заново.",
    };
    renderAuth(res, {
      mode: "login",
      error: errors[String(req.query.authError || "")] || null,
      values: { email: "" },
      next,
    });
  });

  app.post("/login", async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = readData("users").find((item) => item.email === email);

    if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return renderAuth(res, {
        mode: "login",
        error: "Неверная почта или пароль.",
        values: { email },
        next: String(req.body.next || ""),
      }, 401);
    }

    if (user.role === "admin") {
      return res.redirect(303, `${getAdminUrl(req)}login`);
    }

    req.session.userId = user.id;
    const nextUrl = String(req.body.next || "");
    res.redirect(nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : "/");
  });

  app.get("/auth/telegram/start", (req, res) => {
    if (req.user) return res.redirect("/");
    const mode = getAuthMode(req.query.mode);
    const next = safeNext(req.query.next);
    const { telegramBotUsername, telegramEnabled } = getSocialProviders();
    if (!telegramEnabled) {
      return renderAuth(res, {
        mode,
        error: "Вход через Telegram пока не настроен. Обратитесь к администратору сайта.",
        next,
      }, 503);
    }

    req.session.telegramAuthStartedAt = Date.now();
    req.session.save((error) => {
      if (error) return res.status(500).send("Не удалось начать вход через Telegram.");
      const challenge = createTelegramChallenge(req.sessionID, next);
      res.render("telegram-auth", {
        title: "Вход через Telegram",
        telegramBotUrl: `https://t.me/${telegramBotUsername}?start=${challenge}`,
        challenge,
      });
    });
  });

  app.get("/auth/vk/start", async (req, res) => {
    if (req.user) return res.redirect("/");
    const mode = getAuthMode(req.query.mode);
    const next = safeNext(req.query.next);
    const { vkClientId, vkRedirectUri, vkEnabled } = getSocialProviders();
    if (!vkEnabled) {
      return renderAuth(res, {
        mode,
        error: "Вход через VK ID пока не настроен.",
        next,
      }, 503);
    }

    const authorization = createVkAuthorizationRequest({
      clientId: vkClientId,
      redirectUri: vkRedirectUri,
    });
    req.session.vkAuth = {
      state: authorization.state,
      codeVerifier: authorization.codeVerifier,
      next,
      createdAt: Date.now(),
    };
    await saveSession(req);
    res.redirect(302, authorization.authorizationUrl);
  });

  const handleVkCallback = async (req, res) => {
    const pending = req.session.vkAuth;
    const callback = parseVkCallback(req.query);

    if (!pending || Date.now() - pending.createdAt > 10 * 60 * 1000) {
      return redirectVkError(res, "vk");
    }
    if (!callback || callback.state !== pending.state) {
      return redirectVkError(res, "vk-state", pending.next);
    }
    delete req.session.vkAuth;
    await saveSession(req);
    if (callback.error || !callback.code || !callback.deviceId) {
      return redirectVkError(res, "vk-cancelled", pending.next);
    }

    try {
      const { vkClientId, vkRedirectUri, vkEnabled } = getSocialProviders();
      if (!vkEnabled) throw new Error("VK_NOT_CONFIGURED");
      const tokens = await exchangeVkAuthorizationCode({
        clientId: vkClientId,
        redirectUri: vkRedirectUri,
        serviceToken: String(process.env.VK_SERVICE_TOKEN || "").trim(),
        code: callback.code,
        codeVerifier: pending.codeVerifier,
        deviceId: callback.deviceId,
        state: pending.state,
      });
      const vkUser = await getVkUserInfo(vkClientId, tokens.access_token);
      const name = [vkUser.first_name, vkUser.last_name].filter(Boolean).join(" ");
      const user = createOrFindSocialUser(
        "vk",
        String(vkUser.user_id),
        name,
        vkUser.email || "",
      );
      await regenerateSession(req, user.id);
      return res.redirect(safeNext(pending.next));
    } catch (error) {
      if (error.message === "EMAIL_ALREADY_REGISTERED") {
        return redirectVkError(res, "vk-email", pending.next);
      }
      console.error("VK ID authentication failed:", error);
      return redirectVkError(res, "vk", pending.next);
    }
  };

  app.get("/auth/vk/callback", handleVkCallback);
  app.get("/", (req, res, next) => {
    const hasVkCallback = req.query.payload || req.query.code ||
      req.query.state || req.query.error;
    if (req.session.vkAuth && hasVkCallback) return handleVkCallback(req, res);
    next();
  });

  app.get("/auth/telegram/status", async (req, res) => {
    const challenge = String(req.query.challenge || "");
    const pending = getTelegramChallenge(challenge, req.sessionID);
    if (!pending) {
      return res.status(410).json({ error: "Ссылка для входа истекла. Начните вход заново." });
    }
    if (pending.status !== "complete") {
      return res.json({ status: "pending" });
    }

    const sessionId = req.sessionID;
    const completed = claimTelegramChallenge(challenge, sessionId);
    if (!completed) {
      return res.json({ status: "pending" });
    }

    try {
      const name = completed.user.name || "Пользователь Telegram";
      const user = createOrFindSocialUser("telegram", completed.user.id, name);
      await regenerateSession(req, user.id);
      consumeTelegramChallenge(challenge, sessionId);
      res.json({ status: "complete", redirectTo: completed.next });
    } catch (error) {
      releaseTelegramChallenge(challenge, sessionId);
      console.error("Telegram authentication failed:", error);
      res.status(500).json({ error: "Не удалось выполнить вход через Telegram." });
    }
  });

  app.post("/auth/telegram", async (req, res) => {
    const { telegramEnabled } = getSocialProviders();
    if (!telegramEnabled) {
      return res.status(503).json({ error: "Вход через Telegram пока не настроен." });
    }

    const telegramUser = req.body?.telegram;
    if (!verifyTelegramPayload(telegramUser, process.env.TELEGRAM_BOT_TOKEN)) {
      return res.status(401).json({ error: "Не удалось подтвердить вход через Telegram." });
    }

    try {
      const name = [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(" ") ||
        (telegramUser.username ? `@${telegramUser.username}` : "");
      const user = createOrFindSocialUser("telegram", String(telegramUser.id), name);
      await regenerateSession(req, user.id);
      res.json({ redirectTo: safeNext(req.body.next) });
    } catch (error) {
      console.error("Telegram authentication failed:", error);
      res.status(500).json({ error: "Не удалось выполнить вход через Telegram." });
    }
  });

  app.post("/logout", (req, res) => {
    req.session.destroy(() => res.redirect("/"));
  });
}
