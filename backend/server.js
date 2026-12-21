import "./config/env.js";
import { app, adminApp } from "./app.js";
import { adminPort, port } from "./config/ports.js";
import "./config/database.js";
import { ensureAdminAccount } from "./services/users.js";
import { startTelegramBotPolling } from "./services/telegram-auth.js";

ensureAdminAccount();

if (process.env.TELEGRAM_BOT_TOKEN) {
  startTelegramBotPolling(process.env.TELEGRAM_BOT_TOKEN);
}

app.listen(port, () => {
  console.log(`Сервер запущен: http://localhost:${port}`);
});

adminApp.listen(adminPort, () => {
  console.log(`Админ-панель запущена: http://localhost:${adminPort}`);
});
