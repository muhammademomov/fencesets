// Synthesises the ad soundtrack (120 bpm, so one beat = 15 frames at 30 fps). Original audio, no licence needed.
// Usage: node scripts/make-ad-audio.mjs public/ad/music.wav
import {writeFileSync} from 'node:fs';
import {CUTS, LANDS, TOTAL} from '../src/ad-timing.mjs';
const SR = 44100, len = Math.ceil((TOTAL / 30) * SR), L = new Float32Array(len), R = new Float32Array(len);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const add = (t, dur, fn, pan = 0, g = 1) => {
	const s = Math.round(t * SR), n = Math.round(dur * SR), l = g * Math.cos((pan + 1) * Math.PI / 4), r = g * Math.sin((pan + 1) * Math.PI / 4);
	for (let i = 0; i < n && s + i < len; i++) if (s + i >= 0) { const v = fn(i / SR, i); L[s + i] += v * l; R[s + i] += v * r; }
};
const sin = (f, t) => Math.sin(2 * Math.PI * f * t), midi = (m) => 440 * 2 ** ((m - 69) / 12);
const fr = (f) => f / 30;
const kick = (t, g = .85) => add(t, .32, (x) => Math.sin(2 * Math.PI * (48 * x + 9 * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 11), 0, g);
const clap = (t) => { let p = 0; add(t, .2, (x) => { const w = rnd(), h = w - p; p = w; return h * .5 * (Math.exp(-x * 26) + (x < .02 ? .6 * Math.sin(x * 900) ** 2 : 0)); }, .05, .34); };
const hat = (t, g) => { let p = 0; add(t, .06, (x) => { const w = rnd(), h = w - p; p = w; return h * Math.exp(-x * 75); }, .3, g); };
const pluck = (t, m, g, pan) => { const f = midi(m); add(t, .9, (x) => (sin(f, x) + .45 * sin(2 * f, x) * Math.exp(-x * 6) + .2 * sin(3 * f, x) * Math.exp(-x * 12)) * Math.exp(-x * 5) * Math.min(1, x * 300), pan, g); };
const pad = (t, m, d) => { const f = midi(m); add(t, d, (x) => (sin(f, x) + .6 * sin(f * 1.004, x) + .25 * sin(f * 2.002, x)) * Math.min(1, x * 3) * Math.min(1, (d - x) * 4), m % 2 ? .4 : -.4, .035); };
const bass = (t, m, d) => { const f = midi(m); add(t, d, (x) => Math.tanh(1.6 * (sin(f, x) + .35 * sin(2 * f, x))) * Math.exp(-x * 3) * Math.min(1, x * 200) * Math.min(1, (d - x) * 60), 0, .3); };
// wooden knock for every part that lands
const knock = (t, f, g) => { let lp = 0; add(t, .22, (x) => { lp += .22 * (rnd() - lp); return (sin(f, x) * Math.exp(-x * 34) + .55 * sin(f * 2.41, x) * Math.exp(-x * 55) + lp * 1.6 * Math.exp(-x * 90)); }, f > 300 ? .15 : -.1, g); };
const metal = (t, f, g) => add(t, .5, (x) => (sin(f, x) * Math.exp(-x * 16) + .5 * sin(f * 2.76, x) * Math.exp(-x * 24) + .5 * sin(110, x) * Math.exp(-x * 25)), 0, g);
const whoosh = (t, d = .5, g = .3) => { let lp = 0; add(t - d * .65, d, (x) => { const e = Math.sin(Math.PI * x / d) ** 2, c = .04 + .3 * e; lp += c * (rnd() - lp); return lp * e; }, 0, g * 2); };

const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]]; // Am7 F C G
const bars = Math.ceil(TOTAL / 60);
for (let b = 0; b < bars; b++) {
	const t = b * 2, c = chords[b % 4], full = b >= 1 && b < bars - 1, last = b === bars - 1;
	c.forEach((m) => pad(t, m, last ? 1.9 : 2.05));
	const pat = [0, 2, 1, 3, 2, 1, 3, 2];
	for (let i = 0; i < 8; i++) if (!last || i < 1) pluck(t + i * .25, c[pat[i]] + 12, .1, i % 2 ? .45 : -.45);
	if (last) { c.forEach((m) => pluck(t, m + 12, .08, 0)); kick(t); bass(t, c[0] - 24, 1.4); continue; }
	if (b === 0) { kick(0); kick(1); continue; }
	for (let i = 0; i < 4; i++) { kick(t + i * .5, .75); hat(t + i * .5 + .25, .13); if (i % 2) clap(t + i * .5); }
	for (const o of [0, .75, 1.25, 1.75]) bass(t + o, c[0] - 24, .3);
}
LANDS.forEach(({f, kind, i = 0}) => kind === 'board' ? knock(fr(f), 210 + i * 14, .6) : metal(fr(f), kind === 'cap' ? 980 : 520, .28));
CUTS.forEach((f) => whoosh(fr(f)));
// master: soft clip, normalise to about -1.5 dBFS, short fade-out
let pk = 0; for (let i = 0; i < len; i++) { L[i] = Math.tanh(L[i] * 1.15); R[i] = Math.tanh(R[i] * 1.15); pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
const buf = Buffer.alloc(44 + len * 4), k = .84 / pk * 32767;
buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(len * 4, 40);
for (let i = 0; i < len; i++) { const f = Math.min(1, (len - i) / (SR * .6)); buf.writeInt16LE(L[i] * k * f | 0, 44 + i * 4); buf.writeInt16LE(R[i] * k * f | 0, 46 + i * 4); }
writeFileSync(process.argv[2] ?? 'public/ad/music.wav', buf);
