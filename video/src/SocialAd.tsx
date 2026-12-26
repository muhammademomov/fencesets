import React from 'react';
import {AbsoluteFill, Audio, Easing, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame} from 'remotion';
import {BOARD_AT, PART_AT, S, TOTAL} from './ad-timing.mjs';

// Social ad for Instagram / Facebook. Drawn on a 1080x1920 canvas; the 4:5 feed version is a window onto the same canvas.
// The fence is rendered in Blender: one picture per building stage (full stills k00..k07, then only
// the fence area, stacked in 3d/strip_*.png) plus the loose parts (3d/sp*.png) that fall into place.
export type AdProps = {feed: boolean; price: string};
export const AD_TOTAL = TOTAL;
const INK = '#14201b', ACC = '#1f6b4f', MINT = '#7fdcb4', FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const FEED_Y = 296;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const ad = (f: string) => staticFile(`ad/${f}`);
const k3 = (n: number) => ad(`3d/k${String(n).padStart(2, '0')}.jpg`);
const pop = (f: number, at: number) => spring({frame: f - at, fps: 30, config: {damping: 15, stiffness: 170}});

const Rise: React.FC<{at?: number; children: React.ReactNode; style?: React.CSSProperties}> = ({at = 0, children, style}) => {
	const p = pop(useCurrentFrame(), at);
	return <div style={{opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 46}px)`, ...style}}>{children}</div>;
};

const Clip: React.FC<{src: string; from: number; rate?: number; zoom?: [number, number]; dur: number; origin?: string}> = ({src, from, rate = 1, zoom = [1.1, 1.16], dur, origin = '50% 0%'}) => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill style={{background: '#000'}}>
			<OffthreadVideo muted src={ad(`raw/${src}`)} startFrom={Math.round(from * 30)} playbackRate={rate}
				style={{width: '100%', height: '100%', objectFit: 'cover', filter: 'contrast(1.06) saturate(1.08)', transform: `scale(${interpolate(f, [0, dur], zoom)})`, transformOrigin: origin}} />
			<AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(6,14,10,.72) 0%, rgba(6,14,10,.5) 30%, rgba(6,14,10,0) 52%)'}} />
		</AbsoluteFill>
	);
};

const Head: React.FC<{top: number; size?: number; color?: string; children: React.ReactNode}> = ({top, size = 118, color = '#fff', children}) => (
	<div style={{position: 'absolute', left: 70, right: 70, top, fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: -size * 0.03, color}}>{children}</div>
);

const Hook: React.FC<{t: number}> = ({t}) => (
	<AbsoluteFill>
		<Clip src="work-7.mp4" from={3.2} dur={60} />
		<Head top={t + 20} size={150}>This isn’t<br />wood.</Head>
	</AbsoluteFill>
);

const Claim: React.FC<{t: number}> = ({t}) => (
	<AbsoluteFill>
		<Clip src="work-7.mp4" from={12} dur={75} />
		<Head top={t + 20} size={124}>
			<Rise>It’s <span style={{color: MINT}}>composite.</span></Rise>
			<Rise at={15} style={{fontSize: 62, lineHeight: 1.18, letterSpacing: -1, fontWeight: 700, marginTop: 26}}>Won’t rot, swell<br />or grow mold.</Rise>
		</Head>
	</AbsoluteFill>
);

// Corners of each board on screen, projected from the Blender camera: [left bottom, left top, right bottom, right top] (y)
const ROWS = [[1393, 1341, 1315, 1267], [1342, 1290, 1268, 1221], [1292, 1240, 1222, 1174], [1241, 1189, 1175, 1127], [1190, 1137, 1128, 1080], [1138, 1086, 1081, 1032],
	[1087, 1034, 1033, 985], [1035, 982, 985, 937], [982, 929, 937, 889], [930, 877, 889, 840], [877, 824, 840, 792], [824, 770, 792, 743]];
const rowClip = (i: number, m: number, x1 = 830) => {
	const [lb, lt, rb, rt] = ROWS[i], a = 238, b = 816, at = (y0: number, y1: number, x: number) => y0 + ((y1 - y0) * (x - a)) / (b - a);
	return `polygon(${a}px ${lt - m}px, ${x1}px ${at(lt, rt, x1) - m}px, ${x1}px ${at(lb, rb, x1) + m}px, ${a}px ${lb + m}px)`;
};
const FALL = 10;
const fallY = (f: number, at: number, dist: number) => -dist * (1 - Easing.in(Easing.quad)(interpolate(f, [at - FALL, at], [0, 1], clamp)));

const Part: React.FC<{img: string; at: number; dist: number; clip?: string}> = ({img, at, dist, clip}) => {
	const f = useCurrentFrame();
	if (f < at - FALL || f >= at) return null;
	return (
		<div style={{position: 'absolute', inset: 0, transform: `translateY(${fallY(f, at, dist)}px)`}}>
			<Img src={ad(`3d/${img}.png`)} style={{position: 'absolute', width: 1080, height: 1920, clipPath: clip}} />
		</div>
	);
};

// Fence area of the canvas that the strips hold: 940x780 px at (140, 690)
const Tile: React.FC<{strip: string; row: number; show: boolean; clip?: string; filter?: string}> = ({strip, row, show, clip, filter}) => (
	<div style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, clipPath: clip, filter, visibility: show ? 'visible' : 'hidden'}}>
		<div style={{position: 'absolute', left: 140, top: 690, width: 940, height: 780, overflow: 'hidden', clipPath: 'inset(3px 0 3px 3px)'}}>
			<Img src={ad(`3d/${strip}.png`)} style={{position: 'absolute', left: 0, top: -780 * row, width: 940}} />
		</div>
	</div>
);
const Stage: React.FC<{n: number; show: boolean}> = ({n, show}) => n < 8
	? <Img src={k3(n)} style={{position: 'absolute', width: 1080, height: 1920, visibility: show ? 'visible' : 'hidden'}} />
	: <Tile strip={n < 13 ? 'strip_d' : 'strip_e'} row={n < 13 ? n - 8 : n - 13} show={show} />;

const Build: React.FC<{t: number; feed: boolean}> = ({t, feed}) => {
	const f = useCurrentFrame();
	const landed = [PART_AT.posts, PART_AT.railBottom, ...BOARD_AT, PART_AT.railTop, PART_AT.caps];
	const stage = landed.filter((a) => f >= a).length;
	const last = landed.filter((a) => f >= a).pop() ?? -99;
	const jolt = f - last < 4 ? [7, -4, 2, 0][Math.floor(f - last)] ?? 0 : 0;
	const z = interpolate(f, [0, S.colors - S.build], [1.0, 1.05]);
	const chips: [string, number][] = [['Aluminum post', PART_AT.posts], ['Rails', PART_AT.railBottom], ['Composite boards', BOARD_AT[0]], ['Cap + hardware', PART_AT.caps]];
	return (
		<AbsoluteFill style={{background: '#dfe8e2'}}>
			<AbsoluteFill style={{transform: `scale(${z}) translateY(${jolt}px)`, transformOrigin: '50% 55%'}}>
				{/* every still stays mounted, so nothing flickers while a picture loads */}
				{Array.from({length: 17}, (_, n) => <Stage key={n} n={n} show={n === stage || (n === 7 && stage > 7)} />)}
				<Part img="spP" at={PART_AT.posts} dist={1500} />
				<Part img="spR" at={PART_AT.railBottom} dist={1450} clip="polygon(0 1290px, 1080px 1290px, 1080px 1450px, 0 1450px)" />
				{BOARD_AT.map((a, i) => <Part key={i} img={['spA', 'spB', 'spC'][i % 3]} at={a} dist={1450 - i * 50} clip={rowClip(i, 12)} />)}
				<Part img="spR" at={PART_AT.railTop} dist={900} clip="polygon(0 690px, 1080px 690px, 1080px 800px, 0 800px)" />
				<Part img="spK" at={PART_AT.caps} dist={900} />
			</AbsoluteFill>
			<Head top={t} size={104} color={INK}>One kit.<br /><span style={{color: ACC}}>One full section.</span></Head>
			<div style={{position: 'absolute', left: 70, top: t + 232, width: 940, display: 'flex', flexWrap: 'wrap', gap: feed ? 9 : 14, fontFamily: FONT}}>
				{chips.map(([label, at]) => (
					<div key={label} style={{transform: `scale(${pop(f, at)})`, background: '#fff', color: INK, borderRadius: 999, padding: feed ? '10px 17px' : '11px 24px', fontSize: feed ? 27 : 34, whiteSpace: 'nowrap', fontWeight: 700, boxShadow: '0 6px 18px rgba(20,40,30,.14)'}}>
						<span style={{color: ACC}}>✓</span> {label}
					</div>
				))}
			</div>
		</AbsoluteFill>
	);
};

const COLORS: [string, string][] = [['coffee', '#5b4332'], ['teak', '#a66a3a'], ['black', '#262423'], ['white', '#e6e6e1']];
const Colors: React.FC<{t: number}> = ({t}) => {
	const f = useCurrentFrame();
	const cur = Math.min(3, Math.floor(f / 30));
	return (
		<AbsoluteFill style={{background: '#dfe8e2'}}>
			<AbsoluteFill style={{transform: `scale(${interpolate(f, [0, 120], [1.05, 1.1])})`, transformOrigin: '50% 55%'}}>
				<Stage n={7} show />
				<Stage n={16} show />
				{COLORS.slice(1).map(([n], j) => {
					const at = (j + 1) * 30;
					return ROWS.map((_, i) => {
						const p = interpolate(f, [at + i * 0.9 - 2, at + i * 0.9 + 8], [0, 1], {...clamp, easing: Easing.inOut(Easing.quad)});
						// the teak render came out brighter than the real teak board, so it is toned to match the catalog swatch
						return <Tile key={n + i} strip="strip_f" row={j} show={p > 0} clip={rowClip(i, 1, 238 + 578 * p)} filter={n === 'teak' ? 'saturate(.8) brightness(.9)' : undefined} />;
					});
				})}
			</AbsoluteFill>
			<Head top={t} size={104} color={INK}>4 colors.</Head>
			<div style={{position: 'absolute', left: 70, top: t + 140, display: 'flex', gap: 26, alignItems: 'center', fontFamily: FONT}}>
				{COLORS.map(([n, hex], c) => (
					<div key={n} style={{width: 112, height: 112, borderRadius: 999, background: hex, border: '6px solid #fff', boxShadow: c === cur ? `0 0 0 8px ${ACC}` : '0 6px 18px rgba(20,40,30,.18)', transform: `scale(${c === cur ? 1.06 : 0.86})`}} />
				))}
				<div key={cur} style={{fontSize: 70, fontWeight: 800, letterSpacing: -1.5, color: INK, marginLeft: 14, textTransform: 'capitalize'}}>{COLORS[cur][0]}</div>
			</div>
		</AbsoluteFill>
	);
};

const Install: React.FC<{t: number}> = ({t}) => (
	<AbsoluteFill>
		<Sequence durationInFrames={30}><Clip src="work-8.mp4" from={0.6} rate={1.4} dur={30} /></Sequence>
		<Sequence from={30} durationInFrames={30}><Clip src="work-6.mp4" from={92.6} rate={1.6} dur={30} /></Sequence>
		<Sequence from={60} durationInFrames={30}><Clip src="work-3.mp4" from={7} rate={1.3} dur={30} /></Sequence>
		<Head top={t + 20} size={124}><Rise>Install it<br /><span style={{color: MINT}}>yourself.</span></Rise></Head>
	</AbsoluteFill>
);

const STYLES = ['skyline-slat', 'liberty-privacy', 'fleur-lattice', 'heritage-privacy', 'horizon-semi-privacy', 'metro-privacy', 'garden-trellis', 'liberty-shadowline', 'ripple-lattice', 'heritage-semi-privacy'];
const Styles: React.FC<{t: number; price: string}> = ({t, price}) => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill style={{background: '#eef3ef', fontFamily: FONT, color: INK}}>
			<Head top={t} size={104} color={INK}><Rise>10 styles.</Rise></Head>
			<div style={{position: 'absolute', left: 70, right: 70, top: t + 128, transform: `scale(${pop(f, 15)})`, transformOrigin: '0 50%', background: ACC, color: '#fff', borderRadius: 28, padding: '20px 36px', display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
				<div style={{fontSize: 74, fontWeight: 800, letterSpacing: -2}}>{price ? <>From {price}</> : 'Wholesale prices'}</div>
				<div style={{fontSize: 32, fontWeight: 600, lineHeight: 1.2, textAlign: 'right'}}>per kit<br />{price ? '4 ft tall × 6 ft wide' : '6 ft wide section'}</div>
			</div>
			<div style={{position: 'absolute', left: 70, right: 70, top: t + 290, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 17}}>
				{STYLES.map((s, i) => {
					const p = pop(f, i * 2.5);
					return <Img key={s} src={ad(`styles/style-${s}.jpg`)} style={{width: 302, height: 224, objectFit: 'cover', borderRadius: 20, margin: i === 3 || i === 8 ? '0 0 0 80px' : i === 4 || i === 9 ? '0 80px 0 0' : 0, // rows of 3, 2, 3, 2
						 transform: `scale(${0.7 + 0.3 * p})`, opacity: Math.min(1, p * 1.5)}} />;
				})}
			</div>
		</AbsoluteFill>
	);
};

const End: React.FC<{t: number}> = ({t}) => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill style={{background: INK, fontFamily: FONT, color: '#fff'}}>
			<Img src={ad('hero-about.jpg')} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: '35% 50%', transform: `scale(${interpolate(f, [0, 105], [1.02, 1.1])})`}} />
			<AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(8,18,13,.78) 0%, rgba(8,18,13,.62) 55%, rgba(8,18,13,.12) 100%)'}} />
			<div style={{position: 'absolute', left: 70, right: 70, top: t + 70, textAlign: 'center'}}>
				<Rise style={{display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 26}}>
					<Img src={staticFile('logo-dark.svg')} style={{width: 118, height: 118}} />
					<span style={{fontSize: 96, fontWeight: 800, letterSpacing: -2.5}}>Fence<span style={{color: MINT}}>Sets</span></span>
				</Rise>
				<Rise at={8} style={{fontSize: 108, fontWeight: 800, letterSpacing: -3, lineHeight: 1.04, marginTop: 76}}>Get your<br />free quote.</Rise>
				<Rise at={16} style={{marginTop: 64}}>
					<span style={{display: 'inline-block', background: MINT, color: INK, borderRadius: 999, padding: '28px 62px', fontSize: 62, fontWeight: 800, letterSpacing: -1, transform: `scale(${1 + 0.025 * Math.sin((f / 15) * Math.PI)})`}}>fencesets.com</span>
				</Rise>
				<Rise at={24} style={{fontSize: 36, fontWeight: 600, lineHeight: 1.35, marginTop: 62, color: '#e6f0ea'}}>Free delivery within 100 miles<br />of Jeffersontown, KY</Rise>
			</div>
		</AbsoluteFill>
	);
};

export const SocialAd: React.FC<AdProps> = ({feed, price}) => {
	// Text starts below the Reels / Stories header (top 14 %), or just inside the 4:5 window.
	const t = feed ? FEED_Y + 64 : 290;
	return (
		<AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
			<Audio src={ad('music.wav')} />
			<div style={{position: 'absolute', left: 0, top: feed ? -FEED_Y : 0, width: 1080, height: 1920}}>
				<Sequence from={S.hook} durationInFrames={S.claim}><Hook t={t} /></Sequence>
				<Sequence from={S.claim} durationInFrames={S.build - S.claim}><Claim t={t} /></Sequence>
				<Sequence from={S.build} durationInFrames={S.colors - S.build}><Build t={t} feed={feed} /></Sequence>
				<Sequence from={S.colors} durationInFrames={S.install - S.colors}><Colors t={t} /></Sequence>
				<Sequence from={S.install} durationInFrames={S.styles - S.install}><Install t={t} /></Sequence>
				<Sequence from={S.styles} durationInFrames={S.end - S.styles}><Styles t={t} price={price} /></Sequence>
				<Sequence from={S.end}><End t={t} /></Sequence>
			</div>
		</AbsoluteFill>
	);
};
