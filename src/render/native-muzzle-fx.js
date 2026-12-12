import {getSpriteAttachment} from './sprites.js';
import {SYS} from '../data/system.js';
/** Resolve only after this frame's body was actually composed. */
export function tagNativeMuzzle(p,f,frame,dx=0,dy=0){
 p.nativeMuzzle={side:f.side,frame,sf:f.sf,face:f.face,action:'golpe-'+f.moveKey+(f.move?.isTurbo?'-turbo':''),dx,dy,settled:false};
}
export function resolveNativeMuzzle(p,st){
 const request=p.nativeMuzzle;if(!request||request.settled)return;
 request.settled=true;
 const f=st.f[request.side];
 if(!f||st.frame!==request.frame||f.sf!==request.sf||f.face!==request.face||f.state!=='attack')return;
 const point=getSpriteAttachment(f,'muzzle',request.action);
 if(!point)return; // late decode and absent calibration retain the entire old origin
 p.x=f.x+(point.x+request.dx)*f.face;p.y=SYS.GROUND_Y-f.y+point.y+request.dy;
}
