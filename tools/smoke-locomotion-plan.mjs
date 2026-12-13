import {SYS} from '../src/data/system.js';

/** Synthetic renderer samples with real travel, not an SF-only wall fixture.
 * The clock is measured from the actual sampled positions in physical units;
 * it also retains floating-point boundaries rather than inventing nominal SF.
 */
export function locomotionPlan(ch,action,{frames,face=1,origin=1200,speedScale=1}={}){
 if(!['andar','andar-tras','correr'].includes(action))return null;
 const speed=action==='andar'?ch.walkF:action==='andar-tras'?ch.walkB:SYS.DASH.runSpeed;
 if(!(speed>0&&Number.isInteger(frames)&&frames>0&&[1,-1].includes(face)&&Number.isFinite(speedScale)&&speedScale>=0&&speedScale<=1))throw Error('Invalid locomotion fixture');
 const vx=speed*face*(action==='andar-tras'?-1:1)*speedScale,rows=[];
 let previous=origin,distanceClock=0;
 for(let sf=0;sf<frames;sf++){
  const x=origin+vx*sf;
  if(x<SYS.WALL_PAD||x>SYS.STAGE_W-SYS.WALL_PAD)throw Error('Locomotion fixture leaves the playable stage');
  if(sf)distanceClock+=Math.abs(x-previous)/speed;
  rows.push({sf,x,vx,distanceClock});previous=x;
 }
 return rows;
}
