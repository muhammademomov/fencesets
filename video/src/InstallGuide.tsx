import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';

const BG = '#0b0f0e', CARD = '#121a17', LINE = '#1f2b27', INK = '#f1f5f3', MUTE = '#8d9a95', MINT = '#7fdcb4';
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';

export const INTRO = 120, STEP = 150, OUTRO = 150;

type Step = {title: string; tip: string; img?: string; contain?: boolean; z?: number; origin?: string};
export const STEPS: Step[] = [
	{title: 'Plan the line', tip: 'Mark a column every 1.8 m (5′ 11″).\nCall 811 before you dig.'},
	{title: 'Prepare the ground', tip: 'Use a concrete patio, or pour\na small concrete footing.', img: 'step-b1.jpg', z: 1.3, origin: 'right bottom'},
	{title: 'Bolt down the base', tip: '4 expansion bolts per base.\nCheck that it is level.', },
	{title: 'Slide on the column', tip: 'The aluminum column slides\nright over the metal base.', img: 'step-a2.jpg'},
	{title: 'Bottom rail', tip: 'Set the aluminum closing line\nat the bottom, between columns.', img: 'step-s3.jpg'},
	{title: 'Slide in the boards', tip: 'Drop the boards in one by one:\n9, 10 or 11 per set.', img: 'step-s4.jpg'},
	{title: 'Top rail', tip: 'Close the top with the\nsecond closing line.', img: 'step-s5.jpg'},
	{title: 'Cover line & cap', tip: 'Snap on the cover line\nand the column cap. Done!', img: 'step-s6.jpg'},
];

