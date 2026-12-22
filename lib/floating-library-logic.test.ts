import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOATING_LIBRARY_BOOK_COUNT,
  computeBookSpatialSlots,
  generateBooksMetadata,
  isSafeExternalGlbUrl,
} from './floating-library-logic';

test('generateBooksMetadata builds 1,000 distinct book slots ready for 2D cover textures', () => {
  const books = generateBooksMetadata();
  assert.equal(books.length, FLOATING_LIBRARY_BOOK_COUNT);
  assert.equal(books.length, 1000);

  const ids = new Set<number>();
  for (let i = 0; i < books.length; i++) {
    const b = books[i];
    assert.equal(b.bookId, i);
    assert.equal(b.coverTextureUrl, null);
    assert.ok(b.code.startsWith('#'));
    assert.ok(b.title.length > 0);
    assert.ok(b.category.length > 0);
    ids.add(b.bookId);
  }
  assert.equal(ids.size, 1000);
  assert.equal(books[0].code, '#0001');
  assert.equal(books[999].code, '#1000');
});

test('computeBookSpatialSlots monolith layout produces 1,000 non-overlapping 3D book slots', () => {
  const slots = computeBookSpatialSlots(1000, 'monolith');
  assert.equal(slots.length, 1000);

  const occupied = new Set<string>();
  for (const s of slots) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z));
    assert.ok(Number.isFinite(s.rotY));
    assert.ok(s.floatAmp > 0 && s.floatAmp < 0.12);
    const key = `${s.x.toFixed(2)}:${s.y.toFixed(2)}:${s.z.toFixed(2)}`;
    assert.equal(occupied.has(key), false, `Duplicate slot position at ${key}`);
    occupied.add(key);
  }
  assert.equal(occupied.size, 1000);
});

test('computeBookSpatialSlots cylinder layout produces 1,000 finite radial slots', () => {
  const slots = computeBookSpatialSlots(1000, 'cylinder');
  assert.equal(slots.length, 1000);

  let outerCount = 0;
  let innerCount = 0;
  for (const s of slots) {
    const radius = Math.hypot(s.x, s.z);
    assert.ok(Number.isFinite(radius));
    if (Math.abs(radius - 14.6) < 0.05) outerCount++;
    else if (Math.abs(radius - 9.8) < 0.05) innerCount++;
    else assert.fail(`Unexpected radial distance ${radius}`);
  }
  assert.equal(outerCount, 600);
  assert.equal(innerCount, 400);
});

test('isSafeExternalGlbUrl accepts trusted HTTPS GLB URLs and blocks SSRF targets', () => {
  assert.equal(
    isSafeExternalGlbUrl('https://assets.hitem3d.ai/tasks/abc123/book.glb?sig=xyz'),
    true
  );
  assert.equal(
    isSafeExternalGlbUrl('https://cdn.hi3d.ai/models/white-book.glb'),
    true
  );
  assert.equal(
    isSafeExternalGlbUrl('https://d123456.cloudfront.net/exports/model.glb'),
    true
  );

  // Reject unsafe schemes, credentials, loopback, metadata, private IPs, and untrusted hosts
  assert.equal(isSafeExternalGlbUrl('http://assets.hitem3d.ai/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalGlbUrl('file:///etc/passwd.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://127.0.0.1/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://localhost/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://169.254.169.254/latest/meta-data/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://10.0.0.5/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://192.168.1.1/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://user:pass@assets.hitem3d.ai/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://evil.example.com/book.glb'), false);
  assert.equal(isSafeExternalGlbUrl('https://assets.hitem3d.ai/not-a-model.png'), false);
});
