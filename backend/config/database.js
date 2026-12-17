import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultRooms } from "../data/rooms.js";

export const projectDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const dataDirectory = path.join(projectDirectory, "data");

fs.mkdirSync(dataDirectory, { recursive: true });

export const database = new Database(path.join(dataDirectory, "hotel.sqlite"));
database.pragma("journal_mode = WAL");
database.exec(`
  CREATE TABLE IF NOT EXISTS records (
    collection TEXT NOT NULL,
    id TEXT NOT NULL,
    payload TEXT NOT NULL,
    PRIMARY KEY (collection, id)
  );
  CREATE TABLE IF NOT EXISTS migrations (
    name TEXT PRIMARY KEY
  );
`);

const insertRecord = database.prepare(
  "INSERT INTO records (collection, id, payload) VALUES (?, ?, ?)",
);
const replaceCollection = database.transaction((collection, records) => {
  database.prepare("DELETE FROM records WHERE collection = ?").run(collection);
  for (const record of records) {
    if (!record || record.id === undefined || record.id === null) {
      throw new Error(`Запись в коллекции "${collection}" не содержит id.`);
    }
    insertRecord.run(collection, String(record.id), JSON.stringify(record));
  }
});

for (const collection of ["users", "bookings", "rooms", "reviews"]) {
  const alreadyMigrated = database
    .prepare("SELECT 1 FROM migrations WHERE name = ?")
    .get(collection);
  if (alreadyMigrated) continue;

  const legacyFile = path.join(dataDirectory, `${collection}.json`);
  let records = collection === "rooms" ? defaultRooms : [];
  if (fs.existsSync(legacyFile)) {
    records = JSON.parse(fs.readFileSync(legacyFile, "utf8"));
    if (!Array.isArray(records)) {
      throw new TypeError(`Файл ${legacyFile} должен содержать массив записей.`);
    }
  }

  database.transaction(() => {
    replaceCollection(collection, records);
    database.prepare("INSERT INTO migrations (name) VALUES (?)").run(collection);
  })();
}
