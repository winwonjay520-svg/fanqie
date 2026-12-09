'use strict';
let workspaceView='tasks',taskFilter='open',workspaceKey='',workspaceHistory=null,workspaceTaskLimit=20,calendarMonth=localDay().slice(0,7),calendarDay='';
let taskTotalsSource=null,taskTotalsMap=new Map();
function taskTotals(){
 if(taskTotalsSource!==data.sessions){taskTotalsSource=data.sessions;taskTotalsMap=new Map();for(const s of data.sessions){if(!s.taskId)continue;const row=taskTotalsMap.get(s.taskId)||{seconds:0,pomos:0};row.seconds+=s.seconds;if(s.mode==='focus'&&s.completed)row.pomos++;taskTotalsMap.set(s.taskId,row);}}
 return taskTotalsMap;
}
function emptyWorkspace(title,description){return `<div class="glass workspace-empty"><span>✧</span><h3>${escapeHTML(title)}</h3><p>${escapeHTML(description)}</p></div>`;}
function renderWorkspace(){
 if(page!=='workspace'||!data.tasks)return;
 $('workspaceContent').dataset.view=workspaceView;
 const key=[data._workspaceRevision,data._historyRevision,historyClock,workspaceView,taskFilter,calendarMonth,calendarDay,workspaceTaskLimit,data.timer.taskId,data.timer.status].join('|');if(key===workspaceKey&&workspaceHistory===data.sessions)return;workspaceKey=key;workspaceHistory=data.sessions;
 const week=LumiFeaturesData.week(data.sessions,localDay()),goal=data.planner.weekGoal,percent=Math.min(100,week.seconds/(goal*60)*100);
 $('workspaceOverview').innerHTML=`<div class="glass"><small>待完成任务</small><strong>${data.tasks.filter(t=>!t.done).length}<i> 项</i></strong></div><button class="glass" id="editWeekGoal"><small>本周积累 / 目标</small><strong>${Math.floor(week.seconds/60)}<i> / ${goal} 分钟</i></strong><div class="workspace-track"><i style="width:${percent}%"></i></div></button>`;
 $('editWeekGoal').onclick=editWeekGoal;
 document.querySelectorAll('[data-workspace-view]').forEach(b=>{b.classList.toggle('selected',b.dataset.workspaceView===workspaceView);b.setAttribute('aria-pressed',String(b.dataset.workspaceView===workspaceView));});
 $('workspaceFilters').closest('.workspace-toolbar').hidden=workspaceView!=='tasks';$('addWorkspaceItem').textContent=workspaceView==='tasks'?'＋ 添加任务':'＋ 添加计划';
 document.querySelectorAll('[data-task-filter]').forEach(button=>{
  const selected=button.dataset.taskFilter===taskFilter;
  button.classList.toggle('selected',selected);
  button.setAttribute('aria-pressed',String(selected));
 });
 if(workspaceView==='tasks')renderTaskCards();else if(workspaceView==='week')renderWeekPlan(week);else renderStudyCalendar();
}
function renderTaskCards(){
 const items=data.tasks.filter(t=>taskFilter==='all'||t.done===(taskFilter==='done')).sort((a,b)=>Number(a.done)-Number(b.done)||a.priority-b.priority||(a.due||'9999').localeCompare(b.due||'9999')||a.created-b.created),totals=taskTotals();
 $('workspaceContent').innerHTML=items.length?items.slice(0,workspaceTaskLimit).map(t=>{const progress=totals.get(t.id)||{seconds:0,pomos:0},children=t.subtasks||[],done=children.filter(s=>s.done).length;return `<article class="glass task-card ${t.done?'task-done':''}" data-task-id="${escapeHTML(t.id)}" data-hold-type="task" data-hold-id="${escapeHTML(t.id)}"><div class="task-heading"><button class="check-circle ${t.done?'checked':''}" data-task-toggle="${escapeHTML(t.id)}" aria-label="${t.done?'重新打开':'完成'} ${escapeHTML(t.title)}">${t.done?'✓':''}</button><div><h3>${escapeHTML(t.title)}</h3><div class="task-badges"><span class="priority-${t.priority}">${['','优先处理','按计划来','慢慢完成'][t.priority]}</span>${t.tag?`<span>${escapeHTML(t.tag)}</span>`:''}${t.due?`<span class="${t.due<localDay()&&!t.done?'overdue':''}">${escapeHTML(t.due.slice(5))}${t.due<localDay()&&!t.done?' 已到期':' 截止'}</span>`:''}</div></div><button data-task-edit="${escapeHTML(t.id)}" class="task-edit" aria-label="编辑任务">···</button></div>${children.length?`<div class="subtask-list">${children.map(s=>`<label><input type="checkbox" data-subtask="${escapeHTML(s.id)}" data-parent="${escapeHTML(t.id)}" ${s.done?'checked':''}><span>${escapeHTML(s.title)}</span></label>`).join('')}<small>${done} / ${children.length} 个子任务完成</small></div>`:''}<div class="workspace-track"><i style="width:${Math.min(100,progress.pomos/t.estimate*100)}%"></i></div><div class="task-footer"><span>${progress.pomos} / ${t.estimate} 个番茄 · ${escapeHTML(durationLabel(progress.seconds))}</span>${t.done?'<span>已完成 ✓</span>':`<button data-task-start="${escapeHTML(t.id)}">${active()&&data.timer.taskId===t.id?'返回计时':'选择计时'} ↗</button>`}</div><span class="hold-delete-indicator" aria-hidden="true">✓</span></article>`;}).join('')+(items.length>workspaceTaskLimit?'<button class="text-button" id="moreTasks">显示更多任务</button>':''):emptyWorkspace(taskFilter==='done'?'完成的事，会留在这里':'给今天一个小方向','添加任务，选好优先级，再为它留一段专注时间。');
 const more=$('moreTasks');if(more)more.onclick=()=>{workspaceTaskLimit+=30;workspaceKey='';renderWorkspace();};
}
function editTaskForm(id){
 const task=data.tasks.find(t=>t.id===id)||{title:'',tag:'',priority:2,estimate:1,due:'',done:false,subtasks:[]};
 sheet(id?'整理这个任务':'一个新的小计划',`<label class="form-label" for="taskTitle">任务名称</label><input class="field" id="taskTitle" maxlength="80" placeholder="例如：完成英语第三单元"><div class="field-row"><div><label class="form-label" for="taskTag">标签</label><input class="field" id="taskTag" maxlength="24" placeholder="学习 / 工作 / 阅读"></div><div><label class="form-label" for="taskPriority">优先级</label><select class="field" id="taskPriority"><option value="1">优先处理</option><option value="2">按计划来</option><option value="3">慢慢完成</option></select></div></div><div class="field-row"><div><label class="form-label" for="taskEstimate">预计番茄数</label><input class="field" id="taskEstimate" type="number" min="1" max="100" inputmode="numeric"></div><div><label class="form-label" for="taskDue">截止日期（可选）</label><input class="field" id="taskDue" type="date" min="1900-01-01" max="2200-12-31"></div></div><label class="form-label" for="taskSubtasks">子任务 · 每行一个</label><textarea class="field" id="taskSubtasks" rows="4" maxlength="4000" placeholder="先读例文&#10;整理生词&#10;完成练习"></textarea><p class="error-text" id="formError"></p><button class="primary" id="saveTask">保存任务</button>${id?'<button class="text-button danger" id="deleteTask">删除任务</button>':''}`);
 for(const [field,key] of [['taskTitle','title'],['taskTag','tag'],['taskPriority','priority'],['taskEstimate','estimate'],['taskDue','due']])$(field).value=task[key];$('taskSubtasks').value=task.subtasks.map(s=>s.title).join('\n');
 $('saveTask').onclick=()=>{const title=$('taskTitle').value.trim(),estimate=Number($('taskEstimate').value),lines=$('taskSubtasks').value.split('\n').map(s=>s.trim()).filter(Boolean);if(!title||!Number.isInteger(estimate)||estimate<1||estimate>100||lines.length>50||lines.some(s=>s.length>80)||!$('taskDue').checkValidity()){$('formError').textContent='请填写名称、1–100 个番茄，以及有效的日期和子任务';return;}const subtasks=lines.map((title,i)=>({...task.subtasks[i],title})),value={...task,title,tag:$('taskTag').value.trim(),priority:Number($('taskPriority').value),estimate,due:$('taskDue').value,subtasks};if(id)value.id=id;if(command('taskSave',{value})){closeSheet();toast('计划已收好');}};
 if(id)$('deleteTask').onclick=()=>confirmWorkspaceDelete('删除这个任务？','已记录的专注时间会继续保留。',()=>command('taskDelete',{id}));
}
function confirmWorkspaceDelete(title,description,remove){sheet(title,`<p class="sheet-description">${escapeHTML(description)}</p><button class="primary" id="confirmWorkspaceDelete">确认删除</button><button class="text-button" id="cancelWorkspaceDelete">保留</button>`);$('confirmWorkspaceDelete').onclick=()=>{if(remove()){closeSheet();toast('已删除');}};$('cancelWorkspaceDelete').onclick=closeSheet;}
function selectFocusTask(id,startNow=false){
 const task=data.tasks.find(t=>t.id===id);if(!task||task.done)return false;if(active()){if(!command('switchTask',{taskId:id}))return false;closeSheet();if(!window.isFocusSceneOpen?.())navigate('focus');toast('已切换待办，计时继续');return true;}
 if(typeof openTodoSetup==='function'&&todoView!=='classic'){openTodoSetup(id);return true;}
 if(configure(task.timerMode||'focus',task.duration||data.settings.focus*60,task.title,id)){closeSheet();navigate('focus');if(startNow&&command('start'))Native.notifyPermission();return true;}return false;
}
const freeTaskEditor=editTask;
editTask=function(){
 const tasks=data.tasks.filter(t=>!t.done).sort((a,b)=>a.priority-b.priority);
 sheet(active()?'切换专注待办':'这一段，留给什么？',`<p class="sheet-description">${active()?'计时不会归零，之前的时间记在原待办，之后记到新待办。':'选择待办后，专注时长会记在它的进度里。'}</p><div class="task-picker">${tasks.slice(0,50).map(t=>`<button data-pick-task="${escapeHTML(t.id)}"><span>${escapeHTML(t.title)}<small>${escapeHTML(t.tag||'未分类')} · 预计 ${t.estimate} 个番茄</small></span><b>↗</b></button>`).join('')||'<p class="insight-empty">还没有任务，可以先自由专注。</p>'}</div><button class="primary" id="openTaskLibrary">管理任务清单</button><button class="text-button" id="freeTaskName">不关联待办 / 自定义名称</button>`);
 $('sheetBody').querySelectorAll('[data-pick-task]').forEach(b=>b.onclick=()=>selectFocusTask(b.dataset.pickTask));$('openTaskLibrary').onclick=()=>{closeSheet();navigate('workspace');};$('freeTaskName').onclick=freeTaskEditor;
};
function editWeekGoal(){sheet('给本周留一点时间',`<p class="sheet-description">每天的目标仍可在设置中调整。</p><label class="form-label" for="weekGoalInput">每周目标 · 分钟</label><input class="field" id="weekGoalInput" type="number" min="1" max="10080" value="${data.planner.weekGoal}"><p id="formError" class="error-text"></p><button class="primary" id="saveWeekGoal">保存目标</button>`);$('saveWeekGoal').onclick=()=>{const minutes=Number($('weekGoalInput').value);if(!Number.isInteger(minutes)||minutes<1||minutes>10080){$('formError').textContent='请输入 1–10080 分钟';return;}if(command('weekGoal',{minutes})){closeSheet();toast('本周目标已更新');}};}
function renderWeekPlan(week){
 const days=['周一','周二','周三','周四','周五','周六','周日'];
 $('workspaceContent').innerHTML=`<div class="week-heading"><span>${week.start.slice(5)} — ${LumiFeaturesData.addDays(week.start,6).slice(5)}</span><button id="weekSummaryButton">本周小结 ↗</button></div>`+week.days.map((day,i)=>{const plans=data.planner.items.filter(p=>p.date===day.date);return `<article class="glass day-plan ${day.date===localDay()?'current-day':''}"><div class="day-plan-heading"><div><b>${days[i]}</b><span>${day.date.slice(5)}${day.date===localDay()?' · 今天':''}</span></div><button data-plan-date="${day.date}" aria-label="添加 ${day.date} 的计划">＋</button></div><p class="day-plan-total">实际专注 ${escapeHTML(durationLabel(day.seconds))} · 计划 ${plans.reduce((n,p)=>n+p.minutes,0)} 分钟</p>${plans.length?plans.map(p=>`<div class="plan-row" data-hold-type="plan" data-hold-id="${escapeHTML(p.id)}"><input type="checkbox" aria-label="完成 ${escapeHTML(p.title)}" data-plan-toggle="${escapeHTML(p.id)}" ${p.done?'checked':''}><button data-plan-edit="${escapeHTML(p.id)}"><span class="${p.done?'done-text':''}">${escapeHTML(p.title)}</span><small>${p.minutes} 分钟 ↗</small></button><span class="hold-delete-indicator" aria-hidden="true">✓</span></div>`).join(''):'<p class="plan-space">留白，也是一种安排</p>'}</article>`;}).join('');$('weekSummaryButton').onclick=showWeekSummary;
}
function editPlan(id,date=localDay(),fromCalendar=false){
 const p=data.planner.items.find(p=>p.id===id)||{title:'',date,minutes:30,done:false};sheet(id?'调整这一小步':'给一天加个计划',`<label class="form-label" for="planTitle">计划内容</label><input class="field" id="planTitle" maxlength="80"><div class="field-row"><div><label class="form-label" for="planDate">日期</label><input class="field" id="planDate" type="date" min="1900-01-01" max="2200-12-31"></div><div><label class="form-label" for="planMinutes">预计分钟</label><input class="field" id="planMinutes" type="number" min="1" max="1440"></div></div><p class="error-text" id="formError"></p><button class="primary" id="savePlan">保存计划</button>${id?'<button class="text-button danger" id="deletePlan">删除计划</button>':''}`);
 $('planTitle').value=p.title;$('planDate').value=p.date;$('planMinutes').value=p.minutes;$('savePlan').onclick=()=>{
  const value={...p,title:$('planTitle').value.trim(),date:$('planDate').value,minutes:Number($('planMinutes').value)};
  if(!value.title||!value.date||!$('planDate').checkValidity()||!Number.isInteger(value.minutes)||value.minutes<1||value.minutes>1440){$('formError').textContent='请填写内容、日期及 1–1440 分钟';return;}
  if(id)value.id=id;
  if(!command('planSave',{value}))return;
  if(fromCalendar){selectStudyDate(value.date);showStudyDay(value.date);}else closeSheet();
  toast('计划已保存');
 };
 if(id)$('deletePlan').onclick=()=>confirmWorkspaceDelete('删除这项计划？','这不会删除专注记录。',()=>command('planDelete',{id}));
}
function renderStudyCalendar(){
 const history=historyIndex();$('workspaceContent').innerHTML=`<div class="glass study-calendar"><div class="calendar-heading"><button id="previousMonth" aria-label="上个月">‹</button><h3>${calendarMonth.replace('-',' 年 ')} 月</h3><button id="nextMonth" aria-label="下个月">›</button></div><div class="calendar-weekdays">${['一','二','三','四','五','六','日'].map(d=>`<span>${d}</span>`).join('')}</div><div class="calendar-grid">${LumiFeaturesData.calendar(calendarMonth).map(d=>{const sec=history.days.get(d.date)?.seconds||0,plans=data.planner.items.some(p=>p.date===d.date);return `<button data-study-day="${d.date}" aria-pressed="${d.date===calendarDay}" class="${!d.inMonth?'outside-month':''} ${d.date===localDay()?'calendar-today':''}" style="--study-opacity:${sec?Math.min(.7,.15+sec/14400):0}"><b>${Number(d.date.slice(8))}</b><small>${sec?Math.floor(sec/60)+'分':plans?'有计划':'·'}</small></button>`;}).join('')}</div><p class="calendar-note">颜色记录实际专注 · 点击日期查看记录与计划</p></div><button class="text-button" id="calendarToday">回到本月</button>`;
 function move(delta){const d=new Date(calendarMonth+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);const month=d.toISOString().slice(0,7);if(month<'1900-01'||month>'2200-12')return;calendarMonth=month;calendarDay='';renderWorkspace();}
 $('previousMonth').onclick=()=>move(-1);$('nextMonth').onclick=()=>move(1);$('calendarToday').onclick=()=>{calendarMonth=localDay().slice(0,7);calendarDay='';renderWorkspace();};
}
function showStudyDay(day){
 const sessions=historyIndex().days.get(day)?.sessions||[],plans=data.planner.items.filter(p=>p.date===day);sheet(day+' 的安排',`<div class="detail-summary"><strong>${escapeHTML(durationLabel(sessions.reduce((n,s)=>n+s.seconds,0)))}</strong><span>${sessions.length} 次实际专注 · ${plans.filter(p=>p.done).length} / ${plans.length} 项计划完成</span></div>${plans.map(p=>`<button type="button" class="detail-record study-plan-edit" data-edit-study-plan="${escapeHTML(p.id)}" data-hold-type="plan" data-hold-id="${escapeHTML(p.id)}"><span class="hold-delete-indicator" aria-hidden="true">✓</span><b>${p.done?'✓ ':''}${escapeHTML(p.title)}</b><span>${p.minutes} 分钟 ↗</span></button>`).join('')}${detailRecords(sessions)}<button class="primary" id="addDayPlan">添加这一天的计划</button>`);$('addDayPlan').onclick=()=>editPlan(null,day,true);
 $('sheetBody').querySelectorAll('[data-edit-study-plan]').forEach(button=>{button.onclick=()=>editPlan(button.dataset.editStudyPlan,day,true);});
}
function selectStudyDate(day){calendarDay=day;calendarMonth=day.slice(0,7);renderWorkspace();}
$('workspaceTabs').onclick=e=>{const b=e.target.closest('[data-workspace-view]');if(!b||b.dataset.workspaceView===workspaceView)return;workspaceView=b.dataset.workspaceView;renderWorkspace();};
$('workspaceFilters').onclick=e=>{const b=e.target.closest('[data-task-filter]');if(!b||b.dataset.taskFilter===taskFilter)return;taskFilter=b.dataset.taskFilter;workspaceTaskLimit=20;renderWorkspace();};
$('addWorkspaceItem').onclick=()=>{
 if(workspaceView==='tasks'){editTaskForm();return;}
 if(workspaceView==='week'){editPlan();return;}
 const today=localDay(),day=calendarDay||(today.startsWith(calendarMonth)?today:calendarMonth+'-01');
 editPlan(null,day);
};
$('workspaceContent').onclick=e=>{
 const b=e.target.closest('[data-task-edit],[data-task-start],[data-task-toggle],[data-plan-date],[data-plan-edit],[data-study-day]');if(!b)return;
 if(b.dataset.taskEdit)editTaskForm(b.dataset.taskEdit);else if(b.dataset.taskStart)openTodoSetup(b.dataset.taskStart,false,false,b);else if(b.dataset.taskToggle){const t=data.tasks.find(t=>t.id===b.dataset.taskToggle);if(t&&command('taskSave',{value:{...t,done:!t.done}})){
  const next=$('workspaceContent').querySelector(`[data-task-toggle="${CSS.escape(t.id)}"]`)||$('workspaceFilters').querySelector('.selected');
  next?.focus({preventScroll:true});toast(t.done?'任务已恢复':'任务已完成');
 }}else if(b.dataset.planDate)editPlan(null,b.dataset.planDate);else if(b.dataset.planEdit)editPlan(b.dataset.planEdit);else if(b.dataset.studyDay){
  const day=b.dataset.studyDay;
  if(day<'1900-01-01'||day>'2200-12-31')return;
  selectStudyDate(day);showStudyDay(day);
 }
};
$('workspaceContent').onchange=e=>{const b=e.target;if(b.dataset.subtask){const t=data.tasks.find(t=>t.id===b.dataset.parent);if(t)command('taskSave',{value:{...t,subtasks:t.subtasks.map(s=>s.id===b.dataset.subtask?{...s,done:b.checked}:s)}});}else if(b.dataset.planToggle){
 const p=data.planner.items.find(p=>p.id===b.dataset.planToggle);
 if(!p)return;
 const done=b.checked;
 if(command('planSave',{value:{...p,done}})){
  $('workspaceContent').querySelector(`[data-plan-toggle="${CSS.escape(p.id)}"]`)?.focus({preventScroll:true});
  toast(done?'计划已完成':'计划已恢复');
 }else b.checked=p.done;
}};
