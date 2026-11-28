import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
  delayRender,
  continueRender,
} from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import {
  FPS,
  INTRO_FRAMES,
  OUTRO_FRAMES,
  SLIDES,
  SLIDE_FRAMES,
  TRANSITION_FRAMES,
  type Slide,
} from './slides';

const FONT_FACES = `
@font-face{font-family:'Tajawal';src:url('${staticFile('fonts/Tajawal-400.ttf')}') format('truetype');font-weight:400;font-style:normal;}
@font-face{font-family:'Tajawal';src:url('${staticFile('fonts/Tajawal-500.ttf')}') format('truetype');font-weight:500;font-style:normal;}
@font-face{font-family:'Tajawal';src:url('${staticFile('fonts/Tajawal-700.ttf')}') format('truetype');font-weight:700;font-style:normal;}
@font-face{font-family:'Tajawal';src:url('${staticFile('fonts/Tajawal-800.ttf')}') format('truetype');font-weight:800;font-style:normal;}
`;

const Fonts: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [handle] = useState(() => delayRender('loading Tajawal'));
  useEffect(() => {
    Promise.all([
      document.fonts.load('400 32px Tajawal'),
      document.fonts.load('500 32px Tajawal'),
      document.fonts.load('700 32px Tajawal'),
      document.fonts.load('800 32px Tajawal'),
    ]).then(() => continueRender(handle));
  }, [handle]);
  return <>{children}</>;
};

const C = {
  ink: '#E8EEF2',
  dim: '#93A1AE',
  faint: '#5E6C7A',
  line: '#243341',
  green: '#059669',
  greenBright: '#10B981',
  teal: '#0FA3A3',
  red: '#DC2626',
  bg: '#0B1219',
  panel: '#111B24',
};

