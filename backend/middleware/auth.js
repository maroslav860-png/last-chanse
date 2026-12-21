import { readData } from "../services/storage.js";

export function loadUser(req, _res, next) {
  if (!req.session.userId) return next();

  const user = readData("users").find(({ id }) => id === req.session.userId);
  if (user) {
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role || "client",
      lastName: user.lastName || "",
      firstName: user.firstName || "",
      patronymic: user.patronymic || "",
      birthDate: user.birthDate || "",
      phone: user.phone || "",
      avatar: user.avatar || "",
      createdAt: user.createdAt,
    };
  } else {
    delete req.session.userId;
  }
  next();
}

export function requireAuth(req, res, next) {
  if (req.user) return next();
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
}

export function requireCustomer(req, res, next) {
  if (req.user?.role === "admin") {
    return res.status(403).send("Бронирование недоступно для администратора");
  }
  requireAuth(req, res, next);
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.redirect("/login");
  if (req.user.role === "admin") return next();
  res.status(403).send("Доступ разрешён только администратору");
}

export function requireAdminApi(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: "Требуется вход администратора.",
      loginUrl: "/login",
    });
  }
  if (req.user.role === "admin") return next();
  return res.status(403).json({ error: "Доступ разрешён только администратору." });
}
