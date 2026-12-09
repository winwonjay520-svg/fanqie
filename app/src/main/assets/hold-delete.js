'use strict';
(() => {
  const names = {task:'待办',plan:'计划',event:'倒计日'};
  const actions = {task:'taskDelete',plan:'planDelete',event:'eventDelete'};
  const selected = new Set();
  const bar = document.createElement('div');
  bar.id = 'holdDeleteBar';
  bar.className = 'glass';
  bar.hidden = true;
  bar.setAttribute('role','toolbar');
  bar.setAttribute('aria-label','批量删除');
  bar.innerHTML = '<span id="holdDeleteStatus" aria-live="polite"></span><button type="button" id="holdDeleteCancel">取消</button><button type="button" id="holdDeleteConfirm">删除</button>';
  document.body.append(bar);

  let selectedType = '', selectionPage = '', press = null, suppressedItem = null, suppressTimer = 0;
  function itemAt(target) { return target instanceof Element ? target.closest('[data-hold-type][data-hold-id]') : null; }
  function clearSuppression() { clearTimeout(suppressTimer); suppressedItem = null; }
  function sync() {
    document.querySelectorAll('[data-hold-selected="true"]').forEach(item => item.removeAttribute('data-hold-selected'));
    if (!selectedType || !selected.size) {
      selected.clear(); selectedType = ''; selectionPage = ''; bar.hidden = true; delete bar.dataset.inSheet; return;
    }
    document.querySelectorAll(`[data-hold-type="${CSS.escape(selectedType)}"][data-hold-id]`).forEach(item => {
      if (selected.has(item.dataset.holdId)) item.dataset.holdSelected = 'true';
    });
    bar.hidden = false;
    bar.dataset.inSheet = String(!document.querySelector('#sheetOverlay').hidden);
    $('holdDeleteStatus').textContent = `已选 ${selected.size} 项 · 可继续点选`;
    $('holdDeleteConfirm').textContent = `删除 ${selected.size} 项`;
  }
  function reset() { selected.clear(); selectedType = ''; selectionPage = ''; sync(); clearSuppression(); }
  function toggle(item) {
    const type = item.dataset.holdType;
    if (selectedType && (selectedType !== type || selectionPage !== page)) reset();
    if (!selectedType) { selectedType = type; selectionPage = page; }
    if (selected.has(item.dataset.holdId)) selected.delete(item.dataset.holdId);
    else selected.add(item.dataset.holdId);
    sync();
  }
  function begin(item) {
    if (!item?.isConnected || (!$('sheetOverlay').hidden && !item.closest('.sheet'))) return;
    if (selectedType && (selectedType !== item.dataset.holdType || selectionPage !== page)) reset();
    if (!selectedType) {
      selectedType = item.dataset.holdType;
      selectionPage = page;
      selected.add(item.dataset.holdId);
    } else if (!selected.has(item.dataset.holdId)) selected.add(item.dataset.holdId);
    sync();
    suppressedItem = item;
    clearTimeout(suppressTimer);
    suppressTimer = setTimeout(clearSuppression,1200);
    toast(`已选中${names[selectedType]}，可继续点选后删除`);
  }

  document.addEventListener('pointerdown', event => {
    const item = itemAt(event.target);
    if (!item || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0) || !$('sheetOverlay').hidden) return;
    if (selectedType) return;
    if (event.target.closest('input,textarea,select,[data-task-toggle],[data-subtask]')) return;
    press = {item,id:event.pointerId,x:event.clientX,y:event.clientY,timer:0};
    press.timer = setTimeout(() => {
      const held = press;
      if (!held) return;
      press = null;
      begin(held.item);
    }, event.pointerType === 'mouse' ? 460 : 540);
  }, true);
  document.addEventListener('pointermove', event => {
    if (!press || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX-press.x,event.clientY-press.y) > 12) {
      clearTimeout(press.timer); press = null;
    }
  }, {capture:true,passive:true});
  function release(event) {
    if (!press || (event.pointerId !== undefined && event.pointerId !== press.id)) return;
    clearTimeout(press.timer); press = null;
  }
  document.addEventListener('pointerup',release,true);
  document.addEventListener('pointercancel',release,true);
  document.addEventListener('contextmenu',event => {
    const item = itemAt(event.target);
    if (!item || (!$('sheetOverlay').hidden && !item.closest('.sheet'))) return;
    event.preventDefault(); event.stopPropagation(); begin(item);
  },true);
  document.addEventListener('click',event => {
    if (bar.contains(event.target)) return;
    const item = itemAt(event.target);
    if (suppressedItem && item === suppressedItem) {
      event.preventDefault(); event.stopImmediatePropagation(); clearSuppression(); return;
    }
    if (!selectedType) return;
    if (item && item.dataset.holdType === selectedType && selectionPage === page) {
      event.preventDefault(); event.stopImmediatePropagation(); toggle(item); return;
    }
    reset();
  },true);
  bar.querySelector('#holdDeleteCancel').onclick = reset;
  bar.querySelector('#holdDeleteConfirm').onclick = () => {
    const ids = [...selected], type = selectedType;
    if (!ids.length || !type) return;
    const explanation = type === 'task' ? '已记录的专注时间会继续保留。'
      : type === 'plan' ? '这不会删除专注记录。' : '删除后无法恢复。';
    sheet(`删除 ${ids.length} 项${names[type]}？`, `<p class="sheet-description">${explanation}</p><button type="button" class="primary" id="confirmHoldDeleteItems">确认删除</button><button type="button" class="text-button" id="cancelHoldDeleteItems">保留</button>`);
    $('confirmHoldDeleteItems').onclick = () => {
      reset();
      for (const id of ids) if (!command(actions[type],{id})) return;
      closeSheet(); toast(`已删除 ${ids.length} 项${names[type]}`);
    };
    $('cancelHoldDeleteItems').onclick = () => { reset(); closeSheet(); };
  };

  const previousNavigate = navigate;
  navigate = function(next) { if (selectedType && next !== selectionPage) reset(); return previousNavigate(next); };
  const previousBack = handleBack;
  handleBack = function() { if (selectedType) { reset(); return true; } return previousBack(); };
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && selectedType) { event.preventDefault(); event.stopImmediatePropagation(); reset(); }
  },true);
  const previousRender = render;
  render = function() { previousRender(); if (selectedType && selectionPage === page) sync(); };
})();
