'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require('./browser-runtime/node_modules/playwright');

const assets = path.resolve(__dirname, '../app/src/main/assets');

async function checkLocalBackdrop(page, nav, lens, centers, vertical, touch) {
 // The swatch sits in the page below the real dock, where scrollable content appears.
 const swatch = await nav.evaluateHandle(el => {
  const fixture = document.createElement('div');
  const r = el.getBoundingClientRect();
  Object.assign(fixture.style,{position:'fixed',pointerEvents:'none',
   zIndex:String(Number(getComputedStyle(el).zIndex)-1),
   left:r.left-18+'px',top:r.top-18+'px',width:r.width+36+'px',height:r.height+36+'px'});
  el.before(fixture);
  return fixture;
 });
 const setColours = (first,second) => swatch.evaluate((el,{first,second,vertical})=>{
  el.style.background = 'linear-gradient(to '+(vertical?'bottom':'right')+', '+first+' 50%, '+second+' 50%)';
 }, {first,second,vertical});
 const centreSample = async () => {
  // Offset from the glyph and label so this patch captures the glass surface.
  const r = await lens.boundingBox();
  const clip = {x:Math.floor(r.x+r.width*.74), y:Math.floor(r.y+r.height*.50), width:4,height:4};
  const png = await page.screenshot({clip});
  return page.evaluate(async base64 => {
   const encoded = Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
   const image = await createImageBitmap(new Blob([encoded],{type:'image/png'}));
   const ctx = document.createElement('canvas').getContext('2d');
   ctx.drawImage(image,0,0,4,4);
   const pixels = ctx.getImageData(0,0,4,4).data;
   return [0,1,2].map(channel=>{
    let sum=0;
    for(let i=channel;i<pixels.length;i+=4) sum+=pixels[i];
    return Math.round(sum/16);
   });
  }, png.toString('base64'));
 };
 const warm = '#eb6335', cold = '#306ed8';
 const redBlue = rgb => rgb[0]-rgb[2];
 try {
  await page.evaluate(()=>navigate('workspace'));
  await setColours(warm,cold);
  await page.waitForTimeout(450);
  const rest = await centreSample();
  assert(redBlue(rest)>35,'resting glass transmits warm content: '+rest);
  await touch('touchStart', centers[1]);
  await page.waitForSelector('.bottom-nav.nav-lifted');
  await setColours(cold,warm);
  const swapped = await centreSample();
  assert(redBlue(swapped)<-35,'stationary glass responds to the changed local backdrop: '+swapped);
  await touch('touchMove', centers[2]);
  await page.waitForFunction(()=>Math.abs(parseFloat(document.querySelector('.nav-capsule').style.getPropertyValue('--nav-drag-index'))-2)<.02);
  const moved = await centreSample();
  assert(redBlue(moved)>35,'moving glass samples the other half of the same backdrop: '+moved);
  await setColours('#888','#888');
  const neutral = await centreSample();
  assert(Math.max(...neutral)-Math.min(...neutral)<7,'neutral content stays neutral: '+neutral);
  console.log('Lens RGB (rest, swapped, dragged, grey):',rest,swapped,moved,neutral);
  await touch('touchCancel');
 } finally {
  await swatch.evaluate(el=>el.remove());
  await swatch.dispose();
 }
}