const Backdrop: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(1100px 620px at 82% -8%, rgba(5,150,105,.16), transparent 62%),
                   radial-gradient(900px 600px at 6% 108%, rgba(15,163,163,.10), transparent 60%),
                   ${C.bg}`,
    }}
  >
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `linear-gradient(${C.line}33 1px, transparent 1px), linear-gradient(90deg, ${C.line}33 1px, transparent 1px)`,
        backgroundSize: '64px 64px',
        maskImage: 'radial-gradient(1000px 700px at 60% 40%, black, transparent 78%)',
        opacity: 0.28,
      }}
    />
    <div style={{ position: 'absolute', inset: 0, border: `1px solid ${C.line}`, borderRadius: 0 }} />
  </AbsoluteFill>
);

const Brand: React.FC<{ step: number; total: number }> = ({ step, total }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 14, direction: 'rtl' }}>
    <div
      style={{
        width: 34,
        height: 34,
        borderRadius: 9,
        background: C.green,
        color: '#fff',
        display: 'grid',
        placeItems: 'center',
        fontWeight: 800,
        fontSize: 18,
      }}
    >
      و
    </div>
    <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
      <span style={{ fontFamily: 'Tajawal', fontWeight: 800, fontSize: 17, color: C.ink }}>
        وَرَف | WARAF
      </span>
      <span style={{ fontFamily: 'Tajawal', fontSize: 11, color: C.faint, letterSpacing: '0.08em' }}>
        CLINICAL OPERATING SYSTEM
      </span>
    </div>
    <div style={{ width: 1, height: 26, background: C.line, margin: '0 12px' }} />
    <span style={{ fontFamily: 'Tajawal', fontSize: 13, color: C.dim }}>
      جولة تعريفية · {step} / {total}
    </span>
  </div>
);

const ProgressStrip: React.FC<{ index: number; total: number }> = ({ index, total }) => (
  <div style={{ position: 'absolute', bottom: 34, left: 72, right: 72, display: 'flex', gap: 6, direction: 'ltr' }}>
    {Array.from({ length: total }).map((_, i) => (
      <div
        key={i}
        style={{
          height: 3,
          flex: 1,
          borderRadius: 2,
          background: i <= index ? C.greenBright : C.line,
          opacity: i <= index ? 1 : 0.7,
        }}
      />
    ))}
  </div>
);

const BrowserFrame: React.FC<{ slide: Slide; index: number }> = ({ slide, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200, mass: 0.9 } });
  const zoom = interpolate(frame, [0, SLIDE_FRAMES], [1.0, 1.045], { extrapolateRight: 'clamp' });
  const translateY = interpolate(enter, [0, 1], [26, 0]);
  const opacity = interpolate(enter, [0, 1], [0, 1]);

  return (
    <div
      style={{
        width: 1090,
        height: 742,
        borderRadius: 14,
        border: `1px solid ${C.line}`,
        background: C.panel,
        overflow: 'hidden',
        opacity,
        transform: `translateY(${translateY}px)`,
        boxShadow: '0 40px 120px rgba(0,0,0,.45)',
        direction: 'ltr',
      }}
    >
      <div
        style={{
          height: 42,
          display: 'flex',
          alignItems: 'center',
          gap: 9,
          padding: '0 16px',
          borderBottom: `1px solid ${C.line}`,
          background: '#0E1720',
        }}
      >
        <span style={{ width: 9, height: 9, borderRadius: '50%', background: C.red }} />
        <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#3E4C58' }} />
        <span style={{ width: 9, height: 9, borderRadius: '50%', background: C.teal }} />
        <div
          style={{
            marginInlineStart: 18,
            flex: 1,
            height: 24,
            borderRadius: 7,
            background: '#0A1219',
            border: `1px solid ${C.line}`,
            display: 'flex',
            alignItems: 'center',
            padding: '0 12px',
            fontFamily: 'Tajawal',
            fontSize: 12,
            color: C.dim,
          }}
        >
          app.waraf.clinic{slide.route}
        </div>
        <span style={{ fontFamily: 'Tajawal', fontSize: 11, color: C.faint }}>{String(index + 1).padStart(2, '0')}</span>
      </div>
      <div style={{ width: '100%', height: 'calc(100% - 42px)', overflow: 'hidden', position: 'relative' }}>
        <Img
          src={staticFile(`screens/${slide.image}.png`)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'top right',
            transform: `scale(${zoom})`,
            transformOrigin: 'top right',
          }}
        />
      </div>
    </div>
  );
};

const SlideScene: React.FC<{ slide: Slide; index: number }> = ({ slide, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200, mass: 0.85 } });
  const titleX = interpolate(enter, [0, 1], [54, 0]);
  const titleOpacity = interpolate(enter, [0, 1], [0, 1]);
  const accentHeight = interpolate(frame, [6, 30], [0, 92], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ fontFamily: 'Tajawal' }}>
      <Backdrop />
      <div style={{ position: 'absolute', top: 40, right: 72, left: 72 }}>
        <Brand step={index + 1} total={SLIDES.length} />
      </div>

      <div
        style={{
          position: 'absolute',
          top: 176,
          right: 72,
          width: 560,
          direction: 'rtl',
          opacity: titleOpacity,
          transform: `translateX(${titleX}px)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 22 }}>
          <div style={{ width: 3, height: 20, background: C.teal, borderRadius: 2 }} />
          <span style={{ fontSize: 15, color: C.teal, letterSpacing: '0.12em', fontWeight: 700 }}>
            {slide.eyebrow}
          </span>
        </div>
        <div style={{ display: 'flex' }}>
          <div
            style={{
              width: 3,
              height: accentHeight,
              background: C.greenBright,
              borderRadius: 2,
              marginInlineStart: 18,
              marginTop: 8,
            }}
          />
          <h1
            style={{
              margin: 0,
              fontSize: 62,
              lineHeight: 1.16,
              fontWeight: 800,
              color: C.ink,
              letterSpacing: '-0.02em',
            }}
          >
            {slide.title}
          </h1>
        </div>
        <div style={{ marginTop: 38, display: 'flex', flexDirection: 'column', gap: 18 }}>
          {slide.bullets.map((b, i) => {
            const bEnter = spring({ frame: frame - 12 - i * 7, fps, config: { damping: 200 } });
            return (
              <div
                key={b}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  opacity: interpolate(bEnter, [0, 1], [0, 1]),
                  transform: `translateX(${interpolate(bEnter, [0, 1], [26, 0])}px)`,
                }}
              >
                <div style={{ width: 7, height: 7, background: C.greenBright, borderRadius: 2, flexShrink: 0 }} />
                <span style={{ fontSize: 21, color: C.dim, fontWeight: 500 }}>{b}</span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 46, display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 14, color: C.faint }}>وَرَف · منظومة تشغيل العيادة</span>
          <span style={{ width: 46, height: 1, background: C.line }} />
        </div>
      </div>

      <div style={{ position: 'absolute', top: 158, left: 72 }}>
        <BrowserFrame slide={slide} index={index} />
      </div>

      <ProgressStrip index={index} total={SLIDES.length} />
    </AbsoluteFill>
  );
};

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 200, mass: 1 } });
  const line = interpolate(frame, [18, 54], [0, 640], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ fontFamily: 'Tajawal', alignItems: 'center', justifyContent: 'center' }}>
      <Backdrop />
      <div style={{ direction: 'rtl', textAlign: 'center', opacity: interpolate(s, [0, 1], [0, 1]), transform: `translateY(${interpolate(s, [0, 1], [30, 0])}px)` }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 30 }}>
          <div
            style={{
              width: 84,
              height: 84,
              borderRadius: 20,
              background: C.green,
              color: '#fff',
              fontSize: 44,
              fontWeight: 800,
              display: 'grid',
              placeItems: 'center',
              boxShadow: `0 0 0 1px ${C.greenBright}55, 0 24px 70px rgba(5,150,105,.28)`,
            }}
          >
            و
          </div>
        </div>
        <h1 style={{ margin: 0, fontSize: 104, fontWeight: 800, color: C.ink, letterSpacing: '-0.03em' }}>
          وَرَف
        </h1>
        <p style={{ margin: '8px 0 0', fontSize: 30, color: C.teal, fontWeight: 700, letterSpacing: '0.06em' }}>
          منصة تشغيل العيادات التجميلية
        </p>
        <p style={{ margin: '22px auto 0', fontSize: 22, color: C.dim, maxWidth: 740, lineHeight: 1.7 }}>
          من الحجز الأول حتى الإجراء الطبي الموثّق — نظام واحد يجمع المواعيد، والملفات السريرية،
          ومتابعة العلاجات، والفريق والفروع.
        </p>
        <div style={{ width: line, height: 2, background: `linear-gradient(90deg, ${C.greenBright}, ${C.teal})`, margin: '42px auto 0', borderRadius: 2 }} />
        <p style={{ margin: '22px 0 0', fontSize: 15, color: C.faint, letterSpacing: '0.2em' }}>
          جولة تعريفية داخل النظام
        </p>
      </div>
    </AbsoluteFill>
  );
};

