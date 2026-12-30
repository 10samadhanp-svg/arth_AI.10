import assert from "node:assert/strict";
import {
  isBlockedIp,
  isBlockedIpv4,
  isBlockedIpv6,
  validatePublicHttpUrl,
} from "../lib/net/safe-fetch.ts";
import { extractTextFromHtml } from "../lib/net/html-text.ts";

// Blocked IPv4 ranges
assert.equal(isBlockedIpv4("127.0.0.1"), true);
assert.equal(isBlockedIpv4("10.0.0.5"), true);
assert.equal(isBlockedIpv4("172.16.0.1"), true);
assert.equal(isBlockedIpv4("172.31.255.255"), true);
assert.equal(isBlockedIpv4("192.168.1.1"), true);
assert.equal(isBlockedIpv4("169.254.169.254"), true);
assert.equal(isBlockedIpv4("0.0.0.0"), true);
assert.equal(isBlockedIpv4("100.64.0.1"), true);

// Public IPv4 allowed
assert.equal(isBlockedIpv4("8.8.8.8"), false);
assert.equal(isBlockedIpv4("1.1.1.1"), false);
assert.equal(isBlockedIpv4("172.32.0.1"), false);

// Blocked IPv6 ranges
assert.equal(isBlockedIpv6("::1"), true);
assert.equal(isBlockedIpv6("fe80::1"), true);
assert.equal(isBlockedIpv6("fc00::1"), true);
assert.equal(isBlockedIpv6("fd12:3456::1"), true);
assert.equal(isBlockedIpv6("::ffff:127.0.0.1"), true);
assert.equal(isBlockedIpv6("::ffff:169.254.169.254"), true);
assert.equal(isBlockedIp("::1"), true);
assert.equal(isBlockedIp("2606:4700:4700::1111"), false);

// URL checks
assert.throws(() => validatePublicHttpUrl("file:///etc/passwd"));
assert.throws(() => validatePublicHttpUrl("javascript:alert(1)"));
assert.throws(() => validatePublicHttpUrl("http://localhost:3000/secret"));
assert.throws(() => validatePublicHttpUrl("http://127.0.0.1/admin"));
assert.throws(() => validatePublicHttpUrl("http://169.254.169.254/latest/meta-data"));
assert.throws(() => validatePublicHttpUrl("http://user:pass@example.com"));
assert.throws(() => validatePublicHttpUrl("http://192.168.0.10/notes"));
assert.equal(validatePublicHttpUrl("https://example.com/article").hostname, "example.com");

// HTML extraction strips scripts/styles/nav and keeps clean study text
const extracted = extractTextFromHtml(
  `<html><head><title>CPU &amp; ALU Guide</title><style>.x{color:red}</style></head>
   <body><nav>Home Login</nav><script>alert("ignore")</script>
   <h1>Arithmetic Logic Unit</h1><p>The ALU performs addition &amp; logic.</p>
   <footer>Copyright</footer></body></html>`,
  "Fallback"
);
assert.equal(extracted.title, "CPU & ALU Guide");
assert.ok(extracted.text.includes("Arithmetic Logic Unit"));
assert.ok(extracted.text.includes("addition & logic"));
assert.equal(extracted.text.includes("alert("), false);
assert.equal(extracted.text.includes("color:red"), false);
assert.equal(extracted.text.includes("Home Login"), false);
assert.ok(extracted.pages.length >= 1);

console.log("SAFE_FETCH_AND_HTML_TESTS_PASSED");
