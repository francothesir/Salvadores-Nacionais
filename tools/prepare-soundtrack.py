"""Encode supplied masters; originals are never changed. Requires --ffmpeg PATH."""
import argparse, concurrent.futures, hashlib, json, pathlib, re, subprocess
p=argparse.ArgumentParser();p.add_argument('--ffmpeg',required=True);args=p.parse_args()
root=pathlib.Path(__file__).resolve().parents[1];out=root/'production/music';out.mkdir(parents=True,exist_ok=True)
dl=pathlib.Path.home()/'Downloads'
rows=[
 ('controle','mdep','Controle','controle-128-ytshorts.savetube.mp3',0),
 ('money-talk','dney','Money Talk','money-talk-128-ytshorts.savetube.mp3',0),
 ('milagre','belga','Milagre','obelga-milagre-128-ytshorts.savetube.mp3',0),
 ('7x7','majis','7x7','majis-7x7-majisrock-128-ytshorts.savetube.mp3',0),
 ('bpp','majis','BPP','majis-bpp-clipe-oficial-128-ytshorts.savetube.mp3',0),
 ('traje-novo','ryuchi','Traje Novo',str(pathlib.Path.home()/'Library/CloudStorage/Dropbox/Ryuchi/Musicas/alt2- Traje Novo - Ryuchi x Ian Durso (Master Final).wav'),0),
 ('fala-pra-mim','ryuchi','Fala pra Mim','ryuchi-fala-pra-mim-128-ytshorts.savetube.mp3',0),
 ('interfere','chapuh','Interfere','franco-the-sir-chapuh-interfere-clipe-oficial-128-ytshorts.savetube.mp3',0),
 ('on-the-radar','trunks','On the Radar','the-trunks-on-the-radar-freestyle-otr-brazil-128-ytshorts.savetube.mp3',25),
 ('terapia','trunks','Terapia','ian-trunks-terapia-official-videoclipe-128-ytshorts.savetube.mp3',0),
 ('fujifilm','franco','Fujifilm','fujifilm-franco-the-sir-128-ytshorts.savetube.mp3',0),
 ('ser-a-cica','cica','Ser a Ciça é Bom Demais','ser-a-cica-e-bom-demais-128-ytshorts.savetube.mp3',0),
]
def run(cmd):
 r=subprocess.run([args.ffmpeg,'-hide_banner','-nostdin',*cmd],capture_output=True,text=True)
 if r.returncode:raise RuntimeError(r.stderr[-2000:])
 return r.stderr
def meter(text):return json.loads(re.findall(r'\{[^{}]*"input_i"[^{}]*\}',text,re.S)[-1])
def encode(row):
 id,hero,title,name,trim=row;src=dl/name;dest=out/(id+'.m4a')
 inp=['-ss',str(trim),'-i',str(src)]
 measured=meter(run([*inp,'-vn','-af','loudnorm=I=-19:TP=-2:LRA=11:print_format=json','-f','null','-']))
 norm='loudnorm=I=-19:TP=-2:LRA=11:linear=true:'+':'.join(k+'='+measured[v] for k,v in [('measured_I','input_i'),('measured_TP','input_tp'),('measured_LRA','input_lra'),('measured_thresh','input_thresh'),('offset','target_offset')])
 run(['-y',*inp,'-vn','-map_metadata','-1','-af',norm+',afade=t=in:d=0.025','-ar','44100','-ac','2','-c:a','aac','-b:a','96k','-movflags','+faststart',str(dest)])
 verify=run(['-i',str(dest),'-af','loudnorm=I=-19:TP=-2:LRA=11:print_format=json','-f','null','-'])
 m=meter(verify);duration=re.search(r'Duration: (\d+):(\d+):([\d.]+)',verify);h,mi,s=map(float,duration.groups())
 r={'id':id,'hero':hero,'title':title,'path':dest.name,'sourceStartSeconds':trim,'duration':h*3600+mi*60+s,'bytes':dest.stat().st_size,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'source':str(src),'sourceBytes':src.stat().st_size,'sourceSha256':hashlib.sha256(src.read_bytes()).hexdigest(),'lufs':float(m['input_i']),'truePeakDb':float(m['input_tp']),'lra':float(m['input_lra'])}
 print(id,r['bytes'],r['lufs'],r['truePeakDb'],flush=True);return r
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:tracks=list(pool.map(encode,rows))
manifest={'version':1,'codec':'AAC-LC','bitrate':96000,'sampleRate':44100,'channels':2,'targetLufs':-19,'targetTruePeakDb':-2,'tracks':tracks}
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print('TOTAL',sum(t['bytes'] for t in tracks),'SOURCE',sum(t['sourceBytes'] for t in tracks))
