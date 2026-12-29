import assert from "node:assert/strict";
import { en } from "../lib/i18n/en.ts";
import { mr } from "../lib/i18n/mr.ts";
import { hi } from "../lib/i18n/hi.ts";

// Helper mirrors lib/i18n/index.ts without extensionless imports for Node strip-types.
const DICTS = { en, mr, hi };
function normalizeUiLanguage(value) {
  return value === "mr" || value === "hi" ? value : "en";
}
function translate(lang, key, dicts = DICTS) {
  return dicts[lang]?.[key] ?? dicts.en[key] ?? key;
}

const enKeys = Object.keys(en);
assert.ok(enKeys.length > 100, "Expected rich English dictionary");

// 1. Every key in en has a non-empty string value.
for (const key of enKeys) {
  assert.equal(typeof en[key], "string", `en.${key} must be a string`);
  assert.ok(en[key].trim().length > 0, `en.${key} must not be empty`);
}

// 2. Every key in mr and hi exists in en and is non-empty.
for (const [lang, dict] of [
  ["mr", mr],
  ["hi", hi],
]) {
  for (const [key, val] of Object.entries(dict)) {
    assert.ok(key in en, `${lang}.${key} is not a valid English source key`);
    assert.equal(typeof val, "string", `${lang}.${key} must be a string`);
    assert.ok(val.trim().length > 0, `${lang}.${key} must not be empty`);
  }
}

// 3. Normalization safely defaults invalid/unknown values to "en".
assert.equal(normalizeUiLanguage("mr"), "mr");
assert.equal(normalizeUiLanguage("hi"), "hi");
assert.equal(normalizeUiLanguage("en"), "en");
assert.equal(normalizeUiLanguage("fr"), "en");
assert.equal(normalizeUiLanguage(undefined), "en");
assert.equal(normalizeUiLanguage(null), "en");

// 4. Fallback to English works when a key is missing in a non-English dictionary.
const partialMr = { ...mr };
delete partialMr["settings.title"];
assert.equal(
  translate("mr", "settings.title", { en, mr: partialMr, hi }),
  en["settings.title"],
  "Missing Marathi key must fall back to English"
);

// 5. Present Marathi/Hindi keys return translated text (not English).
assert.notEqual(translate("mr", "nav.settings"), en["nav.settings"]);
assert.notEqual(translate("hi", "nav.settings"), en["nav.settings"]);

// 6. Unknown key returns the key itself rather than crashing.
assert.equal(translate("mr", "does.not.exist"), "does.not.exist");

const mrMissing = enKeys.filter((k) => !(k in mr));
const hiMissing = enKeys.filter((k) => !(k in hi));
console.log(
  `i18n tests passed! en=${enKeys.length} keys, mr=${Object.keys(mr).length} (missing ${mrMissing.length}), hi=${Object.keys(hi).length} (missing ${hiMissing.length}).`
);
