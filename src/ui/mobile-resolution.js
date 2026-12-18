const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const quantize=(n,step)=>Math.max(step,Math.round(n/step)*step);
/** Apply quality AFTER the native-size floor, so every level saves pixels.
 * CSS geometry, native HUD and the 60 Hz simulation remain independent.
 */
export function mobileBackingSize(width,height,{dpr=1,scale=1,portrait=false}={}) {
  const density=Math.min(Number(dpr)||1,2),quality=clamp(Number(scale)||1,.5,1);
  let nativeWidth,nativeHeight,backingWidth,backingHeight;
  if(portrait){
    nativeWidth=clamp(quantize(width*density,16),768,1280);
    nativeHeight=nativeWidth*9/16;
    backingWidth=quantize(nativeWidth*quality,16);
    backingHeight=backingWidth*9/16;
  }else{
    const nativePixels=clamp(height*density,320,1080);
    nativeHeight=quantize(nativePixels,8);
    nativeWidth=Math.ceil(nativeHeight*width/height);
    backingHeight=quantize(nativePixels*quality,8);
    backingWidth=Math.max(1,Math.ceil(backingHeight*width/height));
  }
  return {width:backingWidth,height:backingHeight,nativeWidth,nativeHeight,
    requestedScale:quality,effectiveScale:backingHeight/nativeHeight,
    pixels:backingWidth*backingHeight};
}
