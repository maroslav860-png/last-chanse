import { persistRoomPhotoDataUrls, RoomPhotoValidationError } from "../services/room-photos.js";
import { requireAdminApi } from "../middleware/auth.js";
import {
  createAdminRecord,
  deleteAdminRecord,
  filterAdminBookings,
  formatAdminBooking,
  getAdminBookingStatus,
  readAdminCollections,
  updateAdminRecord,
} from "../services/admin-data.js";

const apiPrefix = "/api/admin";
const allowedBookingStatuses = new Set(["all", "Ожидает", "Подтверждено", "Отменено"]);

function getBookings(data) {
  const usersById = new Map(data.users.map((user) => [user.id, user]));
  const roomsById = new Map(data.rooms.map((room) => [room.id, room]));
  return data.bookings
    .map((booking) => formatAdminBooking(booking, usersById, roomsById))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

function getRoomSlug(name) {
  return name.toLocaleLowerCase("ru")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "") || "room";
}

function isImageLink(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048) return false;
  const link = value.trim();
  if (link.includes("\\") || link.startsWith("//")) return false;
  if (link.startsWith("/")) return true;
  try {
    const url = new URL(link);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function registerAdminApiRoutes(adminApp) {
  adminApp.get(`${apiPrefix}/session`, requireAdminApi, (req, res) => {
    res.json({
      user: {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
      },
    });
  });

  adminApp.get(`${apiPrefix}/dashboard`, requireAdminApi, async (_req, res) => {
    const data = await readAdminCollections(["bookings", "rooms", "users"]);
    const bookings = getBookings(data);
    const activeBookings = bookings.filter((booking) => booking.status !== "Отменено");
    const currentMonth = new Date();
    const revenueHistory = Array.from({ length: 7 }, (_, index) => {
      const monthDate = new Date(
        currentMonth.getFullYear(),
        currentMonth.getMonth() - 6 + index,
        1,
      );
      const monthKey = `${monthDate.getFullYear()}-${String(monthDate.getMonth() + 1).padStart(2, "0")}`;
      const monthlyRevenue = activeBookings
        .filter((booking) => (booking.createdAt || booking.checkIn).slice(0, 7) === monthKey)
        .reduce((sum, booking) => sum + Number(booking.price || 0), 0);
      return {
        month: monthDate.toLocaleDateString("ru-RU", { month: "short" }).replace(".", ""),
        revenue: monthlyRevenue,
      };
    });
    const total = data.rooms.length;
    const today = new Date().toISOString().slice(0, 10);
    const occupiedRoomIds = new Set(
      data.bookings
        .filter((booking) =>
          booking.status !== "cancelled" &&
          booking.status !== "Отменено" &&
          booking.checkIn <= today &&
          booking.checkOut > today
        )
        .map((booking) => booking.roomId),
    );
    const occupied = Math.min(occupiedRoomIds.size, total);

    res.json({
      stats: {
        rooms: data.rooms.length,
        bookings: bookings.length,
        pendingBookings: bookings.filter((booking) => booking.status === "Ожидает").length,
        revenue: activeBookings.reduce((sum, booking) => sum + Number(booking.price || 0), 0),
        guests: new Set(data.bookings.map((booking) => booking.userId || booking.email || booking.id)).size,
        occupied,
        available: Math.max(total - occupied, 0),
        total,
        revenueHistory,
      },
      recentBookings: bookings.slice(0, 4),
    });
  });

  adminApp.get(`${apiPrefix}/bookings`, requireAdminApi, async (req, res) => {
    const status = String(req.query.status || "all");
    const search = String(req.query.search || "");
    if (!allowedBookingStatuses.has(status) || search.length > 100) {
      return res.status(400).json({ error: "Некорректный фильтр бронирований." });
    }

    const data = await readAdminCollections(["bookings", "rooms", "users"]);
    const bookings = filterAdminBookings(getBookings(data), { status, search });
    res.json({ bookings });
  });

  adminApp.patch(`${apiPrefix}/bookings/:bookingId`, requireAdminApi, async (req, res) => {
    const status = req.body?.status;
    if (status !== "confirmed" && status !== "cancelled") {
      return res.status(400).json({ error: "Допустимый статус: confirmed или cancelled." });
    }

    const { bookings } = await readAdminCollections(["bookings"]);
    const booking = bookings.find((item) => item.id === req.params.bookingId);
    if (!booking) return res.status(404).json({ error: "Бронирование не найдено." });

    booking.status = status;
    await updateAdminRecord("bookings", booking.id, booking);
    res.json({ booking: { id: booking.id, status: getAdminBookingStatus(status) } });
  });

  adminApp.get(`${apiPrefix}/rooms`, requireAdminApi, async (_req, res) => {
    const { bookings, rooms } = await readAdminCollections(["bookings", "rooms"]);
    const today = new Date().toISOString().slice(0, 10);
    const bookedRoomIds = new Set(
      bookings
        .filter((booking) =>
          booking.status !== "cancelled" &&
          booking.status !== "Отменено" &&
          booking.checkIn <= today &&
          booking.checkOut > today
        )
        .map((booking) => booking.roomId),
    );
    res.json({
      rooms: rooms.map((room) => ({
        ...room,
        hasBookingToday: bookedRoomIds.has(room.id),
      })),
    });
  });

  adminApp.post(`${apiPrefix}/rooms`, requireAdminApi, async (req, res) => {
    const name = String(req.body?.name || "").trim();
    const price = Number(req.body?.price);
    const area = Number(req.body?.area);
    const guests = Number(req.body?.guests);
    const image = String(req.body?.image || "").trim();
    const additionalPhotos = req.body?.photos || [];
    const summary = String(req.body?.summary || "").trim();
    const description = String(req.body?.description || "").trim();
    const amenitiesInput = String(req.body?.amenities || "").trim();
    const amenities = amenitiesInput
      .split(/[,;\n]/)
      .map((amenity) => amenity.trim())
      .filter(Boolean);
    if (!name || name.length > 60 || !Number.isFinite(price) || price <= 0 ||
        !Number.isFinite(area) || area <= 0 || !Number.isInteger(guests) || guests < 1 || guests > 20) {
      return res.status(400).json({ error: "Проверьте название, цену, площадь и вместимость номера." });
    }
    if (summary.length > 200 || description.length > 2000) {
      return res.status(400).json({ error: "Краткое описание должно быть до 200 символов, полное — до 2000." });
    }
    if (amenitiesInput.length > 1000 || amenities.length > 20 || amenities.some((amenity) => amenity.length > 60)) {
      return res.status(400).json({ error: "Добавьте не более 20 удобств, до 60 символов каждое." });
    }
    if (!Array.isArray(additionalPhotos) || additionalPhotos.length + Number(Boolean(image)) > 20 ||
        (image && !isImageLink(image)) ||
        additionalPhotos.some((photo) =>
          typeof photo !== "string" ||
          (!photo.startsWith("data:image/") && !isImageLink(photo))
        )) {
      return res.status(400).json({ error: "Проверьте фотографии номера: допустимы ссылки /..., http(s) и изображения JPG, PNG или WebP, максимум 20 фото." });
    }

    const { rooms } = await readAdminCollections(["rooms"]);
    const slug = getRoomSlug(name);
    let id = slug;
    let suffix = 2;
    while (rooms.some((room) => room.id === id)) id = `${slug}-${suffix++}`;

    const photoValues = [...new Set([image, ...additionalPhotos.map((photo) => photo.trim())].filter(Boolean))];
    const uploadedValues = photoValues.filter((photo) => photo.startsWith("data:image/"));
    let uploadedPhotos;
    try {
      uploadedPhotos = await persistRoomPhotoDataUrls(uploadedValues);
    } catch (error) {
      if (error instanceof RoomPhotoValidationError) {
        return res.status(400).json({ error: error.message });
      }
      throw error;
    }
    let uploadedIndex = 0;
    const photoLinks = photoValues.map((photo) =>
      photo.startsWith("data:image/") ? uploadedPhotos[uploadedIndex++] : photo
    );
    const fallbackImage = "/images/standatr/i%20(2).webp";
    const room = {
      id,
      name,
      image: photoLinks[0] || fallbackImage,
      photos: photoLinks.length ? photoLinks : [fallbackImage],
      price,
      area,
      guests,
      summary: summary || "Комфортабельный номер отеля.",
      description: description || summary || "Описание номера добавлено администратором.",
      amenities: amenities.length ? amenities : ["Wi-Fi", "Кондиционер", "Телевизор"],
    };
    await createAdminRecord("rooms", room);
    res.status(201).json({ room });
  });

  adminApp.delete(`${apiPrefix}/rooms/:roomId`, requireAdminApi, async (req, res) => {
    const result = await deleteAdminRecord("rooms", req.params.roomId);
    if (result.count === 0) return res.status(404).json({ error: "Номер не найден." });
    res.json({ success: true });
  });

  adminApp.get(`${apiPrefix}/guests`, requireAdminApi, async (req, res) => {
    const search = String(req.query.search || "").trim().toLocaleLowerCase("ru");
    if (search.length > 100) return res.status(400).json({ error: "Слишком длинный поисковый запрос." });

    const data = await readAdminCollections(["bookings", "users"]);
    const usersById = new Map(data.users.map((user) => [user.id, user]));
    const guestsByKey = new Map();
    for (const booking of data.bookings) {
      const user = usersById.get(booking.userId);
      const email = user?.email || booking.email || "";
      const key = booking.userId || email || booking.id;
      const guest = guestsByKey.get(key) || {
        name: user?.name || booking.name || "Пользователь",
        email,
        count: 0,
        lastVisit: "",
      };
      guest.count += 1;
      if (booking.checkIn > guest.lastVisit) guest.lastVisit = booking.checkIn;
      guestsByKey.set(key, guest);
    }

    const guests = [...guestsByKey.values()].filter((guest) =>
      `${guest.name} ${guest.email}`.toLocaleLowerCase("ru").includes(search)
    );
    res.json({ guests });
  });

  adminApp.use(apiPrefix, (error, _req, res, next) => {
    console.error("Admin API request failed:", error);
    if (res.headersSent) return next(error);
    res.status(500).json({ error: "Не удалось выполнить запрос к панели администратора." });
  });
}