const fadeIn = (f: number, start = 0, len = 15) => interpolate(f, [start, start + len], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
const slide = (f: number, start = 0, len = 18, dist = 40) => interpolate(f, [start, start + len], [dist, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});

const Plan: React.FC = () => {
	const f = useCurrentFrame();
	const draw = interpolate(f, [10, 50], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const xs = [140, 460, 780];
	return (
		<svg viewBox="0 0 920 520" style={{width: '100%', height: '100%', background: '#eef3f0'}}>
			<rect x="0" y="330" width="920" height="190" fill="#cfd9d3" />
			<line x1="60" y1="300" x2={60 + 800 * draw} y2="300" stroke="#c9302c" strokeWidth="6" strokeDasharray="22 14" />
			{xs.map((x, i) => {
				const s = spring({frame: f - 45 - i * 12, fps: 30, config: {damping: 11}});
				return <rect key={x} x={x - 28} y={272} width={56} height={56} rx={6} fill="#151515" style={{transform: `scale(${s})`, transformOrigin: `${x}px 300px`}} />;
			})}
			{[0, 1].map((i) => {
				const o = fadeIn(f, 85 + i * 10);
				const x1 = xs[i], x2 = xs[i + 1];
				return (
					<g key={i} opacity={o}>
						<path d={`M${x1} 390H${x2}M${x1} 372v36M${x2} 372v36`} stroke="#1c8a5b" strokeWidth="5" />
						<text x={(x1 + x2) / 2} y="450" textAnchor="middle" fontSize="44" fontWeight="800" fill="#1c8a5b" fontFamily={FONT}>1.8 m</text>
					</g>
				);
			})}
		</svg>
	);
};

const Base: React.FC = () => {
	const f = useCurrentFrame();
	const plate = spring({frame: f - 5, fps: 30, config: {damping: 13}});
	const bolts = [300, 360, 560, 620];
	const lvl = fadeIn(f, 80, 15);
	return (
		<svg viewBox="0 0 920 520" style={{width: '100%', height: '100%', background: '#eef3f0'}}>
			<rect x="0" y="380" width="920" height="140" fill="#b9c2bd" />
			<rect x="0" y="380" width="920" height="8" fill="#a5afa9" />
			<text x="40" y="470" fontSize="30" fill="#6f7b75" fontFamily={FONT} fontWeight="700">CONCRETE</text>
			<g style={{transform: `translateY(${(1 - plate) * -260}px)`}}>
				<rect x="280" y="360" width="360" height="20" rx="3" fill="#222" />
				<rect x="410" y="120" width="100" height="240" rx="4" fill="#2b2b2b" />
				<rect x="425" y="120" width="70" height="240" fill="#353535" />
				<text x="460" y="100" textAnchor="middle" fontSize="26" fill="#1c8a5b" fontWeight="800" fontFamily={FONT}>Metal base</text>
			</g>
			{bolts.map((x, i) => {
				const d = interpolate(f, [35 + i * 8, 55 + i * 8], [-220, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
				const o = fadeIn(f, 35 + i * 8, 6);
				return (
					<g key={x} opacity={o} style={{transform: `translateY(${d}px)`}}>
						<rect x={x - 14} y={344} width={28} height={14} rx={3} fill="#c9302c" />
						<rect x={x - 5} y={358} width={10} height={70} fill="#c9302c" />
					</g>
				);
			})}
			<text x="460" y="500" textAnchor="middle" fontSize="34" fill="#c9302c" fontWeight="800" fontFamily={FONT} opacity={fadeIn(f, 70)}>× 4 expansion bolts</text>
			<g opacity={lvl}>
				<rect x="660" y="190" width="220" height="44" rx="10" fill="#f2c230" />
				<rect x="745" y="200" width="50" height="24" rx="12" fill="#fff8d6" stroke="#9c7d12" strokeWidth="3" />
				<circle cx="770" cy="212" r="7" fill="#7fb24a" />
				<text x="770" y="275" textAnchor="middle" fontSize="26" fill="#6f7b75" fontWeight="700" fontFamily={FONT}>level ✓</text>
			</g>
		</svg>
	);
};

const Progress: React.FC<{i: number}> = ({i}) => (
	<div style={{position: 'absolute', left: 90, right: 90, bottom: 60, display: 'flex', gap: 12}}>
		{STEPS.map((_, k) => (
			<div key={k} style={{flex: 1, height: 8, borderRadius: 8, background: k <= i ? MINT : LINE}} />
		))}
	</div>
);

const Brand: React.FC = () => (
	<div style={{position: 'absolute', left: 90, top: 56, display: 'flex', alignItems: 'center', gap: 14, fontSize: 30, fontWeight: 800, color: INK}}>
		<Img src={staticFile('logo.svg')} style={{width: 52}} />
		<span>Fence<span style={{color: MINT}}>Sets</span></span>
	</div>
);

const StepScene: React.FC<{i: number}> = ({i}) => {
	const f = useCurrentFrame();
	const s = STEPS[i];
	const z0 = s.z ?? 1.02;
	const zoom = interpolate(f, [0, STEP], [z0, z0 + 0.1]);
	const out = interpolate(f, [STEP - 12, STEP], [1, 0], {extrapolateLeft: 'clamp'});
	const numScale = spring({frame: f, fps: 30, config: {damping: 12}});
	return (
		<AbsoluteFill style={{background: BG, fontFamily: FONT, color: INK, opacity: out}}>
			<Brand />
			<div style={{position: 'absolute', left: 90, top: 150, width: 1000, height: 760, borderRadius: 32, overflow: 'hidden', border: `2px solid ${LINE}`, background: s.contain ? '#fff' : CARD, opacity: fadeIn(f), transform: `translateY(${slide(f)}px)`}}>
				{s.img ? (
					<Img src={staticFile(s.img)} style={{width: '100%', height: '100%', objectFit: s.contain ? 'contain' : 'cover', transform: `scale(${zoom})`, transformOrigin: s.origin ?? 'center', padding: s.contain ? 60 : 0}} />
				) : i === 0 ? (
					<Plan />
				) : (
					<Base />
				)}
			</div>
			<div style={{position: 'absolute', left: 1170, top: 200, width: 680}}>
				<div style={{fontSize: 30, fontWeight: 700, color: MINT, letterSpacing: 4, opacity: fadeIn(f, 6)}}>STEP {i + 1} OF {STEPS.length}</div>
				<div style={{fontSize: 220, fontWeight: 900, lineHeight: 1, color: MINT, margin: '10px 0 10px', transform: `scale(${numScale})`, transformOrigin: 'left center'}}>{i + 1}</div>
				<div style={{fontSize: 74, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.5, opacity: fadeIn(f, 12), transform: `translateY(${slide(f, 12)}px)`}}>{s.title}</div>
				<div style={{fontSize: 38, lineHeight: 1.35, color: '#c4ceca', marginTop: 28, whiteSpace: 'pre-line', opacity: fadeIn(f, 24), transform: `translateY(${slide(f, 24)}px)`}}>{s.tip}</div>
			</div>
			<Progress i={i} />
		</AbsoluteFill>
	);
};

const Intro: React.FC = () => {
	const f = useCurrentFrame();
	const logo = spring({frame: f, fps: 30, config: {damping: 12}});
	const out = interpolate(f, [INTRO - 12, INTRO], [1, 0], {extrapolateLeft: 'clamp'});
	return (
		<AbsoluteFill style={{fontFamily: FONT, color: INK, opacity: out}}>
			<Img src={staticFile('coex.jpg')} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${interpolate(f, [0, INTRO], [1.05, 1.15])})`}} />
			<AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(11,15,14,.95) 0%, rgba(11,15,14,.75) 45%, rgba(11,15,14,.1) 100%)'}} />
			<div style={{position: 'absolute', left: 120, top: 250, width: 1100}}>
				<div style={{display: 'flex', alignItems: 'center', gap: 18, fontSize: 40, fontWeight: 800, transform: `scale(${logo})`, transformOrigin: 'left center'}}>
					<Img src={staticFile('logo.svg')} style={{width: 80}} /> <span>Fence<span style={{color: MINT}}>Sets</span></span>
				</div>
				<div style={{fontSize: 110, fontWeight: 900, lineHeight: 1, letterSpacing: -3, marginTop: 40, opacity: fadeIn(f, 10), transform: `translateY(${slide(f, 10, 20, 60)}px)`}}>
					How to install<br /><span style={{color: MINT}}>your fence</span>
				</div>
				<div style={{display: 'flex', gap: 16, marginTop: 44, opacity: fadeIn(f, 30)}}>
					{['8 easy steps', '1 box = 1 section', '1.8 × 1.8 m'].map((t) => (
						<div key={t} style={{fontSize: 32, padding: '14px 26px', borderRadius: 99, border: `2px solid ${LINE}`, background: 'rgba(18,26,23,.8)'}}>{t}</div>
					))}
				</div>
				<div style={{fontSize: 34, color: '#c4ceca', marginTop: 40, opacity: fadeIn(f, 50)}}>You need: drill · wrench · level</div>
			</div>
		</AbsoluteFill>
	);
};

const Outro: React.FC = () => {
	const f = useCurrentFrame();
	const check = spring({frame: f - 5, fps: 30, config: {damping: 10}});
	return (
		<AbsoluteFill style={{fontFamily: FONT, color: INK}}>
			<Img src={staticFile('embossed.jpg')} style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${interpolate(f, [0, OUTRO], [1.12, 1.02])})`}} />
			<AbsoluteFill style={{background: 'linear-gradient(0deg, rgba(11,15,14,.95) 0%, rgba(11,15,14,.6) 55%, rgba(11,15,14,.2) 100%)'}} />
			<div style={{position: 'absolute', left: 0, right: 0, bottom: 150, textAlign: 'center'}}>
				<div style={{width: 130, height: 130, borderRadius: '50%', background: MINT, color: BG, fontSize: 84, fontWeight: 900, display: 'grid', placeItems: 'center', margin: '0 auto', transform: `scale(${check})`}}>✓</div>
				<div style={{fontSize: 96, fontWeight: 900, letterSpacing: -2, marginTop: 30, opacity: fadeIn(f, 12), transform: `translateY(${slide(f, 12)}px)`}}>Section done!</div>
				<div style={{fontSize: 42, color: '#d6dfdb', marginTop: 16, opacity: fadeIn(f, 24)}}>Repeat for each section. Add 1 end post at the end of the fence.</div>
				<div style={{display: 'inline-flex', gap: 20, marginTop: 44, opacity: fadeIn(f, 40)}}>
					<div style={{fontSize: 36, fontWeight: 800, padding: '20px 40px', borderRadius: 99, background: MINT, color: BG}}>DIY · order online</div>
					<div style={{fontSize: 36, fontWeight: 800, padding: '20px 40px', borderRadius: 99, border: `3px solid ${MINT}`, color: MINT}}>Contractors · −20% on volume</div>
				</div>
				<div style={{fontSize: 30, color: MUTE, marginTop: 34, opacity: fadeIn(f, 50)}}>info@UnitedSourceGroupllc.com</div>
			</div>
		</AbsoluteFill>
	);
};

export const InstallGuide: React.FC = () => {
	useVideoConfig();
	return (
		<AbsoluteFill style={{background: BG}}>
			<Sequence durationInFrames={INTRO}><Intro /></Sequence>
			{STEPS.map((_, i) => (
				<Sequence key={i} from={INTRO + i * STEP} durationInFrames={STEP}><StepScene i={i} /></Sequence>
			))}
			<Sequence from={INTRO + STEPS.length * STEP} durationInFrames={OUTRO}><Outro /></Sequence>
		</AbsoluteFill>
	);
};
