import React from 'react';
import {Composition} from 'remotion';
import {InstallGuide, INTRO, OUTRO, STEP, STEPS} from './InstallGuide';

export const RemotionRoot: React.FC = () => (
	<Composition
		id="InstallGuide"
		component={InstallGuide}
		durationInFrames={INTRO + STEPS.length * STEP + OUTRO}
		fps={30}
		width={1920}
		height={1080}
	/>
);
