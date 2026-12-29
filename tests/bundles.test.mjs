import assert from "node:assert/strict";
import {
  findExistingBundleId,
  getBundleAudioPath,
  getBundleOpenHref,
  getBundlePreviewImagePath,
  getBundleSummary,
  sanitizeStoragePath,
} from "../lib/bundles/snapshot.ts";

// 1. Storage path sanitization rejects signed URLs & absolute HTTP URLs
assert.equal(sanitizeStoragePath("user-1/doc-1/pages/1.png"), "user-1/doc-1/pages/1.png");
assert.equal(sanitizeStoragePath("user-1/audio/abc.wav"), "user-1/audio/abc.wav");
assert.equal(
  sanitizeStoragePath("https://example.supabase.co/storage/v1/object/sign/documents/a.png?token=xyz"),
  null
);
assert.equal(sanitizeStoragePath("documents/a.png?token=secret"), null);
assert.equal(sanitizeStoragePath("http://localhost:3000/a.png"), null);
assert.equal(sanitizeStoragePath(""), null);

// 2. Duplicate prevention finds existing bundle for (itemType, sourceId)
const rows = [
  { id: "b-1", item_type: "lesson", content: { sourceId: "doc-1" } },
  { id: "b-2", item_type: "concept", content: { sourceId: "exp-9" } },
];
assert.equal(findExistingBundleId(rows, "lesson", "doc-1"), "b-1");
assert.equal(findExistingBundleId(rows, "diagram", "doc-1"), null);
assert.equal(findExistingBundleId(rows, "concept", "exp-9"), "b-2");
assert.equal(findExistingBundleId(rows, "concept", "exp-10"), null);

// 3. Preview image & audio extraction ignore signed URLs
assert.equal(
  getBundlePreviewImagePath("diagram", {
    imagePath: "user-1/doc-1/pages/2.png",
  }),
  "user-1/doc-1/pages/2.png"
);
assert.equal(
  getBundlePreviewImagePath("diagram", {
    imagePath: "https://evil.test/storage/object/sign/doc.png?token=123",
  }),
  null
);
assert.equal(
  getBundlePreviewImagePath("lesson", {
    pageImagePaths: ["user-1/doc-1/pages/1.png"],
  }),
  "user-1/doc-1/pages/1.png"
);
assert.equal(
  getBundleAudioPath("concept", {
    audioPath: "user-1/doc-1/audio/hash.wav",
  }),
  "user-1/doc-1/audio/hash.wav"
);
assert.equal(
  getBundleAudioPath("concept", {
    audioPath: "https://example.com/signed.wav?token=abc",
  }),
  null
);

// 4. Open hrefs and summary helper
assert.equal(
  getBundleOpenHref("lesson", "doc-1", { sourceId: "doc-1" }),
  "/studio/doc-1"
);
assert.equal(
  getBundleOpenHref("diagram", "doc-1", { sourceId: "diag-5" }),
  "/explorer/diag-5"
);
assert.equal(
  getBundleOpenHref("concept", null, { sourceId: "exp-2" }),
  "/concept-bridge"
);
assert.equal(
  getBundleOpenHref("note", "doc-1", { sourceId: "msg-1", documentId: "doc-1" }),
  "/tutor?documentId=doc-1"
);
assert.equal(
  getBundleSummary("concept", { simpleEnglish: "ALU does math." }),
  "ALU does math."
);

console.log("BUNDLES_TESTS_PASSED");
