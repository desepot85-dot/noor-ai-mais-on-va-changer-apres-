# Security Specification — Official Quran Firestore Database (`surahs`, `ayahs`, `data_audit_logs`, `admins`)

## 1. Data Invariants
1. **Immutability of Sacred Text**: Once a Surah (`surahs/{surahId}`) or Ayah (`ayahs/{ayahId}`) is ingested by a verified Admin, `text_uthmani`, `text_imlaei_clean`, `translation_fr`, `verse_key`, `surah_id`, `ayah_number`, `verses_count`, and `bismillah_pre` can NEVER be altered or deleted.
2. **Audio-Only Admin Updates**: Updates to `surahs` or `ayahs` are strictly restricted via `affectedKeys().hasOnly(['custom_surah_audio_url', 'audio_status'])` or `affectedKeys().hasOnly(['custom_audio_url', 'audio_status'])`.
3. **Zero External Third-Party Audio**: `custom_surah_audio_url` and `custom_audio_url` MUST be `null` on initial creation (`audio_status == 'pending'`), and on update may ONLY match our proprietary Google Cloud Storage prefixes (`gs://...` or `https://storage.googleapis.com/...`). Any third-party host (`quran.com`, `everyayah.com`, `alquran.cloud`) is rejected.
4. **Canonical Integrity**:
   - `surahs.id` must be an integer `1..114`.
   - `bismillah_pre` must be `false` strictly for Surah 1 and Surah 9, and `true` for the other 112 Surahs.
   - `ayahs.id` must be `1..6236` and its parent Surah document MUST exist (`exists(/databases/$(database)/documents/surahs/$(string(incoming().surah_id)))`).
   - `data_audit_logs` must prove `surahs_count == 114`, `ayahs_count == 6236`, a 64-hex-char SHA-256 hash, `audio_compliance_flag == 'NO_EXTERNAL_AUDIO_COPYRIGHT_CLEAN'`, and `status == 'VERIFIED_6236_COMPLETE'`, and is write-once (terminal immutable).
5. **Verified Admin-Only Writes & Zero Privilege Escalation**: All write operations require `request.auth != null && request.auth.token.email_verified == true` and verified Admin identity. The `/admins/{adminUid}` collection forbids all client writes and list queries.

## 2. The "Dirty Dozen" Payloads (All MUST Fail Validation / Return PERMISSION_DENIED)
1. **Unauthenticated Surah Create**: Anonymous client attempts to create `/surahs/1`.
2. **Email Spoofing (Unverified Admin Email)**: Token claims admin email with `email_verified: false`.
3. **Shadow Field Injection on Surah**: Admin attempts to inject an undeclared field `{ isVerified: true }` alongside valid Surah fields.
4. **Sacred Text Alteration on Ayah Update**: Admin attempts to modify `text_uthmani` or `translation_fr` on `/ayahs/1`.
5. **Third-Party External Audio URL Injection**: Admin attempts to set `custom_audio_url: "https://verses.quran.com/Alafasy/mp3/001001.mp3"`.
6. **Non-Pending Initial Audio State**: Admin attempts to create an Ayah with `audio_status: "published"` or non-null `custom_audio_url`.
7. **Orphaned Ayah Write**: Admin attempts to create an Ayah referencing a non-existent parent Surah (`surah_id: 999` or missing `/surahs/{surah_id}`).
8. **Bismillah Invariant Violation**: Admin attempts to create Surah 9 with `bismillah_pre: true` or Surah 2 with `bismillah_pre: false`.
9. **ID Poisoning / Resource Exhaustion**: Client passes a 200-char or invalid-character document ID (e.g., `"../admin$"` or 1.5KB string) or a 10KB string into `verse_key`.
10. **Audit Log Tampering / Incomplete Count**: Admin attempts to write a `data_audit_logs` entry with `ayahs_count: 6235` or update an existing audit log.
11. **Canonical Deletion Attempt**: Admin attempts to `delete` `/surahs/1` or `/ayahs/1`.
12. **Self-Assigned Admin Privilege Escalation**: Signed-in non-admin user attempts to create `/admins/{theirUid}` with `{ uid: theirUid, role: "admin" }`.
