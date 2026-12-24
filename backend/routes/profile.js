import { requireAuth } from "../middleware/auth.js";
import { readData, writeData } from "../services/storage.js";
import { getRooms } from "../services/rooms.js";
import { getAdminUrl } from "../services/urls.js";

export function registerProfileRoutes(app) {
  app.get("/account", requireAuth, (req, res) => {
    res.redirect(req.user.role === "admin" ? getAdminUrl(req) : "/profile");
  });

  app.get("/profile", requireAuth, (req, res) => {
    if (req.user.role === "admin") return res.redirect(getAdminUrl(req));

    const users = readData("users");
    const user = users.find((item) => item.id === req.user.id);
    const bookings = readData("bookings")
      .filter((booking) => booking.userId === req.user.id)
      .map((booking) => ({
        ...booking,
        room: getRooms().find((room) => room.id === booking.roomId),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const activeCount = bookings.filter((booking) => booking.status !== "cancelled").length;
    const completedCount = bookings.filter((booking) =>
      booking.status !== "cancelled" &&
      booking.checkOut < new Date().toISOString().slice(0, 10)
    ).length;
    const totalSpent = bookings
      .filter((booking) => booking.status !== "cancelled")
      .reduce((sum, booking) => sum + Number(booking.totalPrice || 0), 0);

    res.render("profile", {
      profileUser: user,
      bookings,
      activeCount,
      completedCount,
      totalSpent,
      saved: req.query.saved === "1",
      cancelled: req.query.cancelled === "1",
    });
  });

  app.post("/profile", requireAuth, (req, res) => {
    if (req.user.role === "admin") return res.status(403).send("Для администратора профиль недоступен");

    const lastName = String(req.body.lastName || "").trim();
    const firstName = String(req.body.firstName || "").trim();
    const patronymic = String(req.body.patronymic || "").trim();
    const birthDate = String(req.body.birthDate || "").trim();
    const phone = String(req.body.phone || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const avatar = String(req.body.avatar || "").trim();

    if (!lastName || !firstName) return res.status(400).send("Введите фамилию и имя.");
    const parsedBirthDate = /^\d{4}-\d{2}-\d{2}$/.test(birthDate)
      ? new Date(`${birthDate}T00:00:00Z`)
      : null;
    if (
      birthDate &&
      (!parsedBirthDate ||
        !Number.isFinite(parsedBirthDate.getTime()) ||
        parsedBirthDate.toISOString().slice(0, 10) !== birthDate ||
        birthDate > new Date().toISOString().slice(0, 10))
    ) {
      return res.status(400).send("Введите корректную дату рождения.");
    }
    if (avatar.startsWith("data:image/") && avatar.length > 1500000) {
      return res.status(400).send("Размер аватара слишком большой.");
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).send("Введите корректную электронную почту.");
    }

    const users = readData("users");
    const user = users.find((item) => item.id === req.user.id);
    if (!user) return res.status(404).send("Пользователь не найден");
    if (email && users.some((item) => item.id !== user.id && item.email === email)) {
      return res.status(409).send("Эта электронная почта уже используется другим пользователем.");
    }

    user.lastName = lastName;
    user.firstName = firstName;
    user.patronymic = patronymic;
    user.birthDate = birthDate;
    user.phone = phone;
    user.email = email;
    user.name = `${lastName} ${firstName}`.trim();
    if (avatar) user.avatar = avatar;
    writeData("users", users);
    res.redirect("/profile?saved=1");
  });
}
