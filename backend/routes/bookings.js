import { requireCustomer } from "../middleware/auth.js";
import { readData, writeData } from "../services/storage.js";
import { getRooms } from "../services/rooms.js";

export function registerBookingRoutes(app) {
  app.get("/booking", requireCustomer, (_req, res) => {
    res.render("booking", { rooms: getRooms(), error: null, success: null });
  });

  app.get("/my-bookings", requireCustomer, (req, res) => {
    const userBookings = readData("bookings")
      .filter((booking) => booking.userId === req.user.id)
      .map((booking) => {
        const room = getRooms().find((item) => item.id === booking.roomId);
        const nights = Math.max(
          0,
          Math.round(
            (Date.parse(`${booking.checkOut}T00:00:00Z`) -
              Date.parse(`${booking.checkIn}T00:00:00Z`)) /
              86400000,
          ),
        );
        const pricePerNight = booking.pricePerNight ?? room?.price ?? 0;
        return {
          ...booking,
          room,
          nights,
          pricePerNight,
          totalPrice: booking.totalPrice ?? pricePerNight * nights,
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.render("my-bookings", {
      bookings: userBookings,
      cancelled: req.query.cancelled === "1",
      created: req.query.created === "1",
    });
  });

  app.get("/booking/availability", requireCustomer, (req, res) => {
    const roomId = String(req.query.roomId || "");
    if (!getRooms().some((room) => room.id === roomId)) {
      return res.status(400).json({ error: "Номер не найден." });
    }

    const occupiedDates = new Set();
    readData("bookings").forEach((booking) => {
      if (booking.roomId !== roomId || booking.status === "cancelled") return;
      const start = Date.parse(`${booking.checkIn}T00:00:00Z`);
      const end = Date.parse(`${booking.checkOut}T00:00:00Z`);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;

      for (let timestamp = start; timestamp < end; timestamp += 86400000) {
        occupiedDates.add(new Date(timestamp).toISOString().slice(0, 10));
      }
    });

    res.json({ roomId, occupiedDates: [...occupiedDates].sort() });
  });

  app.post("/my-bookings/:bookingId/cancel", requireCustomer, (req, res) => {
    const bookings = readData("bookings");
    const booking = bookings.find(
      (item) => item.id === req.params.bookingId && item.userId === req.user.id,
    );
    if (!booking) return res.status(404).send("Бронирование не найдено");

    if (booking.status !== "cancelled") {
      booking.status = "cancelled";
      booking.cancelledAt = new Date().toISOString();
      writeData("bookings", bookings);
    }
    if (req.body.returnTo === "/profile") return res.redirect("/profile?cancelled=1");
    res.redirect("/my-bookings?cancelled=1");
  });

  app.post("/booking", requireCustomer, (req, res) => {
    const roomId = String(req.body.roomId || "");
    const checkIn = String(req.body.checkIn || "");
    const checkOut = String(req.body.checkOut || "");
    const adults = Number(req.body.adults || req.body.guests || 1);
    const children = Number(req.body.children || 0);
    const guests = adults + children;
    const room = getRooms().find((item) => item.id === roomId);

    if (!room || !checkIn || !checkOut || !Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0) {
      if (req.headers["x-requested-with"] === "XMLHttpRequest") {
        return res.status(400).json({ error: "Заполните все поля корректно." });
      }
      return res.status(400).render("booking", {
        rooms: getRooms(),
        error: "Заполните все поля корректно.",
        success: null,
      });
    }

    if (new Date(checkOut) <= new Date(checkIn)) {
      if (req.headers["x-requested-with"] === "XMLHttpRequest") {
        return res.status(400).json({ error: "Дата выезда должна быть позже даты заезда." });
      }
      return res.status(400).render("booking", {
        rooms: getRooms(),
        error: "Дата выезда должна быть позже даты заезда.",
        success: null,
      });
    }

    const nights =
      (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) /
      86400000;
    const bookings = readData("bookings");
    const requestedStart = Date.parse(`${checkIn}T00:00:00Z`);
    const requestedEnd = Date.parse(`${checkOut}T00:00:00Z`);
    const overlaps = bookings.some((booking) =>
      booking.roomId === roomId &&
      booking.status !== "cancelled" &&
      requestedStart < Date.parse(`${booking.checkOut}T00:00:00Z`) &&
      requestedEnd > Date.parse(`${booking.checkIn}T00:00:00Z`)
    );

    if (overlaps) {
      if (req.headers["x-requested-with"] === "XMLHttpRequest") {
        return res.status(409).json({ error: "Этот номер занят на выбранные даты." });
      }
      return res.status(409).render("booking", {
        rooms: getRooms(),
        error: "Этот номер занят на выбранные даты.",
        success: null,
      });
    }

    bookings.push({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      userId: req.user.id,
      roomId,
      checkIn,
      checkOut,
      adults,
      children,
      guests,
      pricePerNight: room.price,
      totalPrice: room.price * nights,
      status: "active",
      createdAt: new Date().toISOString(),
    });
    writeData("bookings", bookings);
    if (req.headers["x-requested-with"] === "XMLHttpRequest") {
      return res.json({
        success: "Бронь успешно оформлена.",
        redirectUrl: "/my-bookings?created=1",
      });
    }
    res.redirect("/my-bookings?created=1");
  });
}
