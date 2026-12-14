import React from 'react';
import {AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, Easing} from 'remotion';

// FenceSets installation video, v2: the same 6 steps, in the same order, as the website (diy.html / support.html).
const BG = '#f4f6f3', INK = '#1c2220', MUTE = '#5d6a65', ACC = '#1f6b4f', MINT = '#7fdcb4', LINE = '#dfe5e1';
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const v2 = (f: string) => staticFile(`v2/${f}`);

export const INTRO = 150, KIT = 180, STEP = 195, REPEAT = 135, OUTRO = 150;

type Step = {title: string; text: string; tip: string; parts: [string, string][]; origin: string};
export const STEPS: Step[] = [
	{title: 'Drive the ground post', text: 'Drive the aluminum H-post into the ground with a post driver.', tip: 'About 39" (1 m) deep',
		parts: [['p-hpost.jpg', 'H-shaped ground post']], origin: '55% 55%'},
	{title: 'Put on the fence post', text: 'Slide the aluminum fence post over the H-post and secure it with screws.', tip: 'The post covers the H-post',
		parts: [['p-post.jpg', 'Aluminum fence post']], origin: '60% 45%'},
	{title: 'Set the bottom rail', text: 'Set the bottom rail insert between the posts and fasten it with L-brackets and screws.', tip: 'Keep it straight and level',
		parts: [['p-bottom.jpg', 'Bottom rail insert'], ['p-bracket.jpg', 'L-bracket + screws']], origin: '55% 80%'},
	{title: 'Slide in the boards', text: 'Slide the WPC boards into the posts one by one, from the bottom up.', tip: 'One board on top of the other',
		parts: [['p-board.jpg', 'WPC fence boards']], origin: '35% 40%'},
	{title: 'Set the top rail', text: 'Set the top rail insert on the last board and fasten it with L-brackets and screws.', tip: 'It locks the boards in place',
		parts: [['p-top.jpg', 'Top rail insert'], ['p-bracket.jpg', 'L-bracket + screws']], origin: '40% 25%'},
	{title: 'Press on the caps', text: 'Press the aluminum cap onto each post. Your section is done.', tip: 'Then build the next section',
		parts: [['p-cap.jpg', 'Aluminum post cap']], origin: '45% 20%'},
];
export const TOTAL = INTRO + KIT + STEPS.length * STEP + REPEAT + OUTRO;

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const fade = (f: number, s = 0, l = 15) => interpolate(f, [s, s + l], [0, 1], clamp);
const rise = (f: number, s = 0, l = 20, d = 40) => interpolate(f, [s, s + l], [d, 0], {...clamp, easing: Easing.out(Easing.cubic)});
const outFade = (f: number, dur: number, l = 12) => interpolate(f, [dur - l, dur], [1, 0], clamp);

const Logo: React.FC<{dark?: boolean; size?: number}> = ({dark, size = 44}) => (
	<div style={{display: 'flex', alignItems: 'center', gap: size * 0.3}}>
		<Img src={staticFile(dark ? 'logo-dark.svg' : 'logo.svg')} style={{width: size, height: size}} />
		<span style={{fontFamily: FONT, fontWeight: 800, fontSize: size * 0.72, letterSpacing: -0.5, color: dark ? '#fff' : INK}}>
			Fence<span style={{color: dark ? MINT : ACC}}>Sets</span>
		</span>
	</div>
);

