'use strict';
let focusFeatureKey='',largeClockOpen=false,largeClockTimeout;
const moodNames={great:'状态很好',calm:'平静投入',tired:'有些疲惫',distracted:'容易分心'};
const moodEmoji={great:'☀',calm:'◌',tired:'☾',distracted:'≈'};
function renderFocusFeatures(){
 const flow=data.flowState,m=data.mixer,key=JSON.stringify([flow,m,data.audioTrack,data.lastCompletion,data.timer.status]);
 if(key!==focusFeatureKey){focusFeatureKey=key;
  $('flowBanner').hidden=!flow;
  if(flow){const phase={focus:'专注',short:'短休息',long:'长休息'}[flow.phase];$('cycleIndicator').textContent=`第 ${flow.round} / ${flow.rounds} 轮 · ${phase}`;$('flowBanner').innerHTML=`<div><small>我的专注流程</small><b>第 ${flow.round} / ${flow.rounds} 轮 · ${phase}</b><span>${data.timer.status==='paused'?'已暂停，随时可以继续':flow.waiting?'准备好后，点击开始继续':flow.auto?'完成后自动进入下一阶段':'完成后由你决定何时继续'}</span></div><button id="stopFlowBanner">结束流程</button>`;$('stopFlowBanner').onclick=confirmStopFlow;}
  $('soundButton').setAttribute('aria-label',data.audioTrack?'打开音乐，正在播放':'打开音乐');
  $('soundButton').classList.toggle('is-playing',Boolean(data.audioTrack));
  renderMusicChoices();
  const latest=data.lastCompletion?.sessionId;$('lastReviewButton').hidden=!latest;
  $('lastReviewButton').onclick=()=>showSessionReview(latest);
 }
 if(largeClockOpen)updateLargeClock();
}
function showWorkflow(){
 const f=data.workflow;
 sheet('找到自己的专注节奏',`<p class="sheet-description">专注与休息交替，最后一轮后安排长休息。默认由你手动开始下一阶段。</p><div class="flow-preview"><span>专注</span><i>→</i><span>短休息</span><i>↻</i><span>长休息</span></div><div class="field-row"><div><label class="form-label" for="flowFocus">专注 · 分钟</label><input class="field" id="flowFocus" type="number" min="1" max="1440" value="${f.focus/60}"></div><div><label class="form-label" for="flowRounds">轮次</label><input class="field" id="flowRounds" type="number" min="1" max="12" value="${f.rounds}"></div></div><div class="field-row"><div><label class="form-label" for="flowShort">短休息 · 分钟</label><input class="field" id="flowShort" type="number" min="1" max="1440" value="${f.short/60}"></div><div><label class="form-label" for="flowLong">长休息 · 分钟</label><input class="field" id="flowLong" type="number" min="1" max="1440" value="${f.long/60}"></div></div><label class="settings-row"><span><b>自动进入下一阶段</b><small>切到后台也会衔接；暂停后可手动继续</small></span><input class="switch" id="flowAuto" type="checkbox" ${f.auto?'checked':''}></label><p class="error-text" id="formError"></p><button class="primary" id="saveWorkflow">保存流程</button><button class="text-button" id="runWorkflow" ${active()?'disabled':''}>开始这套流程 ↗</button>${data.flowState?'<button class="text-button danger" id="stopWorkflow">结束当前流程</button>':''}`);
 function save(){const mins=['flowFocus','flowShort','flowLong'].map(id=>Number($(id).value)),rounds=Number($('flowRounds').value);if(mins.some(n=>!Number.isInteger(n)||n<1||n>1440)||!Number.isInteger(rounds)||rounds<1||rounds>12){$('formError').textContent='时间为 1–1440 分钟，轮次为 1–12';return false;}return command('workflowSave',{value:{focus:mins[0]*60,short:mins[1]*60,long:mins[2]*60,rounds,auto:$('flowAuto').checked}});}
 $('saveWorkflow').onclick=()=>{if(save()){closeSheet();toast('你的节奏已保存');}};
 $('runWorkflow').onclick=()=>{if(save()&&command('flowStart')){closeSheet();navigate('focus');Native.notifyPermission();}};
 if($('stopWorkflow'))$('stopWorkflow').onclick=confirmStopFlow;
}
function confirmStopFlow(){
 sheet('结束这套专注流程？','<p class="sheet-description">已经完成的记录会保留。当前这一段，可以选择保存，或放弃后结束。</p><button class="primary" id="saveAndStopFlow">保存本段并结束</button><button class="text-button danger" id="discardFlow">放弃本段并结束</button><button class="text-button" id="continueFlow">继续流程</button>');
 $('saveAndStopFlow').onclick=()=>{if(active()){if(!command('finish'))return;}if(command('flowStop')){closeSheet();toast('流程已结束');}};$('discardFlow').onclick=()=>{if(command('flowStop')){closeSheet();toast('流程已结束');}};$('continueFlow').onclick=closeSheet;
}
const musicTracks=[['balanced','均衡噪声'],['bright','亮噪声'],['dark','暗噪声']];
function renderMusicChoices(){
 const list=$('musicChoices');
 if(!list)return;
 const {playing,noiseTrack}=data.mixer;
 const index=playing?musicTracks.findIndex(([id])=>id===noiseTrack):-1;
 list.classList.toggle('has-selection',index>=0);
 if(index>=0)list.style.setProperty('--music-index',index);
 list.querySelectorAll('button').forEach((button,i)=>{
  const current=i===index;
  button.setAttribute('aria-pressed',String(current));
  button.querySelector('small').textContent=current?(data.audioTrack===noiseTrack?'播放中':'正在切换…'):'';
 });
 $('musicStop').hidden=index<0;
}
function showMusic(){
 sheet('音乐',`<div class="music-choices" id="musicChoices" role="group" aria-label="背景音源">
  <i class="music-highlight" aria-hidden="true"></i>
  ${musicTracks.map(([id,title])=>`<button type="button" data-music-track="${id}" aria-pressed="false"><span>${title}</span><small aria-hidden="true"></small></button>`).join('')}
  </div><button type="button" class="text-button" id="musicStop" hidden>停止播放</button>`);
 const list=$('musicChoices');
 list.onclick=event=>{
  const track=event.target.closest('[data-music-track]')?.dataset.musicTrack;
  if(!track||(data.mixer.playing&&data.mixer.noiseTrack===track))return;
  const alreadyPlaying=data.mixer.playing;
  if(command('mixerSave',{value:{noiseTrack:track,noise:data.mixer.noise||25,playing:true}})){
   if(!alreadyPlaying)Native.notifyPermission();
   setTimeout(refresh,350);
  }
 };
 $('musicStop').onclick=()=>command('mixerSave',{value:{...data.mixer,playing:false}});
 renderMusicChoices();
}
function showSessionReview(id){
 const s=data.sessions.find(s=>s.id===id);if(!s){toast('这条记录已不存在');return;}let mood=s.mood||'';
 sheet('给这一段留一点感受',`<div class="review-heading"><small>${escapeHTML(s.label||'自由专注')}</small><b>${escapeHTML(durationLabel(s.seconds))}</b></div><p class="form-label">刚才的状态怎么样？</p><div class="mood-options">${Object.entries(moodNames).map(([key,name])=>`<button data-mood="${key}" class="${mood===key?'selected':''}" aria-pressed="${mood===key}"><span>${moodEmoji[key]}</span>${name}</button>`).join('')}</div><label class="form-label" for="reviewNote">一句话记录（可选）</label><textarea class="field" id="reviewNote" rows="4" maxlength="240" placeholder="哪一步比较顺利？下次想怎样开始？"></textarea><button class="primary" id="saveReview">保存感受</button><button class="text-button" id="clearMood">清除心情选择</button>`);$('reviewNote').value=s.note||'';
 function choose(next){mood=next;document.querySelectorAll('[data-mood]').forEach(b=>{b.classList.toggle('selected',b.dataset.mood===mood);b.setAttribute('aria-pressed',String(b.dataset.mood===mood));});}
 document.querySelectorAll('[data-mood]').forEach(b=>b.onclick=()=>choose(b.dataset.mood));$('clearMood').onclick=()=>choose('');$('saveReview').onclick=()=>{if(command('sessionReview',{id,mood,note:$('reviewNote').value})){closeSheet();toast('感受已收好');}};
}
const showCompletionWithCycles=showCompletion;
showCompletion=function(){showCompletionWithCycles();const id=data.lastCompletion?.sessionId;if(id){const button=document.createElement('button');button.className='text-button';button.id='completionReview';button.textContent='记录本次心情 ↗';button.onclick=()=>showSessionReview(id);$('sheetBody').append(button);}};
function setLargeClock(enabled){
 largeClockOpen=!!enabled;clearTimeout(largeClockTimeout);$('largeClock').hidden=!enabled;document.body.classList.toggle('clock-mode',!!enabled);
 if(enabled){closeSheet();updateLargeClock();tickLargeClock();}else flipClock.stop();Native.clockMode(!!enabled);
}
function tickLargeClock(){clearTimeout(largeClockTimeout);if(!largeClockOpen||document.hidden)return;updateLargeClock();largeClockTimeout=setTimeout(tickLargeClock,1000-Date.now()%1000+20);}
function updateLargeClock(){
 if(!largeClockOpen)return;const pref=data.preferences,now=new Date(),clock=pref.clockFace==='clock',host=$('largeClock');
 const changed=host.dataset.style!==pref.clockStyle||host.dataset.face!==pref.clockFace;
 if(changed)flipClock.stop();host.dataset.style=pref.clockStyle;host.dataset.face=pref.clockFace;
 const value=clock?[now.getHours(),now.getMinutes(),now.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':'):$('timerText').textContent;
 if($('clockTime').textContent!==value)$('clockTime').textContent=value;
 if(pref.clockStyle==='digital')flipClock.render(value,!changed);else flipClock.stop();
 $('clockStyleButton').textContent=pref.clockStyle==='digital'?'圆环样式':'翻页样式';
 $('clockDate').textContent=localDay().replaceAll('-',' / ')+' · '+['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][now.getDay()];$('clockTask').textContent=clock?'此刻，就是生活':data.timer.mode==='break'?'休息一下':data.timer.label||'自由专注';$('clockToggle').textContent=$('startLabel').textContent;$('clockToggle').hidden=clock;
 document.querySelectorAll('[data-clock-face]').forEach(b=>b.classList.toggle('selected',b.dataset.clockFace===pref.clockFace));
}
const handleBackBeforeClock=handleBack;handleBack=function(){if(largeClockOpen){setLargeClock(false);return true;}return handleBackBeforeClock();};
$('flowButton').onclick=showWorkflow;$('soundButton').onclick=showMusic;$('largeClockButton').onclick=()=>setLargeClock(true);$('clockExit').onclick=()=>setLargeClock(false);$('clockToggle').onclick=()=>$('startButton').click();
$('clockStyleButton').onclick=()=>command('clockPreferences',{style:data.preferences.clockStyle==='digital'?'ring':'digital',face:data.preferences.clockFace});document.querySelectorAll('[data-clock-face]').forEach(b=>b.onclick=()=>command('clockPreferences',{style:data.preferences.clockStyle,face:b.dataset.clockFace}));
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTimeout(largeClockTimeout);flipClock.stop();}else if(largeClockOpen)tickLargeClock();});
