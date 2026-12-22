import pathlib,json,hashlib,subprocess
R=pathlib.Path(__file__).resolve().parent
T=json.loads((R/'public/timeline.json').read_text())
clips={'check':(2,22.2),'inspector':(2,35.5),'simulate':(1.5,24.3),'receipt':(6,21.3),'overview':(3,15.5)}
report={'checks':[],'sources':[]}
def check(ok,label):
 report['checks'].append({'check':label,'passed':bool(ok)})
 if not ok:raise RuntimeError(label)
check(sum(round(s['duration']*30) for s in T['scenes'])/30<300,'runtime below five minutes')
check(T.get('retimed') is True,'narration retimed to visible results')
for s in T['scenes']:
 check((R/f'public/voice/{s["id"]}.wav').is_file(),f'narration exists: {s["id"]}')
 previous=0
 for c in s['cues']:
  check(previous<=c['start']<c['end']<=s['duration'],f'ordered bounded cue: {s["id"]} {c["text"][:22]}')
  previous=c['end']
by={s['id']:s for s in T['scenes']}
check(by['check']['cues'][2]['start']>12.585-2,'spoken verdict follows recorded result')
check(by['simulate']['cues'][3]['start']>12.446-1.5,'spoken simulation result follows captured result')
check(by['receipt']['cues'][2]['start']>13.819-6,'spoken receipt status follows captured result')
for name,(a,b) in clips.items():
 p=R/f'public/clips/{name}.mp4';m=json.loads((R/f'public/clips/{name}.json').read_text())
 check(0<=a<b<=m['duration'],f'source range is valid: {name}')
 report['sources'].append({'file':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'from':a,'to':b,'provenance':'existing real development-site capture'})
check((R/'out/mix.wav').is_file(),'mixed audio exists')
(R/'out/preflight.json').write_text(json.dumps(report,indent=2))
print('preflight:',len(report['checks']),'checks passed')
