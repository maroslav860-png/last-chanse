import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { projectDirectory } from "../config/database.js";

export const MAX_ROOM_PHOTO_BYTES = 4 * 1024 * 1024;
const photoDirectory = path.join(projectDirectory, "images", "rooms");
const imageFormats = {
  jpeg: {
    extension: "jpg",
    matches: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  png: {
    extension: "png",
    matches: (bytes) => bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  webp: {
    extension: "webp",
    matches: (bytes) => bytes.length >= 12 &&
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP",
  },
};

export class RoomPhotoValidationError extends Error {}

export function decodeRoomPhotoDataUrl(value) {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4 !== 0 || value.length > Math.ceil(MAX_ROOM_PHOTO_BYTES * 4 / 3) + 64) {
    throw new RoomPhotoValidationError("Фото должно быть в формате JPG, PNG или WebP и не превышать 4 МБ.");
  }

  const format = imageFormats[match[1]];
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > MAX_ROOM_PHOTO_BYTES || !format.matches(bytes)) {
    throw new RoomPhotoValidationError("Не удалось проверить файл фото. Загрузите корректное изображение JPG, PNG или WebP до 4 МБ.");
  }
  return { bytes, extension: format.extension };
}

export async function persistRoomPhotoDataUrls(dataUrls) {
  const decodedPhotos = dataUrls.map(decodeRoomPhotoDataUrl);
  await mkdir(photoDirectory, { recursive: true });
  const savedPhotos = [];
  for (const { bytes, extension } of decodedPhotos) {
    const filename = `${randomUUID()}.${extension}`;
    await writeFile(path.join(photoDirectory, filename), bytes, { flag: "wx" });
    savedPhotos.push(`/images/rooms/${filename}`);
  }
  return savedPhotos;
}
