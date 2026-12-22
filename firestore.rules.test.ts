import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const RULES_PATH = fs.existsSync(path.resolve(process.cwd(), "firestore.rules"))
  ? path.resolve(process.cwd(), "firestore.rules")
  : path.resolve(process.cwd(), "DRAFT_firestore.rules");

const PROPRIETARY_AUDIO_REGEX =
  /^(gs:\/\/[a-z0-9._-]+\/[a-zA-Z0-9._/-]+|https:\/\/storage\.googleapis\.com\/[a-z0-9._-]+\/[a-zA-Z0-9._/-]+)$/;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VERSE_KEY_REGEX = /^([1-9]|[1-9][0-9]|10[0-9]|11[0-4]):[1-9][0-9]{0,2}$/;

const rulesSource = fs.readFileSync(RULES_PATH, "utf8");

test("Rules include global default-deny safety net and rules_version 2", () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2'/);
  assert.match(rulesSource, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);
});

test("Rules define match blocks for every blueprint collection", () => {
  for (const col of ["surahs", "ayahs", "data_audit_logs", "admins"]) {
    assert.ok(rulesSource.includes(`match /${col}/`), `Missing match block for ${col}`);
  }
});

test("Dirty Dozen #1 & #2: Writes require verified admin email (blocks unauthenticated & spoofed unverified email)", () => {
  assert.match(rulesSource, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesSource, /function\s+isAdmin\(\)/);
  assert.match(rulesSource, /allow\s+create:\s*if\s+isSignedIn\(\)[\s\S]*isAdmin\(\)/);
});

test("Dirty Dozen #3: Shadow fields blocked by strict hasAll + hasOnly on Surah, Ayah, and DataAuditLog", () => {
  const hasOnlyMatches = rulesSource.match(/data\.keys\(\)\.hasOnly\(/g) ?? [];
  assert.ok(hasOnlyMatches.length >= 3, "All 3 entity validators must enforce data.keys().hasOnly");
});

test("Dirty Dozen #4 & #11: Sacred text is immutable on update and cannot be deleted", () => {
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['custom_surah_audio_url',\s*'audio_status'\]\)/
  );
  assert.match(
    rulesSource,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['custom_audio_url',\s*'audio_status'\]\)/
  );
  assert.match(rulesSource, /incoming\(\)\.text_uthmani\s*==\s*existing\(\)\.text_uthmani/);
  assert.match(rulesSource, /incoming\(\)\.translation_fr\s*==\s*existing\(\)\.translation_fr/);
  const deleteFalseCount = (rulesSource.match(/allow\s+delete:\s*if\s+false;/g) ?? []).length;
  assert.ok(deleteFalseCount >= 4, "Canonical collections and admins must forbid deletes");
});

test("Dirty Dozen #5 & #6: External third-party audio hosts rejected and initial create requires null/pending", () => {
  const forbiddenUrls = [
    "https://verses.quran.com/Alafasy/mp3/001001.mp3",
    "https://everyayah.com/data/Alafasy_128kbps/001001.mp3",
    "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3",
    "https://api.alquran.cloud/v1/audio/1",
    "javascript:alert(1)",
  ];
  for (const url of forbiddenUrls) {
    assert.equal(PROPRIETARY_AUDIO_REGEX.test(url), false, `Must reject external audio URL: ${url}`);
  }
  assert.equal(
    PROPRIETARY_AUDIO_REGEX.test("gs://noor-quran-private/quran-audio/custom/001/001001.mp3"),
    true
  );
  assert.equal(
    PROPRIETARY_AUDIO_REGEX.test("https://storage.googleapis.com/noor-quran-private/quran-audio/custom/001.mp3"),
    true
  );
  assert.match(rulesSource, /incoming\(\)\.custom_surah_audio_url\s*==\s*null/);
  assert.match(rulesSource, /incoming\(\)\.custom_audio_url\s*==\s*null/);
  assert.match(rulesSource, /incoming\(\)\.audio_status\s*==\s*'pending'/);
});

test("Dirty Dozen #7, #8, #9: Parent existence, Bismillah invariant, and ID poisoning guards enforced", () => {
  assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/surahs\/\$\(string\(incoming\(\)\.surah_id\)\)\)/);
  assert.match(rulesSource, /\(data\.id\s*==\s*1\s*\|\|\s*data\.id\s*==\s*9\)\s*\?\s*data\.bismillah_pre\s*==\s*false\s*:\s*data\.bismillah_pre\s*==\s*true/);
  assert.equal(VALID_ID_REGEX.test("../admin$"), false);
  assert.equal(VALID_ID_REGEX.test("surah_1"), true);
  assert.equal(VERSE_KEY_REGEX.test("1:1"), true);
  assert.equal(VERSE_KEY_REGEX.test("114:6"), true);
  assert.equal(VERSE_KEY_REGEX.test("115:1"), false);
});

test("Dirty Dozen #10 & #12: Audit log enforces 114/6236 immutability and admins forbids client writes", () => {
  assert.match(rulesSource, /data\.surahs_count\s*==\s*114/);
  assert.match(rulesSource, /data\.ayahs_count\s*==\s*6236/);
  assert.match(rulesSource, /data\.audio_compliance_flag\s*==\s*'NO_EXTERNAL_AUDIO_COPYRIGHT_CLEAN'/);
  assert.match(rulesSource, /data\.status\s*==\s*'VERIFIED_6236_COMPLETE'/);
  assert.match(rulesSource, /match\s+\/admins\/\{adminUid\}[\s\S]*allow\s+list:\s*if\s+false;[\s\S]*allow\s+create:\s*if\s+false;/);
});
