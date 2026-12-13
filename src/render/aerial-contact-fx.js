import {hurtbox,worldBox,overlap} from '../core/fighter.js';
import {SYS} from '../data/system.js';
const heroes=new Set(['majis','chapuh','dney']);
/** Particles use the world intersection already responsible for the strike.
 * The simulation's event and every combat value remain untouched.
 */
export function aerialContactFxEvent(event,st){
 if(event.contact&&['hit','block','parry','perfect','armor'].includes(event.t))return{...event,x:event.contact.x,y:event.contact.y};
 if(!['hit','block'].includes(event.t)||event.kind||event.thrown||!Number.isInteger(event.side))return event;
 const attackSide=event.t==='hit'?event.side:1-event.side,att=st.f[attackSide],def=st.f[1-attackSide];
 if(!att||!def||!heroes.has(att.ch?.id)||att.state!=='attack'||!att.move?.air||att.y<=0||!['jL','jM','jH'].includes(att.moveKey))return event;
 if(event.t==='hit'?event.key!==att.moveKey:event.power!==att.move.btn)return event;
 let target=worldBox(def,hurtbox(def));
 const hits=att.move.hits.filter(h=>att.sf>=h.from&&att.sf<=h.to);
 let active=hits.map(h=>worldBox(att,h.box)).find(b=>overlap(b,target));
 // A grounded KO raises the victim to y=1 and changes its body to the
 // shorter airborne envelope before FX receives the event. The event still
 // encodes its old ground height. Recover only a uniquely possible high
 // standing contact; never guess a crouching or airborne victim's old pose.
 if(!active&&event.t==='hit'&&def.state==='ko'&&def.y===1&&!event.launch)for(const h of hits){
  const previousY=event.y-Math.min(h.box.y+h.box.h/2,420);
  if(!Number.isFinite(previousY)||Math.abs(previousY)>.001)continue;
  const previous={...def,y:previousY},box=worldBox(att,h.box),standing=worldBox(previous,SYS.BODY.stand);
  if(overlap(box,standing)&&!overlap(box,worldBox(previous,SYS.BODY.crouch))&&!overlap(box,worldBox(previous,SYS.BODY.air))){active=box;target=standing;break;}
 }
 if(!active)return event;
 return{...event,x:(Math.max(active.l,target.l)+Math.min(active.r,target.r))/2,y:(Math.max(active.b,target.b)+Math.min(active.t,target.t))/2};
}
