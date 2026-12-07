'use strict';
(() => {
 const filter = document.getElementById('tab-rim-refraction');
 const map = filter.querySelector('feImage');
 const displacement = filter.querySelector('feDisplacementMap');
 let previousWidth = 0, previousHeight = 0;
 let rimStrength = 0, previousBend = -1;

 function bendRim(stretch) {
  // Reuse the rim texture. Only its sampling distance changes as the water
  // thins, in small steps to avoid rebuilding the filter for subpixel noise.
  const bend = Math.round(8*Math.min(1,stretch/.4));
  if (bend === previousBend) return;
  displacement.setAttribute('scale',String(rimStrength*(1+bend*.05)));
  previousBend = bend;
 }

 // Map each pixel of the curved rim to an interior sample; the flat centre
 // stays neutral. The same texture stretches with the moving capsule.
 window.prepareNavOptics = capsule => {
  if (!CSS.supports('backdrop-filter', 'url("#tab-rim-refraction")')) return;
  const width = capsule.offsetWidth, height = capsule.offsetHeight;
  if (!width || !height) return;
  if (width === previousWidth && height === previousHeight) return bendRim;
  const liftedRadius = parseFloat(getComputedStyle(capsule).getPropertyValue('--nav-lift-radius'));
  const radius = Math.min(width/2,height/2,liftedRadius);
  const rim = Math.min(12, radius * .45);
  const canvas = document.createElement('canvas');
  const density = Math.min(3,Math.max(1,Math.ceil(window.devicePixelRatio)));
  canvas.width = width*density;
  canvas.height = height*density;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pixels = ctx.createImageData(canvas.width,canvas.height);
  for (let row=0; row<canvas.height; row++) {
   for (let col=0; col<canvas.width; col++) {
    const x = (col+.5)/density, y = (row+.5)/density;
    // Nearest point inside the rectangle enclosed by the curved rim.
    const dx = x - Math.max(radius,Math.min(width-radius,x));
    const dy = y - Math.max(radius,Math.min(height-radius,y));
    const distance = Math.hypot(dx,dy);
    const depth = (radius-distance) / rim;
    const bend = depth>=0 && depth<1 ? (1-depth)*(1-depth) / distance : 0;
    const i = (row*canvas.width+col)*4;
    pixels.data[i]   = 128 - 127*bend*dx;
    pixels.data[i+1] = 128 - 127*bend*dy;
    pixels.data[i+3] = 255;
   }
  }
  ctx.putImageData(pixels,0,0);
  map.setAttribute('href',canvas.toDataURL());
  rimStrength = rim*.85;
  previousBend = -1;
  bendRim(0);
  capsule.style.setProperty('--nav-refraction','url("#tab-rim-refraction")');
  capsule.dataset.refraction = '';
  previousWidth = width;
  previousHeight = height;
  return bendRim;
 };
})();
