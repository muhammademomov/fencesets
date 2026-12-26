import React from 'react';
import {Composition} from 'remotion';
import {InstallGuide, TOTAL} from './InstallGuide';
import {AD_TOTAL, SocialAd} from './SocialAd';

export const RemotionRoot: React.FC = () => (
	<>
		<Composition id="InstallGuide" component={InstallGuide} durationInFrames={TOTAL} fps={30} width={1920} height={1080} />
		{/* The price is passed on render (--props), it is not kept in the public repo. */}
		<Composition id="AdReels" component={SocialAd} durationInFrames={AD_TOTAL} fps={30} width={1080} height={1920} defaultProps={{feed: false, price: ''}} />
		<Composition id="AdFeed" component={SocialAd} durationInFrames={AD_TOTAL} fps={30} width={1080} height={1350} defaultProps={{feed: true, price: ''}} />
	</>
);
