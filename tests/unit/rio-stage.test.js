import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {STAGES,CHAPTER_STAGES,validStage,encounterStage} from '../../src/data/stages.js';
import {stageCard,stageConfirm,STAGE_COLUMNS} from '../../src/ui/stage-select.js';
import {setup} from '../helpers/inert-app.js';
const press=(app,devices,key='ok')=>{devices.pressed[key]=true;app.tick();};
test('Rio is selectable in all free modes and never replaces a campaign chapter',()=>{
 assert.equal(STAGES.length,8);assert.equal(CHAPTER_STAGES.length,7);assert.ok(validStage('rio'));
 for(const mode of ['versus','vs2','training'])assert.equal(encounterStage({mode,stageId:'rio'}),'rio');
 for(let chapter=0;chapter<7;chapter++)assert.equal(encounterStage({mode:'story',story:{chapter},stageId:'rio'}),CHAPTER_STAGES[chapter]);
 assert.equal(validStage('bad'),false);
});
test('all nine map cards fit and vertical keyboard navigation follows the actual grid',t=>{
 const boxes=Array.from({length:STAGES.length+1},(_,i)=>stageCard(i));
 for(let i=0;i<boxes.length;i++){
  const a=boxes[i];assert.ok(a.x>=0&&a.x+a.w<960&&a.y>=195&&a.y+a.h<stageConfirm.y);
  for(const b of boxes.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
 }
 const {app,devices}=setup(t);Object.assign(app,{mode:'training',screen:'selectStage',stageCur:0});
 press(app,devices,'down');assert.equal(app.stageCur,STAGE_COLUMNS);
 press(app,devices,'up');assert.equal(app.stageCur,0);
 app.stageCur=STAGES.findIndex(s=>s.id==='rio');app.pickFoe();press(app,devices);
 assert.equal(app.screen,'vs');assert.equal(app.stageId,'rio');
 app.startFight();assert.equal(encounterStage(app),'rio');
 app.screen='result';app.cur=0;press(app,devices);assert.equal(encounterStage(app),'rio');
});
test('Rio art manifest matches exported files and leaves the fighter foot line on the mosaic',()=>{
 const dir='production/stages/rio',p=JSON.parse(readFileSync(join(dir,'manifest.json')));
 assert.equal(p.world.width,2600);assert.equal(p.world.feetY,930);assert.equal(p.ground.y+p.ground.height,1080);
 assert.ok(p.ground.y<p.world.feetY);assert.equal(p.ground.projection,'flat');
 const street=p.layers.find(layer=>layer.asset==='fundo');
 assert.equal(street.height,p.ground.y);assert.equal(street.factor,p.ground.factor);
 assert.equal(p.layers[0].asset,'ceu');assert.ok(p.essential.includes('ceu'));
 assert.equal(p.layers[0].factor,0);assert.equal(p.art.skyExtension.method,'independent-painted-sky');
 assert.equal(p.art.skyExtension.crop[0],0);assert.equal(p.art.skyExtension.crop[1],0);
 assert.ok(p.art.skyExtension.crop[2]>=1500&&p.art.skyExtension.crop[3]>=700,'use full painted sky instead of enlarging a narrow strip');
 for(const [key,a]of Object.entries(p.assets)){
  const path=join(dir,a.path);assert.ok(existsSync(path),key);
  const bytes=readFileSync(path);assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256,key);
 }
});

test('Rio floor covers the complete aerial mobile viewport without changing the canvas transform',async()=>{
 const {drawFloorOverscan}=await import('../../src/render/stage-viewport.js');
 let transform={sx:1,sy:1,tx:0,ty:0};const stack=[],ranges=[];
 const c={save(){stack.push({...transform});},restore(){transform=stack.pop();},beginPath(){},rect(){},clip(){},
  translate(x,y){transform.tx+=x*transform.sx;transform.ty+=y*transform.sy;},
  scale(x,y){transform.sx*=x;transform.sy*=y;},
  drawImage(_image,_x,y,_width,height){const top=transform.ty+y*transform.sy,bottom=top+height*transform.sy;ranges.push([Math.min(top,bottom),Math.max(top,bottom)]);}};
 drawFloorOverscan(c,{},0,810,2600,270,{width:1920,bottom:1536});
 ranges.sort((a,b)=>a[0]-b[0]);let covered=810;
 for(const [top,bottom]of ranges){assert.ok(top<=covered,'no gap before floor segment');covered=Math.max(covered,bottom);}
 assert.ok(covered>=1536,'the second extension must cover the deepest camera');
 assert.deepEqual(transform,{sx:1,sy:1,tx:0,ty:0});assert.equal(stack.length,0);
});
