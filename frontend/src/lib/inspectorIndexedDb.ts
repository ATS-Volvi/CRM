/**
 * Shared IndexedDB opener for NexusFieldInspectorDB (v2).
 * Ensures offline_photos and offline_actions stay on the same schema version
 * without ever wiping existing offline_photos records during upgrade.
 */

export const INSPECTOR_DB_NAME = "NexusFieldInspectorDB";
export const INSPECTOR_DB_VERSION = 2;
export const OFFLINE_PHOTOS_STORE = "offline_photos";
export const OFFLINE_ACTIONS_STORE = "offline_actions";

export function openInspectorDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not supported on this device."));
      return;
    }

    const request = indexedDB.open(INSPECTOR_DB_NAME, INSPECTOR_DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains(OFFLINE_PHOTOS_STORE)) {
        const photoStore = db.createObjectStore(OFFLINE_PHOTOS_STORE, { keyPath: "id" });
        photoStore.createIndex("inspectionId", "inspectionId", { unique: false });
        photoStore.createIndex("synced", "synced", { unique: false });
      }

      if (!db.objectStoreNames.contains(OFFLINE_ACTIONS_STORE)) {
        const actionStore = db.createObjectStore(OFFLINE_ACTIONS_STORE, { keyPath: "id" });
        actionStore.createIndex("inspectionId", "inspectionId", { unique: false });
        actionStore.createIndex("status", "status", { unique: false });
      }
    };

    request.onsuccess = (event: Event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onerror = (event: Event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
}
