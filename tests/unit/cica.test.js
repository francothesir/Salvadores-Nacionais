import {readFile} from 'node:fs/promises';
import {createMotionPreview} from '../../tools/lib/motion-preview.mjs';
import {drawCicaAttack,drawCicaMic} from '../../src/render/cica-art.js';
import {createCombatFoley} from '../../src/ui/combat-foley.js';
import {SYS} from '../../src/data/system.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../../src/core/match.js';
import {EMPTY_INPUT} from '../../src/core/input.js';
import {ALL,HEROES} from '../../src/data/characters/index.js';
import {animFor,STATE_ANIMS,FOOT} from '../../src/render/anim.js';
import {spriteProgress} from '../../src/render/sprite-timing.js';
import {spriteOptions} from '../../src/render/sprite-profiles.js';
import {throwArtProfile} from '../../src/render/throw-art-profiles.js';
import sharp from 'sharp';

const ch=ALL.cica;
const commands={
  '5L':'L','5M':'M','5H':'H','2L':'dL','2M':'dM','2H':'dH','3H':'dfH','6M':'fM','6H':'fH',
  jL:'L',jM:'M',jH:'H',throw:'T',blindado:'GH','5S':'S','2S':'dS','6S':'fS','4S':'bS',
  c1:'f bL',c2:'d fM',SA1:'dX',SA3:'X'
};
test('Ciça cobre os comandos comuns e usa o perfil correto no agarrão',()=>{
 const shared=Object.keys(HEROES[0].moves).filter(k=>HEROES.filter(h=>h!==ch).every(h=>h.moves[k]));
 assert.deepEqual(Object.keys(ch.moves).sort(),[...shared,'6H'].sort());
 assert.equal(throwArtProfile({ch,face:1}).frames,6);
});
for(const side of [0,1])for(const [key,cmd] of Object.entries(commands)){
 test('Ciça P'+(side+1)+' '+key,()=>{
  const st=createMatch({chars:side?[ALL.belga,ch]:[ch,ALL.belga],seed:12});
  st.phase='fight';
  const a=st.f[side],b=st.f[1-side];
  a.x=1300; b.x=a.x+a.face*(key==='throw'?120:180); a.super=3000;
  if(key.startsWith('j')){a.y=108;a.vy=4;a.state='air'}
  const triggers=cmd.split(' ');
  let started=false,hits=0;
  for(let i=0;i<185;i++){
    const s=triggers[i]||'', raw={...EMPTY_INPUT,x:a.face*(s.includes('f')?1:s.includes('b')?-1:0),y:s.includes('d')?-1:0};
    for(const k of s)if('LMHSGTX'.includes(k))raw[k]=1;
    if(side)step(st,EMPTY_INPUT,raw);else step(st,raw,EMPTY_INPUT);
    if(a.state==='attack'){
      assert.equal(a.moveKey,key);
      started=true;
      const anim=animFor(a,st.frame);
      assert.equal(anim.name,'golpe-'+key);
      const cell=Math.floor(spriteProgress(a,anim)*6);
      assert.ok(cell>=0 && cell<6);
      const index=a.move.hits.findIndex(h=>a.sf>=h.from&&a.sf<=h.to);
      if(index!==-1)assert.equal(cell,ch.spriteHitFrames[key]?.[index]??3);
    }
    hits+=st.events.filter(e=>e.t==='hit'&&e.side===side).length;
  }
  assert.ok(started);
  assert.ok(b.hp<b.maxHp,'sem dano');
  if(key==='SA3')assert.equal(hits,5);
  if(key==='c1')assert.equal(hits,2);
  if(key==='SA1')assert.equal(hits,3);
 });
}
test('42 tiras, 256 células RGBA, sem cortes e com base comum',async()=>{
 const {frames:baseFrames,cellSize:w}=spriteOptions('cica',HEROES);
 const actions=[...Object.keys(STATE_ANIMS),...Object.values(ch.spriteStateVariants),...Object.keys(ch.moves).map(k=>'golpe-'+k)];
 assert.equal(actions.length,42);assert.equal(baseFrames,6);
 for(const action of actions){
  const frames=action==='andar'?10:baseFrames;
  const path='production/sprites/final/cica/'+action+'.webp';
  const poster=await readFile('production/sprites/final/cica/__first-'+action+'.webp');
  const expected=await createMotionPreview(await readFile(path));
  assert.equal(expected.cell,128);
  assert.equal(expected.frames,frames);
  assert.ok(poster.equals(expected.bytes),action+' deve usar a prévia oficial do site');
  const {data,info}=await sharp(path).extractChannel('alpha').raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,frames*w);assert.equal(info.height,w);
  for(let frame=0;frame<frames;frame++){
   let bottom=0,top=w;
   for(let y=0;y<w;y++){
     const start=(y*frames+frame)*w;
     if(data[start]||data[start+w-1])assert.fail(action+' lateral');
     if(data.subarray(start,start+w).some(a=>a>96)){bottom=y;top=Math.min(top,y)}
   }
   assert.ok(top>0&&top<bottom,action);
   assert.ok(Math.abs(bottom-FOOT.y*w)<3,action+' pé '+bottom);
  }
 }
});

