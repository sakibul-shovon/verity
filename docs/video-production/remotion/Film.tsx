import type React from 'react';
import type { Scene } from './timeline';
import {
  AbsoluteFill,
  Html5Audio,
  Sequence,
  OffthreadVideo,
  Freeze,
  interpolate,
  staticFile,
  useCurrentFrame,
  Easing,
} from 'remotion';

const P = {
  navy: '#101E31',
  ink: '#17263A',
  muted: '#64758B',
  paper: '#F4F6F8',
  blue: '#377DFF',
  amber: '#F3B548',
  green: '#29B386',
  white: '#FFFFFF',
};
const ease = Easing.bezier(0.22, 1, 0.36, 1);
const clamp = {
  extrapolateLeft: 'clamp' as const,
  extrapolateRight: 'clamp' as const,
  easing: ease,
};
function rise(f: number, at = 0, dist = 28) {
  const p = interpolate(f, [at, at + 22], [0, 1], clamp);
  return { opacity: p, transform: `translateY(${String((1 - p) * dist)}px)` };
}
const Sans = 'Arial, sans-serif';
const Mono = 'Consolas, monospace';
function Label({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <div
      style={{ fontSize: 20, fontWeight: 700, letterSpacing: 3, color: dark ? '#9CB2CC' : P.muted }}
    >
      {children}
    </div>
  );
}
function Pill({ children, color = P.blue }: { children: React.ReactNode; color?: string }) {
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '9px 15px',
        borderRadius: 8,
        background: color + '1B',
        color,
        fontWeight: 700,
        fontSize: 24,
      }}
    >
      {children}
    </span>
  );
}
function Caption({ scene, dark }: { scene: Scene; dark: boolean }) {
  const t = useCurrentFrame() / 30;
  const cue = scene.cues.find((x) => t >= x.start && t < x.end + 0.15);
  return cue ? (
    <div
      style={{
        position: 'absolute',
        left: 130,
        right: 130,
        bottom: 30,
        minHeight: 60,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          maxWidth: 1550,
          fontSize: 32,
          lineHeight: 1.25,
          textAlign: 'center',
          color: dark ? '#F7F9FC' : P.ink,
          fontWeight: 500,
        }}
      >
        {cue.text}
      </div>
    </div>
  ) : null;
}
function Header({ scene }: { scene: Scene }) {
  return (
    <div style={{ position: 'absolute', left: 76, top: 48, right: 76 }}>
      <Label>{scene.chapter}</Label>
      <div
        style={{ fontSize: 46, fontWeight: 700, letterSpacing: -1.3, marginTop: 15, color: P.ink }}
      >
        {scene.title}
      </div>
    </div>
  );
}
function Brand({ small = false }: { small?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: small ? 13 : 24 }}>
      <svg width={small ? 35 : 74} height={small ? 35 : 74} viewBox="0 0 74 74">
        <rect width="74" height="74" rx="20" fill={P.blue} />
        <path
          d="M17 36L31 51L57 23"
          stroke="white"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <span style={{ fontSize: small ? 30 : 96, fontWeight: 700, letterSpacing: small ? -1 : -5 }}>
        Verity
      </span>
    </div>
  );
}