// Full-bleed photo with a slow push-in and a dark gradient for text.
const PhotoBg: React.FC<{src: string; dur: number; from?: number; to?: number}> = ({src, dur, from = 1.02, to = 1.12}) => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill>
			<Img src={v2(src)} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${interpolate(f, [0, dur], [from, to])})`}} />
			<AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(8,14,12,.88) 0%, rgba(8,14,12,.55) 45%, rgba(8,14,12,.05) 80%)'}} />
		</AbsoluteFill>
	);
};

const Intro: React.FC = () => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill style={{opacity: outFade(f, INTRO)}}>
			<PhotoBg src="hero-cover.jpg" dur={INTRO} />
			<div style={{position: 'absolute', left: 140, top: 250, width: 980, fontFamily: FONT, color: '#fff'}}>
				<div style={{opacity: fade(f, 0), transform: `translateY(${rise(f, 0)}px)`}}><Logo dark size={64} /></div>
				<div style={{fontSize: 108, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2, marginTop: 56, opacity: fade(f, 10), transform: `translateY(${rise(f, 10)}px)`}}>
					How to install<br /><span style={{color: MINT}}>your fence kit</span>
				</div>
				<div style={{display: 'flex', gap: 16, marginTop: 44, opacity: fade(f, 28)}}>
					{['6 simple steps', '1 kit = one 6 ft section', 'Do it yourself'].map((t) => (
						<span key={t} style={{fontSize: 32, fontWeight: 600, padding: '12px 24px', borderRadius: 999, background: 'rgba(255,255,255,.14)', border: '1px solid rgba(255,255,255,.3)'}}>{t}</span>
					))}
				</div>
			</div>
		</AbsoluteFill>
	);
};

const Kit: React.FC = () => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill style={{background: BG, fontFamily: FONT, color: INK, opacity: fade(f, 0, 12) * outFade(f, KIT)}}>
			<div style={{position: 'absolute', left: 120, top: 70}}><Logo /></div>
			<div style={{position: 'absolute', left: 120, top: 150, fontSize: 76, fontWeight: 800, letterSpacing: -1.5, transform: `translateY(${rise(f, 4)}px)`}}>What’s in the box</div>
			<div style={{position: 'absolute', left: 120, top: 250, fontSize: 36, color: MUTE, opacity: fade(f, 12)}}>Every kit has the parts for one complete 6 ft section.</div>
			<div style={{position: 'absolute', left: 210, top: 320, width: 1500, borderRadius: 28, overflow: 'hidden', background: '#fff', boxShadow: '0 24px 60px rgba(20,40,30,.12)',
				opacity: fade(f, 18), transform: `translateY(${rise(f, 18, 24, 60)}px)`}}>
				<Img src={v2('parts-grid.jpg')} style={{width: '100%', display: 'block'}} />
			</div>
			<div style={{position: 'absolute', left: 210, top: 950, display: 'flex', gap: 28, fontSize: 32, opacity: fade(f, 50)}}>
				<span><b>You need:</b> a post driver and a drill / screwdriver</span>
				<span style={{color: '#8a5a00'}}><b>Before you dig:</b> call 811</span>
			</div>
		</AbsoluteFill>
	);
};

const Progress: React.FC<{i: number}> = ({i}) => {
	const f = useCurrentFrame();
	const p = interpolate(f, [0, STEP - 10], [0, 1], clamp);
	return (
		<div style={{display: 'flex', gap: 10, width: 640}}>
			{STEPS.map((_, k) => (
				<div key={k} style={{flex: 1, height: 10, borderRadius: 6, background: LINE, overflow: 'hidden'}}>
					<div style={{height: '100%', width: `${k < i ? 100 : k === i ? p * 100 : 0}%`, background: ACC}} />
				</div>
			))}
		</div>
	);
};

const StepScene: React.FC<{i: number}> = ({i}) => {
	const f = useCurrentFrame();
	const s = STEPS[i];
	const zoom = interpolate(f, [0, STEP], [1.0, 1.1], {...clamp, easing: Easing.inOut(Easing.quad)});
	const pop = spring({frame: f - 6, fps: 30, config: {damping: 14}});
	const CW = 1060, CH = 790;
	return (
		<AbsoluteFill style={{background: BG, fontFamily: FONT, color: INK, opacity: fade(f, 0, 10) * outFade(f, STEP, 10)}}>
			<div style={{position: 'absolute', left: 90, top: 56, right: 90, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
				<Logo />
				<Progress i={i} />
			</div>
			{/* step picture: slow push-in toward where the action happens */}
			<div style={{position: 'absolute', left: 90, top: 170, width: CW, height: CH, borderRadius: 28, overflow: 'hidden', background: '#fff',
				boxShadow: '0 24px 60px rgba(20,40,30,.14)', transform: `scale(${0.96 + 0.04 * pop})`, opacity: pop}}>
				<Img src={v2(`s${i + 1}.jpg`)} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`, transformOrigin: s.origin}} />
				{/* our step number covers the number printed in the source picture */}
				<div style={{position: 'absolute', left: 0, top: 0, width: CW * 0.175, height: CH * 0.22, background: ACC, borderBottomRightRadius: 28,
					display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 110, fontWeight: 800}}>{i + 1}</div>
			</div>
			{/* instructions */}
			<div style={{position: 'absolute', left: 1220, top: 190, width: 610}}>
				<div style={{fontSize: 30, fontWeight: 800, letterSpacing: 3, color: ACC, opacity: fade(f, 8)}}>STEP {i + 1} OF {STEPS.length}</div>
				<div style={{fontSize: 68, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1.2, marginTop: 14, opacity: fade(f, 12), transform: `translateY(${rise(f, 12)}px)`}}>{s.title}</div>
				<div style={{fontSize: 36, lineHeight: 1.4, color: '#36423d', marginTop: 26, opacity: fade(f, 22), transform: `translateY(${rise(f, 22)}px)`}}>{s.text}</div>
				<div style={{display: 'inline-block', marginTop: 26, padding: '12px 22px', borderRadius: 14, background: '#e8f3ee', color: ACC, fontSize: 30, fontWeight: 700, opacity: fade(f, 40)}}>✓ {s.tip}</div>
				<div style={{marginTop: 40, opacity: fade(f, 52)}}>
					<div style={{fontSize: 24, fontWeight: 800, letterSpacing: 2, color: MUTE}}>PARTS FOR THIS STEP</div>
					<div style={{display: 'flex', gap: 18, marginTop: 14}}>
						{s.parts.map(([img, name], k) => {
							const sp = spring({frame: f - 56 - k * 8, fps: 30, config: {damping: 13}});
							return (
								<div key={name} style={{width: 250, background: '#fff', borderRadius: 18, border: `1px solid ${LINE}`, overflow: 'hidden', transform: `scale(${sp})`}}>
									<Img src={v2(img)} style={{width: '100%', height: 150, objectFit: 'contain', background: '#fff', display: 'block'}} />
									<div style={{fontSize: 22, fontWeight: 700, padding: '10px 14px', borderTop: `1px solid ${LINE}`}}>{name}</div>
								</div>
							);
						})}
					</div>
				</div>
			</div>
		</AbsoluteFill>
	);
};

