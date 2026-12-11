import React from 'react';
import {Composition} from 'remotion';
import {InstallGuide, TOTAL} from './InstallGuide';

export const RemotionRoot: React.FC = () => (
	<Composition id="InstallGuide" component={InstallGuide} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />
);
