import bcrypt from "bcryptjs";
import { readData, writeData } from "../services/storage.js";
import { getAdminUrl } from "../services/urls.js";

export function registerAuthRoutes(app) {
  app.get("/register", (req, res) => {
    if (req.user) return res.redirect("/");
    const next = String(req.query.next || "");
    res.render("auth", {
      mode: "register",
      title: "Регистрация",
      error: null,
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
      return res.status(400).render("auth", {
        mode: "register",
        title: "Регистрация",
        error: "Введите имя длиной не менее 2 символов.",
        values: { name, email },
        next: String(req.body.next || ""),
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).render("auth", {
        mode: "register",
        title: "Регистрация",
        error: "Введите корректный адрес электронной почты.",
        values: { name, email },
        next: String(req.body.next || ""),
      });
    }

    if (password.length < 6) {
      return res.status(400).render("auth", {
        mode: "register",
        title: "Регистрация",
        error: "Пароль должен содержать не менее 6 символов.",
        values: { name, email },
        next: String(req.body.next || ""),
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).render("auth", {
        mode: "register",
        title: "Регистрация",
        error: "Пароли не совпадают.",
        values: { name, email },
        next: String(req.body.next || ""),
      });
    }

    const users = readData("users");
    if (users.some((user) => user.email === email)) {
      return res.status(409).render("auth", {
        mode: "register",
        title: "Регистрация",
        error: "Пользователь с такой почтой уже зарегистрирован.",
        values: { name, email },
        next: String(req.body.next || ""),
      });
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
    if (req.user) return res.redirect(req.user.role === "admin" ? getAdminUrl(req) : "/");
    const next = String(req.query.next || "");
    res.render("auth", {
      mode: "login",
      title: "Вход",
      error: null,
      values: { email: "" },
      next,
    });
  });

  app.post("/login", async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = readData("users").find((item) => item.email === email);

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).render("auth", {
        mode: "login",
        title: "Вход",
        error: "Неверная почта или пароль.",
        values: { email },
        next: String(req.body.next || ""),
      });
    }

    req.session.userId = user.id;
    const nextUrl = String(req.body.next || "");
    res.redirect(user.role === "admin" ? getAdminUrl(req) :
      (nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : "/"));
  });

  app.post("/logout", (req, res) => {
    req.session.destroy(() => res.redirect("/"));
  });
}
