import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { candidate, versionCode, publishInternal, formatPlayApiError } from './android-release.mjs';
test('semantic versions produce strictly increasing Android codes', () => {
  assert.equal(versionCode('0.6.7'), 6007);
  assert.equal(versionCode('0.6.7', '10000'), 16007);
  assert.ok(versionCode('1.0.0') > versionCode('0.999.999'));
  assert.ok(versionCode('0.7.0') > versionCode('0.6.999'));
  assert.throws(() => versionCode('0.6.7-beta'));
  assert.throws(() => versionCode('0.1000.0'));
});
test('candidate skips unchanged and rejects downgrade', () => {
  assert.equal(candidate('0.6.6','0.6.6').changed, false);
  assert.deepEqual(candidate('0.6.6','0.6.7'), {changed:true,version:'0.6.7',code:6007});
  assert.throws(() => candidate('0.6.7','0.6.6'));
});
const artifact = {version:'0.6.7',code:6007,bundle:Buffer.from('test')};
const sha256 = createHash('sha256').update(artifact.bundle).digest('hex');
function mock(opts={}) {
  const calls=[];
  const request = async (method,url,body) => {
    calls.push({method,url,body});
    if (url.endsWith('/edits')) return {id:'test'};
    if (url.endsWith('/tracks')) return {tracks:[
      {track:'production',releases:[{name:'0.6.6',versionCodes:['6006'],status:opts.pending?'draft':'completed'}]},
      {track:'internal',releases:opts.duplicate?[{name:'0.6.7',versionCodes:['6007'],status:'draft'}]:[{name:'0.5.2',versionCodes:['2'],status:'completed'}]}
    ]};
    if (url.endsWith('/bundles')) return {bundles:[{versionCode:opts.duplicate?6007:(opts.highest||6006),sha256:opts.wrongHash?'bad':sha256}]};
    if (url.endsWith('/apks')) return {apks:[]};
    if (url.includes('uploadType=media')) return {versionCode:opts.wrongCode?6008:6007,sha256:opts.wrongHash?'bad':sha256};
    if (url.endsWith('/tracks/internal')) {
      if (opts.trackDropsActive) return {...body,releases:body.releases.slice(-1)};
      if (opts.trackChangesStatus) return {...body,releases:body.releases.map(r => r.versionCodes.includes('6007') ? {...r,status:'completed'} : r)};
      return body;
    }
    if (url.includes(':commit') && opts.review) throw new Error('in review');
    return {};
  };
  return {request,calls};
}
for(const rollout of [false,true]) test('writes only internal ' + (rollout?'rollout':'draft'), async()=>{
  const {request,calls}=mock();
  const result=await publishInternal(request,{...artifact,rollout});
  assert.equal(result.status,rollout?'completed':'draft');
  assert.equal(calls.filter(c=>c.method==='PUT').length,1);
  const updated = calls.find(c=>c.method==='PUT');
  assert.match(updated.url,/\/tracks\/internal$/);
  assert.equal(updated.body.track,'internal');
  assert.deepEqual(updated.body.releases, [
    ...(!rollout ? [{name:'0.5.2',versionCodes:['2'],status:'completed'}] : []),
    {name:artifact.version,versionCodes:[String(artifact.code)],status:rollout?'completed':'draft'}
  ]);
  assert.equal(calls.at(-1).method,'POST');
  assert.deepEqual([...new URL(calls.at(-1).url).searchParams.entries()],[
    ['changesInReviewBehavior','ERROR_IF_IN_REVIEW']
  ]);
  assert.match(calls.at(-2).url,/:validate$/);
});
for (const opts of [{pending:true},{highest:6007},{wrongCode:true},{wrongHash:true},{trackDropsActive:true},{trackChangesStatus:true}]) test('refuses unsafe change ' + JSON.stringify(opts),async()=>{
  const {request,calls}=mock(opts);
  await assert.rejects(publishInternal(request,artifact));
  assert.ok(!calls.some(c=>c.url.includes(':commit')));
  assert.equal(calls.at(-1).method,'DELETE');
});
test('rerun with identical draft does not upload again',async()=>{
  const {request,calls}=mock({duplicate:true});
  assert.equal((await publishInternal(request,artifact)).alreadyPresent,true);
  assert.ok(!calls.some(c=>c.url.includes('uploadType=media')));
});
test('rerun cannot claim a different AAB is identical',async()=>{
  const {request,calls}=mock({duplicate:true,wrongHash:true});
  await assert.rejects(publishInternal(request,artifact));
  assert.ok(!calls.some(c=>c.url.includes(':commit')));
});
test('ambiguous commit never retries or attempts delete',async()=>{
  const {request,calls}=mock({review:true});
  await assert.rejects(publishInternal(request,artifact));
  assert.equal(calls.filter(c=>c.url.includes(':commit')).length,1);
  assert.ok(!calls.some(c=>c.method==='DELETE'));
});
const commitUrl = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/ro.denhau.hau/edits/private-edit-id:commit';
test('known review errors are classified without logging Google response text', () => {
  const known = formatPlayApiError('POST',commitUrl,400,{error:{
    status:'INVALID_ARGUMENT',message:'Changes are sent for review automatically. The query parameter changesNotSentForReview must not be set. private-information'
  }});
  assert.equal(known,'Google Play API edits.commit HTTP 400 INVALID_ARGUMENT REVIEW_FLAG_NOT_ALLOWED');
  const manual = formatPlayApiError('POST',commitUrl,400,{error:{
    status:'INVALID_ARGUMENT',message:'Changes cannot be sent for review automatically. private-information'
  }});
  assert.equal(manual,'Google Play API edits.commit HTTP 400 INVALID_ARGUMENT REVIEW_MANUAL_SUBMISSION_REQUIRED');
  const inReview = formatPlayApiError('POST',commitUrl,400,{error:{
    status:'FAILED_PRECONDITION',message:'private-information',details:[{reason:'CHANGES_ALREADY_IN_REVIEW',metadata:{editId:'private-id'}}]
  }});
  assert.equal(inReview,'Google Play API edits.commit HTTP 400 FAILED_PRECONDITION CHANGES_ALREADY_IN_REVIEW');
});
test('unknown API diagnostics contain only the operation and allowlisted status', () => {
  assert.equal(formatPlayApiError('POST',commitUrl,400,{error:{
    status:'PRIVATE_STATUS',reason:'PRIVATE_REASON',message:'private-message',details:[{reason:'PRIVATE_REASON'}]
  }}),'Google Play API edits.commit HTTP 400 UNKNOWN_STATUS');
  assert.equal(formatPlayApiError('POST',commitUrl.replace(':commit',':validate'),400,{error:{
    status:'INVALID_ARGUMENT',message:'private-message',details:'private-details'
  }}),'Google Play API edits.validate HTTP 400 INVALID_ARGUMENT');
});
