'use strict';
(() => {
 const nav = document.querySelector('.bottom-nav');
 const capsule = nav.querySelector('.nav-capsule');
 const items = Array.from(nav.querySelectorAll('button[data-page]'));
 const glyphs = items.map(item => item.querySelector('[data-icon]'));
 const labels = items.map(item => item.querySelector('span:last-child'));
 const faces = {
  timer:'M9.4 2.2h5.2a1.15 1.15 0 1 1 0 2.3h-1.3v1.4a8.35 8.35 0 1 1-2.6 0V4.5H9.4a1.15 1.15 0 1 1 0-2.3Z',
  check:'M6.8 3.4h10.4a3.4 3.4 0 0 1 3.4 3.4v10.4a3.4 3.4 0 0 1-3.4 3.4H6.8a3.4 3.4 0 0 1-3.4-3.4V6.8a3.4 3.4 0 0 1 3.4-3.4Z',
  calendar:'M7 3.5a1.2 1.2 0 0 1 2.4 0v1.1h5.2V3.5a1.2 1.2 0 0 1 2.4 0v1.1h.5a3.3 3.3 0 0 1 3.3 3.3v9.7a3.3 3.3 0 0 1-3.3 3.3h-11a3.3 3.3 0 0 1-3.3-3.3V7.9a3.3 3.3 0 0 1 3.3-3.3H7Z',
  chart:'M4 20h16a1 1 0 0 1 0 2H4a1 1 0 1 1 0-2Z'
 };
 const details = {
  timer:['M12 13.8l3.6-3.6'],
  check:['m7.8 12.1 2.8 2.8 5.7-6'],
  calendar:['M6.6 9.2h10.8M7.4 13h2.4m4.4 0h2.4m-9.2 3.5h2.4'],
  chart:['M4.5 17.2v-5.1a1.8 1.8 0 0 1 3.6 0v5.1Z','M10.2 17.2V5.8a1.8 1.8 0 0 1 3.6 0v11.4Z','M15.9 17.2V9a1.8 1.8 0 0 1 3.6 0v8.2Z']
 };
 glyphs.forEach(glyph => {
  const name=glyph.dataset.icon;
  const svg = glyph.querySelector('svg');
  svg.innerHTML = '<path class="nav-face" d="'+faces[name]+'"/>' +
   details[name].map(d=>'<path class="nav-stroke" pathLength="1" d="'+d+'"/>').join('');
 });
 const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
 let gesture = null;
 let frame = 0;
 let suppressClick = false;
 let rebound = null;
 let glyphBounce = null;
 let strokesInMotion = [];

 // Underdamped response from displacement 1 with zero initial velocity.
 function spring(time, decay, frequency) {
  const phase = frequency*time;
  return Math.exp(-decay*time)*(Math.cos(phase)+(decay/frequency)*Math.sin(phase));
 }
 const releaseResponse = t => spring(t,4.9,16.5);

 function stopStrokes() {
  strokesInMotion.forEach(animation=>animation.cancel());
  strokesInMotion = [];
 }
 function drawIcon(item) {
  stopStrokes();
  if (!elasticEnabled()) return;
  const glyph = glyphs[items.indexOf(item)];
  const name = glyph.dataset.icon;
  glyph.querySelectorAll('.nav-stroke').forEach((stroke,index)=>{
   if (!stroke.animate) return;
   let frames;
   if (name === 'timer') {
    frames = [{transform:'rotate(-64deg)'},{transform:'rotate(9deg)',offset:.72},{transform:'rotate(0deg)'}];
   } else if (name === 'chart') {
    frames = [{transform:'scaleY(.24)'},{transform:'scaleY(1.1)',offset:.7},{transform:'scaleY(1)'}];
   } else {
    frames = [{strokeDashoffset:'.86',opacity:.6},{strokeDashoffset:'0',opacity:1}];
   }
   strokesInMotion.push(stroke.animate(frames,{duration:320,delay:index*35,easing:'cubic-bezier(.22,.68,.29,1)',fill:'backwards'}));
  });
 }

 function liftIcons(position, vertical, amount) {
  glyphs.forEach((glyph,index) => {
   const offset = position-index;
   const proximity = Math.max(0,1-Math.abs(offset));
   const lift = proximity*proximity*(3-2*proximity)*amount;
   const follow = 5*lift*offset;
   const x = vertical ? 3*lift : follow;
   const y = vertical ? follow : -3*lift;
   glyph.style.transform = 'translate('+x+'px,'+y+'px) scale('+(1+.36*lift)+')';
   labels[index].style.transform = 'scale('+(1+.14*lift)+')';
  });
 }
 function bounceIcon(item,vertical,amount=0.2) {
  glyphBounce?.cancel();
  if (!elasticEnabled()) return;
  const glyph = glyphs[items.indexOf(item)];
  if (!glyph?.animate) return;
  glyphBounce = glyph.animate(liquidSpringFrames(k=>({
   transform:'translate('+(vertical?3*k:0)+'px,'+(vertical?0:-3*k)+'px) scale('+(1+amount*k)+')'
  }),releaseResponse),{duration:560});
 }

 function elasticEnabled() {
  return document.body.classList.contains('liquid') && document.body.dataset.material !== 'eco' && !reducedMotion.matches;
 }
 function stopRebound() {
  rebound?.cancel();
  rebound = null;
  nav.classList.remove('nav-releasing','nav-lowering');
 }
 function settle(shape, duration, loweredFromHold=false) {
  stopRebound();
  if (!elasticEnabled() || !capsule.animate) return;
  nav.classList.add('nav-releasing');
  if (loweredFromHold) nav.classList.add('nav-lowering');
  const animation = capsule.animate(liquidSpringFrames(shape,releaseResponse), {duration,easing:'linear'});
  rebound = animation;
  animation.onfinish = () => { if (rebound === animation) stopRebound(); };
 }

 function tick() {
  if (data?.settings?.navigationHaptics !== false) window.Native?.navigationHaptic?.();
 }

 function select(item, withFeedback) {
  if (withFeedback && item.dataset.page !== page) drawIcon(item);
  if (withFeedback && item.dataset.page !== page) tick();
  navigate(item.dataset.page);
  if (withFeedback && 'scale' in capsule.style) {
   settle(k => ({scale:(1+.095*k)+' '+(1-.14*k)}),540);
   bounceIcon(item,getComputedStyle(nav).flexDirection === 'column');
  }
 }

 function clearGesture() {
  const old = gesture;
  gesture = null;
  cancelAnimationFrame(frame);
  frame = 0;
  clearTimeout(old?.holdTimer);
  nav.classList.remove('nav-tracking','nav-lifted');
  capsule.style.removeProperty('--nav-drag-index');
  capsule.style.removeProperty('--lens-stretch');
  capsule.style.removeProperty('--lens-compress');
  glyphs.forEach(glyph=>glyph.style.removeProperty('transform'));
  labels.forEach(label=>label.style.removeProperty('transform'));
  if (old) {
   old.bendRim?.(0);
   items[old.target].classList.remove('nav-preview');
   if (nav.hasPointerCapture(old.id)) nav.releasePointerCapture(old.id);
  }
 }

 function cancel() {
  if (!gesture) return;
  stopStrokes();
  suppressClick = true;
  clearGesture();
 }

 nav.addEventListener('pointerdown', event => {
  if (event.isPrimary === false) { cancel(); return; }
  if (event.button !== 0) return;
  cancel();
  stopRebound();
  glyphBounce?.cancel();
  stopStrokes();
  suppressClick = false;
  const pressedItem = event.target.closest('button[data-page]');
  if (!pressedItem) return;
  const vertical = getComputedStyle(nav).flexDirection === 'column';
  const first = items[0].getBoundingClientRect();
  const last = items[items.length - 1].getBoundingClientRect();
  const center = box => vertical ? box.top + box.height / 2 : box.left + box.width / 2;
  gesture = {
   id: event.pointerId, pressedItem, vertical, bounds: nav.getBoundingClientRect(),
   origin: center(first), step: (center(last) - center(first)) / (items.length - 1),
   x: event.clientX, y: event.clientY, dragging: false,
   lastPoint: vertical ? event.clientY : event.clientX, lastTime: event.timeStamp,
   elastic: elasticEnabled(), position: items.indexOf(pressedItem),
   drawnPosition: items.indexOf(pressedItem), tailPosition: items.indexOf(pressedItem),
   tailVelocity: 0, lastFrame: 0, velocity: 0,
   liftStart: null, amount: 0, along: 1, across: 1, squeeze: 0,
   target: items.findIndex(item => item.classList.contains('selected'))
  };
  if (gesture.elastic) {
   const g = gesture;
   g.holdTimer = setTimeout(() => {
    if (gesture !== g) return;
    preview(g, g.position);
    lift(g);
   }, 180);
  }
 });

 // One end follows the finger. The far end carries its own momentum when
 // the finger stops or reverses, stretching the same optical surface.
 function updateTail(g, dt) {
  const limit = Math.min(.42,34/g.step);
  let offset = Math.max(-limit,Math.min(limit,g.tailPosition-g.position));
  for (let left=dt; left>0; left-=8) {
   const seconds = Math.min(8,left)/1000;
   g.tailVelocity -= (780*offset + 24*g.tailVelocity)*seconds;
   offset += g.tailVelocity*seconds;
   if (Math.abs(offset)>limit) {
    offset = Math.sign(offset)*limit;
    g.tailVelocity = 0;
   }
  }
  if (Math.abs(offset)*g.step < .08 && Math.abs(g.tailVelocity)*g.step < 2) {
   offset = 0;
   g.tailVelocity = 0;
  }
  g.tailPosition = g.position+offset;
  return offset;
 }

 function renderLens(now) {
  frame = 0;
  const g = gesture;
  if (!g) return;
  if (g.liftStart === null) {
   capsule.style.setProperty('--nav-drag-index', g.position);
   return;
  }
  // A motionless hold stops requesting frames. On the next move, advance
  // from the new input instead of counting all the time spent at rest.
  const dt = Math.min(32,Math.max(0,now-(g.lastFrame || now-16)));
  g.lastFrame = now;
  const held = Math.max(0,now-g.liftStart);
  g.amount = held < 650 ? 1-spring(held/1000,9.5,22) : 1;
  const trailing = updateTail(g,dt);
  g.drawnPosition = g.position + trailing/2;
  const lengthGrowth = g.vertical ? .44 : .32;
  const widthGrowth = g.vertical ? .17 : .47;
  g.along = 1 + lengthGrowth*g.amount + Math.abs(trailing);
  // Thickness responds a little later than length, then fills back out.
  g.squeeze += (Math.abs(trailing)-g.squeeze)*(1-Math.exp(-dt/55));
  if (!trailing && g.squeeze<.001) g.squeeze=0;
  const taper = g.vertical ? .32 : .61;
  g.across = (1+widthGrowth*g.amount)/(1+taper*g.squeeze);
  g.bendRim?.(g.squeeze);
  capsule.style.setProperty('--nav-drag-index', g.drawnPosition);
  capsule.style.setProperty('--lens-stretch', g.along);
  capsule.style.setProperty('--lens-compress', g.across);
  liftIcons(g.drawnPosition, g.vertical, g.amount);
  if (held < 650 || trailing || g.tailVelocity || g.squeeze) frame = requestAnimationFrame(renderLens);
 }

 function lift(g) {
  if (g.liftStart !== null || !g.elastic) return;
  clearTimeout(g.holdTimer);
  g.bendRim = window.prepareNavOptics?.(capsule);
  g.liftStart = performance.now();
  nav.classList.add('nav-lifted');
  if (!frame) frame = requestAnimationFrame(renderLens);
 }

 function preview(g, position) {
  g.position = position;
  const next = Math.round(position);
  if (next !== g.target) {
   items[g.target].classList.remove('nav-preview');
   g.target = next;
   if (g.elastic) drawIcon(items[next]);
   tick();
  }
  items[next].classList.add('nav-preview');
 }

 function track(event) {
  const g = gesture;
  const point = g.vertical ? event.clientY : event.clientX;
  const position = Math.max(0, Math.min(items.length - 1, (point - g.origin) / g.step));
  if (g.elastic && g.lastPoint !== point) {
   const distance = point - g.lastPoint;
   const interval = Math.max(8,event.timeStamp-g.lastTime);
   g.velocity = Math.max(-2.5,Math.min(2.5,distance/interval));
   g.lastPoint = point;
   g.lastTime = event.timeStamp;
  }
  preview(g, position);
  if (g.liftStart !== null) {
   // Follow the finger on the input event itself, not only on the next
   // animation frame: fast swipes deliver sparse moves, and waiting for
   // rAF left the capsule a tab behind the finger.
   const lag = Math.max(-.21, Math.min(.21, (g.tailPosition - g.position) / 2));
   g.drawnPosition = g.position + lag;
   capsule.style.setProperty('--nav-drag-index', g.drawnPosition);
   liftIcons(g.drawnPosition, g.vertical, g.amount);
  }
  if (!frame) frame = requestAnimationFrame(renderLens);
 }

 nav.addEventListener('pointermove', event => {
  const g = gesture;
  if (!g || event.pointerId !== g.id) return;
  // WebView coalesces fast touch movement; replay every sample so the
  // capsule tracks the finger instead of jumping between sparse points.
  const points = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
  for (const point of points.length ? points : [event]) {
   if (gesture !== g) return;
   if (!g.dragging) {
    const dx = Math.abs(point.clientX - g.x), dy = Math.abs(point.clientY - g.y);
    const along = g.vertical ? dy : dx, across = g.vertical ? dx : dy;
    if (Math.max(along, across) < 7) continue;
    // A fast swipe often starts diagonal; the first sample can lean across
    // the bar before the along-bar motion dominates. Wait for a clearer
    // direction instead of cancelling, but a decisive cross-bar swipe
    // (scroll intent) still cancels.
    if (across > along && across < 28) continue;
    if (across > along * 1.2) { cancel(); return; }
    g.dragging = true;
    nav.setPointerCapture(g.id);
    nav.classList.add('nav-tracking');
    lift(g);
   }
   track(point);
  }
 });

 function inside(event, bounds) {
  return event.clientX >= bounds.left && event.clientX <= bounds.right &&
         event.clientY >= bounds.top && event.clientY <= bounds.bottom;
 }
 // Overshooting either end of the bar still commits the end tab (track()
 // clamps the position to it); only leaving across the bar cancels the drag.
 // Dragging to the far tab naturally carries the finger past the bar's edge,
 // and cancelling there made the capsule rebound to the starting tab.
 function outsideAcross(event, g) {
  const bounds = g.bounds;
  return g.vertical ? event.clientX < bounds.left || event.clientX > bounds.right
                    : event.clientY < bounds.top || event.clientY > bounds.bottom;
 }

 window.addEventListener('pointerup', event => {
  const g = gesture;
  if (!g || event.pointerId !== g.id) return;
  if (outsideAcross(event, g)) { cancel(); return; }
  if (g.dragging || g.liftStart !== null) {
   suppressClick = true;
   if (g.dragging) track(event);
   const item = items[g.target];
   clearGesture();
   if (item.dataset.page !== page) select(item, false);
   if (g.elastic) {
    bounceIcon(item,g.vertical,.36*g.amount);
    const speed = g.velocity*Math.exp(-Math.max(0,event.timeStamp-g.lastTime)/95);
    const carry = Math.max(-.16,Math.min(.16,speed*40/g.step));
    settle((k,t)=>{
     const drift = t === 1 ? 0 : carry*Math.exp(-4.9*t)*Math.sin(16.5*t);
     const center = g.target + (g.drawnPosition-g.target)*k + drift;
     const pos = Math.max(-.12,Math.min(items.length-1+.12,center))*100+'%';
     const thickness = t === 1 ? 0 : spring(t,5.5,13.8);
     const along=1+(g.along-1)*k, across=1+(g.across-1)*thickness;
     return {transform:g.vertical ? 'translate3d(0,'+pos+',0) scale('+across+','+along+')'
       : 'translate3d('+pos+',0,0) scale('+along+','+across+')'};
    },665,true);
   }
  } else {
   clearGesture();
   // WebView may suppress its compatibility click immediately after a drag.
   if (event.pointerType === 'touch' && inside(event,g.pressedItem.getBoundingClientRect())) {
    suppressClick = true;
    select(g.pressedItem,true);
   }
  }
 }, true);
 nav.addEventListener('contextmenu', event => {
  if (gesture && event.target.closest('button[data-page]')) event.preventDefault();
 });
 reducedMotion.addEventListener?.('change',event=>{
  if(event.matches){stopStrokes();stopRebound();glyphBounce?.cancel();cancel();}
 });
 window.addEventListener('pointercancel', event => {
  if (gesture?.id === event.pointerId) cancel();
 }, true);
 nav.addEventListener('lostpointercapture', event => {
  // Touch browsers transfer their implicit capture from a button to the bar.
  if (event.target === nav && gesture?.id === event.pointerId) cancel();
 });
 window.addEventListener('blur', cancel);
 window.addEventListener('resize', cancel);
 document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });

 nav.addEventListener('click', event => {
  if (suppressClick && event.detail !== 0) { event.preventDefault(); return; }
  const item = event.target.closest('button[data-page]');
  if (item) select(item, true);
 });
 nav.addEventListener('keydown', event => {
  if (event.key === 'Escape' && gesture) { cancel(); return; }
  const index = items.indexOf(event.target);
  if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const vertical = getComputedStyle(nav).flexDirection === 'column';
  let next;
  if (event.key === (vertical ? 'ArrowDown' : 'ArrowRight')) next = (index + 1) % items.length;
  else if (event.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) next = (index + items.length - 1) % items.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = items.length - 1;
  else return;
  event.preventDefault();
  items[next].focus({preventScroll: true});
  select(items[next], true);
 });
})();
