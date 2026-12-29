/**
 * Unit tests for offlineActionQueue.ts
 * Uses an in-memory mock of NexusFieldInspectorDB to verify FIFO replay,
 * self-conflict prevention, real conflict detection, photo-first gating,
 * and clearing failed/conflict entries.
 */

const mockStore = new Map<string, any>();

jest.mock("../lib/inspectorIndexedDb", () => ({
  OFFLINE_ACTIONS_STORE: "offline_actions",
  openInspectorDB: async () => ({
    transaction: () => ({
      objectStore: () => ({
        add: (record: any) => {
          mockStore.set(record.id, { ...record });
          const req: any = {};
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
        getAll: () => {
          const req: any = { result: Array.from(mockStore.values()).map((r) => ({ ...r })) };
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
        get: (id: string) => {
          const req: any = { result: mockStore.has(id) ? { ...mockStore.get(id) } : undefined };
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
        put: (record: any) => {
          mockStore.set(record.id, { ...record });
          const req: any = {};
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
        delete: (id: string) => {
          mockStore.delete(id);
          const req: any = {};
          queueMicrotask(() => req.onsuccess?.());
          return req;
        },
      }),
    }),
  }),
}));

import {
  clearFailedOrConflictActions,
  enqueueOfflineAction,
  getOfflineActions,
  isLikelyNetworkError,
  syncOfflineActions,
} from "../lib/offlineActionQueue";

beforeEach(() => {
  mockStore.clear();
});

describe("offlineActionQueue", () => {
  test("isLikelyNetworkError excludes explicit HTTP 4xx/5xx API responses", () => {
    expect(isLikelyNetworkError(new Error("Failed to fetch"))).toBe(true);
    expect(isLikelyNetworkError(new Error("Network request failed"))).toBe(true);
    expect(isLikelyNetworkError({ response: { status: 400 }, message: "Bad request" })).toBe(false);
    expect(isLikelyNetworkError({ response: { status: 500 }, message: "Server error" })).toBe(false);
  });

  test("replays save_draft then submit in same session without false self-conflict", async () => {
    await enqueueOfflineAction({
      inspectionId: "ins-1",
      type: "save_draft",
      payload: { observations: "gate open" },
      baseUpdatedAt: "2026-12-29T10:00:00.000Z",
    });
    await enqueueOfflineAction({
      inspectionId: "ins-1",
      type: "submit",
      payload: { observations: "gate open", accepted: true },
      baseUpdatedAt: "2026-12-29T10:00:00.000Z",
    });

    let serverUpdatedAt = "2026-12-29T10:00:00.000Z";
    const order: string[] = [];

    const res = await syncOfflineActions({
      getInspection: async () => ({ updatedAt: serverUpdatedAt, status: "DRAFT" }),
      syncPhotosForInspection: async () => {
        order.push("sync_photos");
        return { syncedCount: 1, errors: [] };
      },
      accept: async () => ({}),
      startVisit: async () => ({}),
      saveDraft: async () => {
        order.push("save_draft");
        serverUpdatedAt = "2026-12-29T10:05:00.000Z";
        return { updatedAt: serverUpdatedAt };
      },
      submit: async () => {
        order.push("submit");
        serverUpdatedAt = "2026-12-29T10:06:00.000Z";
        return { updatedAt: serverUpdatedAt };
      },
    });

    expect(res.syncedCount).toBe(2);
    expect(res.conflictCount).toBe(0);
    expect(res.failedCount).toBe(0);
    expect(order).toEqual(["save_draft", "sync_photos", "submit"]);
    expect(await getOfflineActions()).toHaveLength(0);
  });

  test("detects real server-side conflict and stops further actions for that inspection", async () => {
    await enqueueOfflineAction({
      inspectionId: "ins-2",
      type: "save_draft",
      payload: { observations: "local edit" },
      baseUpdatedAt: "2026-12-29T10:00:00.000Z",
    });
    await enqueueOfflineAction({
      inspectionId: "ins-2",
      type: "submit",
      payload: { accepted: true },
      baseUpdatedAt: "2026-12-29T10:00:00.000Z",
    });

    const res = await syncOfflineActions({
      getInspection: async () => ({ updatedAt: "2026-12-29T11:00:00.000Z", status: "DRAFT" }),
      syncPhotosForInspection: async () => ({ syncedCount: 0, errors: [] }),
      accept: async () => ({}),
      startVisit: async () => ({}),
      saveDraft: async () => ({}),
      submit: async () => ({}),
    });

    expect(res.syncedCount).toBe(0);
    expect(res.conflictCount).toBe(1);
    const remaining = await getOfflineActions();
    expect(remaining[0].status).toBe("conflict");
    expect(remaining[1].status).toBe("pending");
  });

  test("aborts queued submit when offline photo upload fails", async () => {
    await enqueueOfflineAction({
      inspectionId: "ins-3",
      type: "submit",
      payload: { accepted: true },
      baseUpdatedAt: "2026-12-29T10:00:00.000Z",
    });

    const submitSpy = jest.fn();
    const res = await syncOfflineActions({
      getInspection: async () => ({ updatedAt: "2026-12-29T10:00:00.000Z", status: "DRAFT" }),
      syncPhotosForInspection: async () => ({ syncedCount: 0, errors: ["Upload timed out"] }),
      accept: async () => ({}),
      startVisit: async () => ({}),
      saveDraft: async () => ({}),
      submit: submitSpy,
    });

    expect(submitSpy).not.toHaveBeenCalled();
    expect(res.syncedCount).toBe(0);
    expect(res.errors[0]).toContain("Photo sync incomplete");
    const remaining = await getOfflineActions();
    expect(remaining[0].status).toBe("pending");
  });

  test("clearFailedOrConflictActions removes only conflict/failed entries", async () => {
    const a1 = await enqueueOfflineAction({ inspectionId: "ins-4", type: "save_draft", payload: {} });
    await enqueueOfflineAction({ inspectionId: "ins-5", type: "accept" });
    mockStore.set(a1.id, { ...a1, status: "conflict", lastError: "stale" });

    await clearFailedOrConflictActions();
    const remaining = await getOfflineActions();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].inspectionId).toBe("ins-5");
    expect(remaining[0].status).toBe("pending");
  });
});
