import test from "node:test";
import assert from "node:assert/strict";
import { decodeRoomPhotoDataUrl, RoomPhotoValidationError } from "./room-photos.js";

test("accepts a PNG data URL with a matching image signature", () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const photo = decodeRoomPhotoDataUrl(`data:image/png;base64,${pngHeader.toString("base64")}`);
  assert.equal(photo.extension, "png");
  assert.deepEqual(photo.bytes, pngHeader);
});

test("rejects image data URLs with a mismatched file signature", () => {
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff]);
  assert.throws(
    () => decodeRoomPhotoDataUrl(`data:image/png;base64,${jpegHeader.toString("base64")}`),
    RoomPhotoValidationError,
  );
});
