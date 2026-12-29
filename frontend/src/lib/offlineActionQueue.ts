/**
 * offlineActionQueue.ts
 * IndexedDB queue for state transitions and drafts captured while offline.
 * Shares NexusFieldInspectorDB (v2) with offlinePhotoQueue.ts.
 */

import { OFFLINE_ACTIONS_STORE, openInspectorDB } from "./inspectorIndexedDb";

export type OfflineActionType = "accept" | "start_visit" | "save_draft" | "submit";
export type OfflineActionStatus = "pending" | "failed" | "conflict";

export interface OfflineActionRecord {
  id: string;
  inspectionId: string;
  type: OfflineActionType;
  payload?: any;
  baseUpdatedAt?: string | null;
  createdAt: string;
  status: OfflineActionStatus;
  lastError?: string | null;
}

export function isLikelyNetworkError(err: any): boolean {
  if (!err) return typeof navigator !== "undefined" && !navigator.onLine;
  // Never treat explicit HTTP 4xx/5xx API responses as offline network failures
  if (err.response?.status && err.response.status >= 400) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const msg = String(err.message || err).toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("timeout") ||
    msg.includes("offline")
  );
}

export async function enqueueOfflineAction(params: {
  inspectionId: string;
  type: OfflineActionType;
  payload?: any;
  baseUpdatedAt?: string | null;
}): Promise<OfflineActionRecord> {
  const db = await openInspectorDB();
  const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const record: OfflineActionRecord = {
    id,
    inspectionId: params.inspectionId,
    type: params.type,
    payload: params.payload,
    baseUpdatedAt: params.baseUpdatedAt ?? null,
    createdAt: new Date().toISOString(),
    status: "pending",
    lastError: null,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(OFFLINE_ACTIONS_STORE, "readwrite");
    const store = tx.objectStore(OFFLINE_ACTIONS_STORE);
    const req = store.add(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () => reject(req.error);
  });
}

export async function getOfflineActions(): Promise<OfflineActionRecord[]> {
  try {
    const db = await openInspectorDB();
    return new Promise((resolve) => {
      const tx = db.transaction(OFFLINE_ACTIONS_STORE, "readonly");
      const store = tx.objectStore(OFFLINE_ACTIONS_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const list: OfflineActionRecord[] = req.result || [];
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(list);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function countPendingOfflineActions(): Promise<number> {
  const list = await getOfflineActions();
  return list.filter((a) => a.status === "pending").length;
}

export async function deleteOfflineAction(id: string): Promise<void> {
  try {
    const db = await openInspectorDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OFFLINE_ACTIONS_STORE, "readwrite");
      const store = tx.objectStore(OFFLINE_ACTIONS_STORE);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {}
}

export async function updateOfflineAction(
  id: string,
  patch: Partial<OfflineActionRecord>
): Promise<void> {
  try {
    const db = await openInspectorDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(OFFLINE_ACTIONS_STORE, "readwrite");
      const store = tx.objectStore(OFFLINE_ACTIONS_STORE);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result;
        if (!existing) {
          resolve();
          return;
        }
        const putReq = store.put({ ...existing, ...patch });
        putReq.onsuccess = () => resolve();
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    });
  } catch {}
}

export async function clearFailedOrConflictActions(): Promise<void> {
  const all = await getOfflineActions();
  const stale = all.filter((a) => a.status === "failed" || a.status === "conflict");
  for (const item of stale) {
    await deleteOfflineAction(item.id);
  }
}

export interface OfflineActionSyncHandlers {
  getInspection: (id: string) => Promise<{ updatedAt?: string; status?: string } | null>;
  syncPhotosForInspection: (id: string) => Promise<{ syncedCount: number; errors: string[] }>;
  accept: (id: string) => Promise<any>;
  startVisit: (id: string) => Promise<any>;
  saveDraft: (id: string, payload: any) => Promise<any>;
  submit: (id: string, payload: any) => Promise<any>;
}

/**
 * Replays pending offline actions in FIFO order per inspection.
 * - Detects server-side conflicts before overwriting drafts or submitting.
 * - Tracks updatedAt returned by our own prior replay steps so save_draft -> submit
 *   in the same offline session never triggers a false self-conflict.
 * - Blocks submit if queued offline photos fail to upload so the photo gate is respected.
 */
export async function syncOfflineActions(
  handlers: OfflineActionSyncHandlers
): Promise<{ syncedCount: number; conflictCount: number; failedCount: number; errors: string[] }> {
  const all = await getOfflineActions();
  const pending = all.filter((a) => a.status === "pending");

  let syncedCount = 0;
  let conflictCount = 0;
  let failedCount = 0;
  const errors: string[] = [];
  const blockedInspections = new Set<string>();
  const lastSyncedUpdatedAt = new Map<string, string>();

  for (const action of pending) {
    if (blockedInspections.has(action.inspectionId)) {
      continue;
    }

    try {
      if (action.type === "save_draft" || action.type === "submit") {
        const server = await handlers.getInspection(action.inspectionId);
        if (server?.status && ["SUBMITTED", "APPROVED", "CANCELLED"].includes(server.status)) {
          await updateOfflineAction(action.id, {
            status: "conflict",
            lastError: `Server inspection is already ${server.status}.`,
          });
          blockedInspections.add(action.inspectionId);
          conflictCount++;
          errors.push(`Action ${action.type} skipped: inspection is already ${server.status}.`);
          continue;
        }
        const ownUpdatedAt = lastSyncedUpdatedAt.get(action.inspectionId);
        const matchesExpected =
          !action.baseUpdatedAt ||
          !server?.updatedAt ||
          server.updatedAt === action.baseUpdatedAt ||
          (ownUpdatedAt != null && server.updatedAt === ownUpdatedAt);
        if (!matchesExpected) {
          await updateOfflineAction(action.id, {
            status: "conflict",
            lastError: "Inspection was modified on the server while you were offline.",
          });
          blockedInspections.add(action.inspectionId);
          conflictCount++;
          errors.push(`Action ${action.type} has a conflict: modified on server while offline.`);
          continue;
        }
      }

      let result: any = null;
      if (action.type === "accept") {
        result = await handlers.accept(action.inspectionId);
      } else if (action.type === "start_visit") {
        result = await handlers.startVisit(action.inspectionId);
      } else if (action.type === "save_draft") {
        result = await handlers.saveDraft(action.inspectionId, action.payload);
      } else if (action.type === "submit") {
        // Upload any queued offline photos first; abort submit if any photo fails
        const photoRes = await handlers.syncPhotosForInspection(action.inspectionId);
        if (photoRes?.errors?.length > 0) {
          blockedInspections.add(action.inspectionId);
          errors.push(`Photo sync incomplete before submit: ${photoRes.errors[0]}`);
          continue;
        }
        result = await handlers.submit(action.inspectionId, action.payload);
      }

      if (result?.updatedAt && typeof result.updatedAt === "string") {
        lastSyncedUpdatedAt.set(action.inspectionId, result.updatedAt);
      }

      await deleteOfflineAction(action.id);
      syncedCount++;
    } catch (err: any) {
      if (isLikelyNetworkError(err)) {
        errors.push("Still offline; remaining queued actions will retry on reconnect.");
        break;
      }
      const msg = err?.response?.data?.error || err?.message || "Sync failed";
      await updateOfflineAction(action.id, { status: "failed", lastError: msg });
      blockedInspections.add(action.inspectionId);
      failedCount++;
      errors.push(`${action.type}: ${msg}`);
    }
  }

  return { syncedCount, conflictCount, failedCount, errors };
}