const Repeat: React.FC = () => {
	const f = useCurrentFrame();
	const pics = ['style-liberty-privacy.jpg', 'style-heritage-privacy.jpg', 'style-horizon-semi-privacy.jpg'];
	return (
		<AbsoluteFill style={{background: BG, fontFamily: FONT, color: INK, opacity: fade(f, 0, 10) * outFade(f, REPEAT)}}>
			<div style={{position: 'absolute', left: 120, top: 110, fontSize: 80, fontWeight: 800, letterSpacing: -1.5, transform: `translateY(${rise(f, 2)}px)`}}>Repeat for every section</div>
			<div style={{position: 'absolute', left: 120, top: 220, fontSize: 38, color: MUTE, opacity: fade(f, 10)}}>
				Each kit adds one 6 ft section. Finish each fence line with an <b style={{color: INK}}>End Post Kit</b>.
			</div>
			<div style={{position: 'absolute', left: 120, top: 330, display: 'flex', gap: 30}}>
				{pics.map((p, k) => {
					const sp = spring({frame: f - 14 - k * 9, fps: 30, config: {damping: 14}});
					return <Img key={p} src={v2(p)} style={{width: 540, height: 600, objectFit: 'cover', borderRadius: 24, boxShadow: '0 20px 50px rgba(20,40,30,.14)', transform: `translateY(${(1 - sp) * 80}px)`, opacity: sp}} />;
				})}
			</div>
		</AbsoluteFill>
	);
};

const Outro: React.FC = () => {
	const f = useCurrentFrame();
	return (
		<AbsoluteFill style={{opacity: fade(f, 0, 12)}}>
			<PhotoBg src="hero-patio.jpg" dur={OUTRO} />
			<div style={{position: 'absolute', left: 140, top: 270, width: 1000, fontFamily: FONT, color: '#fff'}}>
				<div style={{fontSize: 112, fontWeight: 800, letterSpacing: -2, lineHeight: 1.02, transform: `translateY(${rise(f, 4)}px)`}}>Your fence<br /><span style={{color: MINT}}>is ready.</span></div>
				<div style={{fontSize: 40, marginTop: 36, opacity: fade(f, 20)}}>Questions? Visit <b>www.fencesets.com</b></div>
				<div style={{marginTop: 64, opacity: fade(f, 32)}}><Logo dark size={60} /></div>
			</div>
		</AbsoluteFill>
	);
};

export const InstallGuide: React.FC = () => {
	let t = 0;
	const seq = (d: number, node: React.ReactNode, key: string) => {
		const el = <Sequence key={key} from={t} durationInFrames={d}>{node}</Sequence>;
		t += d;
		return el;
	};
	return (
		<AbsoluteFill style={{background: BG}}>
			{seq(INTRO, <Intro />, 'intro')}
			{seq(KIT, <Kit />, 'kit')}
			{STEPS.map((_, i) => seq(STEP, <StepScene i={i} />, `s${i}`))}
			{seq(REPEAT, <Repeat />, 'repeat')}
			{seq(OUTRO, <Outro />, 'outro')}
		</AbsoluteFill>
	);
};
