# Verity film production

This is a separate video composition, not part of the Forge application. It preserves the previous film in E:/verity-video.

## Current cut

- Approximately 3:23; 1920x1080, 30 fps.
- New human-decision opening, animated evidence cards, original narration, real development-site recordings, simulation, receipt, overview and a qualified evaluation comparison.
- Source screenshots are not used as a replacement for missing live proof. No actual MCP invocation was available in the capture set, so this cut does not present a fabricated invocation. The integration is omitted from this film.
- The real release scene is omitted because its later conflict status requires a different explanation. The clearly labeled simulation remains.
- Read docs/video-plan-2026-12-22.md and docs/video-audit-2026-12-22.md for the research and treatment.

## Assets and reproduction

`public/`, `out/` and `node_modules/` are local, ignored assets. The current workstation uses the already installed dependency tree in E:/verity-video/node_modules through a junction; package.json pins the relevant renderer versions. Do not commit that junction or any captured account data.

Owned product recordings were copied from E:/verity-video/public/clips. Keep those originals. Reference videos downloaded for research are not included in this composition. The screen crops preserve the actual source pixels and the captured waits; they are not measured latency claims.

- voice/script.json: editable narration and target scene lengths.
- voice/build.py: offline sentence synthesis using the existing cached voice model.
- retime.py: place sentence clips after the corresponding visible result. Run once after a fresh voice build.
- make_audio.py: original sparse tonal bed and cue-aware ducking; creates out/mix.wav and the scene ledger.
- remotion/: composition, runtime-validated timeline and original motion graphics.
- render-stills.mjs: representative full-resolution review frames.
- master.py: two-pass audio loudness mastering, final mux and measurements.
- out/verity-new-final.mp4: finished local export once rendering and mastering complete.
- out/verity-new.srt: timed captions.

Run from this folder with the existing installed renderer:

1. Build narration with the configured Python environment, then retime it and create the audio mix.
2. Render `remotion/index.tsx`, composition `VerityFilm`, to `out/verity-picture.mp4`.
3. Run master.py to produce `out/verity-new-final.mp4` and `out/quality-report.json`.
4. Inspect representative frames, full-motion timing and audio before publication.

The narration model paths in the scripts are workstation-specific. They do not read .env or call a paid generation service. The public timeline and output media are deliberately excluded from repository formatting scans; production source remains covered by lint/format checks and its own TypeScript project.

## Integrity gates

The input -> click -> verdict take is continuous. The release simulation is labeled and makes no actual release. The receipt visibly returns Still holds. Development capture is labeled. The chart includes synthetic-data/model/unreviewed-label qualifications, overall accuracy and answer coverage alongside wrong-confident percentages.

Audio is measured for clipping/loudness. Frame inspection cannot certify perceptual voice quality; that requires listening. No upload, publishing or Devpost submission is performed by the production scripts.
