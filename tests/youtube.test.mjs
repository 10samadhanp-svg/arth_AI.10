import assert from "node:assert/strict";
import { parseYouTubeUrl, timestampToSeconds } from "../lib/video/youtube.ts";

// Valid URLs
assert.deepEqual(parseYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), {
  videoId: "dQw4w9WgXcQ",
  canonicalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
});
assert.deepEqual(parseYouTubeUrl("https://youtu.be/dQw4w9WgXcQ?t=42"), {
  videoId: "dQw4w9WgXcQ",
  canonicalUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
});
assert.deepEqual(parseYouTubeUrl("https://m.youtube.com/shorts/abcDEF12345"), {
  videoId: "abcDEF12345",
  canonicalUrl: "https://www.youtube.com/watch?v=abcDEF12345",
});

// Rejected URLs
assert.equal(parseYouTubeUrl("https://vimeo.com/123456789"), null);
assert.equal(parseYouTubeUrl("https://www.youtube.com/playlist?list=PL12345"), null);
assert.equal(parseYouTubeUrl("https://www.youtube.com/watch?v=short"), null);
assert.equal(parseYouTubeUrl("javascript:alert(1)"), null);
assert.equal(parseYouTubeUrl("not a url"), null);

// Timestamps
assert.equal(timestampToSeconds("02:15"), 135);
assert.equal(timestampToSeconds("1:05:10"), 3910);
assert.equal(timestampToSeconds("bad"), 0);

console.log("YOUTUBE_TESTS_PASSED");
