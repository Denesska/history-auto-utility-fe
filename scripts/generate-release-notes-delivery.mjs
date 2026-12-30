// Build-only signed delivery verification. No endpoint/network calls.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parsePublicReleaseNotes, RELEASE_NOTES_PUBLIC_URL } from '../src/app/features/settings/release-notes/release-notes.model.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const maxBytes = 2_000_000;
const maxProofAge = 24 * 60 * 60 * 1000;
const canonicalEmptyArchive = Buffer.from(JSON.stringify({ schemaVersion: 1, releases: [] }, null, 2) + '\n', 'utf8');
const hash = data => createHash('sha256').update(data).digest('hex');
const digestPattern = /^[a-f0-9]{64}$/;
const shaPattern = /^[a-f0-9]{40}$/;
const requireThat = (condition, message) => { if (!condition) throw new Error(message); };
const strictKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const validAt = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
  && Number.isFinite(Date.parse(value));

export function verifyDelivery({ proofBytes, signature, archiveBytes, publicKeyBytes, keyFingerprint, sourceSha, packageVersion, now = Date.now() }) {
  requireThat(Buffer.isBuffer(proofBytes) && proofBytes.length <= 16000
    && Buffer.isBuffer(signature) && signature.length === 64
    && Buffer.isBuffer(archiveBytes) && archiveBytes.length <= maxBytes
    && Buffer.isBuffer(publicKeyBytes) && publicKeyBytes.length <= 16000, 'Invalid delivery input sizes');
  requireThat(/^-----BEGIN PUBLIC KEY-----\r?\n[\s\S]+\r?\n-----END PUBLIC KEY-----\s*$/.test(publicKeyBytes.toString('utf8'))
    && !publicKeyBytes.includes('PRIVATE KEY'), 'Only a public SPKI PEM key is accepted');
  const publicKey = createPublicKey(publicKeyBytes);
  requireThat(publicKey.asymmetricKeyType === 'ed25519' && digestPattern.test(keyFingerprint)
    && hash(publicKey.export({ type: 'spki', format: 'der' })) === keyFingerprint, 'Untrusted delivery signing key');
  requireThat(verify(null, proofBytes, publicKey, signature), 'Invalid delivery signature');
  const text = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const proof = JSON.parse(text(proofBytes));
  requireThat(strictKeys(proof, ['schemaVersion', 'status', 'endpoint', 'archiveSha256', 'verifiedAt', 'sourceSha', 'packageVersion'])
    && proof.schemaVersion === 1 && ['verified-published-archive', 'verified-initial-empty-archive'].includes(proof.status)
    && proof.endpoint === RELEASE_NOTES_PUBLIC_URL && digestPattern.test(proof.archiveSha256)
    && shaPattern.test(sourceSha) && proof.sourceSha === sourceSha
    && typeof packageVersion === 'string' && /^(\d+)\.(\d+)\.(\d+)$/.test(packageVersion) && proof.packageVersion === packageVersion
    && validAt(proof.verifiedAt) && Date.parse(proof.verifiedAt) <= now && now - Date.parse(proof.verifiedAt) <= maxProofAge,
  'Delivery proof does not bind this exact build, endpoint or fresh verification');
  requireThat(hash(archiveBytes) === proof.archiveSha256, 'Archive digest mismatch');
  const rawArchive = JSON.parse(text(archiveBytes));
  const archive = parsePublicReleaseNotes(rawArchive, Date.parse(proof.verifiedAt));
  if (proof.status === 'verified-initial-empty-archive') {
    // Commissioning proves the fixed HTTPS endpoint serves the exact empty
    // archive; it is not evidence that any platform has launched.
    requireThat(archive && archive.releases.length === 0 && archiveBytes.equals(canonicalEmptyArchive),
      'Initial delivery proof requires exact canonical empty archive bytes');
  } else {
    requireThat(archive && archive.releases.some(release => release.status === 'published'
      && Object.values(release.published).some(publication => publication && !publication.withdrawnAt)),
    'Delivery archive has no verified live publication or is malformed');
  }
  // Return exact signed public rows, not a reconstruction; the normalized parser
  // was only validation. Do not copy the signature/key/private source into JS.
  return { config: { url: RELEASE_NOTES_PUBLIC_URL, archive: rawArchive },
    evidence: { schemaVersion: 1, status: proof.status, archiveSha256: proof.archiveSha256,
      proofSha256: hash(proofBytes), signerFingerprint: keyFingerprint, verifiedAt: proof.verifiedAt,
      sourceSha: proof.sourceSha, packageVersion: proof.packageVersion } };
}
function readBounded(path, max) {
  requireThat(statSync(path).isFile() && statSync(path).size <= max, 'Invalid delivery file');
  const bytes = readFileSync(path);
  requireThat(bytes.length <= max, 'Oversized delivery file');
  return bytes;
}
function writeConfig(output, config) {
  writeFileSync(output, '// AUTO-GENERATED release notes delivery - do not commit.\n'
    + 'export const RELEASE_NOTES_DELIVERY_CONFIG: { url: string | null; archive: unknown } = '
    + JSON.stringify(config, null, 2) + ';\n', 'utf8');
}
export function generateDelivery({ cwd = root, env = process.env, now = Date.now() } = {}) {
  const output = join(cwd, 'src/environments/release-notes-delivery.generated.ts');
  const evidenceFile = join(cwd, 'src/environments/release-notes-delivery.evidence.json');
  // Always clear any previous config first. An invalid or partial proof fails
  // the build and cannot accidentally retain an earlier enabled module.
  writeConfig(output, { url: null, archive: null });
  writeFileSync(evidenceFile, '{"schemaVersion":1,"status":"disabled"}\n', 'utf8');
  const { HAU_RELEASE_NOTES_PROOF_DIR: directory, HAU_RELEASE_NOTES_PUBLIC_KEY_FILE: keyFile,
    HAU_RELEASE_NOTES_PUBLIC_KEY_SHA256: keyFingerprint } = env;
  if (!directory && !keyFile && !keyFingerprint) return false;
  requireThat(directory && keyFile && keyFingerprint, 'Incomplete delivery proof configuration');
  const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
  // The trusted build must use the exact clean checked-out tracked source,
  // not a receipt for HEAD paired with edited source/package files.
  execFileSync('git', ['diff', '--quiet', 'HEAD', '--'], { cwd, stdio: 'ignore' });
  const packageVersion = JSON.parse(execFileSync('git', ['show', 'HEAD:package.json'], { cwd, encoding: 'utf8' })).version;
  const verified = verifyDelivery({
    proofBytes: readBounded(join(resolve(directory), 'proof.json'), 16000),
    signature: readBounded(join(resolve(directory), 'proof.sig'), 64),
    archiveBytes: readBounded(join(resolve(directory), 'archive.json'), maxBytes),
    publicKeyBytes: readBounded(resolve(keyFile), 16000), keyFingerprint, sourceSha, packageVersion, now,
  });
  writeConfig(output, verified.config);
  writeFileSync(evidenceFile, JSON.stringify(verified.evidence, null, 2) + '\n', 'utf8');
  return true;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(generateDelivery() ? 'Release notes delivery verified.' : 'Release notes delivery disabled (no signed proof).');
  } catch {
    // No raw receipts, private paths, key content or error payload in logs.
    console.error('Release notes delivery verification failed. Build blocked.');
    process.exitCode = 1;
  }
}
