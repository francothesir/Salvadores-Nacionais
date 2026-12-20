import { CHAPUH_ART_CROPS } from '../data/chapuh-art.js';
import {drawSpriteLayer,getDrawnAuthoredAction,getSpriteAttachment} from './sprites.js';

/** Follow only calibrated nozzles of the whole native sample actually drawn. */
export function authoredSprayState(f){
 if(f.ch.id!=='chapuh'||f.state!=='attack')return null;
 const action='golpe-'+f.moveKey+(f.move.isTurbo?'-turbo':''),sample=getDrawnAuthoredAction(f,action);
 if(!sample?.item.attachments?.some(points=>points.nozzle))return null;
 const hit=f.move.hits.find(h=>f.sf>=h.from&&f.sf<=h.to);
 const expected=sample.item.timeline?.sfToDrawing?.[f.sf];
 return {active:!!hit&&sample.index===expected,box:hit?.box,
   progress:hit ? (f.sf-hit.from)/(hit.to-hit.from+1) : 0, nozzle:getSpriteAttachment(f,'nozzle',action)};
}

// Anchor the complete four-frame plume to the can, even on a crouched or
// left-facing pose. The leading edge follows the active hit, not the body cell.
export function drawAuthoredSprayFx(c,f){
 const state=authoredSprayState(f);if(!state)return false;
 if(!state.active)return true;
 if(!state.nozzle)return false;
 const {box:b,nozzle:p}=state,edge=b.x+b.w,cy=-(b.y+b.h/2),maxRadius=Math.min(18,b.h*.18);
 const dx=edge-p.x,dy=cy-p.y;
 if(dx<=0)return false;
 const length=Math.hypot(dx,dy);
 c.save();
 c.translate(p.x,p.y);
 c.rotate(Math.atan2(dy,dx));
 const painted=drawSpriteLayer(c,'chapuh-fx','fx-spray-preto',Math.min(3,1+Math.floor(state.progress*3)),{
   x:0,y:0,w:length,h:Math.max(b.h,length*.54),anchor:'left',crop:CHAPUH_ART_CROPS['fx-spray-preto'],
 });
 c.restore();
 if(painted)return true;
 // Unbundled pose guides can run without the FX pack.
 c.save();
 for(let k=0;k<16;k++){
  const t=k/15,r=2+(maxRadius-2)*t,x=p.x+t*Math.max(0,edge-p.x-maxRadius);
  const target=p.y+(cy-p.y)*t+Math.cos(k*5+f.sf*.5)*b.h*.12*t;
  const y=target; // nozzle can sit just above the damage box; do not detach the mist from it
  c.fillStyle=`rgba(14,10,16,${.9-t*.4})`;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 }
 c.restore();return true;
}
