import { readData } from "./storage.js";

export function getRooms() {
  return readData("rooms");
}
