"""Trim original generated Foley into short, dry, low-latency PCM one-shots."""
from pathlib import Path
from array import array
import argparse, hashlib, json, math, subprocess, sys, wave
p=argparse.ArgumentParser();p.add_argument('--ffmpeg',required=True);args=p.parse_args()
root=Path(__file__).resolve().parents[1];source=root/'production/audio/combat-minimalista';dest=root/'src/audio/fighters'
manifest=json.loads((source/'sources.json').read_text());outputs=[]
for row in manifest['takes']:
 kind=row['kind'];variant=row['variant'];name='impact-'+kind+['','-b','-c'][variant]
 raw=subprocess.check_output([args.ffmpeg,'-v','error','-i',str(source/row['file']),'-ac','1','-ar','24000','-af','highpass=f=65,lowpass=f=5700','-f','f32le','-'])
 pcm=array('f');pcm.frombytes(raw)
 if sys.byteorder!='little':pcm.byteswap()
 # Find the first meaningful transient from short-window RMS, not a later
 # maximum (which can be a second punch in an unused portion of the take).
 hop=48;energies=[sum(float(v)*float(v) for v in pcm[i:i+hop])/hop for i in range(0,len(pcm)-hop,hop)]
 threshold=max(energies)*.025
 onset=next(i*hop for i,e in enumerate(energies) if e>threshold)
 start=max(0,onset-24)
 length={'light':.105,'medium':.145,'heavy':.195}[kind]
 sample=list(pcm[start:start+round(length*24000)])
 avg=sum(sample)/len(sample)
 sample=[(x-avg)*min(1,i/12,(len(sample)-1-i)/288) for i,x in enumerate(sample)]
 peak=max(map(abs,sample));sample=[x*.82/peak for x in sample]
 encoded=array('h',(round(x*32767) for x in sample))
 if sys.byteorder!='little':encoded.byteswap()
 path=dest/(name+'.wav')
 with wave.open(str(path),'wb') as w:w.setparams((1,2,24000,len(encoded),'NONE','not compressed'));w.writeframes(encoded.tobytes())
 outputs.append({'clip':name,'file':str(path.relative_to(root)),'generation_id':row['id'],'sourceOffset':start/24000,'duration':len(sample)/24000,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'peakDbfs':20*math.log10(max(map(abs,sample)))})
 # Blocked contact is a short muffled version of the medium body hit, no ring.
 if kind=='medium' and variant==0:
  body=sample[:round(.09*24000)];low=0;filtered=[];alpha=1-math.exp(-2*math.pi*1550/24000)
  for i,x in enumerate(body):
   low+=alpha*(x-low);filtered.append(low*min(1,(len(body)-1-i)/240))
  peak=max(map(abs,filtered));data=array('h',(round(x*.76/peak*32767) for x in filtered))
  if sys.byteorder!='little':data.byteswap()
  with wave.open(str(dest/'guard.wav'),'wb') as w:w.setparams((1,2,24000,len(data),'NONE','not compressed'));w.writeframes(data.tobytes())
# Keep the existing importer simple; all WAVs remain embedded and decoded at unlock.
names=sorted(p.stem for p in dest.glob('*.wav'))
library='// Existing fighter Foley plus original dry impacts. See production/audio/combat-minimalista.\n'
library+='\n'.join(f"import clip{i} from '../audio/fighters/{name}.wav';" for i,name in enumerate(names))+'\n\nexport const CLIPS = {\n'
library+='\n'.join(f"  '{name}': clip{i}," for i,name in enumerate(names))+'\n};\n'
(root/'src/ui/fighter-audio-library.js').write_text(library)
(source/'runtime.json').write_text(json.dumps({'sampleRate':24000,'channels':1,'bits':16,'outputs':outputs},indent=2)+'\n')
print(json.dumps(outputs,indent=2));print('TOTAL new contact PCM bytes',sum(x['bytes'] for x in outputs))