async function exercise(browser, width, height) {
 const context = await browser.newContext({viewport: {width, height}, hasTouch: true, reducedMotion: 'reduce'});
 try {
  const tab = await context.newPage();
  await tab.addInitScript({path: path.join(__dirname, 'browser-native-stub.js')});
  await tab.route('https://lumi.local/**', async route => {
   const name = path.basename(new URL(route.request().url()).pathname);
   const types = {'.js':'text/javascript', '.css':'text/css', '.html':'text/html'};
   let body;
   try { body = await fs.readFile(path.join(assets, name)); }
   catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return route.fulfill({status:404, body:''});
   }
   await route.fulfill({body, contentType: types[path.extname(name)]});
  });
  await tab.goto('https://lumi.local/index.html');
  await tab.evaluate(() => { window.ticks = 0; Native.navigationHaptic = () => { window.ticks++; }; });
  const buttons = tab.locator('.bottom-nav button');
  const centers = await buttons.evaluateAll(items => items.map(el => {
   const b = el.getBoundingClientRect();
   return {x: b.left + b.width / 2, y: b.top + b.height / 2};
  }));
  const cdp = await context.newCDPSession(tab);
  const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: p ? [p] : []});
  const state = () => tab.evaluate(() => [page, window.ticks]);
  const nav = tab.locator('.bottom-nav');
  const lens = nav.locator('.nav-capsule');
  async function assertUntintedLens() {
   const paint = await lens.evaluate(el => {
    const surface = getComputedStyle(el);
    const glyph = el.parentElement.querySelector('.nav-preview svg');
    return {
     fill: surface.backgroundColor, image: surface.backgroundImage,
     ink: getComputedStyle(glyph.closest('button')).color,
     glyph: getComputedStyle(glyph).stroke, label: getComputedStyle(glyph.parentElement.nextElementSibling).color,
     details: [surface.borderColor, surface.boxShadow, getComputedStyle(el,'::after').boxShadow]
    };
   });
   assert.equal(paint.fill,'rgba(0, 0, 0, 0)');
   assert.equal(paint.image,'none');
   assert.equal(paint.glyph,paint.ink,'the lens preserves the underlying icon colour');
   assert.equal(paint.label,paint.ink,'the lens preserves the underlying label colour');
   for (const value of paint.details) {
    const colors = [...value.matchAll(/rgba?\((\d+), (\d+), (\d+)/g)];
    assert(colors.length > 0 && colors.every(([,r,g,b])=>r===g && g===b),value);
   }
  }
  const rest = await lens.boundingBox();
  const waitForGrowth = () => tab.waitForFunction(({width,height}) => {
   const rect = document.querySelector('.nav-capsule').getBoundingClientRect();
   return rect.width >= width * 1.14 && rect.height >= height * 1.14;
  }, rest, {timeout:2000});
  const assertRestingSize = async () => {
   const box = await lens.boundingBox();
   assert.ok(Math.abs(box.width-rest.width)<1 && Math.abs(box.height-rest.height)<1,
    'the capsule returns to its resting width and height');
  };
  const chosen = () => nav.locator('[aria-current=page]').getAttribute('data-page');
  async function assertSingleAccent(index) {
   const colors=await buttons.evaluateAll(items=>items.map(item=>getComputedStyle(item).color));
   const inactive=colors.filter((_,i)=>i!==index);
   assert.equal(new Set(inactive).size,1,'all tabs outside the lens use the same neutral ink');
   assert.notEqual(colors[index],inactive[0],'the tab under the lens alone receives the accent');
  }
  const vertical = Math.abs(centers[3].y - centers[0].y) > Math.abs(centers[3].x - centers[0].x);
  assert.equal(vertical, width >= 900 && height >= 560);
  const rail = await nav.boundingBox();
  if (vertical) assert(Math.abs(rail.y+rail.height/2-height/2)<1,'the side rail is centred vertically');
  else assert(Math.abs(rail.x+rail.width/2-width/2)<1,'the bottom bar is centred horizontally');
  const axis = vertical ? 'y' : 'x';
  // Record painted geometry on the display clock, including the first frame after input.
  const traceLens = async (action, duration) => {
   await lens.evaluate((el, {vertical,duration}) => {
    window.lensTrace = new Promise(resolve => {
     const samples = [], start = performance.now();
     function sample(now) {
      const rect = el.getBoundingClientRect(), size = vertical ? rect.height : rect.width;
      samples.push({center:(vertical ? rect.top : rect.left) + size/2, size});
      if (now-start < duration) requestAnimationFrame(sample);
      else resolve(samples);
     }
     requestAnimationFrame(sample);
    });
   }, {vertical,duration});
   await action();
   return tab.evaluate(() => window.lensTrace);
  };

  await buttons.nth(1).tap();
  assert.deepEqual(await state(), ['workspace', 1], 'tap changes page with one haptic');
  await buttons.nth(1).tap();
  assert.deepEqual(await state(), ['workspace', 1], 'reselect stays quiet');
  await touch('touchStart', centers[1]);
  await tab.waitForTimeout(550);
  await assertRestingSize();
  await touch('touchMove', centers[2]);
  await tab.waitForFunction(() => document.querySelector('.nav-capsule').style.getPropertyValue('--nav-drag-index') !== '');
  assert.deepEqual(await state(), ['workspace', 2], 'drag previews without rendering the destination');
  assert.equal(await chosen(), 'workspace', 'screen readers keep the committed destination during preview');
  await assertSingleAccent(2);
  assert.equal(await nav.locator('.nav-capsule').evaluate(el => el.style.getPropertyValue('--lens-stretch')), '', 'reduced motion suppresses stretching');
  const mid = {x: (centers[2].x * 3 + centers[3].x) / 4, y: (centers[2].y * 3 + centers[3].y) / 4};
  await touch('touchMove', mid);
  await tab.waitForFunction(() => {
   const i = parseFloat(document.querySelector('.nav-capsule').style.getPropertyValue('--nav-drag-index'));
   return i > 2.1 && i < 2.4;
  });
  const capsule = await nav.locator('.nav-capsule').boundingBox();
  const center = capsule[axis] + (vertical ? capsule.height : capsule.width) / 2;
  assert(Math.abs(center - mid[axis]) < 2, 'lens follows the finger between item centers');
  assert.deepEqual(await state(), ['workspace', 2], 'movement within one item stays quiet');
  await touch('touchMove', centers[3]);
  await touch('touchEnd');
  assert.deepEqual(await state(), ['stats', 3], 'release commits once without another haptic');
  assert.equal(await chosen(), 'stats');
  await assertSingleAccent(3);

  await touch('touchStart', centers[3]);
  await touch('touchMove', centers[2]);
  await touch('touchCancel');
  assert.deepEqual(await state(), ['stats', 4], 'native cancellation restores the current page');
  assert.equal(await nav.locator('.nav-preview').count(), 0);
  await assertSingleAccent(3);
  await touch('touchStart', centers[3]);
  await touch('touchMove', centers[2]);
  const outside = {...centers[2]};
  if (vertical) outside.x += 100; else outside.y -= 100;
  await touch('touchMove', outside);
  await touch('touchEnd');
  assert.deepEqual(await state(), ['stats', 5], 'releasing outside cancels the drag');
  await buttons.nth(3).focus();
  await tab.keyboard.press(vertical ? 'ArrowUp' : 'ArrowLeft');
  assert.deepEqual(await state(), ['events', 6], 'directional keyboard selection follows the layout');
  await tab.keyboard.press('Enter');
  assert.deepEqual(await state(), ['events', 6], 'keyboard reselect stays quiet');
  await tab.evaluate(() => navigate('focus'));
  assert.deepEqual(await state(), ['focus', 6], 'programmatic navigation stays quiet');
  await tab.evaluate(() => command('settings',{value:{navigationHaptics:false}}));
  await buttons.nth(2).tap();
  assert.deepEqual(await state(), ['events', 6], 'turning off navigation haptics preserves selection');
  const preset = vertical ? 'black' : width > height ? 'sunset' : 'white';
  await tab.evaluate(preset => updateAppearance({preset,tone:preset==='black'?'dark':'light'}),preset);
  await tab.emulateMedia({reducedMotion:'no-preference'});
  const held = await traceLens(() => touch('touchStart', centers[2]),900);
  const heldSize = held.at(-1).size;
  if (vertical) {
   const raised = await lens.boundingBox();
   assert(raised.height/raised.width > 1.35,'the side rail glass stays vertically elongated on hold');
  }
  assert(heldSize > (vertical ? rest.height : rest.width)*1.14, 'long press remains enlarged');
  assert(Math.max(...held.map(frame=>frame.size)) > heldSize+.5, 'long press swells past its held size');
  assert(held.slice(-4).every(frame=>Math.abs(frame.size-heldSize)<.5), 'the held lens settles');
  assert.deepEqual(await state(), ['events', 6], 'stationary hold grows the lens without changing pages');
  await assertUntintedLens();
  await touch('touchCancel');
  await tab.waitForTimeout(650);
  await assertRestingSize();
  assert.equal(await nav.locator('.nav-preview').count(), 0);
  assert.deepEqual(await state(), ['events', 6], 'cancelling a long press keeps the page');

  await touch('touchStart', centers[2]);
  await waitForGrowth();
  const gliding = await traceLens(() => touch('touchMove', centers[1]),175);
  const step = centers[2][axis]-centers[1][axis];
  const gap = frame => frame.center-centers[1][axis];
  assert(gliding.some(frame=>gap(frame)>1 && gap(frame)<step/2),
   'the moving lens trails the finger briefly while approaching the new tab');
  assert(gliding.some(frame=>gap(frame)<-.35),
   'the trailing edge carries through the finger position when a quick drag stops');
  assert(Math.abs(gap(gliding.at(-1))) < 3, 'the enlarged lens catches up promptly');
  const arrivingIcon = buttons.nth(1).locator('[data-icon]');
  await assertUntintedLens();
  await assertSingleAccent(1);
  assert(await arrivingIcon.locator('.nav-stroke').evaluate(path =>
   path.getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.strokeDashoffset))),
   'the check mark draws on the icon during drag, before committing the page');
  assert(await arrivingIcon.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a > 1.1), 'the actual destination icon lifts under the moving capsule');
  assert.equal(await tab.locator('.glass-flow,.glass-flow-layer').count(),0);
  // The finger lands off centre, so spring travel and its first overshoot are observable.
  const landing = {...centers[1], [axis]:centers[1][axis]+step*.3};
  await touch('touchMove',landing);
  await tab.waitForTimeout(140);
  const released = await traceLens(() => touch('touchEnd'),900);
  assert.deepEqual(await state(), ['workspace', 6]);
  assert(Math.abs(released[0].center-landing[axis]) < step*.18, 'release starts at the displayed position');
  assert(Math.min(...released.map(gap)) < -.5, 'release overshoots the selected tab centre');
  assert(released.slice(-4).every(frame=>Math.abs(gap(frame))<1), 'release settles on the committed tab');
  await tab.waitForFunction(() => !document.querySelector('.nav-releasing'));
  await assertRestingSize();
  for (const [index,count] of [[3,3],[0,1],[2,1]]) {
   await buttons.nth(index).tap();
   await tab.waitForFunction(i=>document.querySelectorAll('.bottom-nav [data-page]')[i].getAttribute('aria-current')==='page',index);
   assert.equal(await buttons.nth(index).locator('.nav-stroke').evaluateAll(strokes=>
    strokes.filter(stroke=>stroke.getAnimations().length).length),count,'tap animates the glyph details');
  }
  await tab.emulateMedia({reducedMotion:'reduce'});
  await buttons.nth(1).tap();
  assert.equal(await tab.locator('.nav-stroke').evaluateAll(strokes=>strokes.flatMap(s=>s.getAnimations()).length),0);
  await tab.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(await nav.locator('.nav-capsule').evaluate(el => el.style.getPropertyValue('--lens-stretch')), '');
  const control = tab.locator('#appearanceButton');
  const pointer = {pointerType:'touch', pointerId:77, isPrimary:true, button:0};
  await control.dispatchEvent('pointerdown', pointer);
  await tab.waitForFunction(() => parseFloat(getComputedStyle(document.querySelector('#appearanceButton')).scale) > 1.01);
  // Keep holding after the short optical ripple finishes. The button should
  // stay compressed until this pointer lifts, then retire its animation.
  await tab.waitForTimeout(650);
  assert.ok(await control.evaluate(el => parseFloat(getComputedStyle(el).scale) > 1.01));
  await control.dispatchEvent('pointerup', pointer);
  await tab.waitForFunction(() => !window.glassMotion.activeCount);
  assert.equal(await control.evaluate(el => getComputedStyle(el).scale), 'none');
  await control.dispatchEvent('pointerdown', {...pointer,clientX:48,clientY:48});
  const pullDistance=async dx=>{
   await control.dispatchEvent('pointermove',{...pointer,clientX:48+dx,clientY:48});
   await tab.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   return control.evaluate(el=>parseFloat(getComputedStyle(el).translate));
  };
  const near=await pullDistance(14), far=await pullDistance(84);
  assert(near>0 && far>near+4 && far<=12,'longer pull has stronger bounded stretch');
  await control.dispatchEvent('pointerup',pointer);
  const frames=await control.evaluate(el=>el.getAnimations().flatMap(a=>a.effect.getKeyframes()).filter(f=>f.translate));
  assert(frames.some(f=>parseFloat(f.translate)<-1),'drag rebounds past rest');
  await tab.waitForFunction(()=>!window.glassMotion.activeCount);
  assert.equal(await control.evaluate(el=>getComputedStyle(el).translate),'none');
  // Dragging to an end tab naturally overshoots the bar's edge; releasing
  // there must commit the end tab instead of rebounding to the start.
  await tab.evaluate(() => navigate('focus'));
  const beyondEnd = {...centers[3]};
  beyondEnd[axis] = (vertical ? rail.y + rail.height : rail.x + rail.width) + 40;
  await touch('touchStart', centers[0]);
  await tab.waitForTimeout(300);
  await touch('touchMove', beyondEnd);
  await touch('touchEnd');
  assert.equal(await chosen(), 'stats', 'overshooting the far end commits the last tab');
  const beyondStart = {...centers[0]};
  beyondStart[axis] = (vertical ? rail.y : rail.x) - 40;
  await touch('touchStart', centers[3]);
  await tab.waitForTimeout(300);
  await touch('touchMove', beyondStart);
  await touch('touchEnd');
  assert.equal(await chosen(), 'focus', 'overshooting the near end commits the first tab');
  // A fast swipe can start diagonal (first sample leaning across the bar)
  // and land beyond the far edge in one jump; it must still switch.
  const diagonal = {...centers[0]};
  diagonal[axis] += 4;
  if (vertical) diagonal.x += 9; else diagonal.y -= 9;
  await touch('touchStart', centers[0]);
  await touch('touchMove', diagonal);
  await touch('touchMove', beyondEnd);
  await touch('touchEnd');
  assert.equal(await chosen(), 'stats', 'fast diagonal swipe to beyond the far end switches');
  await tab.waitForFunction(() => !document.querySelector('.nav-releasing'));
  await checkLocalBackdrop(tab,nav,lens,centers,vertical,touch);
  console.log('PASS navigation gestures and local backdrop '+width+' × '+height+(vertical?' side rail':' bottom bar'));
 } finally { await context.close(); }
}
(async () => {
 const browser = await chromium.launch({executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true});
 try {
  for (const [width,height] of [[360,616], [1696,1176], [1200,1580], [950,470]]) await exercise(browser,width,height);
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
