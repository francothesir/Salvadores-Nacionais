import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {readFileSync} from 'node:fs';

async function extents(id,action){
 const {data,info}=await sharp(readFileSync(new URL(`../../production/sprites/final/${id}/${action}.webp`,import.meta.url))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const result=[];for(let i=0;i<6;i++){let top=500,bottom=-1;for(let y=0;y<500;y++)for(let x=0;x<500;x++)if(data[(y*info.width+i*500+x)*4+3]>=128){top=Math.min(top,y);bottom=Math.max(bottom,y);}result.push({top,bottom});}return result;
}
test('revised low poses keep solid soles/cane on the same native ground plane',async()=>{
 for(const [id,action]of [['chupetinha','defesa-agachado'],['pai-fujao','agachar'],['pai-fujao','defesa-agachado']])for(const [i,b]of(await extents(id,action)).entries())assert.ok(b.bottom>=454&&b.bottom<=455,`${id}/${action}/${i}: grounded`);
});
test('Pai crouch lowers continuously rather than jumping upward between drawings2 and3',async()=>{
 const frames=await extents('pai-fujao','agachar');for(let i=1;i<frames.length;i++)assert.ok(frames[i].top>=frames[i-1].top-1,'crouch entry may not reverse vertically');assert.ok(frames.at(-1).top>frames[0].top+80,'the final posture is genuinely lower');
});
test('Rio skyline has real empty sky alpha at its upper edge rather than an opaque rectangular fade',async()=>{
 const image=new URL('../../production/stages/rio/fundo.webp',import.meta.url),meta=await sharp(readFileSync(image)).metadata();assert.equal(meta.hasAlpha,true);
 const {data}=await sharp(readFileSync(image)).extract({left:0,top:0,width:meta.width,height:48}).ensureAlpha().raw().toBuffer({resolveWithObject:true});let maximum=0;for(let i=3;i<data.length;i+=4)maximum=Math.max(maximum,data[i]);assert.ok(maximum<=1,'upper margin belongs to the independent sky (allow one8bit alpha rounding step)');
});