const Outro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame, fps, config: { damping: 200, mass: 1 } });
  return (
    <AbsoluteFill style={{ fontFamily: 'Tajawal', alignItems: 'center', justifyContent: 'center' }}>
      <Backdrop />
      <div style={{ direction: 'rtl', textAlign: 'center', opacity: interpolate(s, [0, 1], [0, 1]), transform: `scale(${interpolate(s, [0, 1], [0.96, 1])})` }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12, padding: '10px 22px', border: `1px solid ${C.line}`, borderRadius: 999, background: C.panel }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.greenBright }} />
          <span style={{ fontSize: 15, color: C.teal, fontWeight: 700 }}>وَرَف | WARAF</span>
        </div>
        <h1 style={{ margin: '30px 0 0', fontSize: 78, fontWeight: 800, color: C.ink, letterSpacing: '-0.025em' }}>
          عيادتك، تعمل بدقّة أعلى.
        </h1>
        <p style={{ margin: '18px 0 0', fontSize: 24, color: C.dim }}>
          جرّب النظام مع بيانات حقيقية — بدون بطاقة ائتمان.
        </p>
        <div style={{ marginTop: 42, display: 'flex', justifyContent: 'center', gap: 14 }}>
          <div style={{ padding: '15px 30px', borderRadius: 11, background: C.green, color: '#fff', fontSize: 19, fontWeight: 700 }}>
            ابدأ تجربتك
          </div>
          <div style={{ padding: '15px 30px', borderRadius: 11, border: `1px solid ${C.line}`, color: C.ink, fontSize: 19, fontWeight: 500 }}>
            استعرض الديمو
          </div>
        </div>
        <p style={{ margin: '40px 0 0', fontSize: 14, color: C.faint, letterSpacing: '0.12em' }}>
          app.waraf.clinic · وَرَف كلينيكال أوبراتينغ سيستم
        </p>
      </div>
    </AbsoluteFill>
  );
};

export const Walkthrough: React.FC = () => {
  return (
    <Fonts>
      <TransitionSeries>
        <TransitionSeries.Sequence durationInFrames={INTRO_FRAMES}>
          <Intro />
        </TransitionSeries.Sequence>
        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })} />
        {SLIDES.map((slide, index) => (
          <React.Fragment key={slide.image}>
            <TransitionSeries.Sequence durationInFrames={SLIDE_FRAMES}>
              <SlideScene slide={slide} index={index} />
            </TransitionSeries.Sequence>
            {index < SLIDES.length - 1 ? (
              <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })} />
            ) : null}
          </React.Fragment>
        ))}
        <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })} />
        <TransitionSeries.Sequence durationInFrames={OUTRO_FRAMES}>
          <Outro />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </Fonts>
  );
};
