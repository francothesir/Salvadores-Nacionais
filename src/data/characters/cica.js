import { baseNormals, mv, bx, proj } from '../movekit.js';

// O microfone abre a sequência, as rosas avançam e o jato segura a distância.
const normal = baseNormals();
const mic = (at, y, dmg, last = false) => ({
  at, ...proj({kind:'microfone', x:126, y, w:95, h:48, vx:22, life:60, dmg,
    hitstun:25, push:[35,55], ...(last ? {launch:[9,15], kd:'hard'} : {})})
});
const moves = {
  ...normal,
  '5L': {...normal['5L'], name:'Alô, BH'},
  '5M': {...normal['5M'], name:'Microfonada'},
  '5H': {...normal['5H'], name:'Buquê de Rosas'},
  '2L': {...normal['2L'], name:'Passinho'},
  '2M': {...normal['2M'], name:'Chute Rasteiro'},
  '2H': {...normal['2H'], name:'Gancho do Palco'},
  '6M': {...normal['6M'], name:'Batida de Cima'},
  '5S': mv({name:'Extintor',startup:14,active:9,recovery:20,
    box:bx(55,48,422,134),dmg:780,push:[190,140],anim:['crouch','cast'],tags:['zone'],
    turbo:{startup:11,recovery:17,dmg:940}}),
  '2S': mv({name:'Jato Rasteiro',startup:16,active:8,recovery:23,crouch:true,guard:'low',
    box:bx(35,0,370,125),dmg:670,kd:'soft',anim:['crouch','sweepM'],tags:['low','knockdown']}),
  '6S': mv({name:'Chuva de Rosas',startup:15,active:5,recovery:21,
    box:bx(25,188,230,190),dmg:920,motion:[{from:5,to:15,vx:12}],
    anim:['heavyWind','punchH'],tags:['mid','advance'],turbo:{startup:12,launch:[8,18]}}),
  '4S': mv({name:'Sobe o Som',startup:6,active:8,recovery:27,
    box:bx(5,195,177,340),dmg:1050,launch:[4,31],inv:[{from:1,to:6,type:'strike'}],
    anim:['riseWind','upper'],tags:['antiair','reversal']}),
  c1: mv({name:'Boom Bap',startup:7,active:10,recovery:16,anim:['punchWind','flurry'],
    motion:[{from:2,to:14,vx:5}],tags:['close','pressure'],
    hits:[{from:8,to:10,box:bx(20,250,183,122),dmg:310,push:[28,35]},
          {from:14,to:17,box:bx(20,235,211,110),dmg:540}]}),
  c2: mv({name:'Rosas no Chão',startup:14,active:5,recovery:23,anim:['overWind','overhead'],
    guard:'low',box:bx(10,25,237,124),dmg:820,kd:'hard',tags:['low','knockdown']}),
  SA1: mv({name:'Coro de BH',btn:'X',startup:8,active:16,recovery:26,cost:{super:1000},
    anim:['castWind','cast'],spawn:[mic(8,270,400),mic(15,318,400),mic(22,242,770,true)],
    range:1300,tags:['super','zone']}),
  SA3: mv({name:'Mina Quente',btn:'X',startup:12,active:30,recovery:30,cost:{super:3000},
    inv:[{from:1,to:12,type:'all'}],anim:['crouch','cast'],tags:['super','big'],
    hits:[0,1,2,3,4].map(i=>({from:13+i*6,to:17+i*6,box:bx(10,10,565,270),
      dmg:i===4?1150:520,push:i===4?[200,150]:[16,16],hitstun:26,
      ...(i===4?{launch:[15,24],kd:'hard'}:{})}))}),
};
export default {
  id:'cica',name:'CIÇA',style:'Controle de palco',mechName:'BOOM BAP',
  mechDesc:'Use o microfone de perto. Avance com as rosas ou afaste o rival com o extintor. Frente, trás e Leve encaixam duas batidas.',
  colors:{skin:'#a35d34',top:'#0faea7',bottom:'#352f32',accent:'#ffe547',hair:'#723921',shoe:'#f4efe4'},
  look:{hair:'long',sleeves:'long'},walkF:6.6,walkB:5.1,jumpScale:1,hpScale:1,moves,
  spriteProfile:'six-frame',spriteScale:0.826,spriteAlias:{},spritePending:[],
  spriteWarmupByPack:{cica:{names:['parado','andar','golpe-5L','golpe-5M','golpe-5H','golpe-5S','defesa-em-pe','dano-alto']},'cica-fx':{names:['petalas','fumaca','microfone']}},
  spriteStateVariants:{techrollBack:'recuperacao-rolamento-tras'},
  spriteRecovery:true,spriteStatePhases:true,spriteHurtByPosture:true,spriteLocalCycles:true,
  spritePhasedMoves:Object.keys(moves),spriteHitFrames:{c1:[2,4],SA3:[3,4,3,4,3]},
  spriteHitGapFrames:{SA3:[3,4,3,4]},spriteSpawnFrames:{SA1:[2,3,4]},
  ai:{aggression:.56,block:.5,antiAir:.62,range:'mid'},
  mech:{aiPlan(st,f,o,dist,rnd){
    if(dist>335 && dist<470 && rnd()<.28)return {key:'5S'};
    if(dist<180 && rnd()<.2)return {key:'c1'};
    return null;
  }}
};
