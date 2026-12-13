// Technical delivery derivative: same approved cells/alpha, smaller resolution.
// Existing atlases are read only. Even inherited preview hardlinks are replaced
// atomically; this tool never truncates a master or another checkout's file.
import sharp from 'sharp';
import {tmpdir} from 'node:os';
import {readFile,writeFile,readdir,stat,rename,unlink,mkdir,link} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {HEROES,BOSSES} from '../src/data/characters/index.js';
import {HERO_ART_ACTIONS} from '../src/data/hero-art-actions.js';
import {FIGHTER_EXCLUSIVE_ART} from '../src/data/fighter-exclusive-art.js';
import {characterSpriteBases} from '../src/render/sprite-pack-ids.js';
import {createMotionPreview,motionPreviewCacheKey,motionPreviewRecipe,motionPreviewRecipeKey,motionPreviewFrames,MOTION_PREVIEW_VERSION} from './lib/motion-preview.mjs';

const root=resolve(process.argv[2]||'.'),side=Number(process.env.PREVIEW_CELL||128);
const cache=resolve(process.env.PREVIEW_CACHE_DIR||join(tmpdir(),'sn-18points-motion-preview-cache'));
const delivery=join(root,'production/sprites/preview-delivery-18points');
await mkdir(cache,{recursive:true});await mkdir(delivery,{recursive:true});
if(!Number.isInteger(side)||side<64||side>192)throw Error('PREVIEW_CELL must be 64..192.');
const packs=new Set([...HEROES,...BOSSES].flatMap(characterSpriteBases));
for(const acts of Object.values(HERO_ART_ACTIONS))for(const facings of Object.values(acts))for(const item of Object.values(facings))packs.add(item.pack);
for(const acts of Object.values(FIGHTER_EXCLUSIVE_ART))for(const item of Object.values(acts))packs.add(item.pack);
const rows=[];
for(const pack of packs){
 const dir=join(root,'production/sprites/final',pack);
 const files=await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
 for(const file of files){
  if(!/\.(webp|png)$/.test(file)||file.startsWith('__first-'))continue;
  const name=file.replace(/\.(webp|png)$/,'');
  // Effects embedded in a legacy body folder keep their existing lazy path.
  if(!['parado','andar','andar-tras','correr','agachar','pulo','recuo','escape-agarrao','recuperacao-rolamento','recuperacao-rolamento-tras','defesa-em-pe','defesa-agachado','defesa-no-ar','dano-alto','dano-baixo','dano-no-ar','caido','levantar','tonto','tonto-colapso','vitoria','embarcar','encurralado','transformacao','reacao-emocional'].includes(name)&&!name.startsWith('golpe-'))continue;
  const source=join(dir,file),original=await readFile(source),meta=await sharp(original).metadata(),frames=motionPreviewFrames(meta);
  const target=join(dir,'__first-'+name+'.webp'),tmp=target+'.18points-tmp';
  const sourceSha256=createHash('sha256').update(original).digest('hex');
  const cacheFile=join(cache,motionPreviewCacheKey(sourceSha256,side)+'.webp');
  let bytes;
  try {
   bytes=await readFile(cacheFile);
  }catch(e){if(e.code!=='ENOENT')throw e;}
  if(!bytes){
   bytes=(await createMotionPreview(original,{side})).bytes;
   await writeFile(cacheFile,bytes);
  }
  await unlink(tmp).catch(()=>{});
  try { await link(cacheFile,tmp); } catch { await writeFile(tmp,bytes); }
  await rename(tmp,target);
  // An older PNG with the same logical name must not supersede this derivative.
  await unlink(join(dir,'__first-'+name+'.png')).catch(e=>{if(e.code!=='ENOENT')throw e;});
  rows.push({pack,name,frames,cell:side,path:target.slice(root.length+1),bytes:bytes.length,sourceSha256,sha256:createHash('sha256').update(bytes).digest('hex'),recipeKey:motionPreviewRecipeKey(side)});
 }
 await writeFile(join(delivery,'progress.json'),JSON.stringify({rows},null,2));
 console.log('Previews',pack,rows.length);
}
const total=rows.reduce((n,r)=>n+r.bytes,0),decodedByPack={};for(const r of rows)decodedByPack[r.pack]=(decodedByPack[r.pack]||0)+r.frames*side*side*4;
await writeFile(join(delivery,'manifest.json'),JSON.stringify({version:MOTION_PREVIEW_VERSION,recipe:motionPreviewRecipe(side),recipeKey:motionPreviewRecipeKey(side),description:'Complete source animation at bounded cell resolution; temporary presentation while full atlas loads. Source artwork and simulation timing unchanged.',cell:side,files:rows.length,bytes:total,estimatedDecodedRgbaBytesByPack:decodedByPack,rows},null,2));
console.log(JSON.stringify({files:rows.length,bytes:total,cell:side}));
