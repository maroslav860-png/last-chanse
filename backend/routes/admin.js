import { requireAdmin } from "../middleware/auth.js";
import { readData, writeData } from "../services/storage.js";
import { getRooms } from "../services/rooms.js";

export function registerAdminRoutes(adminApp) {
  adminApp.get("/", requireAdmin, (_req, res) => res.redirect("/admin"));

  adminApp.get("/admin", requireAdmin, (req, res) => {
    const users = readData("users");
    const bookings = readData("bookings").map((booking) => ({
      ...booking,
      user: users.find((user) => user.id === booking.userId),
      room: getRooms().find((room) => room.id === booking.roomId),
    })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.render("admin", {
      rooms: getRooms(),
      users,
      bookings,
      created: req.query.created === "1",
    });
  });

  adminApp.post("/admin/rooms", requireAdmin, (req, res) => {
    const name = String(req.body.name || "").trim();
    const price = Number(req.body.price);
    const area = Number(req.body.area);
    const guests = Number(req.body.guests);
    const image = String(req.body.image || "").trim();
    let photos = [];
    try {
      photos = JSON.parse(String(req.body.photos || "[]"));
    } catch {
      photos = [];
    }
    if (!Array.isArray(photos)) photos = [];
    photos = photos
      .filter((item) => typeof item === "string" && item.startsWith("data:image/"))
      .filter((item) => {
        const separator = item.indexOf(",");
        if (separator === -1) return false;
        const base64Length = item.length - separator - 1;
        return (base64Length * 3) / 4 <= 4 * 1024 * 1024;
      })
      .slice(0, 20);
    const summary = String(req.body.summary || "").trim();
    const description = String(req.body.description || "").trim();
    const amenities = String(req.body.amenities || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (!name || !Number.isFinite(price) || price <= 0 || !Number.isFinite(area) || area <= 0 ||
        !Number.isInteger(guests) || guests < 1) {
      return res.status(400).send("Заполните название, цену, площадь и количество гостей корректно.");
    }

    const slug = name.toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "") || "room";
    const rooms = getRooms();
    let id = slug;
    let suffix = 2;
    while (rooms.some((room) => room.id === id)) id = `${slug}-${suffix++}`;

    rooms.push({
      id,
      name,
      image: photos[0] || image || "/images/standatr/i%20(2).webp",
      photos: photos.length ? photos : [image || "/images/standatr/i%20(2).webp"],
      price,
      area,
      guests,
      summary: summary || "Комфортабельный номер отеля.",
      description: description || summary || "Описание номера добавлено администратором.",
      amenities: amenities.length ? amenities : ["Wi-Fi", "Кондиционер", "Телевизор"],
    });
    writeData("rooms", rooms);
    res.redirect("/admin?created=1");
  });

  adminApp.post("/admin/rooms/:roomId/delete", requireAdmin, (req, res) => {
    const rooms = getRooms();
    const filtered = rooms.filter((room) => room.id !== req.params.roomId);
    if (filtered.length === rooms.length) return res.status(404).send("Номер не найден");
    writeData("rooms", filtered);
    res.redirect("/admin");
  });
}
