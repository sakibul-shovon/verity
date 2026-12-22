import json,pathlib
import numpy as np
import soundfile as sf
R=pathlib.Path(__file__).resolve().parent
p=R/'public/timeline.json';t=json.loads(p.read_text())
if t.get('retimed'):raise SystemExit('already retimed')
starts={'opening':[.6,2.7,6.5,10,14],'check':[.6,6.8,11.3,15.0],'evidence':[.6,4,8,13,16,20],'wording':[.6,4.8,10,13.2],'simulate':[.6,3,7,12,18],'receipt':[.6,3,9.1,12.6],'overview':[.6,4,9]}
for s in t['scenes']:
 if s['id'] not in starts:continue
 audio,r=sf.read(R/f'public/voice/{s["id"]}.wav',dtype='float32')
 pieces=[];cues=[];at=0
 for cue,want in zip(s['cues'],starts[s['id']]):
  samples=audio[round(cue['start']*r):round(cue['end']*r)]
  start=max(want,at+.25)
  pieces.append(np.zeros(max(0,round((start-at)*r)),dtype=np.float32));pieces.append(samples)
  end=start+len(samples)/r
  cues.append({'text':cue['text'],'start':round(start,3),'end':round(end,3)});at=end
 duration=max(s['seconds'],at+.8)
 pieces.append(np.zeros(round((duration-at)*r),dtype=np.float32))
 sf.write(R/f'public/voice/{s["id"]}.wav',np.concatenate(pieces),r)
 s['cues']=cues;s['duration']=round(duration,3)
 print(s['id'],s['duration'])
t['retimed']=True;p.write_text(json.dumps(t,indent=2))
absolute=0;subs=[]
def stamp(sec):
 n=round(sec*1000);return f'{n//3600000:02}:{n//60000%60:02}:{n//1000%60:02},{n%1000:03}'
for s in t['scenes']:
 for c in s['cues']:subs.append(f'{len(subs)+1}\n{stamp(absolute+c["start"])} --> {stamp(absolute+c["end"])}\n{c["text"]}\n')
 absolute+=round(s['duration']*30)/30
(R/'out/verity-new.srt').write_text('\n'.join(subs))
print('TOTAL',absolute)
