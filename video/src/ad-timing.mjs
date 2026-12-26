// Timing of the social ad in frames (30 fps). 15 frames = one beat of the music; picture and sound share this file.
export const S = {hook: 0, claim: 60, build: 135, colors: 300, install: 420, styles: 510, end: 600};
export const TOTAL = 705;
export const CUTS = [60, 135, 300, 420, 450, 480, 510, 600];
// Local frames (inside the build scene) at which each part lands
export const BOARD_AT = [45, 52.5, 60, 67.5, 75, 78.75, 82.5, 86.25, 90, 93.75, 97.5, 101.25];
export const PART_AT = {posts: 15, railBottom: 30, railTop: 114, caps: 129};
export const LANDS = [
	{f: S.build + PART_AT.posts, kind: 'post'}, {f: S.build + PART_AT.railBottom, kind: 'rail'},
	...BOARD_AT.map((f, i) => ({f: S.build + f, kind: 'board', i})),
	{f: S.build + PART_AT.railTop, kind: 'rail'}, {f: S.build + PART_AT.caps, kind: 'cap'},
];
