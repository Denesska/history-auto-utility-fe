import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyDelivery, generateDelivery } from './generate-release-notes-delivery.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const now = Date.parse('2000-01-04T10:00:00Z');
const sourceSha = 'a'.repeat(40);
const packageVersion = '0.0.99';
const record = { schemaVersion: 1, version: '0.0.98', revision: 1, status: 'published',
  published: { web: { at: '2000-01-02T10:00:00Z' }, android: null, ios: null },
  entries: [{ id: 'fake-fixture', category: 'feature', platforms: ['web'],
    text: { en: { title: 'Fake test entry', description: 'Synthetic fixture only.' } } }],
};
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const publicKeyBytes = publicKey.export({ type: 'spki', format: 'pem' });
const keyFingerprint = hash(publicKey.export({ type: 'spki', format: 'der' }));
function fixture({ archive = { schemaVersion: 1, releases: [record] }, changes = {}, canonical = false } = {}) {
  const archiveBytes = Buffer.from(canonical ? JSON.stringify(archive, null, 2) + '\n' : JSON.stringify(archive));
  const proofBytes = Buffer.from(JSON.stringify({
    schemaVersion: 1, status: 'verified-published-archive', endpoint: 'https://app.denhau.ro/release-notes/index.json',
    archiveSha256: hash(archiveBytes), verifiedAt: '2000-01-04T09:00:00Z', sourceSha, packageVersion, ...changes,
  }));
  return { proofBytes, signature: sign(null, proofBytes, privateKey), archiveBytes,
    publicKeyBytes: Buffer.from(publicKeyBytes), keyFingerprint, now, sourceSha, packageVersion };
}

test('fresh signed exact-build receipt enables only fixed URL and exact archive', () => {
  const fx = fixture();
  const result = verifyDelivery(fx);
  assert.equal(result.config.url, 'https://app.denhau.ro/release-notes/index.json');
  assert.deepEqual(result.config.archive, JSON.parse(fx.archiveBytes));
  assert.equal(result.evidence.archiveSha256, hash(fx.archiveBytes));
  assert.doesNotMatch(JSON.stringify(result.config), /sourceSha|signerFingerprint/);
});

test('rejects forged bytes, signer, digest, source, version and alternate URL', () => {
  for (const changes of [{ endpoint: 'https://example.invalid/release-notes/index.json' },
    { archiveSha256: 'b'.repeat(64) }, { sourceSha: 'b'.repeat(40) }, { packageVersion: '0.0.97' }]) {
    assert.throws(() => verifyDelivery(fixture({ changes })));
  }
  assert.throws(() => verifyDelivery({ ...fixture(), keyFingerprint: 'f'.repeat(64) }));
  assert.throws(() => verifyDelivery({ ...fixture(), publicKeyBytes: Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })) }));
  assert.throws(() => verifyDelivery({ ...fixture(), signature: Buffer.alloc(64) }));
  assert.throws(() => verifyDelivery({ ...fixture(), archiveBytes: Buffer.from('{}') }));
});

test('blocks stale, future, malformed, unknown-field and candidate archives', () => {
  for (const changes of [{ verifiedAt: '1999-01-01T10:00:00Z' }, { verifiedAt: '2000-01-05T10:00:00Z' }, { untrusted: true }]) {
    assert.throws(() => verifyDelivery(fixture({ changes })));
  }
  for (const archive of [
    { schemaVersion: 1, releases: [] },
    { schemaVersion: 1, releases: [{ ...record, status: 'candidate' }] },
    { schemaVersion: 1, releases: [{ ...record, private: 'hidden proof' }] },
    { schemaVersion: 1, releases: [{ ...record, published: { ...record.published, web: { at: '2100-01-01T10:00:00Z' } } }] },
  ]) assert.throws(() => verifyDelivery(fixture({ archive })));
});

test('no proof emits disabled config and partial proof clears it rather than retaining stale enablement', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'hau-notes-test-'));
  const src = join(cwd, 'src'), env = join(src, 'environments');
  mkdirSync(src); mkdirSync(env);
  const module = join(env, 'release-notes-delivery.generated.ts');
  const evidence = join(env, 'release-notes-delivery.evidence.json');
  try {
    assert.equal(generateDelivery({ cwd, env: {} }), false);
    assert.match(readFileSync(module, 'utf8'), /"url": null/);
    assert.throws(() => generateDelivery({ cwd, env: { HAU_RELEASE_NOTES_PROOF_DIR: 'fake' } }));
    assert.match(readFileSync(module, 'utf8'), /"url": null/);
    assert.equal(JSON.parse(readFileSync(evidence, 'utf8')).status, 'disabled');
  } finally {
    rmSync(module, { force: true }); rmSync(evidence, { force: true });
    rmdirSync(env); rmdirSync(src); rmdirSync(cwd);
  }
});

test('signed initial commissioning enables only exact canonical empty bytes, never publications', () => {
  const archive = { schemaVersion: 1, releases: [] };
  const changes = { status: 'verified-initial-empty-archive' };
  const fx = fixture({ archive, changes, canonical: true });
  const result = verifyDelivery(fx);
  assert.equal(result.config.url, 'https://app.denhau.ro/release-notes/index.json');
  assert.deepEqual(result.config.archive, archive);
  assert.equal(result.evidence.status, changes.status);
  assert.throws(() => verifyDelivery(fixture({ archive, changes })));
  assert.throws(() => verifyDelivery(fixture({ changes, canonical: true })));
  assert.throws(() => verifyDelivery(fixture({ archive, canonical: true })));
  assert.throws(() => verifyDelivery(fixture({ archive, changes: { ...changes, sourceSha: 'b'.repeat(40) }, canonical: true })));
  assert.throws(() => verifyDelivery({ ...fx, signature: Buffer.alloc(64) }));
});
