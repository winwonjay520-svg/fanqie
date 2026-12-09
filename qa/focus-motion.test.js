'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('./browser-runtime/node_modules/playwright');

async function checkTimer(page){
 const home=await page.evaluate(()=>{
  __qaSeedTimer({mode:'up',status:'paused',elapsed:0});refresh();
  __qaSeedTimer({mode:'up',status:'running',elapsed:1000});refresh();
  return Array.from($('timerText').children).filter(el=>el.getAnimations().some(a=>a.id==='timer-tick')).map(el=>el.textContent);
 });
 assert.deepEqual(home,['1']);
 const scene=await page.evaluate(()=>{
  setFocusScene(true);
  __qaSeedTimer({mode:'up',status:'running',elapsed:2000});refresh();
  return {value:$('sceneTime').textContent,count:$('sceneDigits').getAnimations({subtree:true}).filter(a=>a.id==='timer-tick').length};
 });
 assert.deepEqual(scene,{value:'00:02',count:1});
 await page.evaluate(()=>setFocusScene(false));
 console.log('PASS native timer value and transitions on changed digits');
}

async function checkCharts(page){
 const charts=await page.evaluate(()=>{
  __qaSeedSessions([1,2,4].map((days,i)=>({id:'s'+i,seconds:120*(i+1),mode:'focus',end:Date.now()-days*86400000})));
  refresh();navigate('stats');setTrendView('line');
  const line=$('lineChart'),points=[...line.querySelectorAll('.line-point')];
  return {length:line.querySelector('.line-stroke').getTotalLength(),
   trace:line.querySelector('.line-stroke').getAnimations().some(a=>a.id==='chart-draw'),
   delays:points.map(point=>point.getAnimations().find(a=>a.id==='chart-draw')?.effect.getTiming().delay)};
 });
 assert(charts.length>0&&charts.trace);
 assert.equal(charts.delays[0],0);
 assert(charts.delays.every((delay,i)=>i===0||delay>charts.delays[i-1]));
 await page.waitForFunction(()=>$('lineChart').getAnimations({subtree:true}).length===0);
 assert(await page.evaluate(()=>{const chart=$('lineChart').firstElementChild;renderStats();return chart===$('lineChart').firstElementChild;}));
 console.log('PASS progressive chart and stable chart on unchanged redraw');
}

async function checkDays(page){
 const opening=await page.evaluate(()=>{
  navigate('events');command('eventSave',{value:{id:'a',title:'跑步',date:dayOffset(2),repeat:'none',color:'blue'}});
  const source=document.querySelector('.day-feature');
  source.click();
  const card=document.querySelector('.day-detail-card'),animation=card.getAnimations().find(a=>a.id==='route-spring');
  animation.pause();animation.currentTime=0;
  const a=source.getBoundingClientRect(),b=card.getBoundingClientRect();
  const same=['left','top','width','height'].every(key=>Math.abs(a[key]-b[key])<1);
  return same&&$('dayDetailNumber').textContent==='2';
 });
 assert(opening);
 assert(await page.evaluate(()=>{handleBack();return document.querySelector('.day-detail-card').getAnimations().some(a=>a.id==='day-card-return');}));
 await page.locator('#dayDetail').waitFor({state:'hidden'});
 assert(await page.locator('.day-feature').evaluate(el=>el===document.activeElement));
 await page.emulateMedia({reducedMotion:'reduce'});
 assert(await page.evaluate(()=>{
  document.querySelector('.day-feature').click();
  const showing=!$('dayDetail').hidden&&$('dayDetail').getAnimations({subtree:true}).length===0;
  handleBack();return showing&&$('dayDetail').hidden;
 }));
 console.log('PASS card origin, return focus and reduced motion');
}

async function checkMusic(page){
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.evaluate(()=>navigate('focus'));
 await page.locator('#soundButton').tap();
 assert.equal(await page.locator('#sheetTitle').textContent(),'音乐');
 const list=page.locator('#musicChoices'),rows=list.locator('button');
 assert.deepEqual(await rows.locator('span').allTextContents(),['均衡噪声','亮噪声','暗噪声']);
 assert.equal(await page.locator('#sheetBody input, #sheetBody select').count(),0);
 const selected=list.locator('button[aria-pressed="true"]');
 await rows.nth(0).tap();
 assert.equal(await selected.locator('small').textContent(),'正在切换…');
 await page.evaluate(()=>{__qaAudioReady();refresh();});
 assert.equal(await selected.locator('small').textContent(),'播放中');
 await rows.nth(1).tap();
 assert.equal(await selected.count(),1);
 assert.equal(await selected.getAttribute('data-music-track'),'bright');
 await rows.nth(2).tap();
 await page.evaluate(()=>{__qaAudioReady();refresh();});
 assert.equal(await selected.getAttribute('data-music-track'),'dark');
 await page.waitForFunction(()=>{
  const highlight=document.querySelector('.music-highlight'),button=document.querySelector('[data-music-track="dark"]');
  return Math.abs(highlight.getBoundingClientRect().top-button.getBoundingClientRect().top)<1;
 });
 const calls=await page.evaluate(()=>__nativeCalls.length);
 await rows.nth(2).tap();
 assert.equal(await page.evaluate(()=>__nativeCalls.length),calls);
 await page.evaluate(()=>closeSheet());
 await page.locator('#soundButton').tap();
 assert.equal(await selected.getAttribute('data-music-track'),'dark');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.music-highlight')).transitionDuration==='0s');
 await page.locator('#musicStop').tap();
 assert.equal(await selected.count(),0);
 assert(await page.locator('#musicStop').isHidden());
 console.log('PASS offline music choices, single active track, playback feedback, highlight movement and stop');
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:820},timezoneId:'Asia/Shanghai',hasTouch:true});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript({path:path.join(__dirname,'browser-native-stub.js')});
  await page.route('https://lumi.local/**',route=>route.fulfill({path:path.join(__dirname,'../app/src/main/assets',path.basename(new URL(route.request().url()).pathname))}));
  await page.goto('https://lumi.local/index.html');
  await checkTimer(page);await checkCharts(page);await checkDays(page);await checkMusic(page);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
