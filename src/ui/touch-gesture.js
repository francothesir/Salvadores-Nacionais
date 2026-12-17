// A captured thumb keeps its own reference frame while the page layout moves.
const coordinates=(point,screen)=>({x:screen?point.screenX:point.clientX,y:screen?point.screenY:point.clientY});
export function createPadGesture(bounds,point,orientation){
 const screen=Number.isFinite(point.screenX)&&Number.isFinite(point.screenY)&&(point.screenX!==0||point.screenY!==0);
 return {rx:bounds.width/2,ry:bounds.height/2,
  dx:(point.clientX-bounds.left-bounds.width/2)/(bounds.width/2),
  dy:(point.clientY-bounds.top-bounds.height/2)/(bounds.height/2),
  screen,point:coordinates(point,screen),orientation,rebase:false};
}
export function resizePadGesture(gesture,orientation){
 if(!gesture)return;
 // Rotation changes the coordinate axes. Without screen coordinates, safely
 // re-anchor on a resize rather than interpreting viewport motion as a drag.
 if(gesture.orientation!==orientation||!gesture.screen)gesture.rebase=true;
 gesture.orientation=orientation;
}
export function movePadGesture(gesture,point){
 const next=coordinates(point,gesture.screen);
 if(!gesture.rebase){
  gesture.dx+=(next.x-gesture.point.x)/gesture.rx;
  gesture.dy+=(next.y-gesture.point.y)/gesture.ry;
 }
 gesture.rebase=false;gesture.point=next;
 return {dx:gesture.dx,dy:gesture.dy};
}
