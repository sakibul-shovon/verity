import json, pathlib, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
ROOT=pathlib.Path(__file__).resolve().parents[1]
MODEL=pathlib.Path('E:/verity-video/models')
script=json.loads((ROOT/'voice/script.json').read_text(encoding='utf-8-sig'))
voice=sys.argv[1] if len(sys.argv)>1 else 'am_michael'
k=Kokoro(str(MODEL/'kokoro-v1.0.onnx'),str(MODEL/'voices-v1.0.bin'))
rate=24000
out=[]
srt=[]
absolute=0
for sc in script['scenes']:
    parts=[]; cues=[]; at=0.6
    parts.append(np.zeros(int(at*rate),dtype=np.float32))
    for text in sc['lines']:
        a,r=k.create(text,voice=voice,speed=0.98,lang='en-us')
        a=a.astype(np.float32)
        ix=np.flatnonzero(np.abs(a)>.003)
        if len(ix): a=a[max(0,ix[0]-720):min(len(a),ix[-1]+2400)]
        # Phrase cues are timed from each synthesized sentence, not inferred by word count.
        duration=len(a)/rate
        cues.append({'text':text,'start':round(at,3),'end':round(at+duration,3)})
        parts.extend([a,np.zeros(int(.35*rate),dtype=np.float32)])
        at+=duration+.35
    length=max(sc['seconds'],round(at+.65,3))
    parts.append(np.zeros(max(0,int((length-at)*rate)),dtype=np.float32))
    pcm=np.concatenate(parts)
    length=round(len(pcm)/rate,3)
    sf.write(ROOT/f'public/voice/{sc["id"]}.wav',pcm,rate)
    out.append({**sc,'duration':length,'cues':cues})
    def stamp(t):
        n=round(t*1000); return f'{n//3600000:02}:{n//60000%60:02}:{n//1000%60:02},{n%1000:03}'
    for cue in cues:
        srt.append(f'{len(srt)+1}\n{stamp(absolute+cue["start"])} --> {stamp(absolute+cue["end"])}\n{cue["text"]}\n')
    absolute+=round(length*30)/30
    print(sc['id'],length,flush=True)
(ROOT/'public/timeline.json').write_text(json.dumps({'voice':voice,'scenes':out},indent=2),encoding='utf-8')
(ROOT/'out/verity-new.srt').write_text('\n'.join(srt),encoding='utf-8')
print('TOTAL',absolute,flush=True)
