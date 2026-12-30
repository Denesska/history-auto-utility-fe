import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const requireMatch=(ok,message)=>{if(!ok)throw new Error(message)};
const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

// Only the two configurations explicitly listed by native target App are edited.
// Fail closed if Xcode regenerates the project into a form we have not reviewed.
export function syncMarketingVersion(project,version){
  requireMatch(typeof version==='string'&&version.length<=32&&versionPattern.test(version),'Expected stable package.json MAJOR.MINOR.PATCH version.');
  const lists=[...project.matchAll(/^\t\t([A-F0-9]{24}) \/\* Build configuration list for PBXNativeTarget "App" \*\/ = \{\r?\n([\s\S]*?)^\t\t\};\r?$/gm)];
  requireMatch(lists.length===1,'Expected exactly one App native target configuration list.');
  const list=lists[0];
  const targetRefs=[...project.matchAll(/^\s*buildConfigurationList = ([A-F0-9]{24}) \/\* Build configuration list for PBXNativeTarget "App" \*\/;\r?$/gm)];
  requireMatch(targetRefs.length===1&&targetRefs[0][1]===list[1],'App native target does not reference its configuration list.');
  const configs=[...list[2].matchAll(/^\t\t\t\t([A-F0-9]{24}) \/\* (Debug|Release) \*\/,\r?$/gm)];
  requireMatch(configs.length===2&&new Set(configs.map(m=>m[2])).size===2&&new Set(configs.map(m=>m[1])).size===2,'Expected App Debug and Release configurations.');
  const all=[...project.matchAll(/^\s*MARKETING_VERSION\s*=/gm)];
  requireMatch(all.length===2,'Unexpected number of MARKETING_VERSION settings.');
  let updated=project;
  for(const [,id,name] of configs){
    const re=new RegExp('^\\t\\t'+id+' /\\* '+name+' \\*/ = \\{\\r?\\n([\\s\\S]*?)^\\t\\t\\};\\r?$','gm');
    const blocks=[...updated.matchAll(re)];
    requireMatch(blocks.length===1,'Expected exactly one App '+name+' build configuration.');
    const body=blocks[0][1];
    requireMatch(/^\t\t\tisa = XCBuildConfiguration;\r?$/m.test(body)&&/^\t\t\tname = (Debug|Release);\r?$/m.test(body)&&body.includes('name = '+name+';'),'Unexpected App build configuration structure.');
    requireMatch(/^\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = ro\.denhau\.hau;\r?$/m.test(body),'Unexpected App bundle identifier.');
    const marketing=/^(\t\t\t\tMARKETING_VERSION = )\d+\.\d+(?:\.\d+)?(;\r?)$/gm;
    requireMatch([...body.matchAll(marketing)].length===1,'Missing or unexpected App '+name+' marketing version.');
    const newBody=body.replace(marketing,(_m,prefix,suffix)=>prefix+version+suffix);
    const original=blocks[0][0];
    updated=updated.slice(0,blocks[0].index)+original.replace(body,()=>newBody)+updated.slice(blocks[0].index+original.length);
  }
  return updated;
}

function main(){
  const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
  const file=path.join(root,'ios','App','App.xcodeproj','project.pbxproj');
  const st=fs.lstatSync(file);
  requireMatch(st.isFile()&&!st.isSymbolicLink(),'Expected regular Xcode project file.');
  const before=fs.readFileSync(file,'utf8');
  const after=syncMarketingVersion(before,pkg.version);
  if(after===before){
    console.log('iOS marketing version already '+pkg.version);
    return;
  }
  const tmp=file+'.sync-'+randomUUID();
  let created=false;
  try{
    const fd=fs.openSync(tmp,'wx',st.mode&0o777);
    created=true;
    try{fs.writeFileSync(fd,after,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    fs.renameSync(tmp,file);
    created=false;
  }finally{if(created)fs.unlinkSync(tmp);}
  console.log('iOS marketing version aligned to '+pkg.version+' (build number unchanged)');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{main();}catch(e){console.error(e.message);process.exitCode=1;}
}