function Opening() {
  const f = useCurrentFrame();
  const progress = interpolate(f, [0, 450], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ background: P.navy, color: 'white' }}>
      <div
        style={{
          position: 'absolute',
          width: 1000,
          height: 1000,
          right: -400,
          top: -400,
          borderRadius: '50%',
          border: '1px solid #2B405C',
          transform: `scale(${String(1 + progress * 0.1)})`,
        }}
      />
      <div style={{ position: 'absolute', left: 100, top: 74 }}>
        <Label dark>A FINISHED CHANGE. AN UNFINISHED ANSWER.</Label>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 100,
          top: 150,
          width: 1610,
          fontSize: 88,
          lineHeight: 1.06,
          fontWeight: 700,
          letterSpacing: -3.2,
          ...rise(f, 4),
        }}
      >
        Can we tell customers
        <br />
        it is <span style={{ color: '#83AEFF' }}>live?</span>
      </div>
      <div style={{ position: 'absolute', top: 458, left: 100, display: 'flex', gap: 28 }}>
        {[
          ['THE GUIDE', '100', 'What was documented', P.blue],
          ['THE WORK', '500', 'What was completed', P.green],
          ['THE LIVE SYSTEM', '?', 'No deployment recorded', P.amber],
        ].map((r, i) => (
          <div
            key={r[0]}
            style={{
              width: 530,
              height: 310,
              borderRadius: 24,
              border: '1px solid #40516B',
              background: i === 2 ? '#283043' : '#1A2B42',
              padding: 32,
              boxSizing: 'border-box',
              ...rise(f, 130 + i * 28),
            }}
          >
            <div style={{ fontSize: 20, letterSpacing: 2.5, color: '#B7C7DD', fontWeight: 700 }}>
              {r[0]}
            </div>
            <div
              style={{
                fontSize: 118,
                fontWeight: 700,
                letterSpacing: -6,
                color: r[3],
                marginTop: 12,
              }}
            >
              {r[1]}
            </div>
            <div style={{ fontSize: 27, color: '#D3DEED', marginTop: 5 }}>{r[2]}</div>
          </div>
        ))}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 100,
          top: 822,
          fontSize: 20,
          color: '#91A8C5',
          ...rise(f, 160),
        }}
      >
        Illustrative question Â· actual software evidence follows
      </div>
    </AbsoluteFill>
  );
}
function Title() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: P.navy, color: 'white' }}>
      <div style={{ position: 'absolute', left: 110, top: 160, ...rise(f) }}>
        <Brand />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 110,
          top: 390,
          fontSize: 76,
          fontWeight: 600,
          lineHeight: 1.1,
          letterSpacing: -2,
          width: 1530,
          ...rise(f, 30),
        }}
      >
        An answer is only as strong
        <br />
        as its <span style={{ color: '#83AEFF' }}>evidence.</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 114,
          top: 650,
          display: 'flex',
          gap: 20,
          ...rise(f, 55),
        }}
      >
        {['Confluence', 'Jira', 'Recorded evidence'].map((x) => (
          <div
            key={x}
            style={{
              border: '1px solid #466184',
              padding: '18px 24px',
              borderRadius: 12,
              fontSize: 28,
              color: '#C6D8F1',
            }}
          >
            {x}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
}

type Rect = { x: number; y: number; w: number; h: number };
function Clip({
  name,
  from,
  to,
  rect,
  at = 0,
}: {
  name: string;
  from: number;
  to: number;
  rect: Rect;
  at?: number;
}) {
  const f = useCurrentFrame();
  const videoFrame = Math.round(from * 30) + Math.max(0, f - Math.round(at * 30));
  const max = Math.round(to * 30) - 1;
  const sw = 1776,
    sh = 744;
  const k = Math.min(sw / rect.w, sh / rect.h);
  const ox = (sw - rect.w * k) / 2 - rect.x * k;
  const oy = (sh - rect.h * k) / 2 - rect.y * k;
  return (
    <div
      style={{
        position: 'absolute',
        left: 72,
        top: 190,
        width: sw,
        height: sh,
        borderRadius: 18,
        overflow: 'hidden',
        background: 'white',
        boxShadow: '0 14px 44px #16243A14',
        border: '1px solid #D9E1EB',
      }}
    >
      <div style={{ position: 'absolute', left: ox, top: oy, width: 1920 * k, height: 1080 * k }}>
        <Freeze frame={Math.min(videoFrame, max)}>
          <OffthreadVideo
            src={staticFile(`clips/${name}.mp4`)}
            muted
            style={{ width: 1920 * k, height: 1080 * k }}
          />
        </Freeze>
      </div>
      <div
        style={{
          position: 'absolute',
          right: 18,
          bottom: 16,
          background: '#122338DB',
          color: 'white',
          fontSize: 17,
          padding: '7px 11px',
          borderRadius: 6,
        }}
      >
        REAL PRODUCT CAPTURE Â· DEVELOPMENT
      </div>
    </div>
  );
}
const checkRect = { x: 420, y: 190, w: 1450, h: 610 };
const evidenceRect = { x: 440, y: 95, w: 1030, h: 820 };
const wordingRect = { x: 460, y: 275, w: 1000, h: 400 };
const simRect = { x: 435, y: 330, w: 895, h: 550 };
const receiptRect = { x: 420, y: 190, w: 1185, h: 520 };
const overviewRect = { x: 420, y: 95, w: 1160, h: 760 };

function Evidence({ scene }: { scene: Scene }) {
  const f = useCurrentFrame();
  const stages = [
    { at: 0, from: 2, to: 9 },
    { at: 7, from: 15, to: 21 },
    { at: 21, from: 10, to: 13 },
  ];
  const current = stages.filter((s) => f >= s.at * 30).at(-1) ?? stages[0];
  return (
    <>
      <Header scene={scene} />
      <Sequence from={current.at * 30}>
        <Clip
          name="inspector"
          from={current.from}
          to={current.to}
          rect={current.at === 0 ? evidenceRect : { x: 470, y: 330, w: 965, h: 580 }}
        />
      </Sequence>
    </>
  );
}
function Trust({ scene }: { scene: Scene }) {
  const f = useCurrentFrame();
  return (
    <>
      <Header scene={scene} />
      <div style={{ position: 'absolute', left: 90, top: 252, display: 'flex', gap: 24 }}>
        {[
          ['01', 'CHECK ACCESS', 'Sources the person can read'],
          ['02', 'EXTRACT', 'Statements from those sources'],
          ['03', 'ASSESS', 'Fixed evidence decision table'],
        ].map((r, i) => (
          <div
            key={r[0]}
            style={{
              width: 545,
              height: 305,
              padding: 34,
              boxSizing: 'border-box',
              borderRadius: 22,
              background: i === 2 ? P.navy : 'white',
              color: i === 2 ? 'white' : P.ink,
              border: '1px solid #D9E2EF',
              ...rise(f, i * 32),
            }}
          >
            <div style={{ fontFamily: Mono, color: i === 2 ? '#92BAFF' : P.blue, fontSize: 28 }}>
              {r[0]}
            </div>
            <div style={{ fontSize: 36, fontWeight: 700, marginTop: 40 }}>{r[1]}</div>
            <div
              style={{
                fontSize: 27,
                lineHeight: 1.3,
                marginTop: 22,
                color: i === 2 ? '#B5C9E6' : P.muted,
              }}
            >
              {r[2]}
            </div>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 94, top: 660, ...rise(f, 75) }}>
        <Pill>Forge-hosted processing and storage</Pill>
        <div style={{ fontSize: 27, color: P.muted, marginTop: 28 }}>
          Verity reports recorded evidence. It does not inspect the running system.
        </div>
      </div>
    </>
  );
}
function Proof({ scene }: { scene: Scene }) {
  const f = useCurrentFrame();
  const grow = interpolate(f, [40, 90], [0, 1], clamp);
  return (
    <>
      <Header scene={scene} />
      <div
        style={{
          position: 'absolute',
          left: 92,
          top: 211,
          right: 92,
          fontSize: 24,
          color: P.muted,
        }}
      >
        Synthetic held-out set Â· Gemini 2.5 Flash Â· gold labels not human-reviewed
      </div>
      <div
        style={{
          position: 'absolute',
          left: 92,
          top: 280,
          right: 92,
          background: 'white',
          border: '1px solid #D9E2EF',
          borderRadius: 22,
          padding: '36px 44px',
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: 22,
            color: P.muted,
            fontWeight: 700,
            letterSpacing: 1,
            marginBottom: 30,
          }}
        >
          <div style={{ width: 500 }}>SYSTEM</div>
          <div>CONFIDENTLY WRONG Â· LOWER IS BETTER</div>
        </div>
        {[
          ['Verity', 5, P.green],
          ['Strong prompted baseline (B2)', 15, '#7B8BA3'],
        ].map((r, i) => (
          <div
            key={r[0]}
            style={{
              display: 'flex',
              alignItems: 'center',
              height: 105,
              borderTop: '1px solid #E0E7EF',
            }}
          >
            <div style={{ width: 500, fontSize: i === 0 ? 36 : 29, fontWeight: 700 }}>{r[0]}</div>
            <div style={{ width: 770, display: 'flex', alignItems: 'center', gap: 24 }}>
              <div
                style={{
                  height: 38,
                  width: (Number(r[1]) / 15) * 620 * grow,
                  borderRadius: 5,
                  background: r[2] as string,
                }}
              />
              <span style={{ fontSize: 42, fontWeight: 700 }}>{r[1]}%</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 110, top: 650, display: 'flex', gap: 65 }}>
        {[
          ['Overall accuracy', '71.7% / 77.5%'],
          ['Answer coverage', '63.3% / 100%'],
        ].map((r) => (
          <div key={r[0]}>
            <div style={{ fontSize: 22, color: P.muted }}>{r[0]} Â· Verity / B2</div>
            <div style={{ fontSize: 38, fontWeight: 700, marginTop: 12 }}>{r[1]}</div>
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 110, top: 800, fontSize: 26, color: P.muted }}>
        Indicative evidence, not a general accuracy claim. Full methods and misses: docs/EVAL.md
      </div>
    </>
  );
}
function Close() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: P.navy, color: 'white' }}>
      <div style={{ position: 'absolute', left: 110, top: 140, ...rise(f) }}>
        <Brand />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 110,
          top: 370,
          fontSize: 76,
          fontWeight: 700,
          lineHeight: 1.12,
          letterSpacing: -2,
          ...rise(f, 12),
        }}
      >
        Know what you can say.
        <br />
        <span style={{ color: '#83AEFF' }}>Know what still needs proof.</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 114,
          top: 660,
          fontSize: 30,
          color: '#BDCEE4',
          ...rise(f, 28),
        }}
      >
        Context you can ship on.
      </div>
      <div
        style={{
          position: 'absolute',
          left: 114,
          top: 790,
          fontFamily: Mono,
          fontSize: 25,
          color: '#A1B8D5',
          ...rise(f, 38),
        }}
      >
        github.com/sakibul-shovon/verity
        <br />
        <span style={{ fontFamily: Sans, lineHeight: 2 }}>
          Install link and setup guide in the description.
        </span>
      </div>
    </AbsoluteFill>
  );
}
function SceneBody({ scene }: { scene: Scene }) {
  switch (scene.id) {
    case 'opening':
      return <Opening />;
    case 'title':
      return <Title />;
    case 'check':
      return (
        <>
          <Header scene={scene} />
          <Clip name="check" from={2} to={22.2} rect={checkRect} />
        </>
      );
    case 'evidence':
      return <Evidence scene={scene} />;
    case 'wording':
      return (
        <>
          <Header scene={scene} />
          <Clip name="inspector" from={25.1} to={35.5} rect={wordingRect} />
        </>
      );
    case 'simulate':
      return (
        <>
          <Header scene={scene} />
          <Clip name="simulate" from={1.5} to={24.3} rect={simRect} />
        </>
      );
    case 'receipt':
      return (
        <>
          <Header scene={scene} />
          <Clip name="receipt" from={6} to={21.3} rect={receiptRect} />
        </>
      );
    case 'overview':
      return (
        <>
          <Header scene={scene} />
          <Clip name="overview" from={3} to={15.5} rect={overviewRect} />
        </>
      );
    case 'trust':
      return <Trust scene={scene} />;
    case 'proof':
      return <Proof scene={scene} />;
    case 'close':
      return <Close />;
    default:
      return null;
  }
}
export function Film({ scenes }: { scenes: Scene[] }) {
  let at = 0;
  return (
    <AbsoluteFill style={{ background: P.paper, fontFamily: Sans, color: P.ink }}>
      {scenes.map((scene) => {
        const start = at;
        const frames = Math.round(scene.duration * 30);
        at += frames;
        const dark = ['opening', 'title', 'close'].includes(scene.id);
        return (
          <Sequence key={scene.id} from={start} durationInFrames={frames} name={scene.id}>
            <SceneBody scene={scene} />
            <Html5Audio src={staticFile(`voice/${scene.id}.wav`)} />
            <Caption scene={scene} dark={dark} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
