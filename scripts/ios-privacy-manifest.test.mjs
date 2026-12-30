import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = read('../ios/App/App/PrivacyInfo.xcprivacy');
const project = read('../ios/App/App.xcodeproj/project.pbxproj');

// Keep this intentionally exact: the only app-level reason currently verified
// is app-container file metadata for the Capacitor Filesystem share-cache flow.
test('app privacy manifest declares the supported file timestamp reason only', () => {
  const canonical = manifest.replace(/>\s+</g, '><').trim();
  assert.equal(canonical, '<?xml version="1.0" encoding="UTF-8"?>' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">' +
    '<plist version="1.0"><dict><key>NSPrivacyAccessedAPITypes</key><array><dict>' +
    '<key>NSPrivacyAccessedAPIType</key><string>NSPrivacyAccessedAPICategoryFileTimestamp</string>' +
    '<key>NSPrivacyAccessedAPITypeReasons</key><array><string>C617.1</string></array>' +
    '</dict></array></dict></plist>');
});

test('App target Resources copies the manifest once and resolves its App file reference', () => {
  const section = name => project.match(new RegExp(`/\\* Begin ${name} section \\*/([\\s\\S]*?)/\\* End ${name} section \\*/`))?.[1] ?? '';
  const refs = section('PBXFileReference').matchAll(/([A-F0-9]{24}) \/\* PrivacyInfo\.xcprivacy \*\/ = \{[^\n]*path = PrivacyInfo\.xcprivacy;[^\n]*sourceTree = "<group>";[^\n]*\};/g);
  const ref = [...refs];
  assert.equal(ref.length, 1);
  const builds = [...section('PBXBuildFile').matchAll(/([A-F0-9]{24}) \/\* PrivacyInfo\.xcprivacy in Resources \*\/ = \{[^\n]*fileRef = ([A-F0-9]{24}) /g)];
  assert.equal(builds.length, 1);
  assert.equal(builds[0][2], ref[0][1]);
  const appGroup = section('PBXGroup').match(/\/\* App \*\/ = \{[\s\S]*?\n\s*\};/)?.[0] ?? '';
  assert.match(appGroup, new RegExp(`${ref[0][1]} /\\* PrivacyInfo\\.xcprivacy \\*/,`));
  const appTarget = section('PBXNativeTarget').match(/\/\* App \*\/ = \{[\s\S]*?\n\s*\};/)?.[0] ?? '';
  const resourcePhase = appTarget.match(/([A-F0-9]{24}) \/\* Resources \*\/,/)?.[1];
  assert.ok(resourcePhase);
  const resources = section('PBXResourcesBuildPhase').match(new RegExp(`${resourcePhase} /\\* Resources \\*/ = \\{[\\s\\S]*?\\n\\s*\\};`))?.[0] ?? '';
  assert.equal(resources.split(`${builds[0][1]} /* PrivacyInfo.xcprivacy in Resources */,`).length, 2);
});
