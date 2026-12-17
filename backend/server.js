import { app, adminApp } from "./app.js";
import { adminPort, port } from "./config/ports.js";
import "./config/database.js";
import { ensureAdminAccount } from "./services/users.js";

ensureAdminAccount();

app.listen(port, () => {
  console.log(`Сервер запущен: http://localhost:${port}`);
});

adminApp.listen(adminPort, () => {
  console.log(`Админ-панель запущена: http://localhost:${adminPort}`);
});
