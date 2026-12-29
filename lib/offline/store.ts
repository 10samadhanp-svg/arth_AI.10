"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { BundleItemType } from "@/lib/bundles/snapshot";
import type { PublicQuizQuestion } from "@/lib/ai/quiz";

const DB_NAME = "arthai-offline";
const DB_VERSION = 1;
const STORE_NAME = "bundles";
const ACTIVE_USER_KEY = "arthai_offline_active_user";

export interface OfflineImageBlob {
  key: string;
  blob: Blob;
}

export interface OfflinePracticeQuiz {
  id: string;
  topic: string;
  language: string;
  questions: PublicQuizQuestion[];
}

export interface OfflineBundleRecord {
  storageKey: string; // `${userId}:${bundleId}`
  userId: string;
  bundleId: string;
  itemType: BundleItemType;
  title: string;
  subject: string;
  content: Record<string, unknown>;
  diagramAnalysis: unknown | null;
  practiceQuizzes: OfflinePracticeQuiz[];
  imageBlobs: OfflineImageBlob[];
  audioBlob: Blob | null;
  openHref: string;
  savedAt: string;
}

interface OfflineDbSchema extends DBSchema {
  bundles: {
    key: string;
    value: OfflineBundleRecord;
    indexes: {
      byUser: string;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<OfflineDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<OfflineDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<OfflineDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: "storageKey",
          });
          store.createIndex("byUser", "userId");
        }
      },
    });
  }
  return dbPromise;
}

function getStorageKey(userId: string, bundleId: string): string {
  return `${userId}:${bundleId}`;
}

export function setActiveOfflineUser(userId: string): void {
  try {
    localStorage.setItem(ACTIVE_USER_KEY, userId);
  } catch {
    // Ignore storage quota / private mode issues.
  }
}

export function getActiveOfflineUser(): string | null {
  try {
    return localStorage.getItem(ACTIVE_USER_KEY);
  } catch {
    return null;
  }
}

async function fetchAsBlob(url: string, label: string): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${label} (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  if (blob.size === 0) {
    throw new Error(`Downloaded ${label} was empty.`);
  }
  return blob;
}

interface DownloadApiPayload {
  userId: string;
  bundle: {
    id: string;
    documentId: string | null;
    itemType: BundleItemType;
    title: string;
    subject: string;
    content: Record<string, unknown>;
    openHref: string;
    createdAt: string;
  };
  diagramAnalysis: unknown | null;
  practiceQuizzes: OfflinePracticeQuiz[];
  files: {
    images: Array<{ key: string; url: string }>;
    audio: { url: string } | null;
  };
  error?: { message?: string };
}

/**
 * Downloads the bundle package + EVERY image and audio file as real Blobs,
 * and saves them to IndexedDB keyed by `userId` ONLY after all downloads succeed.
 * Throws if any single file fails — never stores a partial bundle.
 */
export async function downloadAndSaveBundle(
  bundleId: string
): Promise<OfflineBundleRecord> {
  const res = await fetch(`/api/bundles/${encodeURIComponent(bundleId)}/download`);
  const payload = (await res.json().catch(() => null)) as DownloadApiPayload | null;

  if (!res.ok || !payload || !payload.bundle || !payload.userId) {
    throw new Error(
      payload?.error?.message ?? "Could not prepare bundle for offline download."
    );
  }

  // Download all image Blobs strictly before writing anything to IndexedDB
  const imageBlobs: OfflineImageBlob[] = [];
  for (const img of payload.files.images) {
    const blob = await fetchAsBlob(img.url, `image (${img.key})`);
    imageBlobs.push({ key: img.key, blob });
  }

  // Download audio Blob if attached
  let audioBlob: Blob | null = null;
  if (payload.files.audio?.url) {
    audioBlob = await fetchAsBlob(payload.files.audio.url, "audio file");
  }

  // Store clean record with NO signed URLs
  const record: OfflineBundleRecord = {
    storageKey: getStorageKey(payload.userId, payload.bundle.id),
    userId: payload.userId,
    bundleId: payload.bundle.id,
    itemType: payload.bundle.itemType,
    title: payload.bundle.title,
    subject: payload.bundle.subject,
    content: payload.bundle.content,
    diagramAnalysis: payload.diagramAnalysis ?? null,
    practiceQuizzes: Array.isArray(payload.practiceQuizzes)
      ? payload.practiceQuizzes
      : [],
    imageBlobs,
    audioBlob,
    openHref: payload.bundle.openHref,
    savedAt: new Date().toISOString(),
  };

  const db = await getDb();
  await db.put(STORE_NAME, record);
  setActiveOfflineUser(payload.userId);
  return record;
}

export async function listOfflineBundles(
  userId?: string | null
): Promise<OfflineBundleRecord[]> {
  if (typeof window === "undefined") return [];
  const db = await getDb();
  const targetUser = userId ?? getActiveOfflineUser();
  if (!targetUser) return [];
  const rows = await db.getAllFromIndex(STORE_NAME, "byUser", targetUser);
  rows.sort((a, b) => (b.savedAt > a.savedAt ? 1 : -1));
  return rows;
}

export async function getDownloadedBundleIds(
  userId?: string | null
): Promise<Set<string>> {
  const rows = await listOfflineBundles(userId);
  return new Set(rows.map((r) => r.bundleId));
}

export async function deleteOfflineBundle(
  userId: string,
  bundleId: string
): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_NAME, getStorageKey(userId, bundleId));
}

/**
 * Clears all offline IndexedDB bundles and removes the active offline user key.
 * Called on logout so no user's downloaded data remains on a shared device.
 */
export async function clearAllOfflineData(): Promise<void> {
  try {
    localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // Ignore storage errors.
  }
  if (typeof window === "undefined") return;
  try {
    const db = await getDb();
    await db.clear(STORE_NAME);
  } catch {
    // Ignore if IndexedDB is unavailable.
  }
}
