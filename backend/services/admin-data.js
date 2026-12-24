import { prisma } from "./prisma.js";

export const defaultRoomAmenityNames = [
  "Двуспальная кровать",
  "Большая двуспальная кровать",
  "Дополнительное спальное место",
  "Спальня и гостиная",
  "Зона отдыха",
  "Рабочая зона",
  "Кондиционер",
  "Телевизор",
  "Wi-Fi",
  "Ванная комната",
  "Джакузи",
  "Холодильник",
  "Мини-бар",
  "Кухня",
  "Балкон",
  "Сейф",
  "Фен",
  "Халаты и тапочки",
  "Кофемашина",
  "Вид на город",
  "Вид на море",
];

const normalizeAmenityName = (name) => String(name || "").trim().toLocaleLowerCase("ru");

function getAmenitySlug(name) {
  return name.toLocaleLowerCase("ru")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "") || "amenity";
}

export function parseAdminRoomInput(body = {}) {
  body = body && typeof body === "object" ? body : {};
  const name = String(body.name || "").trim();
  const price = Number(body.price);
  const area = Number(body.area);
  const guests = Number(body.guests);
  const image = String(body.image || "").trim();
  const additionalPhotos = body.photos ?? [];
  const summary = String(body.summary || "").trim();
  const description = String(body.description || "").trim();
  const amenities = (Array.isArray(body.amenities)
    ? body.amenities.map((amenity) => String(amenity))
    : String(body.amenities || "").split(/[,;\n]/))
    .map((amenity) => amenity.trim())
    .filter(Boolean);
  const amenitiesInput = amenities.join(", ");

  if (!name || name.length > 60 || !Number.isFinite(price) || price <= 0 ||
      !Number.isFinite(area) || area <= 0 || !Number.isInteger(guests) || guests < 1 || guests > 20) {
    return { error: "Проверьте название, цену, площадь и вместимость номера." };
  }
  if (summary.length > 200 || description.length > 2000) {
    return { error: "Краткое описание должно быть до 200 символов, полное — до 2000." };
  }
  if (amenitiesInput.length > 1000 || amenities.length > 20 || amenities.some((amenity) => amenity.length > 60)) {
    return { error: "Добавьте не более 20 удобств, до 60 символов каждое." };
  }
  if (!Array.isArray(additionalPhotos) || additionalPhotos.length + Number(Boolean(image)) > 20 ||
      (image && !isImageLink(image)) ||
      additionalPhotos.some((photo) =>
        typeof photo !== "string" ||
        (!photo.startsWith("data:image/") && !isImageLink(photo))
      )) {
    return { error: "Проверьте фотографии номера: допустимы ссылки /..., http(s) и изображения JPG, PNG или WebP, максимум 20 фото." };
  }

  return {
    input: { name, price, area, guests, image, additionalPhotos, summary, description, amenities },
  };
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

export function buildAdminRoomRecord(id, input, photoLinks) {
  const fallbackImage = "/images/standatr/i%20(2).webp";
  return {
    id,
    name: input.name,
    image: photoLinks[0] || fallbackImage,
    photos: photoLinks.length ? photoLinks : [fallbackImage],
    price: input.price,
    area: input.area,
    guests: input.guests,
    summary: input.summary || "Комфортабельный номер отеля.",
    description: input.description || input.summary || "Описание номера добавлено администратором.",
    amenities: input.amenities,
  };
}

export function getAdminRoomAmenityNames(rooms, savedAmenities) {
  const namesByKey = new Map();
  for (const amenity of [
    ...rooms.flatMap((room) => Array.isArray(room.amenities) ? room.amenities : []),
    ...savedAmenities.map((amenity) => amenity.name),
  ]) {
    if (typeof amenity !== "string" || !amenity.trim()) continue;
    const name = amenity.trim();
    const key = name.toLocaleLowerCase("ru");
    if (!namesByKey.has(key)) namesByKey.set(key, name);
  }
  return [...namesByKey.values()].sort((left, right) => left.localeCompare(right, "ru"));
}

export function getAdminAvailableRoomAmenityNames(rooms, savedAmenities, excludedAmenities = []) {
  const excludedNames = new Set(excludedAmenities.map((amenity) => normalizeAmenityName(amenity.name)));
  return [...new Set([...defaultRoomAmenityNames, ...getAdminRoomAmenityNames(rooms, savedAmenities)])]
    .filter((name) => !excludedNames.has(normalizeAmenityName(name)))
    .sort((left, right) => left.localeCompare(right, "ru"));
}

export function removeAdminRoomAmenityFromRoom(room, name) {
  if (!Array.isArray(room.amenities)) return { room, removedCount: 0 };
  const amenityKey = normalizeAmenityName(name);
  const amenities = room.amenities.filter((amenity) => normalizeAmenityName(amenity) !== amenityKey);
  const removedCount = room.amenities.length - amenities.length;
  return removedCount ? { room: { ...room, amenities }, removedCount } : { room, removedCount };
}

export async function deleteAdminRoomAmenity(name) {
  const { rooms, roomAmenities, roomAmenityExclusions } = await readAdminCollections([
    "rooms",
    "roomAmenities",
    "roomAmenityExclusions",
  ]);
  const amenityKey = normalizeAmenityName(name);
  const roomResults = rooms.map((room) => removeAdminRoomAmenityFromRoom(room, amenityKey));
  const updatedRooms = roomResults.map((result) => result.room);
  const changedRooms = roomResults.filter((result) => result.removedCount > 0);
  const remainingAmenities = roomAmenities.filter((amenity) => normalizeAmenityName(amenity.name) !== amenityKey);
  const matchingExclusions = roomAmenityExclusions.filter((amenity) => normalizeAmenityName(amenity.name) === amenityKey);
  const exclusions = matchingExclusions.length
    ? matchingExclusions
    : [{ id: getAmenitySlug(name), name }];

  const operations = changedRooms.map(({ room }) => prisma.record.update({
    where: { collection_id: { collection: "rooms", id: room.id } },
    data: { payload: JSON.stringify(room) },
  }));
  if (roomAmenities.length !== remainingAmenities.length) {
    const removedIds = roomAmenities
      .filter((amenity) => normalizeAmenityName(amenity.name) === amenityKey)
      .map((amenity) => amenity.id);
    operations.push(prisma.record.deleteMany({
      where: { collection: "roomAmenities", id: { in: removedIds } },
    }));
  }
  if (!matchingExclusions.length) {
    let id = getAmenitySlug(name);
    let suffix = 2;
    while (roomAmenityExclusions.some((amenity) => amenity.id === id)) id = `${getAmenitySlug(name)}-${suffix++}`;
    exclusions[0].id = id;
    operations.push(prisma.record.create({
      data: { collection: "roomAmenityExclusions", id, payload: JSON.stringify(exclusions[0]) },
    }));
  }

  if (operations.length) await prisma.$transaction(operations);
  const excludedAmenities = [...roomAmenityExclusions.filter((amenity) => normalizeAmenityName(amenity.name) !== amenityKey), exclusions[0]];
  return {
    removedFromRooms: changedRooms.reduce((total, result) => total + result.removedCount, 0),
    amenities: getAdminAvailableRoomAmenityNames(updatedRooms, remainingAmenities, excludedAmenities),
    excludedAmenities: excludedAmenities.map((amenity) => amenity.name),
  };
}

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
  if (status === "active" || status === "confirmed" || status === "Подтверждено") return "Подтверждено";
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

function formatLocalDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getBookingPeriodRange(period, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "today") {
    const date = formatLocalDate(today);
    return { startDate: date, endDate: date };
  }
  if (period === "week") {
    const daysSinceMonday = (today.getDay() + 6) % 7;
    const monday = new Date(today);
    monday.setDate(today.getDate() - daysSinceMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { startDate: formatLocalDate(monday), endDate: formatLocalDate(sunday) };
  }
  if (period === "month") {
    return {
      startDate: formatLocalDate(new Date(today.getFullYear(), today.getMonth(), 1)),
      endDate: formatLocalDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
    };
  }
  return null;
}

export function filterAdminBookings(bookings, {
  status = "all",
  search = "",
  period = "all",
  now = new Date(),
} = {}) {
  const normalizedSearch = search.trim().toLocaleLowerCase("ru");
  const dateRange = getBookingPeriodRange(period, now);
  return bookings.filter((booking) =>
    (status === "all" || booking.status === status) &&
    (!dateRange || (booking.checkIn >= dateRange.startDate && booking.checkIn <= dateRange.endDate)) &&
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
