import { prisma } from "./prisma.js";

export async function readAdminCollections(collections) {
  const records = await prisma.record.findMany({
    where: { collection: { in: collections } },
    orderBy: { id: "asc" },
  });
  const data = Object.fromEntries(collections.map((collection) => [collection, []]));

  for (const record of records) {
    data[record.collection].push(JSON.parse(record.payload));
  }
  return data;
}

export function getAdminBookingStatus(status) {
  if (status === "cancelled" || status === "Отменено") return "Отменено";
  if (status === "confirmed" || status === "Подтверждено") return "Подтверждено";
  return "Ожидает";
}

export function formatAdminBooking(booking, usersById, roomsById) {
  const user = usersById.get(booking.userId);
  const room = roomsById.get(booking.roomId);
  return {
    id: booking.id,
    name: user?.name || booking.name || "Пользователь",
    email: user?.email || booking.email || "",
    roomId: booking.roomId,
    roomName: room?.name || booking.roomName || "Номер",
    checkIn: booking.checkIn || "",
    checkOut: booking.checkOut || "",
    guests: booking.guests ?? Number(booking.adults || 0) + Number(booking.children || 0),
    price: booking.totalPrice ?? booking.price ?? booking.pricePerNight ?? 0,
    status: getAdminBookingStatus(booking.status),
    createdAt: booking.createdAt || "",
  };
}

export function filterAdminBookings(bookings, { status = "all", search = "" } = {}) {
  const normalizedSearch = search.trim().toLocaleLowerCase("ru");
  return bookings.filter((booking) =>
    (status === "all" || booking.status === status) &&
    `${booking.name} ${booking.email} ${booking.roomName}`
      .toLocaleLowerCase("ru")
      .includes(normalizedSearch)
  );
}

export async function updateAdminRecord(collection, id, payload) {
  return prisma.record.update({
    where: { collection_id: { collection, id } },
    data: { payload: JSON.stringify(payload) },
  });
}

export async function createAdminRecord(collection, record) {
  return prisma.record.create({
    data: { collection, id: record.id, payload: JSON.stringify(record) },
  });
}

export async function deleteAdminRecord(collection, id) {
  return prisma.record.deleteMany({ where: { collection, id } });
}
