import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { candidate, versionCode, publishInternal } from './android-release.mjs';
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
      {track:'internal',releases:opts.duplicate?[{name:'0.6.7',versionCodes:['6007'],status:'draft'}]:[]}
    ]};
    if (url.endsWith('/bundles')) return {bundles:[{versionCode:opts.duplicate?6007:(opts.highest||6006),sha256:opts.wrongHash?'bad':sha256}]};
    if (url.endsWith('/apks')) return {apks:[]};
    if (url.includes('uploadType=media')) return {versionCode:opts.wrongCode?6008:6007,sha256:opts.wrongHash?'bad':sha256};
    if (url.endsWith('/tracks/internal')) return body;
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
  assert.match(calls.find(c=>c.method==='PUT').url,/\/tracks\/internal$/);
  assert.match(calls.at(-1).url,/changesInReviewBehavior=ERROR_IF_IN_REVIEW/);
  assert.match(calls.at(-2).url,/:validate$/);
});
for (const opts of [{pending:true},{highest:6007},{wrongCode:true},{wrongHash:true}]) test('refuses unsafe change ' + JSON.stringify(opts),async()=>{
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
