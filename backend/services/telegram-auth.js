import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const challengeLifetimeMs = 5 * 60 * 1000;
const challenges = new Map();

function getChallenge(challengeId, sessionId) {
  const challenge = challenges.get(challengeId);
  if (!challenge || challenge.sessionId !== sessionId) return null;
  if (challenge.expiresAt <= Date.now()) {
    challenges.delete(challengeId);
    return null;
  }
  return challenge;
}

function readStartCommand(update) {
  const message = update?.message;
  if (message?.chat?.type !== "private" || typeof message.text !== "string") return null;
  const match = /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{20,64})$/.exec(message.text.trim());
  if (!match || !/^\d+$/.test(String(message.from?.id || ""))) return null;
  return {
    challengeId: match[1],
    user: {
      id: String(message.from.id),
      name: [message.from.first_name, message.from.last_name].filter(Boolean).join(" ") ||
        (message.from.username ? `@${message.from.username}` : ""),
    },
    chatId: message.chat.id,
  };
}

async function telegramRequest(botToken, method, parameters = {}) {
  const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(parameters),
  });
  if (!response.ok) {
    throw new Error(`Telegram API returned HTTP ${response.status}`);
  }
  const result = await response.json();
  if (!result.ok) {
    throw new Error(result.description || "Telegram API request failed");
  }
  return result.result;
}

export function createTelegramChallenge(sessionId, next) {
  const now = Date.now();
  for (const [id, challenge] of challenges) {
    if (challenge.expiresAt <= now) challenges.delete(id);
  }

  const challengeId = randomBytes(24).toString("base64url");
  challenges.set(challengeId, {
    sessionId,
    next,
    expiresAt: now + challengeLifetimeMs,
    status: "pending",
    user: null,
  });
  return challengeId;
}

export function completeTelegramChallenge(challengeId, user) {
  const challenge = challenges.get(challengeId);
  if (!challenge || challenge.expiresAt <= Date.now() || challenge.status !== "pending") {
    if (challenge?.expiresAt <= Date.now()) challenges.delete(challengeId);
    return false;
  }
  challenge.user = user;
  challenge.status = "complete";
  return true;
}

export function getTelegramChallenge(challengeId, sessionId) {
  const challenge = getChallenge(challengeId, sessionId);
  if (!challenge) return null;
  return {
    status: challenge.status,
    next: challenge.next,
    user: challenge.user,
  };
}

export function claimTelegramChallenge(challengeId, sessionId) {
  const challenge = getChallenge(challengeId, sessionId);
  if (!challenge || challenge.status !== "complete") return null;
  challenge.status = "processing";
  return { next: challenge.next, user: challenge.user };
}

export function releaseTelegramChallenge(challengeId, sessionId) {
  const challenge = getChallenge(challengeId, sessionId);
  if (challenge?.status === "processing") challenge.status = "complete";
}

export function consumeTelegramChallenge(challengeId, sessionId) {
  const challenge = getChallenge(challengeId, sessionId);
  if (!challenge || challenge.status !== "processing") return false;
  challenges.delete(challengeId);
  return true;
}

export function startTelegramBotPolling(botToken) {
  let offset = 0;

  async function poll() {
    while (true) {
      try {
        const updates = await telegramRequest(botToken, "getUpdates", {
          offset,
          timeout: 25,
          allowed_updates: ["message"],
        });

        for (const update of updates) {
          offset = Math.max(offset, update.update_id + 1);
          const login = readStartCommand(update);
          if (!login) continue;

          if (completeTelegramChallenge(login.challengeId, login.user)) {
            await telegramRequest(botToken, "sendMessage", {
              chat_id: login.chatId,
              text: "Вход подтверждён. Вернитесь на страницу сайта.",
            });
          } else {
            await telegramRequest(botToken, "sendMessage", {
              chat_id: login.chatId,
              text: "Ссылка для входа устарела. Запросите новую на сайте.",
            });
          }
        }
      } catch (error) {
        const detail = error instanceof Error
          ? error.message.split(botToken).join("[token скрыт]")
          : "неизвестная ошибка";
        console.error("Не удалось получить обновления Telegram:", detail);
        await delay(5000);
      }
    }
  }

  void poll();
}
