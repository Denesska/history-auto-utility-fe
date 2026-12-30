import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {syncMarketingVersion} from './sync-ios-marketing-version.mjs';
const project=fs.readFileSync(new URL('../ios/App/App.xcodeproj/project.pbxproj',import.meta.url),'utf8');

test('updates only App Debug and Release marketing settings, leaves build number and all other bytes',()=>{
  const changed=syncMarketingVersion(project,'0.6.7');
  assert.equal((changed.match(/MARKETING_VERSION = 0\.6\.7;/g)||[]).length,2);
  assert.equal(changed,project.replace(/MARKETING_VERSION = \d+\.\d+(?:\.\d+)?;/g,'MARKETING_VERSION = 0.6.7;'));
  assert.equal(syncMarketingVersion(changed,'0.6.7'),changed);
});
test('preserves CRLF',()=>{
  const crlf=project.replace(/\r?\n/g,'\r\n');
  const changed=syncMarketingVersion(crlf,'0.6.7');
  assert.equal(changed,crlf.replace(/MARKETING_VERSION = \d+\.\d+(?:\.\d+)?;/g,'MARKETING_VERSION = 0.6.7;'));
});
test('rejects invalid package versions',()=>{
  for(const v of ['1.0','01.2.3','1.2.3-beta','1.2.3+build','1.2.3;',' 1.2.3',null])assert.throws(()=>syncMarketingVersion(project,v));
});
test('rejects missing, additional or altered target setting',()=>{
  assert.throws(()=>syncMarketingVersion(project.replace('MARKETING_VERSION =','IGNORED_VERSION ='),'0.6.7'));
  assert.throws(()=>syncMarketingVersion(project+'\nMARKETING_VERSION = 1.0;\n','0.6.7'));
  assert.throws(()=>syncMarketingVersion(project.replace('PRODUCT_BUNDLE_IDENTIFIER = ro.denhau.hau;','PRODUCT_BUNDLE_IDENTIFIER = invalid.example;'),'0.6.7'));
  assert.throws(()=>syncMarketingVersion(project.replace('Build configuration list for PBXNativeTarget "App"','Other target'),'0.6.7'));
});
