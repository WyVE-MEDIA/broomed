import React from 'react';
import { render } from '@gpuix/react';
import { App } from './App';

// Render Broomed directly into a native GPU-accelerated window via GPUI
render(<App />, {
  width: 880,
  height: 640,
  title: 'Broomed — Local-First AI File Organizer',
});
