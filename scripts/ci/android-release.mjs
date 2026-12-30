import { readFile, appendFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const applicationId = 'ro.denhau.hau';
const track = 'internal';
const apiRoot = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' + applicationId;
const uploadRoot = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/' + applicationId;
function requireThat(condition, message) { if (!condition) throw new Error(message); }

export function versionCode(version, offset = '0') {
  requireThat(typeof version === 'string' && /^(0|[1-9]\d*)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.test(version),
    'Expected a stable major.minor.patch version (minor and patch <= 999).');
  requireThat(/^(0|[1-9]\d*)$/.test(String(offset)), 'Invalid Android version-code offset.');
  const [major, minor, patch] = version.split('.').map(Number);
  const code = Number(offset) + major * 1_000_000 + minor * 1_000 + patch;
  requireThat(Number.isSafeInteger(code) && code > 0 && code <= 2_100_000_000, 'Android versionCode is outside the valid range.');
  return code;
}
export function candidate(previous, current, offset = '0') {
  const code = versionCode(current, offset);
  if (previous !== null && previous !== undefined) {
    if (previous === current) return { changed: false, version: current, code };
    requireThat(versionCode(previous, offset) < code, 'Version must increase; do not release an older version.');
  }
  return { changed: true, version: current, code };
}
export async function publishInternal(request, { version, code, bundle, rollout = false }) {
  requireThat(Number.isInteger(code) && code > 0 && code <= 2_100_000_000, 'Invalid versionCode.');
  const edit = await request('POST', apiRoot + '/edits', {});
  requireThat(typeof edit.id === 'string' && /^[a-zA-Z0-9_-]+$/.test(edit.id), 'Invalid Google Play edit id.');
  const path = '/edits/' + edit.id;
  const base = apiRoot + path;
  let committed = false;
  let commitAttempted = false;
  const status = rollout ? 'completed' : 'draft';
  const sha256 = createHash('sha256').update(bundle).digest('hex');
  try {
    const { tracks = [] } = await request('GET', base + '/tracks');
    const internal = tracks.find(t => t.track === track);
    requireThat(internal, 'Configure Internal Testing in Play Console before enabling upload.');
    const active = internal.releases || [];
    const same = active.find(r => r.name === version && (r.versionCodes || []).includes(String(code)));
    const existing = await request('GET', base + '/bundles');
    if (same && same.status === status) {
      const existingBundle = (existing.bundles || []).find(b => Number(b.versionCode) === code);
      requireThat(existingBundle?.sha256?.toLowerCase() === sha256, 'Version already exists, but this locally rebuilt AAB cannot be verified identical. Inspect the console.');
      return { version, code, sha256, status, alreadyPresent: true };
    }
    // Never overwrite an unfinished edit or pending release, even on a different track.
    requireThat(tracks.every(t => (t.releases || []).every(r => r.status === 'completed')),
      'An unfinished release exists. Inspect Play Console; no changes committed.');
    const apks = await request('GET', base + '/apks');
    const allCodes = [
      ...tracks.flatMap(t => (t.releases || []).flatMap(r => r.versionCodes || [])),
      ...(existing.bundles || []).map(x => x.versionCode),
      ...(apks.apks || []).map(x => x.versionCode)
    ].map(Number);
    const highest = Math.max(0, ...allCodes);
    requireThat(Number.isFinite(highest) && code > highest, 'Version code must exceed highest visible Play version code: ' + highest);
    const uploaded = await request('POST', uploadRoot + path + '/bundles?uploadType=media', bundle, 'application/octet-stream');
    requireThat(Number(uploaded.versionCode) === code, 'Uploaded bundle has an unexpected versionCode.');
    requireThat(uploaded.sha256?.toLowerCase() === sha256, 'Google Play did not confirm the expected AAB SHA-256.');
    const release = { name: version, versionCodes: [String(code)], status };
    // A draft retains the current internal release; a completed new internal release replaces it.
    const releases = rollout ? [release] : [...active, release];
    const updated = await request('PUT', base + '/tracks/internal', { track, releases });
    const returnedReleases = updated.releases || [];
    const candidateReleases = returnedReleases.filter(r => r.versionCodes?.includes(String(code)));
    requireThat(updated.track === track && candidateReleases.length === 1 && candidateReleases[0].status === status,
      'Unexpected Play track response.');
    if (!rollout) {
      requireThat(active.every(previous => (previous.versionCodes || []).every(previousCode =>
        returnedReleases.some(r => r.status === previous.status && r.versionCodes?.includes(previousCode)))),
      'Play track response does not preserve the current internal release.');
    }
    await request('POST', base + ':validate');
    commitAttempted = true;
    // Standard edit commit persists a draft without serving it to users. Draft behavior
    // comes from the release status, not changesNotSentForReview (a rejection-specific flag).
    // Refuse to cancel an outstanding Google review.
    await request('POST', base + ':commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW');
    committed = true;
    return { version, code, sha256, status, alreadyPresent: false };
  } finally {
    if (!committed && !commitAttempted) {
      try { await request('DELETE', base); }
      catch { console.warn('Uncommitted Google Play edit could not be removed; inspect the console.'); }
    } else if (!committed) {
      console.warn('Commit outcome unknown. Check the console before retrying.');
    }
  }
}

// Never include API response text, edit IDs, arbitrary reasons or URLs in public CI logs.
function playOperation(method, url) {
  const { pathname, searchParams } = new URL(url);
  if (method === 'POST' && pathname.endsWith('/edits')) return 'edits.insert';
  if (method === 'POST' && pathname.endsWith(':validate')) return 'edits.validate';
  if (method === 'POST' && pathname.endsWith(':commit')) return 'edits.commit';
  if (method === 'DELETE') return 'edits.delete';
  if (method === 'GET' && pathname.endsWith('/tracks')) return 'edits.tracks.list';
  if (method === 'PUT' && pathname.endsWith('/tracks/internal')) return 'edits.tracks.update(internal)';
  if (method === 'GET' && pathname.endsWith('/bundles')) return 'edits.bundles.list';
  if (method === 'GET' && pathname.endsWith('/apks')) return 'edits.apks.list';
  if (method === 'POST' && pathname.endsWith('/bundles') && searchParams.get('uploadType') === 'media') {
    return 'edits.bundles.upload';
  }
  return 'unknown operation';
}
const playErrorStatuses = new Set([
  'CANCELLED', 'UNKNOWN', 'INVALID_ARGUMENT', 'DEADLINE_EXCEEDED', 'NOT_FOUND',
  'ALREADY_EXISTS', 'PERMISSION_DENIED', 'RESOURCE_EXHAUSTED', 'FAILED_PRECONDITION',
  'ABORTED', 'OUT_OF_RANGE', 'UNIMPLEMENTED', 'INTERNAL', 'UNAVAILABLE', 'DATA_LOSS',
  'UNAUTHENTICATED'
]);
export function formatPlayApiError(method, url, httpStatus, payload) {
  const operation = playOperation(method, url);
  const apiError = payload?.error;
  const status = playErrorStatuses.has(apiError?.status) ? apiError.status : 'UNKNOWN_STATUS';
  const details = Array.isArray(apiError?.details) ? apiError.details : [];
  const message = typeof apiError?.message === 'string' ? apiError.message : '';
  let classification = '';
  if (operation === 'edits.commit') {
    if (details.some(d => d?.reason === 'CHANGES_ALREADY_IN_REVIEW')) {
      classification = 'CHANGES_ALREADY_IN_REVIEW';
    } else if (message.includes('The query parameter changesNotSentForReview must not be set.')) {
      classification = 'REVIEW_FLAG_NOT_ALLOWED';
    } else if (message.includes('Changes cannot be sent for review automatically.')) {
      classification = 'REVIEW_MANUAL_SUBMISSION_REQUIRED';
    }
  }
  return ['Google Play API', operation, 'HTTP', httpStatus, status, classification].filter(Boolean).join(' ');
}
function createRequest(token) {
  requireThat(token, 'Missing short-lived Google Play access token.');
  return async (method, url, body, contentType = 'application/json') => {
    requireThat(url.startsWith(apiRoot + '/') || url.startsWith(uploadRoot + '/'), 'Unexpected Google API destination.');
    let response;
    try {
      response = await fetch(url, {
        method, redirect: 'error', signal: AbortSignal.timeout(180_000),
        headers: { Authorization: 'Bearer ' + token, ...(body === undefined ? {} : { 'Content-Type': contentType }) },
        ...(body === undefined ? {} : { body: contentType === 'application/json' ? JSON.stringify(body) : body })
      });
    } catch {
      throw new Error('Google Play API ' + playOperation(method, url) + ': request failed or timed out.');
    }
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(formatPlayApiError(method, url, response.status, error));
    }
    return response.status === 204 ? {} : await response.json().catch(() => ({}));
  };
}
async function main() {
  const [command] = process.argv.slice(2);
  if (command === 'candidate') {
    const current = JSON.parse(await readFile('package.json', 'utf8')).version;
    const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
    let previous = null;
    if (process.env.GITHUB_EVENT_NAME === 'push') {
      requireThat(/^[a-f0-9]{40,64}$/.test(event.before || '') && !/^0+$/.test(event.before), 'Missing previous main commit.');
      previous = JSON.parse(execFileSync('git', ['show', event.before + ':package.json'], { encoding: 'utf8' })).version;
    }
    const result = candidate(previous, current, process.env.HAU_VERSION_CODE_OFFSET || '0');
    console.log(JSON.stringify(result));
    await appendFile(process.env.GITHUB_OUTPUT, 'changed=' + result.changed + '\nversion=' + result.version + '\ncode=' + result.code + '\n');
    return;
  }
  if (command === 'publish') {
    requireThat(process.env.GITHUB_ACTIONS === 'true' && process.env.GITHUB_REF === 'refs/heads/main', 'Publishing is only available to GitHub Actions on main.');
    requireThat(process.env.HAU_PLAY_UPLOAD_ENABLED === 'true', 'Play upload is disabled.');
    const version = JSON.parse(await readFile('package.json','utf8')).version;
    const code = versionCode(version, process.env.HAU_VERSION_CODE_OFFSET || '0');
    const bundle = await readFile('android/app/build/outputs/bundle/prodRelease/app-prod-release.aab');
    requireThat(bundle.length > 0, 'Empty Android App Bundle.');
    const result = await publishInternal(createRequest(process.env.HAU_PLAY_ACCESS_TOKEN), {
      version, code, bundle, rollout: process.env.HAU_INTERNAL_ROLLOUT === 'true'
    });
    console.log('Internal testing result: ' + JSON.stringify(result));
    return;
  }
  throw new Error('Use candidate or publish.');
}
if (import.meta.url.startsWith('file:') && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
