import {fetchAssetBlob,loadAssetImage} from './asset-loading.js';

const events=[];
export const persistentImageStatus=()=>events.map(event=>({...event}));
const note=event=>{events.push(event);if(events.length>80)events.shift();};

/** Bitmap decode has its own deadline; a late result must not retain GPU memory. */
export function decodePersistentBitmap(blob, options, {timeoutMs=8000,signal}={}) {
  return new Promise((resolve,reject)=>{
    let finished=false;
    const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);};
    const fail=error=>{if(finished)return;finished=true;cleanup();reject(error);};
    const abort=()=>fail(signal.reason||new DOMException('Image loading cancelled','AbortError'));
    const timer=setTimeout(()=>fail(new Error('Bitmap decode timed out')),timeoutMs);
    if(signal?.aborted){abort();return;}
    signal?.addEventListener('abort',abort,{once:true});
    Promise.resolve().then(()=>createImageBitmap(blob,options)).then(bitmap=>{
      if(finished){bitmap.close?.();return;}
      if(!(bitmap.width>0&&bitmap.height>0)){bitmap.close?.();fail(new Error('Empty decoded bitmap'));return;}
      finished=true;cleanup();resolve(bitmap);
    },fail);
  });
}

/** Prefer a persistent off-thread bitmap, retaining bounded HTML-image recovery. */
export async function loadPersistentImage(url,options,request={}) {
  const settings={priority:'background',...request};
  if(typeof createImageBitmap==='function'&&typeof fetch==='function'&&typeof document!=='undefined'){
    try{
      const blob=await fetchAssetBlob(url,settings);
      return await decodePersistentBitmap(blob,options,settings);
    }catch(error){
      if(settings.signal?.aborted)throw error;
      note({url,phase:'bitmap',message:String(error?.message||error),fallback:true});
    }
  }
  const image=await loadAssetImage(url,settings);
  if(!(image.width>0&&image.height>0))throw Error('Empty decoded image: '+url);
  return image;
}
