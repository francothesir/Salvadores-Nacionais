/** Bounded asset transport. No pixel conversion, palettes or simulation state. */
export class AssetLoadError extends Error {
  constructor(message, details={}) { super(message);this.name='AssetLoadError';Object.assign(this,details); }
}
export const assetErrorInfo = error => error ? {message:error.message,code:error.code||'asset-error',url:error.url,status:error.status,attempts:error.attempts} : null;
const problem=(url,code,message,extra={})=>new AssetLoadError(message,{url,code,...extra});
const aborted=(url,signal)=>signal?.reason instanceof AssetLoadError?signal.reason:problem(url,'aborted',signal?.reason?.message||'Asset request cancelled',{retryable:false,cause:signal?.reason});
const urlKey=(url,base)=>{try{return new URL(url,base).href;}catch{return url;}};

export function createAssetLoader({maxConcurrent=6,fetchImpl=(...args)=>globalThis.fetch(...args),imageFactory=()=>new globalThis.Image()}={}) {
  let active=0,backgroundActive=0,sequence=0,urgency=0;const queue=[],history=[];
  const note=event=>{history.push({...event,at:Date.now()});if(history.length>100)history.shift();};
  function pump(){
    while(active<maxConcurrent&&queue.length){
      queue.sort((a,b)=>b.urgent-a.urgent||b.priority-a.priority||a.order-b.order);
      // Keep two network slots available for fighter bodies/previews even while
      // several background scenery requests stall. Small test pools keep one.
      if(queue[0].priority===0&&backgroundActive>=Math.max(1,maxConcurrent-2))break;
      const job=queue.shift();
      if(job.signal?.aborted){job.reject(aborted(job.url,job.signal));continue;}
      job.signal?.removeEventListener('abort',job.cancel);active++;if(!job.priority)backgroundActive++;
      let task;try{task=job.start();}catch(error){task=Promise.reject(error);}
      Promise.resolve(task).then(job.resolve,job.reject).finally(()=>{active--;if(!job.priority)backgroundActive--;pump();});
    }
  }
  function schedule(url,start,signal,priority){return new Promise((resolve,reject)=>{
    if(signal?.aborted){reject(aborted(url,signal));return;}
    const keyBase=globalThis.document?.baseURI;
    const job={url,key:urlKey(url,keyBase),keyBase,start,signal,priority:priority==='background'?0:1,urgent:0,order:++sequence,resolve,reject};
    job.cancel=()=>{const at=queue.indexOf(job);if(at>=0){queue.splice(at,1);reject(aborted(url,signal));}};
    signal?.addEventListener('abort',job.cancel,{once:true});queue.push(job);pump();
  });}
  function deadline(url,run,signal,timeoutMs,onLate){return new Promise((resolve,reject)=>{
    const controller=new AbortController();let settled=false,timer;
    const finish=(error,value)=>{if(settled){if(!error)onLate?.(value);return;}settled=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);error?reject(error):resolve(value);};
    const cancel=()=>{const error=aborted(url,signal);controller.abort(error);finish(error);};
    if(signal?.aborted){cancel();return;}signal?.addEventListener('abort',cancel,{once:true});
    timer=setTimeout(()=>{const error=problem(url,'timeout','Asset attempt exceeded its deadline',{retryable:true});controller.abort(error);finish(error);},timeoutMs);
    try{Promise.resolve(run(controller.signal)).then(value=>finish(null,value),error=>finish(error));}catch(error){finish(error);}
  });}
  function wait(ms,signal,url){return new Promise((resolve,reject)=>{if(signal.aborted){reject(aborted(url,signal));return;}const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},ms);const cancel=()=>{clearTimeout(timer);reject(aborted(url,signal));};signal.addEventListener('abort',cancel,{once:true});});}
  async function retry(url,kind,operation,options={}){
    const {timeoutMs=8000,attempts=3,backoffMs=[250,1000],priority='essential',signal}=options;
    const totalTimeoutMs=options.totalTimeoutMs??(timeoutMs*attempts+backoffMs.reduce((n,v)=>n+v,0)+timeoutMs);
    const controller=new AbortController();const cancel=()=>controller.abort(aborted(url,signal));
    if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(()=>controller.abort(problem(url,'total-timeout','Asset operation exceeded its total deadline',{retryable:false})),totalTimeoutMs);
    let last;
    try{
      for(let attempt=1;attempt<=attempts;attempt++){
        try{
          note({event:'attempt',url,kind,attempt});
          const result=await schedule(url,()=>deadline(url,inner=>operation(inner,attempt),controller.signal,timeoutMs,options.onLate),controller.signal,priority);
          note({event:'ready',url,kind,attempt});return result;
        }catch(error){
          last=error instanceof AssetLoadError?error:problem(url,'network',String(error?.message||error),{retryable:true});last.attempts=attempt;
          if(controller.signal.aborted){last=aborted(url,controller.signal);last.attempts=attempt;throw last;}
          if(!last.retryable||attempt===attempts)throw last;
          note({event:'retry',url,kind,attempt,code:last.code,status:last.status});await wait(Math.max(last.retryAfterMs||0,backoffMs[Math.min(attempt-1,backoffMs.length-1)]||0),controller.signal,url);
        }
      }
      throw last;
    }catch(error){note({event:error.code==='aborted'?'cancelled':'failed',kind,...assetErrorInfo(error)});throw error;}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }
  function fetchData(url,as,options={}){
    return retry(url,'fetch-'+as,async (signal,attempt)=>{
      const response=await fetchImpl(url,{cache:attempt===1?'force-cache':'reload',signal});
      if(!response.ok){
        const hint=response.headers?.get?.('Retry-After');
        const retryAfterMs=hint==null?0:/^\s*(?:\d+(?:\.\d+)?|\.\d+)\s*$/.test(hint)?Number(hint)*1000:Math.max(0,Date.parse(hint)-Date.now())||0;
        void response.body?.cancel?.().catch?.(()=>{});
        throw problem(url,'http','Asset HTTP '+response.status,{status:response.status,retryAfterMs,retryable:response.status===408||response.status===429||response.status>=500});
      }
      return as==='blob'?response.blob():response.arrayBuffer();
    },options);
  }
  function loadImage(url,options={}){
    return retry(url,'image',signal=>new Promise((resolve,reject)=>{
      let image;try{image=imageFactory();}catch(error){reject(problem(url,'image-unavailable',String(error.message||error),{retryable:false}));return;}
      let settled=false,decodeStarted=false;
      const finish=(error)=>{if(settled)return;settled=true;signal.removeEventListener('abort',cancel);image.onload=image.onerror=()=>{};error?reject(error):resolve(image);};
      const ready=()=>{if(settled)return;try{options.onLoad?.(image);finish();}catch(error){finish(problem(url,'image-processing',String(error.message||error),{retryable:false}));}};
      const failed=()=>finish(problem(url,'image-error','Asset image failed to load or decode',{retryable:true}));
      const cancel=()=>{const error=aborted(url,signal);finish(error);try{image.src='';}catch{}};
      signal.addEventListener('abort',cancel,{once:true});image.crossOrigin='anonymous';
      // decode() is initiated exactly once. onload alone is the compatibility
      // path only for browsers/mocks without an explicit decode API.
      image.onload=()=>{if(typeof image.decode!=='function')ready();};image.onerror=failed;
      if(signal.aborted)cancel();else {
        image.src=url;
        if(typeof image.decode==='function'&&!settled&&!decodeStarted){decodeStarted=true;try{Promise.resolve(image.decode()).then(ready,failed);}catch{failed();}}
      }
    }),options);
  }
  return {fetchBytes:(url,options)=>fetchData(url,'arrayBuffer',options),fetchBlob:(url,options)=>fetchData(url,'blob',options),loadImage,
    promote(url,{normalized=false,urgent=false}={}){
      const base=globalThis.document?.baseURI,target=normalized?url:urlKey(url,base);
      for(const job of queue){
        // Keep only queue-owned keys. A changed <base> retains the previous
        // resolution semantics without reparsing every URL on every frame.
        if(job.keyBase!==base){job.key=urlKey(job.url,base);job.keyBase=base;}
        if(job.key===target){job.priority=1;if(urgent)job.urgent=++urgency;}
      }
      pump();
    },
    status:()=>({active,queued:queue.length,maxConcurrent,history:history.map(e=>({...e}))})};
}
const shared=createAssetLoader();
export const fetchAssetBytes=(url,options)=>shared.fetchBytes(url,options);
export const fetchAssetBlob=(url,options)=>shared.fetchBlob(url,options);
export const loadAssetImage=(url,options)=>shared.loadImage(url,options);
export const promoteAsset=(url,options)=>shared.promote(url,options);
export const assetLoadStatus=()=>shared.status();
