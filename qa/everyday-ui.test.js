'use strict';
// Real DOM interaction against the shipped assets, with an isolated Native bridge fixture.
// This checks UI routing and command payloads; it does not substitute for Android device tests.
const {chromium}=require('./browser-runtime/node_modules/playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const assets=path.resolve(__dirname,'../app/src/main/assets'),shots=path.resolve(__dirname,'screenshots-2.7.0');
const profiles=[['phone',360,616],['phone-tall',420,909],['tablet',1696,1176]];
let count=0;function ok(value,label){assert(value,label);count++;console.log('PASS '+label);}
(async()=>{
 await fs.mkdir(shots,{recursive:true});
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{for(const [name,width,height] of profiles){
  const context=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Shanghai'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript({path:path.resolve(__dirname,'browser-native-stub.js')});
  await page.route('https://lumi.local/**',async route=>{const file=path.basename(new URL(route.request().url()).pathname)||'index.html';try{await route.fulfill({body:await fs.readFile(path.join(assets,file)),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});}catch{await route.fulfill({status:404,body:''});}});
  await page.goto('https://lumi.local/index.html');await page.waitForFunction(()=>typeof openFreeFocus==='function'&&!!document.getElementById('todoQuick'));
  ok(await page.locator('#todoQuick').isVisible(),name+': free focus has a visible homepage entry');
  await page.locator('#todoQuick').click();
  ok(await page.evaluate(()=>todoDraft.free&&todoDraft.timerMode==='up'&&$('todoPreviewTime').textContent==='00:00'&&!$('todoCustom')&&!document.querySelector('[data-todo-mode]')),name+': free focus opens at zero without duration or mode choices');
  ok(await page.evaluate(()=>__nativeCalls.length===0),name+': opening free focus is a draft and does not start a timer');
  await page.screenshot({path:path.join(shots,name+'-free-selection.png'),fullPage:true});
  await page.locator('#todoStartSelected').click();
  ok(await page.evaluate(()=>focusSceneOpen&&data.timer.mode==='up'&&data.timer.label==='自由专注'&&__nativeCalls.at(-1).action==='startTask'&&__nativeCalls.at(-1).mode==='up'&&!data.tasks.length),name+': blank-name free focus sends one unbound native stopwatch start');
  await page.waitForTimeout(1300);await page.evaluate(()=>refresh());
  ok(await page.evaluate(()=>data.timer.status==='running'&&data.timer.elapsedNow>=1000&&$('sceneTime').textContent!=='00:00'),name+': stopwatch UI counts forward beyond its unused duration field');
  await page.locator('#sceneToggle').click();const paused=await page.evaluate(()=>data.timer.elapsedNow);
  await page.locator('#sceneExit').click();const calls=await page.evaluate(()=>__nativeCalls.length);
  await page.locator('#todoQuick').click();
  ok(await page.evaluate(p=>focusSceneOpen&&data.timer.status==='paused'&&data.timer.elapsedNow===p,paused),name+': reopening free focus preserves paused time');
  ok(await page.evaluate(n=>__nativeCalls.length===n,calls),name+': reopening does not send another start or reset');
  await page.locator('#sceneToggle').click();await page.locator('#sceneFinish').click();await page.locator('#confirmEnd').click();
  ok(await page.evaluate(()=>data.timer.status==='completed'&&__nativeCalls.filter(c=>c.action==='finish').length===1),name+': manual finish uses the existing save command exactly once');
  await page.evaluate(()=>{setFocusScene(false);__qaSeedTimer({mode:'down',duration:1500,elapsed:30000,status:'running',label:'原计划'});refresh();setTodoView('list');});
  const before=await page.evaluate(()=>({calls:__nativeCalls.length,revision:data._revision}));await page.locator('#todoQuick').click();
  ok(await page.evaluate(()=>$('todoKeepTimer').hidden&&$('todoStartSelected').textContent.includes('保存当前')),name+': replacing a countdown requires explicit save-and-start');
  await page.locator('#todoSetupBack').click();
  ok(await page.evaluate(b=>data.timer.mode==='down'&&data.timer.status==='running'&&data._revision===b.revision&&__nativeCalls.length===b.calls,before),name+': cancelling the free-focus draft leaves the old timer unchanged');
  await page.evaluate(()=>{
    command('taskSave',{value:{title:'下一项任务',done:false,estimate:1,priority:2,duration:1500,timerMode:'focus'}});
    navigate('workspace');
  });
  const callCount=await page.evaluate(()=>__nativeCalls.length);
  await page.emulateMedia({reducedMotion:'no-preference'});
  ok(await page.evaluate(()=>{
    document.querySelector('[data-task-start]').click();
    return document.querySelector('.todo-setup-panel').getAnimations().some(a=>a.id==='route-spring');
  }),name+': timer setup expands from the selected task');
  ok(await page.evaluate(count=>todoView==='setup'&&data.timer.label==='原计划'&&__nativeCalls.length===count,callCount),
    name+': choosing a plan opens timer setup without switching the running timer');
  ok(await page.evaluate(()=>{
    $('todoSetupBack').click();
    return document.querySelector('.task-card').getAnimations().some(a=>a.id==='route-spring');
  }),name+': returning quickly settles on the original task card');
  ok(await page.evaluate(()=>page==='workspace'&&data.timer.status==='running'),name+': returning from timer setup reopens the plan');
  await page.emulateMedia({reducedMotion:'reduce'});
  ok(await page.evaluate(()=>{
    __qaSeedTimer({});refresh();navigate('focus');
    $('addTodoButton').click();
    return document.querySelector('.todo-setup-panel').getAnimations().every(a=>a.id!=='route-spring');
  }),name+': timer setup opens immediately with reduced motion');
  ok(await page.locator('[data-todo-mode]').count()===3&&await page.locator('#todoCustom').count()===1,name+': ordinary todos retain all three timer modes');
  await page.evaluate(()=>{setTodoView('list');navigate('events');editEvent();});
  await page.locator('#eventTitle').fill('结婚周年');await page.locator('#eventCategory').selectOption('重要纪念');
  await page.locator('#eventYear').fill('1995');await page.locator('#eventMonth').selectOption('12');await page.locator('#eventDay').selectOption('31');
  await page.getByRole('button',{name:/^每年重复/}).click();
  ok(await page.evaluate(()=>$('eventDate').value==='1995-12-31'&&$('eventRepeat').value==='yearly'&&$('eventCategory').value==='重要纪念'&&$('eventTitle').value==='结婚周年'),name+': yearly shortcut preserves the date, category and name of any event');
  ok(await page.evaluate(()=>$('eventRepeatPreview').textContent.includes(LumiFeaturesData.occurrence({date:'1995-12-31',repeat:'yearly'},localDay()).replaceAll('-',' / '))),name+': yearly preview shows the next occurrence for an anniversary');
  await page.screenshot({path:path.join(shots,name+'-yearly-picker.png'),fullPage:true});
  await page.locator('#saveEvent').click();
  const anniversary=await page.evaluate(()=>data.events.find(e=>e.title==='结婚周年'));
  ok(anniversary.date==='1995-12-31'&&anniversary.repeat==='yearly'&&anniversary.category==='重要纪念',name+': save preserves the original date and independent category');
  await page.evaluate(id=>editEvent(id),anniversary.id);
  ok(await page.evaluate(()=>$('eventYear').value==='1995'&&$('eventMonth').value==='12'&&$('eventDay').value==='31'&&$('eventRepeat').value==='yearly'&&$('eventCategory').value==='重要纪念'&&$('eventYearly').getAttribute('aria-pressed')==='true'),name+': editing restores annual selection regardless of category');
  await page.locator('#eventCategory').selectOption('生日');
  await page.locator('#eventSingle').click();await page.locator('[data-event-days="7"]').click();
  ok(await page.evaluate(()=>$('eventDate').value===LumiFeaturesData.addDays(localDay(),7)&&$('eventRepeat').value==='none'&&$('eventCategory').value==='生日'),name+': single occurrence preserves the birthday category and the week shortcut works');
  await page.locator('#eventYear').fill('2028');await page.locator('#eventMonth').selectOption('2');await page.locator('#eventDay').selectOption('29');await page.locator('#eventYearly').click();
  ok(await page.evaluate(()=>$('eventDate').value==='2028-02-29'&&$('eventRepeatPreview').textContent.includes('平年')&&$('eventRepeat').value==='yearly'),name+': February 29 yearly events expose the common-year rule');
  await page.locator('#eventYear').fill('2027');
  ok(await page.evaluate(()=>$('eventDate').value===''&&!$('eventDateError').hidden),name+': invalid leap day is rejected rather than silently shifted');
  const saved=await page.evaluate(()=>__nativeCalls.length);await page.locator('#saveEvent').click();
  ok(await page.evaluate(n=>__nativeCalls.length===n&&!$('sheetOverlay').hidden,saved),name+': invalid dates cannot be saved');
  await page.locator('#eventYear').fill('2028');
  ok(await page.evaluate(()=>$('eventDate').value==='2028-02-29'&&$('eventDateError').hidden),name+': returning to a leap year restores the intended day and clears the error');
  await page.locator('#eventYear').fill('2027');
  await page.locator('#eventDay').selectOption('28');await page.locator('#eventYear').fill('2300');
  ok(await page.evaluate(()=>$('eventDate').value===''&&$('eventYear').getAttribute('aria-invalid')==='true'),name+': out-of-range year is rejected');
  await page.locator('[data-event-days="0"]').click();
  ok(await page.evaluate(()=>$('eventDate').value===localDay()&&$('eventDateError').hidden),name+': today shortcut recovers from invalid input');
  await page.locator('#eventYear').fill('2028');await page.locator('#eventMonth').selectOption('1');await page.locator('#eventDay').selectOption('31');await page.locator('#eventMonth').selectOption('2');
  ok(await page.evaluate(()=>$('eventDate').value===''),name+': moving day 31 into a short month blocks invalid saving');
  await page.locator('#eventMonth').selectOption('3');
  ok(await page.evaluate(()=>$('eventDate').value==='2028-03-31'&&$('eventDateError').hidden),name+': returning to a long month restores the intended day');
  await page.evaluate(()=>{updateAppearance({preset:'black',tone:'dark'});});
  ok(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor==='rgb(0, 0, 0)'&&getComputedStyle($('eventYear')).color!=='rgb(0, 0, 0)'),name+': date controls follow the black theme');
  ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector('.sheet').scrollWidth<=document.querySelector('.sheet').clientWidth+1),name+': phone/tablet date form has no horizontal overflow');
  ok(errors.length===0,name+': no JavaScript runtime errors '+errors.join('; '));
  await context.close();console.log('EVERYDAY_UI_DONE '+name);
 }}finally{await browser.close();}
 console.log('Browser UI checks: '+count+' passed (Native bridge fixture)');
})().catch(e=>{console.error(e);process.exitCode=1;});
