'use strict';
// Sample the damped return once per release. Web Animations interpolates the
// keyframes on the display timeline, including on high-refresh-rate screens.
function liquidSpringFrames(sample, response = t => Math.exp(-5.6*t) * Math.cos(4.8*Math.PI*t)) {
 const frames = [];
 for (let i = 0; i <= 36; i++) {
  const t = i / 36;
  const remaining = i === 36 ? 0 : response(t);
  frames.push({...sample(remaining,t), offset:t});
 }
 return frames;
}
