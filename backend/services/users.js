import bcrypt from "bcryptjs";
import { readData, writeData } from "./storage.js";

export function ensureAdminAccount() {
  const users = readData("users");
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@hotel.ru").trim().toLowerCase();
  if (users.some((user) => user.email === adminEmail)) return;

  users.push({
    id: "admin-default",
    name: "Администратор",
    email: adminEmail,
    passwordHash: bcrypt.hashSync(process.env.ADMIN_PASSWORD || "admin123", 12),
    role: "admin",
    createdAt: new Date().toISOString(),
  });
  writeData("users", users);
}
