import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
const root=process.argv[2],out=process.argv[3];
const {ALL}=await import(path.join(root,'src/data/characters/index.js'));
const {HERO_ART_ACTIONS}=await import(path.join(root,'src/data/hero-art-actions.js'));
const {FIGHTER_EXCLUSIVE_ART}=await import(path.join(root,'src/data/fighter-exclusive-art.js'));
const {characterSpriteBases}=await import(path.join(root,'src/render/sprite-pack-ids.js'));
const {spriteOptions}=await import(path.join(root,'src/render/sprite-profiles.js'));
sharp.concurrency(1);sharp.cache({memory:16,items:1,files:0});
const packs=new Set(Object.values(ALL).flatMap(characterSpriteBases));
for(const actions of Object.values(HERO_ART_ACTIONS))for(const sides of Object.values(actions))for(const item of Object.values(sides))packs.add(item.pack);
for(const actions of Object.values(FIGHTER_EXCLUSIVE_ART))for(const item of Object.values(actions))packs.add(item.pack);
const report={characters:Object.keys(ALL),packs:[],summary:{strips:0,frames:0,empty:0,edgeContacts:0,invalid:0},variableFrameCounts:[]};
for(const pack of packs){
 const dir=path.join(root,'production/sprites/final',pack);let files;try{files=await fs.readdir(dir)}catch{continue;}
 const options=spriteOptions(pack,Object.values(ALL)),entry={pack,profile:options,actions:[]};
 for(const file of files.filter(f=>f.endsWith('.webp')&&!f.startsWith('__first-')&&!f.startsWith('fx-'))){
  const {data,info}=await sharp(path.join(dir,file)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const cell=info.height,n=info.width/cell,frames=[];if(!Number.isInteger(n)||n<1)report.summary.invalid++;
  if(n!==options.frames)report.variableFrameCounts.push({pack,action:file.slice(0,-5),frames:n,profileDefault:options.frames});
  for(let k=0;k<n;k++){
   let x0=cell,y0=cell,x1=-1,y1=-1,count=0,edge=0;
   for(let y=0;y<cell;y++)for(let x=0;x<cell;x++)if(data[(y*info.width+k*cell+x)*4+3]>127){count++;x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);if(!x||!y||x===cell-1||y===cell-1)edge++;}
   frames.push({i:k,bbox:count?[x0,y0,x1-x0+1,y1-y0+1]:null,foot:y1,edge});
   report.summary.frames++;if(!count)report.summary.empty++;if(edge)report.summary.edgeContacts++;
  }
  entry.actions.push({action:file.slice(0,-5),cell,frames});report.summary.strips++;
 }
 report.packs.push(entry);console.log(pack,entry.actions.length);await fs.writeFile(out,JSON.stringify(report,null,2));
}
console.log(JSON.stringify(report.summary));
