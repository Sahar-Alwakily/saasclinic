import React from 'react';
import { Composition } from 'remotion';
import { Walkthrough } from './Walkthrough';
import { FPS, TOTAL_FRAMES } from './slides';

export const RemotionRoot: React.FC = () => (
  <Composition
    id="WarafWalkthrough"
    component={Walkthrough}
    durationInFrames={TOTAL_FRAMES}
    fps={FPS}
    width={1920}
    height={1080}
  />
);
