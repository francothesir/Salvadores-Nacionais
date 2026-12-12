import {getDrawnAuthoredAction,getSpriteAttachment} from './sprites.js';

/** Optical origin belongs to the exact native drawing; core owns all pulses. */
export function authoredLaserState(f){
 if(f.ch.id!=='dney'||f.state!=='attack'||f.moveKey!=='SA3')return null;
 const sample=getDrawnAuthoredAction(f,'golpe-SA3'),eyes=getSpriteAttachment(f,'eyes','golpe-SA3');
 if(!sample||!eyes)return null;
 const hits=f.move.hits,hit=hits.find(h=>f.sf>=h.from&&f.sf<=h.to);
 const expected=sample.item.timeline?.sfToDrawing?.[f.sf];
 const first=hits[0].from,last=hits.at(-1).to;
 return{eyes,active:!!hit&&sample.index===expected,box:hit?.box,edge:hit?hit.box.x+hit.box.w:null,
  glow:f.sf<first?Math.min(1,(f.sf+1)/first):f.sf<=last?1:Math.max(0,1-(f.sf-last)/6)};
}

/** Existing red/white laser palette, one observed eye and no invented far pupil. */
export function drawAuthoredLaserFx(c,f){
 const state=authoredLaserState(f);if(!state)return false;
 const {eyes,active,box,edge,glow}=state;c.save();
 if(glow>0){c.fillStyle=`rgba(255,28,50,${.32*glow})`;c.beginPath();c.arc(eyes.x,eyes.y,12*glow,0,Math.PI*2);c.fill();
  c.fillStyle='#ff3045';c.beginPath();c.arc(eyes.x,eyes.y,Math.max(2,4*glow),0,Math.PI*2);c.fill();}
 if(active){
  // The inherited attack also reaches crouching opponents. Its visible energy
  // must occupy that real band, instead of showing a thin ray above a block.
  const top=-(box.y+box.h),bottom=-box.y,start=Math.max(box.x,eyes.x+24);
  c.save();c.globalAlpha=(c.globalAlpha??1)*.14;c.fillStyle='#ff3045';
  c.beginPath();c.moveTo(eyes.x,eyes.y);c.lineTo(start,top);c.lineTo(edge,top);
  c.lineTo(edge,bottom);c.lineTo(start,bottom);c.closePath();c.fill();c.restore();
  c.lineCap='butt';for(const [width,color]of [[16,'rgba(255,28,50,.22)'],[8,'#ff3045'],[3,'#fff8ee']]){
  c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(eyes.x,eyes.y);c.lineTo(edge,eyes.y);c.stroke();}}
 c.restore();return true;
}
