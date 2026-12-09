'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('./browser-runtime/node_modules/playwright');

async function tapVisible(page,selector){
 const position=await page.locator(selector).evaluate(el=>{
  const rect=el.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  const hit=document.elementFromPoint(x,y);
  return {x,y,hit:hit?.outerHTML.slice(0,140),visible:el.contains(hit)};
 });
 assert(position.visible,`${selector} must be clickable before any scroll: ${JSON.stringify(position)}`);
 await page.mouse.click(position.x,position.y);
}

async function calendar(page){
 await page.evaluate(()=>navigate('workspace'));
 await tapVisible(page,'#addWorkspaceItem');
 assert(await page.locator('#taskTitle').isVisible());
 await page.evaluate(()=>closeSheet());
 await tapVisible(page,'[data-workspace-view="calendar"]');
 const day='2028-06-08';
 await page.locator(`[data-study-day="${day}"]`).click();
 await tapVisible(page,'#addDayPlan');
 assert.equal(await page.locator('#planDate').inputValue(),day);
 await page.locator('#planTitle').fill('温习');
 await tapVisible(page,'#savePlan');
 assert.equal(await page.locator('#sheetTitle').textContent(),day+' 的安排');
 await page.locator('.study-plan-edit').click();
 await page.locator('#planMinutes').fill('25');
 await tapVisible(page,'#savePlan');
 assert.match(await page.locator('.study-plan-edit').textContent(),/25 分钟/);
 await page.evaluate(()=>closeSheet());
 assert.equal(await page.locator(`[data-study-day="${day}"]`).getAttribute('aria-pressed'),'true');
 await page.evaluate(()=>window.scrollTo(0,0));
 await tapVisible(page,'[data-workspace-view="week"]');
 await page.locator('[data-plan-toggle]').check();
 assert.equal(await page.locator('#toast').textContent(),'计划已完成');
}

async function countdown(page){
 await page.evaluate(()=>{
  navigate('events');command('eventSave',{value:{title:'给自己和家人安排的一段重要旅行倒数日',date:dayOffset(9),color:'green',repeat:'none'}});
 });
 await tapVisible(page,'.day-feature');
 for(const selector of ['#dayDetailEdit','#dayDetailShare','#dayDetailSave','#dayDetailBackground','#dayDetailPin','#dayDetailAdd']){
  assert(await page.locator(selector).evaluate(el=>{
   const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),selector+' reachable immediately');
 }
 await tapVisible(page,'#dayDetailPin');
 assert.equal(await page.locator('#dayDetailPin').getAttribute('aria-pressed'),'true');
 await tapVisible(page,'#dayDetailBack');
}

async function stats(page){
 await page.evaluate(()=>{
  __qaSeedSessions([1,2,4].map((days,i)=>({id:'s'+i,seconds:120*(i+1),mode:'focus',end:Date.now()-days*86400000})));
  refresh();navigate('stats');
 });
 await tapVisible(page,'#rangeTabs [data-range="30"]');
 assert.equal(await page.locator('#rangeTabs [data-range="30"]').getAttribute('aria-pressed'),'true');
 await tapVisible(page,'[data-trend-view="line"]');
 const area=page.locator('.line-hit-area').nth(26);
 const key=await area.getAttribute('data-trend-key');
 // Tap an empty part of the plot in the same date column, away from the dot.
 await area.scrollIntoViewIfNeeded();
 const box=await area.boundingBox();
 await page.mouse.click(box.x+box.width/2,box.y+25);
 assert(await page.locator('#sheetOverlay').isVisible());
 assert.match(await page.locator('#sheetTitle').textContent(),new RegExp(key));
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [width,height] of [[360,616],[800,360],[1200,900]]){
   const page=await browser.newPage({viewport:{width,height},timezoneId:'Asia/Shanghai',reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.clock.setFixedTime(new Date('2028-06-07T12:00:00+08:00'));
   await page.addInitScript({path:path.join(__dirname,'browser-native-stub.js')});
   await page.route('https://lumi.local/**',route=>route.fulfill({path:path.join(__dirname,'../app/src/main/assets',path.basename(new URL(route.request().url()).pathname))}));
   await page.goto('https://lumi.local/index.html');
   await page.evaluate(()=>document.documentElement.style.setProperty('--system-top','32px'));
   await calendar(page);await countdown(page);await stats(page);
   assert.deepEqual(errors,[]);
   console.log(`PASS plan, countdown and statistics actions at ${width} × ${height}`);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
