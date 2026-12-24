import { persistRoomPhotoDataUrls, RoomPhotoValidationError } from "../services/room-photos.js";
import { requireAdminApi } from "../middleware/auth.js";
import {
  createAdminRecord,
  deleteAdminRoomAmenity,
  deleteAdminRecord,
  buildAdminRoomRecord,
  filterAdminBookings,
  formatAdminBooking,
  getAdminAvailableRoomAmenityNames,
  defaultRoomAmenityNames,
  getAdminBookingStatus,
  parseAdminRoomInput,
  readAdminCollections,
  updateAdminRecord,
} from "../services/admin-data.js";

const apiPrefix = "/api/admin";
const allowedBookingStatuses = new Set(["all", "Ожидает", "Подтверждено", "Отменено"]);
const allowedBookingPeriods = new Set(["today", "week", "month"]);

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

async function persistRoomPhotos({ image, additionalPhotos }) {
  const photoValues = [...new Set([image, ...additionalPhotos.map((photo) => photo.trim())].filter(Boolean))];
  const uploadedValues = photoValues.filter((photo) => photo.startsWith("data:image/"));
  let uploadedPhotos;
  try {
    uploadedPhotos = await persistRoomPhotoDataUrls(uploadedValues);
  } catch (error) {
    if (error instanceof RoomPhotoValidationError) return { error: error.message };
    throw error;
  }

  let uploadedIndex = 0;
  return {
    photoLinks: photoValues.map((photo) =>
      photo.startsWith("data:image/") ? uploadedPhotos[uploadedIndex++] : photo
    ),
  };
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
    const period = String(req.query.period || "today");
    const search = String(req.query.search || "");
    if (!allowedBookingStatuses.has(status) || !allowedBookingPeriods.has(period) || search.length > 100) {
      return res.status(400).json({ error: "Некорректный фильтр бронирований." });
    }

    const data = await readAdminCollections(["bookings", "rooms", "users"]);
    const bookings = filterAdminBookings(getBookings(data), { status, search, period });
    res.json({ bookings });
  });

  adminApp.patch(`${apiPrefix}/bookings/:bookingId`, requireAdminApi, async (req, res) => {
    const status = req.body?.status;
    if (status !== "cancelled") {
      return res.status(400).json({ error: "Администратор может только отменить бронирование." });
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

  adminApp.get(`${apiPrefix}/room-amenities`, requireAdminApi, async (_req, res) => {
    const { rooms, roomAmenities, roomAmenityExclusions } = await readAdminCollections([
      "rooms",
      "roomAmenities",
      "roomAmenityExclusions",
    ]);
    res.json({
      amenities: getAdminAvailableRoomAmenityNames(rooms, roomAmenities, roomAmenityExclusions),
      excludedAmenities: roomAmenityExclusions.map((amenity) => amenity.name),
    });
  });

  adminApp.post(`${apiPrefix}/room-amenities`, requireAdminApi, async (req, res) => {
    const name = String(req.body?.name || "").trim();
    if (!name || name.length > 60) {
      return res.status(400).json({ error: "Название удобства должно содержать от 1 до 60 символов." });
    }

    const { rooms, roomAmenities, roomAmenityExclusions } = await readAdminCollections([
      "rooms",
      "roomAmenities",
      "roomAmenityExclusions",
    ]);
    const amenities = getAdminAvailableRoomAmenityNames(rooms, roomAmenities, roomAmenityExclusions);
    const existing = amenities.find((amenity) => amenity.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru"));
    if (existing) return res.json({ amenity: { name: existing }, amenities });

    const matchingExclusions = roomAmenityExclusions.filter((amenity) =>
      amenity.name.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru")
    );
    if (matchingExclusions.length) {
      await Promise.all(matchingExclusions.map((amenity) => deleteAdminRecord("roomAmenityExclusions", amenity.id)));
      const restoredDefault = defaultRoomAmenityNames.find((amenity) =>
        amenity.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru")
      );
      if (restoredDefault) {
        return res.json({
          amenity: { name: restoredDefault },
          amenities: getAdminAvailableRoomAmenityNames(rooms, roomAmenities, roomAmenityExclusions
            .filter((amenity) => !matchingExclusions.includes(amenity))),
        });
      }
    }

    const slug = getRoomSlug(name);
    let id = slug;
    let suffix = 2;
    while (roomAmenities.some((amenity) => amenity.id === id)) id = `${slug}-${suffix++}`;
    const amenity = { id, name };
    await createAdminRecord("roomAmenities", amenity);
    res.status(201).json({
      amenity,
      amenities: getAdminAvailableRoomAmenityNames(
        rooms,
        [...roomAmenities, amenity],
        roomAmenityExclusions.filter((item) => !matchingExclusions.includes(item)),
      ),
    });
  });

  adminApp.delete(`${apiPrefix}/room-amenities/:amenityName`, requireAdminApi, async (req, res) => {
    const name = String(req.params.amenityName || "").trim();
    if (!name || name.length > 60) {
      return res.status(400).json({ error: "Название удобства должно содержать от 1 до 60 символов." });
    }
    const result = await deleteAdminRoomAmenity(name);
    res.json({ success: true, ...result });
  });

  adminApp.post(`${apiPrefix}/rooms`, requireAdminApi, async (req, res) => {
    const parsed = parseAdminRoomInput(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const { rooms } = await readAdminCollections(["rooms"]);
    const slug = getRoomSlug(parsed.input.name);
    let id = slug;
    let suffix = 2;
    while (rooms.some((room) => room.id === id)) id = `${slug}-${suffix++}`;

    const photos = await persistRoomPhotos(parsed.input);
    if (photos.error) return res.status(400).json({ error: photos.error });
    const room = buildAdminRoomRecord(id, parsed.input, photos.photoLinks);
    await createAdminRecord("rooms", room);
    res.status(201).json({ room });
  });

  adminApp.patch(`${apiPrefix}/rooms/:roomId`, requireAdminApi, async (req, res) => {
    const parsed = parseAdminRoomInput(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });

    const { rooms } = await readAdminCollections(["rooms"]);
    const existingRoom = rooms.find((room) => room.id === req.params.roomId);
    if (!existingRoom) return res.status(404).json({ error: "Номер не найден." });

    const photos = await persistRoomPhotos(parsed.input);
    if (photos.error) return res.status(400).json({ error: photos.error });
    const room = {
      ...existingRoom,
      ...buildAdminRoomRecord(existingRoom.id, parsed.input, photos.photoLinks),
    };
    await updateAdminRecord("rooms", room.id, room);
    res.json({ room });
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
