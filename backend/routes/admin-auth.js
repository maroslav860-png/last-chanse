import bcrypt from "bcryptjs";
import path from "node:path";
import { projectDirectory } from "../config/database.js";
import { readData } from "../services/storage.js";

const loginPage = path.join(projectDirectory, "adminpanel", "login.html");

function regenerateAdminSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

export function registerAdminAuthRoutes(adminApp) {
  adminApp.get("/login", (req, res) => {
    if (req.user?.role === "admin") return res.redirect("/admin");
    res.set("Cache-Control", "no-store");
    res.sendFile(loginPage);
  });

  adminApp.post("/login", async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const user = readData("users").find((item) => item.email === email && item.role === "admin");

    if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.redirect(303, "/login?error=1");
    }

    await regenerateAdminSession(req, user.id);
    res.redirect(303, "/admin");
  });

  adminApp.post("/logout", (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie("hotel_admin_session", { path: "/" });
      res.redirect(303, "/login");
    });
  });
}