test('Recuperações para frente e para trás percorrem seis desenhos na direção correta',()=>{
  for(const rollDir of [-1,1]){
    const frames=new Set();
    for(let sf=0;sf<SYS.TECH_ROLL.frames;sf++){
      const f={ch,state:'techroll',sf,rollDir};
      const anim=animFor(f,sf);
      assert.equal(anim.name,rollDir<0?'recuperacao-rolamento-tras':'recuperacao-rolamento');
      frames.add(Math.floor(spriteProgress(f,anim)*6));
    }
    assert.deepEqual([...frames],[0,1,2,3,4,5]);
  }
});

test('O kit de efeitos tem seis células visíveis por tira e cabe no cache',async()=>{
  const opts=spriteOptions('cica-fx',HEROES);
  assert.equal(opts.frames,6);
  assert.ok(opts.warmupNames.length<=opts.maxDecoded);
  for(const name of ['fumaca','petalas','microfone','beat']){
    assert.ok(opts.warmupNames.includes(name));
    const strip=sharp('production/sprites/final/cica-fx/'+name+'.webp');
    const {width,height,hasAlpha}=await strip.metadata();
    assert.deepEqual([width,height,hasAlpha],[3000,500,true]);
    for(let i=0;i<6;i++){
      const pixels=await strip.clone().extract({left:i*500,top:0,width:500,height:500}).extractChannel('alpha').raw().toBuffer();
      assert.ok(pixels.some(x=>x>96),name);
    }
  }
});

test('Efeitos acompanham todos os acertos e disparos, inclusive turbo e carregamento inicial',()=>{
  let strokes=0,depth=0;
  const check=(...args)=>assert.ok(args.every(Number.isFinite));
  const c={globalAlpha:1,save(){depth++},restore(){depth--},translate:check,rotate:check,scale:check,
    lineTo:check,moveTo:check,beginPath:check,closePath:check,arc:check,fillRect:check,
    stroke(){strokes++},fill(){strokes++}};
  for(const [moveKey,base] of Object.entries(ch.moves)){
    for(const move of [base,base.turbo].filter(Boolean)){
      const f={state:'attack',ch,move,moveKey,sf:0};
      strokes=0;
      drawCicaAttack(c,f);
      assert.equal(strokes,0);
      for(const sf of [...move.hits.map(h=>h.from),...move.spawn.map(s=>s.at)]){
        strokes=0;
        assert.ok(drawCicaAttack(c,{...f,sf}));
        assert.ok(strokes>0,moveKey);
        assert.equal(depth,0);
      }
    }
  }
  strokes=0;
  drawCicaMic(c,7);
  assert.ok(strokes>0);
});

test('O som do extintor exige contato e respeita o lado da Ciça',()=>{
  const st=createMatch({chars:[ALL.franco,ch],seed:7});
  st.phase='fight';
  const cues=createCombatFoley();
  for(const key of ['5S','2S']){
    st.events=[{t:'move',key,side:1}];
    assert.deepEqual(cues(st,'training'),[]);
    st.events=[{t:'hit',key,side:1,power:'S',combo:1}];
    const result=cues(st,'training');
    assert.equal(result.length,1);
    assert.equal(result[0].clip,'spray');
    assert.equal(result[0].side,1);
    st.events[0].side=0;
    assert.match(cues(st,'training')[0].clip,/^impact-/);
  }
});

test('Extintor em pé, jato baixo e gancho têm posturas e funções independentes',()=>{
 const moves=ch.moves;
 assert.equal(moves['5S'].crouch,false);
 assert.equal(moves['2S'].crouch,true);
 assert.equal(moves['2S'].hits[0].guard,'low');
 assert.ok(moves['5S'].hits[0].box.y>moves['2S'].hits[0].box.h);
 assert.ok(moves['4S'].cancel.includes('jump'));
 assert.ok(moves['4S'].hits[0].launch[1]>=20);
 assert.equal(moves['6H'].name,'Chuva de Rosas');
});

for(const side of [0,1])for(const [key,input,kinds] of [
 ['6S',{S:1,x:1},['extintor']],
 ['SA1',{X:1,y:-1},['cozido','cozido','cozido']],
 ['SA3',{X:1},[null,null,null,null,'extintor']]
]){
 test('Ciça P'+(side+1)+' '+key+' confirma sequência e arte dos disparos a distância',()=>{
  const st=createMatch({chars:side?[ALL.franco,ch]:[ch,ALL.franco],seed:7});
  st.phase='fight';
  const a=st.f[side],b=st.f[1-side];
  a.super=3000;a.x=1300;b.x=a.x+500*a.face;
  const hits=[],shots=[];
  for(let tick=0;tick<185;tick++){
   const cmd=tick===0?{...input,x:(input.x||0)*a.face}:{};
   if(side)step(st,{},cmd);else step(st,cmd,{});
   for(const e of st.events){
    if(e.t==='hit')hits.push([e.kind??null,e.combo]);
    if(e.t==='spawn'){
     const index=shots.length;
     assert.equal(a.moveKey,key);
     assert.equal(Math.floor(spriteProgress(a,animFor(a,st.frame))*6),ch.spriteSpawnFrames[key][index]);
     shots.push(e.kind);
    }
   }
  }
  assert.deepEqual(shots,kinds.filter(Boolean));
  assert.deepEqual(hits,kinds.map((kind,i)=>[kind,i+1]));
 });
}
