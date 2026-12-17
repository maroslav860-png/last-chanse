import { database } from "../config/database.js";

const selectRecords = database.prepare(
  "SELECT payload FROM records WHERE collection = ? ORDER BY rowid",
);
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

export function readData(collection) {
  return selectRecords.all(collection).map(({ payload }) => JSON.parse(payload));
}

export function writeData(collection, records) {
  if (!Array.isArray(records)) {
    throw new TypeError(`Данные коллекции "${collection}" должны быть массивом.`);
  }
  replaceCollection(collection, records);
}
