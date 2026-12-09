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

const routeMotion = matchMedia('(prefers-reduced-motion: reduce)');
const routeArrivals = new Map();
function stopSpringArrival(element) {
 const animation = routeArrivals.get(element);
 if (animation) animation.cancel();
 routeArrivals.delete(element);
}
function playSpringArrival(element, {x=0, y=0, scale=1, scaleY=scale, opacity=.7, duration=360} = {}) {
 stopSpringArrival(element);
 if (routeMotion.matches || !element?.animate) return;
 // Start at zero velocity and keep the first rebound small. This curve
 // applies only to route changes, separate from finger-driven glass motion.
 const damping = 6.2;
 const frequency = 9.3;
 const response = t => {
  const phase = frequency*t;
  return Math.exp(-damping*t)*(Math.cos(phase)+(damping/frequency)*Math.sin(phase));
 };
 const frames = liquidSpringFrames((remaining,t)=>{
  const fadeTime = Math.min(1,t/.62);
  const reveal = fadeTime*fadeTime*(3-2*fadeTime);
  return {
   transform: `translate3d(${x*remaining}px,${y*remaining}px,0) scale(${1+(scale-1)*remaining},${1+(scaleY-1)*remaining})`,
   opacity: opacity+(1-opacity)*reveal
  };
 },response);
 const animation = element.animate(frames,{id:'route-spring',duration,easing:'linear'});
 routeArrivals.set(element,animation);
 const forget = () => { if (routeArrivals.get(element)===animation) routeArrivals.delete(element); };
 animation.finished.then(forget,forget);
}
routeMotion.addEventListener?.('change',event=>{
 if (event.matches) for (const element of routeArrivals.keys()) stopSpringArrival(element);
});
