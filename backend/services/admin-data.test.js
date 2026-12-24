import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAdminRoomRecord,
  filterAdminBookings,
  formatAdminBooking,
  getAdminAvailableRoomAmenityNames,
  getAdminRoomAmenityNames,
  getAdminBookingStatus,
  parseAdminRoomInput,
  removeAdminRoomAmenityFromRoom,
} from "./admin-data.js";

test("parses room edits and rebuilds the record without changing its id", () => {
  const parsed = parseAdminRoomInput({
    name: " Люкс ",
    price: "8200",
    area: "38",
    guests: "3",
    image: "/images/lux/main.webp",
    photos: ["/images/lux/second.webp"],
    summary: " Просторный номер ",
    description: "Полное описание",
    amenities: "Wi-Fi, Кондиционер",
  });

  assert.equal(parsed.error, undefined);
  const room = buildAdminRoomRecord("lux", parsed.input, [
    "/images/lux/main.webp",
    "/images/lux/second.webp",
  ]);
  assert.equal(room.id, "lux");
  assert.equal(room.name, "Люкс");
  assert.equal(room.price, 8200);
  assert.deepEqual(room.photos, ["/images/lux/main.webp", "/images/lux/second.webp"]);
  assert.deepEqual(room.amenities, ["Wi-Fi", "Кондиционер"]);
});

test("keeps an empty amenities selection empty", () => {
  const parsed = parseAdminRoomInput({
    name: "Стандарт",
    price: "4500",
    area: "24",
    guests: "2",
    amenities: [],
  });

  assert.deepEqual(buildAdminRoomRecord("standart", parsed.input, []).amenities, []);
});

test("rejects malformed room photos during an edit", () => {
  const parsed = parseAdminRoomInput({
    name: "Стандарт",
    price: "4500",
    area: "24",
    guests: "2",
    photos: "/images/one.webp",
  });

  assert.match(parsed.error, /фотографии номера/i);
});

test("keeps custom amenities with commas as a single option", () => {
  const parsed = parseAdminRoomInput({
    name: "Люкс",
    price: "8200",
    area: "38",
    guests: "3",
    amenities: ["Вид на реку, парк", "Wi-Fi"],
  });

  assert.deepEqual(parsed.input.amenities, ["Вид на реку, парк", "Wi-Fi"]);
});

test("collects unique room amenities for the shared picker", () => {
  const amenities = getAdminRoomAmenityNames(
    [{ amenities: ["Wi-Fi", "Личный бассейн"] }, { amenities: ["wi-fi"] }],
    [{ name: "Панорамный вид" }],
  );

  assert.deepEqual(amenities, ["Личный бассейн", "Панорамный вид", "Wi-Fi"]);
});

test("removes an amenity case-insensitively while preserving other room amenities", () => {
  const result = removeAdminRoomAmenityFromRoom({
    id: "lux",
    amenities: ["Зона отдыха", "WI-FI", "Зона отдыха"],
  }, "зона отдыха");

  assert.equal(result.removedCount, 2);
  assert.deepEqual(result.room.amenities, ["WI-FI"]);
});

test("hides excluded default amenities from the shared picker", () => {
  const amenities = getAdminAvailableRoomAmenityNames(
    [{ amenities: ["Личный бассейн"] }],
    [],
    [{ name: "Зона отдыха" }],
  );

  assert.ok(amenities.includes("Личный бассейн"));
  assert.ok(!amenities.includes("Зона отдыха"));
});

test("formats a stored booking with its guest, room, and legacy status", () => {
  const booking = formatAdminBooking(
    {
      id: "booking-1",
      userId: "user-1",
      roomId: "room-1",
      adults: 2,
      children: 1,
      totalPrice: 12000,
      status: "active",
    },
    new Map([["user-1", { name: "Анна", email: "anna@example.com" }]]),
    new Map([["room-1", { name: "Люкс" }]]),
  );

  assert.deepEqual(booking, {
    id: "booking-1",
    name: "Анна",
    email: "anna@example.com",
    roomId: "room-1",
    roomName: "Люкс",
    checkIn: "",
    checkOut: "",
    guests: 3,
    price: 12000,
    status: "Подтверждено",
    createdAt: "",
  });
});

test("filters bookings by status and Russian search text", () => {
  const bookings = [
    { name: "Анна Петрова", email: "anna@example.com", roomName: "Люкс", status: "Ожидает" },
    { name: "Иван Смирнов", email: "ivan@example.com", roomName: "Стандарт", status: "Подтверждено" },
  ];

  assert.deepEqual(
    filterAdminBookings(bookings, { status: "Ожидает", search: "АННА" }),
    [bookings[0]],
  );
  assert.deepEqual(filterAdminBookings(bookings, { search: "неизвестно" }), []);
});

test("filters bookings by check-in date for today, the current week, and month", () => {
  const bookings = [
    { checkIn: "2026-04-15", status: "Подтверждено", name: "Сегодня", email: "", roomName: "" },
    { checkIn: "2026-04-19", status: "Подтверждено", name: "Воскресенье", email: "", roomName: "" },
    { checkIn: "2026-04-20", status: "Подтверждено", name: "Следующая неделя", email: "", roomName: "" },
    { checkIn: "2026-04-30", status: "Подтверждено", name: "Конец месяца", email: "", roomName: "" },
    { checkIn: "2026-03-31", status: "Подтверждено", name: "Прошлый месяц", email: "", roomName: "" },
  ];
  const now = new Date(2026, 3, 15, 12);

  assert.deepEqual(filterAdminBookings(bookings, { period: "today", now }), [bookings[0]]);
  assert.deepEqual(filterAdminBookings(bookings, { period: "week", now }), [bookings[0], bookings[1]]);
  assert.deepEqual(filterAdminBookings(bookings, { period: "month", now }), bookings.slice(0, 4));
});

test("maps stored booking statuses for the admin panel", () => {
  assert.equal(getAdminBookingStatus("cancelled"), "Отменено");
  assert.equal(getAdminBookingStatus("confirmed"), "Подтверждено");
  assert.equal(getAdminBookingStatus("active"), "Подтверждено");
  assert.equal(getAdminBookingStatus("pending"), "Ожидает");
});
