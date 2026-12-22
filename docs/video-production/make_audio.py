import pathlib,json
import numpy as np
import soundfile as sf
ROOT=pathlib.Path(__file__).resolve().parent
T=json.loads((ROOT/'public/timeline.json').read_text())
SR=24000
nframes=sum(round(s['duration']*30) for s in T['scenes'])
n=round(nframes/30*SR)
voice=np.zeros(n,dtype=np.float32)
music=np.zeros(n,dtype=np.float32)
mask=np.zeros(n,dtype=np.float32)
at=0
starts=[]
for sc in T['scenes']:
    starts.append((sc['id'],at/SR))
    a,r=sf.read(ROOT/f'public/voice/{sc["id"]}.wav',dtype='float32')
    a=a[:min(len(a),n-at)]
    voice[at:at+len(a)]=a
    for cue in sc['cues']:
        i=max(0,at+int((cue['start']-.15)*SR));j=min(n,at+int((cue['end']+.25)*SR))
        mask[i:j]=1
    at+=round(sc['duration']*30)*800

def note(start,midi,gain=.018,seconds=1.5):
    i=round(start*SR); length=min(round(seconds*SR),n-i)
    if length<1:return
    t=np.arange(length)/SR
    freq=440*2**((midi-69)/12)
    env=(1-np.exp(-t*65))*np.exp(-t*3.1)
    wave=env*(np.sin(2*np.pi*freq*t)+.19*np.sin(2*np.pi*freq*2*t)+.07*np.sin(2*np.pi*freq*3*t))
    music[i:i+length]+=gain*wave
# Original sparse, warm tonal motif. No external audio assets.
for sid,start in starts:
    for d,m in [(0,62),(.22,69),(.46,73)]:note(start+d,m,.022 if sid in ['title','close'] else .009)
# A quiet sustained bed, with no beat competing against interface actions.
x=np.arange(n)/SR
for i,root in enumerate([50,47,43,45]*7):
    a=i*8*SR;b=min(n,a+11*SR)
    if a>=n:break
    t=np.arange(b-a)/SR
    env=np.minimum(t/2,1)*np.exp(-np.maximum(t-8,0)/1.2)
    chord=np.zeros(b-a)
    for offset in [0,7,14]:
        freq=440*2**((root+offset-69)/12)
        chord+=np.sin(2*np.pi*freq*t+.4*offset)/3
    music[a:b]+=.012*chord*env
# Smooth ducking and fades, preserving voice prominence.
k=int(.12*SR)
cs=np.r_[0,np.cumsum(mask)]
lo=np.maximum(np.arange(n)-k,0);hi=np.minimum(np.arange(n)+k,n)
smooth=(cs[hi]-cs[lo])/np.maximum(hi-lo,1)
music*=1-.6*smooth
music*=np.minimum(x/1.5,1)*np.minimum((n/SR-x)/2,1)
# Gentle narration gain only; final two-pass loudness mastering is separate.
peak=float(np.max(np.abs(voice)))
voice*=min(1.5,.85/max(peak,1e-6))
mix=voice+music
stereo=np.stack([mix,mix+.1*np.roll(music,240)],axis=1)
sf.write(ROOT/'out/mix.wav',stereo,SR,subtype='PCM_24')
(ROOT/'out/scene-ledger.json').write_text(json.dumps({'duration':n/SR,'starts':starts,'capture':'existing development-site recordings','mcp':'not represented as a recorded invocation'},indent=2))
print('audio mix',n/SR,'seconds, peak',float(np.max(np.abs(stereo))))
