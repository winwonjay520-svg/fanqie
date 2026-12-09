'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('./browser-runtime/node_modules/playwright');

async function visiblePoint(page,id){
 const point=await page.evaluate(id=>{
  const button=document.getElementById(id);
  const rect=button.getBoundingClientRect();
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
  return {x,y,hit:button.contains(document.elementFromPoint(x,y)),height:rect.height,scroll:window.scrollY};
 },id);
 assert(point.hit&&point.height>=44&&point.scroll===0,`${id} requires scrolling at ${page.viewportSize().width} × ${page.viewportSize().height}: ${JSON.stringify(point)}`);
 return point;
}

async function checkStatusGlass(page){
 await page.evaluate(()=>{
  const swatch=document.createElement('div');
  swatch.id='statusSwatch';
  Object.assign(swatch.style,{position:'fixed',inset:'0 0 auto',height:'100px',zIndex:'89'});
  document.body.append(swatch);
 });
 async function sample(color){
  await page.evaluate(value=>document.getElementById('statusSwatch').style.background=value,color);
  const png=await page.screenshot({clip:{x:110,y:9,width:1,height:1}});
  return page.evaluate(async base64=>{
   const image=await createImageBitmap(new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:'image/png'}));
   const ctx=document.createElement('canvas').getContext('2d');ctx.drawImage(image,0,0);
   const [red,,blue]=ctx.getImageData(0,0,1,1).data;
   return red-blue;
  },png.toString('base64'));
 }
 assert(await sample('#f03b38')>45,'glass shows the warm backdrop');
 assert(await sample('#2856d0')<-45,'glass updates to the new backdrop');
 await page.evaluate(()=>document.getElementById('statusSwatch').remove());
}

async function check(browser,width,height){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript({path:path.join(__dirname,'browser-native-stub.js')});
 await page.route('https://lumi.local/**',route=>route.fulfill({path:path.join(__dirname,'../app/src/main/assets',path.basename(new URL(route.request().url()).pathname))}));
 await page.goto('https://lumi.local/index.html');
 await page.evaluate(()=>{
  document.documentElement.style.setProperty('--system-top','32px');
  $('addTodoButton').click();
  $('todoSetupName').value='阅读';
 });
 const initial=await visiblePoint(page,'todoStartSelected');
 await visiblePoint(page,'todoCustom');
 const dial=await page.locator('.todo-preview-dial').boundingBox();
 if(width===360&&height===800)assert(dial.width>=260,'the dial uses the available phone space');
 if(width===1696&&height===1176)assert(dial.width>=345,'the dial scales up on a large tablet');
 await page.evaluate(()=>document.querySelector('[data-todo-mode="down"]').click());
 await visiblePoint(page,'todoStartSelected');
 await page.evaluate(()=>{$('todoSetupName').value='阅读';updateTodoSetupTimer();});
 const start=await visiblePoint(page,'todoStartSelected');
 await page.mouse.click(start.x,start.y);
 await page.waitForFunction(()=>focusSceneOpen&&data.timer.status==='running'&&data.timer.label==='阅读');
 await page.evaluate(()=>{setFocusScene(false);openTodoSetup(null,false,false);});
 await visiblePoint(page,'todoStartSelected');
 await visiblePoint(page,'todoKeepTimer');
 await page.evaluate(()=>{$('todoSetupBack').click();editEvent();});
 await visiblePoint(page,'saveEvent');
 await page.evaluate(()=>{closeSheet();settings();});
 await visiblePoint(page,'saveSettings');
 const safe=await page.evaluate(()=>({top:document.querySelector('header').getBoundingClientRect().top,
  glass:document.querySelector('.system-glass').getBoundingClientRect().height}));
 assert(safe.top>=32&&safe.glass===32);
 if(width===360&&height===800)await checkStatusGlass(page);
 assert(initial.y<height);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log(`PASS first-screen controls at ${width} × ${height}`);
}

(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const [width,height] of [[360,800],[360,616],[320,520],[800,360],[700,280],[1696,1176],[800,780]]) await check(browser,width,height);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
