import sharp from 'sharp';
import {createHash} from 'node:crypto';

export const MOTION_PREVIEW_VERSION=2;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const codecs=()=>Object.fromEntries(['sharp','vips','webp'].map(key=>[key,sharp.versions[key]]));
function validateSide(side){
 if(!Number.isInteger(side)||side<64||side>192)throw Error('Motion preview cell must be an integer in 64..192');
}
export function motionPreviewRecipe(side=128,versions=codecs()){
 validateSide(side);
 return {version:MOTION_PREVIEW_VERSION,input:'full-decoded-rgba8',resize:'lanczos3',intermediate:'resized-rgba8',cell:side,format:'webp',quality:90,alphaQuality:100,effort:3,codecs:{sharp:versions.sharp,vips:versions.vips,webp:versions.webp}};
}
export function motionPreviewRecipeKey(side=128,versions=codecs()){
 return sha(JSON.stringify(motionPreviewRecipe(side,versions)));
}
export function motionPreviewCacheKey(sourceSha256,side=128,versions=codecs()){
 if(!/^[a-f0-9]{64}$/.test(sourceSha256))throw Error('Motion preview source SHA-256 required');
 return `v${MOTION_PREVIEW_VERSION}-${sourceSha256}-${motionPreviewRecipeKey(side,versions)}`;
}
export function motionPreviewFrames(metadata){
 const {width,height,hasAlpha}=metadata,frames=width/height;
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||!Number.isInteger(frames)||frames<1||frames>24||!hasAlpha)throw Error('Invalid motion preview source: horizontal square cells, 1..24 frames and alpha required');
 return frames;
}
export async function createMotionPreview(input,{side=128}={}){
 validateSide(side);
 const frames=motionPreviewFrames(await sharp(input).metadata());
 // Decode the entire master first. WebP shrink-on-load varied between ARM and
 // x64 for 500px cells. Explicit RGBA stages keep Lanczos3 reproducible without
 // tolerances or deriving anything from a distribution RGB transform.
 const source=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const width=side*frames,height=side;
 const resized=await sharp(source.data,{raw:{width:source.info.width,height:source.info.height,channels:4}})
  .resize(width,height,{kernel:'lanczos3'}).ensureAlpha().raw().toBuffer();
 const bytes=await sharp(resized,{raw:{width,height,channels:4}}).webp({quality:90,alphaQuality:100,effort:3}).toBuffer();
 return {bytes,frames,width,height,cell:side,recipe:motionPreviewRecipe(side),recipeKey:motionPreviewRecipeKey(side)};
}
