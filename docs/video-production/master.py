import pathlib,json,subprocess,re
R=pathlib.Path(__file__).resolve().parent
BIN=pathlib.Path('E:/verity-video/node_modules/@remotion/compositor-win32-x64-msvc')
ff=str(BIN/'ffmpeg.exe');probe=str(BIN/'ffprobe.exe')
source=R/'out/verity-picture.mp4';mix=R/'out/mix.wav';out=R/'out/verity-new-final.mp4'
cmd=[ff,'-hide_banner','-i',str(mix),'-af','loudnorm=I=-15:TP=-1.5:LRA=9:print_format=json','-f','null','-']
log=subprocess.run(cmd,capture_output=True,text=True,check=True).stderr
m=json.loads(re.findall(r'\{[^{}]+\}',log)[-1])
af=f'loudnorm=I=-15:TP=-1.5:LRA=9:measured_I={m["input_i"]}:measured_TP={m["input_tp"]}:measured_LRA={m["input_lra"]}:measured_thresh={m["input_thresh"]}:offset={m["target_offset"]}:linear=true,aresample=48000'
subprocess.run([ff,'-y','-hide_banner','-loglevel','error','-i',str(source),'-i',str(mix),'-map','0:v:0','-map','1:a:0','-c:v','copy','-af',af,'-c:a','aac','-b:a','256k','-shortest','-movflags','+faststart',str(out)],check=True)
qc=subprocess.run([ff,'-hide_banner','-i',str(out),'-vn','-af','loudnorm=I=-15:TP=-1.5:LRA=9:print_format=json','-f','null','-'],capture_output=True,text=True,check=True).stderr
measurement=json.loads(re.findall(r'\{[^{}]+\}',qc)[-1])
metadata=json.loads(subprocess.run([probe,'-v','error','-show_entries','format=duration,size:stream=codec_name,width,height,r_frame_rate,sample_rate','-of','json',str(out)],capture_output=True,text=True,check=True).stdout)
(R/'out/quality-report.json').write_text(json.dumps({'metadata':metadata,'audio':measurement,'note':'Audio measured; perceptual soundtrack approval requires listening.'},indent=2))
print(json.dumps({'file':str(out),'metadata':metadata,'audio':measurement},indent=2))
