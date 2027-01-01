import type { AppData } from "../types";
function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("splitsmart", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("data");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database upgrade blocked"));
  });
}
export async function readData(): Promise<AppData | undefined> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db
        .transaction("data", "readonly")
        .objectStore("data")
        .get("workspace");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
export async function writeData(data: AppData): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("data", "readwrite");
      transaction.objectStore("data").put(data, "workspace");
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Read and update in one transaction so separate tabs cannot overwrite each other’s records. */
export async function updateData(
  update: (current: AppData) => AppData,
  fallback: AppData,
): Promise<AppData> {
  const db = await openDatabase();
  try {
    return await new Promise<AppData>((resolve, reject) => {
      const transaction = db.transaction("data", "readwrite");
      const objectStore = transaction.objectStore("data");
      const request = objectStore.get("workspace");
      let next: AppData;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          next = update(request.result ?? fallback);
          objectStore.put(next, "workspace");
        } catch (cause) {
          failure = cause;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(next);
      transaction.onerror = () => reject(failure || transaction.error);
      transaction.onabort = () =>
        reject(
          failure ||
            transaction.error ||
            new Error("Your changes were not saved. Please try again."),
        );
    });
  } finally {
    db.close();
  }
}
