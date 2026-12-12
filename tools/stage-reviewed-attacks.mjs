// Isolated combat-review opt-in only. Final acceptance uses the real importer.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
import {validateHeroActionTiming,validateHeroArtUnits} from './lib/hero-art-delivery.mjs';
import {ALL} from '../src/data/characters/index.js';
const arg=n=>process.argv.find(s=>s.startsWith('--'+n+'='))?.slice(n.length+3);
const source=arg('source'),out=arg('out'),reviewFile=arg('review');if(!source||!out||!reviewFile)throw Error('Required: --source --out --review');
const review=JSON.parse(fs.readFileSync(reviewFile)),previous=JSON.parse(fs.readFileSync('production/sprites/heroes-hd12-manifest.json')).actions;
const postureOption=arg('allow-postures');if(postureOption&&postureOption!=='agachar')throw Error('Only explicit --allow-postures=agachar is supported.');
const hash=b=>createHash('sha256').update(b).digest('hex'),staged=[];
for(const accepted of review.actions){
 const {character,direction,action}=accepted;if(!['majis','chapuh','dney'].includes(character)||!['right','left'].includes(direction)||(!/^golpe-[a-zA-Z0-9-]+$/.test(action)&&!(postureOption==='agachar'&&action==='agachar'))||action==='golpe-5L')throw Error('Invalid new attack');
 if(accepted.staticAnatomy!=='pass'||!accepted.evidence)throw Error('Static review is required before combat staging.');
 const manifest=JSON.parse(fs.readFileSync(path.join(source,character,'manifest.json'))),item=manifest.inventory.find(x=>x.direction===direction&&x.action===action);
 if(item?.status!=='candidate-needs-visual-review'||accepted.sourceSha256!==item.sourceSha256||accepted.webpSha256!==item.webpSha256)throw Error('Stale/missing candidate review');
 if(manifest.fixedScale!==.88||manifest.cell.join()!=='768,768'||manifest.foot.join()!=='384,700'||item.frames?.length!==12||new Set(item.frames.map(f=>f.sha256)).size!==12)throw Error('Incompatible native unit/drawings');
 const key=action.slice(6).replace(/-turbo$/,''),base=ALL[character].moves[key],move=action.endsWith('-turbo')?base?.turbo:base;
 const errors=validateHeroActionTiming(accepted,move);if(errors.length)throw Error(action+': '+errors.join(' '));
 const attachments=item.frames.some(f=>f.attachments)?item.frames.map(f=>f.attachments||{}):undefined;
 if(attachments&&accepted.attachmentReview!=='pass')throw Error('Attachments are not reviewed.');
 const pack=character+'-hd12'+(direction==='left'?'-esquerda':'');
 const record={...accepted,pack,attachments,exportScale:.88,cell:[768,768],foot:[384,700]};
 const files=[['.png','pngSha256'],['.webp','webpSha256'],['__first-','firstSha256']].map(([suffix,field])=>{const file=suffix==='__first-'?'__first-'+action+'.webp':action+suffix;const bytes=fs.readFileSync(path.join(source,character,direction,file));if(hash(bytes)!==item[field])throw Error('Changed delivery '+file);return{file,bytes};});
 staged.push({record,files,manifest,item});
}
const records=previous.filter(old=>!staged.some(({record:r})=>r.character===old.character&&r.direction===old.direction&&r.action===old.action)).concat(staged.map(x=>x.record));
const errors=validateHeroArtUnits(records);if(errors.length)throw Error(errors.join(' '));
const library={};for(const r of records){library[r.character]??={};library[r.character][r.action]??={};library[r.character][r.action][r.direction]={pack:r.pack,runtimeScale:r.runtimeScale,cycleFrames:r.cycleFrames,timeline:r.timeline,timingMode:r.timingMode,...(r.attachments?{attachments:r.attachments}:{})};}
for(const {record,files,manifest,item}of staged){
 const dst=path.join(out,record.character,record.direction),runtime=path.join('production/sprites/final',record.pack);fs.mkdirSync(dst,{recursive:true});fs.mkdirSync(runtime,{recursive:true});
 for(const {file,bytes}of files){
  // A validated local source can also be the QA output. Preserve its APFS
  // clone rather than rewriting the identical source and allocating it again.
  if(path.resolve(source,record.character,record.direction,file)!==path.resolve(dst,file))fs.writeFileSync(path.join(dst,file),bytes);
  if(file.endsWith('.webp'))fs.writeFileSync(path.join(runtime,file),bytes);
 }
 const mp=path.join(out,record.character,'manifest.json'),existing=fs.existsSync(mp)?JSON.parse(fs.readFileSync(mp)): {...manifest,inventory:[]};existing.inventory=existing.inventory.filter(x=>!(x.direction===item.direction&&x.action===item.action)).concat(item);fs.writeFileSync(mp,JSON.stringify(existing,null,2)+'\n');
}
fs.writeFileSync('src/data/hero-art-actions.js','// QA ONLY: reviewed static candidates; combat acceptance pending.\nexport const HERO_ART_ACTIONS = '+JSON.stringify(library,null,2)+';\n');
console.log(JSON.stringify({staged:staged.length,previousApproved:previous.length,officialManifestUnchanged:true}));
