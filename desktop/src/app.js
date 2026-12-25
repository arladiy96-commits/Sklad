import {openStore,save} from './quick.js';
import {day,documents,directionLabel,checkDirection,fullCode,fmt,number,startDraft,finishDraft,productByCode,itemError,pack,quantity,invoiceLines,setCatalogProduct,csv,printProduct,mergeItems,invoiceForPrint,removeInvoice} from './core.js';
import './style.css';

const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={
  file:'M5 2h9l5 5v15H5z M14 2v6h5M9 12h6M9 16h6',
  pen:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
  print:'M6 9V3h12v6M6 18H2V9h20v9h-4M6 14h12v8H6zM18 12h1',
  back:'M9 5 3 11l6 6M3 11h12a6 6 0 0 1 0 12',
  date:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  cubes:'M12 1 18 4 12 7 6 4zM6 4v7l6 3 6-3V4M12 7v7M6 10l-5 3v7l6 3 5-3 5 3 6-3v-7l-5-3M1 13l6 3 5-2 5 2 6-3M7 16v7M17 16v7M12 14v6'
};
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const pencil=(action,index='',title='Изменить')=>`<button class="pen" data-act="${action}" data-key="${esc(index)}" aria-label="${title}">${icon('pen')}</button>`;
const short=code=>String(code).replace(/^H0+(?=\d)/,'');
const kilos=items=>items.reduce((sum,x)=>sum+Math.round(x.kg*1000),0)/1000;
const weight=items=>fmt(kilos(items));
const label=date=>new Date(date+'T12:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const clock=i=>new Date(i.createdAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const countLabel=n=>n%100>=11&&n%100<=14?'накладных':n%10===1?'накладная':[2,3,4].includes(n%10)?'накладные':'накладных';
let state,active,undo,creating=false,pending='',busy=false,view='desk',date=day();
const updates=typeof BroadcastChannel==='function'?new BroadcastChannel('sklad-desktop-v1'):null;
let stale=false;
const refreshMessage='Данные изменились в другой вкладке. Обнови страницу перед продолжением.';
function markStale(){
  stale=true;
  $('status').textContent='Обнови страницу';
  $('status').classList.add('stale');
  showError(refreshMessage);
}
updates?.addEventListener('message',e=>{
  if(state&&e.data>(state.revision??0))markStale();
});
const list=()=>documents(state,date);
const drafts=()=>state.invoices.filter(i=>i.draft);
const selected=()=>state.invoices.find(i=>i.id===active);
const prod=x=>productByCode(state,x.code);
const rows=()=>invoiceLines(state,list());
const problems=()=>list().flatMap(i=>i.items.filter(x=>itemError(x,state)).map(x=>directionLabel(i)+' · '+x.code+' — '+itemError(x,state)));
function titleBar(){
  return `<header><strong>${icon('cubes')}Склад</strong>
    ${[['desk','Накладные'],['catalog','Справочник'],['history','История']].map(([k,t])=>`<button data-act="${k}" class="${view===k?'on':''}">${t}</button>`).join('')}
    <span>${icon('date')}${label(day())}</span><small id="status">Сохранено</small></header>`;
}
function overview(){
  const errors=problems(),lines=errors.length?[]:rows();
  const total=u=>lines.reduce((n,x)=>n+(x.unit===u?x.total:0),0);
  const n=list().length;
  return `<aside><h2>Сводка за день</h2>
    ${drafts().length?'<p class="draft-note">Черновики не входят в сводку</p>':''}
    ${errors.length?`<p class="error">${errors.map(esc).join('<br>')}</p>`:`
    <div class="card"><strong>${weight(lines)} кг</strong>
    <div>Палет <b>${total('пал.')}</b>　Мешков <b>${total('меш.')}</b></div>
    <span>${n} ${countLabel(n)}</span></div>
    ${lines.map(l=>`<details><summary><code>${esc(short(l.product.code))}</code>
      <div>${esc(l.product.name)}<small>${fmt(l.kg)} кг</small></div><b>${l.total} ${l.unit}</b></summary>
      ${list().flatMap(i=>i.items.filter(x=>prod(x)?.code===l.product.code).map(x=>`<p>${esc(directionLabel(i))} · ${clock(i)} · ${fmt(x.kg)} кг · ${quantity(x,l.product)} ${l.unit}</p>`)).join('')}</details>`).join('')}
    ${n?'<button class="link" data-act="csv">Сводка за день · CSV</button>':''}`}</aside>`;
}
function directionOptions(){
  const recent=new Set([...state.invoices].reverse().map(i=>i.direction).filter(Boolean));
  return `<datalist id="places">${[...recent].slice(0,100).map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>`;
}
function invoicePanel(inv){
  if(creating)return `<h1>Новая накладная</h1>
    <label class="destination">Направление<input id="destination" maxlength="100" list="places" autocomplete="off" placeholder="Город или покупатель" value="${esc(pending)}"></label>
    ${directionOptions()}
    <div class="buttons"><button class="link" data-act="close">Отмена</button>
    <button class="primary" data-act="start">К товарам ↵</button></div>`;
  if(!inv)return `<div class="idle">${icon('file')}<h2>${list().length?'Накладные за сегодня':'Сборка товаров'}</h2>
    <p>${drafts().length?'Выбери черновик или создай новую накладную.':'Начни с направления, затем добавь товары.'}</p>
    <button class="primary" data-act="new">＋ Новая накладная</button></div>`;
  const items=mergeItems(state,inv.items);
  return `<h1>${esc(directionLabel(inv))} ${inv.draft?pencil('rename','','Изменить направление'):''}</h1>
    ${directionOptions()}
    ${inv.draft?`<div class="entry"><label>Код товара<input id="code" autocomplete="off" inputmode="numeric" placeholder="1955"></label>
    <label>Вес, кг<input id="kg" inputmode="decimal" autocomplete="off" placeholder="0"></label>
    <button class="primary" data-act="add">Добавить ↵</button>
    <div id="hint" role="status">Введи цифры кода и нажми Enter</div></div>`:'<p class="done">✓ Сформирована</p>'}
    <table><thead><tr><th>Код</th><th>Наименование</th><th>Кг</th><th>Собрать</th><th></th></tr></thead>
    <tbody>${items.map((x,k)=>`<tr><td>${esc(short(x.code))}</td><td>${esc(x.savedName??prod(x)?.name??x.code)}</td><td>${fmt(x.kg)}</td>
      <td><b>${itemError(x,state)?'Ошибка':quantity(x,prod(x))+' '+pack(prod(x)).unit}</b></td><td>${inv.draft?pencil('edit',k,'Изменить строку '+(k+1)):''}</td></tr>`).join('')}</tbody></table>
    <div class="sum">Итого <b>${weight(items)} кг</b></div>
    ${inv.draft?`<div class="finish-bar">
      <button class="link" data-act="undo" ${undo?.id===inv.id?'':'disabled'}>${icon('back')} Отменить ввод</button>
      <button class="primary" data-act="finish" ${items.length?'':'disabled'}>Сформировать</button></div>
      <div class="draft-controls"><button class="link" data-act="close">Сохранить как черновик</button>
      <button class="link danger" data-act="delete-draft">Удалить черновик</button></div>`:
      `<div class="buttons invoice-actions"><button class="link" data-act="reopen">Изменить</button><button class="link" data-act="close">Закрыть</button><button class="primary" data-act="print">${icon('print')} Печать накладной</button></div>`}`;
}
function desk(){
  const inv=selected();
  const docs=[...drafts().reverse(),...list().reverse()];
  return `<main><section class="rail"><h2>Накладные</h2>
    <button class="outline" data-act="new">＋ Новая накладная</button>
    ${docs.map(i=>`<button class="doc ${i===inv?'chosen':''}" data-act="select" data-key="${esc(i.id)}">
      ${icon('file')}<div>${esc(directionLabel(i))}<small class="${i.draft?'draft-label':''}">${i.draft?'Черновик':'Готово'} · ${clock(i)}</small></div><b>${weight(i.items)} кг</b></button>`).join('')}
    </section><section class="middle">${invoicePanel(inv)}</section>${overview()}</main>
    <footer><kbd>F2</kbd> Новая накладная ${creating?'<kbd>Enter</kbd> К товарам':inv?.draft?'<kbd>Enter</kbd> Добавить позицию <kbd>Ctrl Z</kbd> Отменить ввод <kbd>Ctrl Enter</kbd> Сформировать':''}</footer>`;
}
function catalog(){
  return `<article><h1>Справочник <button class="primary" data-act="product">＋ Новый товар</button></h1>
  <table><thead><tr><th>Код</th><th>Наименование</th><th>Вес единицы</th><th>Сборка</th><th></th></tr></thead>
  ${state.catalog.map(p=>`<tr><td>${esc(p.code)}</td><td>${esc(p.name)}${p.active?'':' (отключён)'}</td>
    <td>${fmt(p.bagWeightKg)} кг</td><td>${pack(p).count>1?'Палета · '+pack(p).count+' шт.':'Мешок'} · ${fmt(pack(p).kg)} кг</td>
    <td>${pencil('product',p.code)}</td></tr>`).join('')}</table></article>`;
}
let historyDocs=[];
function history(){
  historyDocs=[];
  const days=[...new Set(state.invoices.filter(i=>!i.draft).map(i=>day(i.createdAt)))].sort().reverse();
  const section=(name,docs)=>`<details><summary><b>${esc(name)}</b><span>${docs.length} ${countLabel(docs.length)} · ${weight(docs.flatMap(i=>i.items))} кг</span></summary>
    ${docs.map(i=>`<div class="history-invoice"><h3>${esc(directionLabel(i))} · ${clock(i)} · ${weight(i.items)} кг</h3>
      <button class="link" data-act="archive-print" data-key="${historyDocs.push(i)-1}">${icon('print')} Печать накладной</button>
      <button class="link danger" data-act="delete-history" data-key="${historyDocs.length-1}">Удалить накладную</button></div>
      ${i.items.map(x=>`<p>${esc(x.code)} · ${esc(x.savedName??prod(x)?.name)} — ${fmt(x.kg)} кг</p>`).join('')}`).join('')}
    </details>`;
  return `<article><h1>История</h1>${days.map(d=>section(label(d),documents(state,d))).join('')}
  ${state.batches.map(b=>section('Сборка · '+label(day(b.finishedAt)),b.invoices)).join('')}
  ${days.length||state.batches.length?'':'Здесь появятся сохранённые накладные.'}</article>`;
}
function render(){
  const openGroups=new Set([...document.querySelectorAll('article details[open] summary b')].map(el=>el.textContent));
  $('app').innerHTML=titleBar()+({desk,catalog,history}[view])();
  if(view==='history')for(const group of document.querySelectorAll('article details')){
    if(openGroups.has(group.querySelector('summary b').textContent))group.open=true;
  }
  ($('destination')||$('code'))?.focus();
  if(stale)markStale();
  document.title='Склад · '+({desk:'Накладные',catalog:'Справочник',history:'История'}[view]);
}
function showError(message){
  const box=$('dialog').open?$('warning'):$('toast');
  box.textContent=message;
  clearTimeout(showError.timer);
  showError.timer=setTimeout(()=>box.textContent='',5000);
}
function hint(){
  const x={code:fullCode($('code').value),kg:number($('kg').value)},p=prod(x),error=itemError(x,state);
  $('hint').className=error&&$('kg').value?'error':'';
  $('hint').textContent=!x.code?'Введи цифры кода и нажми Enter':!p?'Код не найден в справочнике':
    p.name+' · '+(!p.active||$('kg').value&&error?error:(error?1:quantity(x,p))+' '+pack(p).unit+' по '+fmt(pack(p).kg)+' кг');
}
function modal(title,fields,submit,remove){
  const d=$('dialog');
  d.innerHTML=`<form><h2>${title}</h2>${fields}<p id="warning" class="error"></p>
    <div class="buttons">${remove?'<button type="button" class="error" id="remove">Удалить</button>':''}
    <button type="button" id="cancel">Отмена</button><button type="submit" class="primary">Сохранить</button></div></form>`;
  d.querySelector('form').onsubmit=e=>{e.preventDefault();run(()=>submit(Object.fromEntries(new FormData(e.target))));};
  $('cancel').onclick=()=>d.close();
  if(remove)$('remove').onclick=()=>run(remove);
  d.showModal();d.querySelector('input').select();
}
const field=(label,name,value='',max=100)=>`<label>${label}<input name="${name}" required maxlength="${max}" value="${esc(value)}"></label>`;
async function change(fn,after=()=>{}){
  if(view==='desk'&&date!==day()){
    $('dialog').close();fresh();throw Error('Начался новый день. Изменения не сохранены.');
  }
  if(stale)throw Error(refreshMessage);
  const next=structuredClone(state);
  fn(next);
  $('status').textContent='Сохранение…';
  try{await save(next,state.revision??0);}
  catch(e){$('status').textContent='Не сохранено';throw e;}
  state=next;updates?.postMessage(state.revision);undo=null;after();$('dialog').close();$('toast').textContent='';render();
}
function checkItem(code,kg){
  const x={code:fullCode(code),kg:number(kg)};
  const err=itemError(x,state);
  if(err){
    if(!$('dialog').open)(prod(x)?.active?$('kg'):$('code')).select();
    throw Error(err);
  }
  return x;
}
function resetPanel(){
  active=null;pending='';creating=false;undo=null;
}
function fresh(start=false){
  resetPanel();creating=start;date=day();render();
}
function output(){
  if(stale)throw Error(refreshMessage);
  const err=problems();
  if(err.length)throw Error(err[0]);
  const lines=rows();
  const data=[['Код','Товар','Вес, кг','Собрать','Ед.'],...lines.map(l=>[l.product.code,l.product.name,l.kg,l.total,l.unit])];
  data.push(['','Итого',kilos(lines),'','']);
  for(const unit of ['пал.','меш.']){
    const n=lines.reduce((sum,l)=>sum+(l.unit===unit?l.total:0),0);
    if(n)data.push(['','К сборке','',n,unit]);
  }
  return data;
}
function prepareSheet(inv){
    $('sheet').replaceChildren();
    if(stale)throw Error(refreshMessage);
    const lines=invoiceForPrint(state,inv);
    const items=lines.map(line=>({...line,...printProduct(line.product)}))
      .sort((a,b)=>a.grade.localeCompare(b.grade,'ru',{numeric:true})||
        a.detail.localeCompare(b.detail,'ru')||a.product.bagWeightKg-b.product.bagWeightKg);
    const totals=['пал.','меш.'].map(unit=>{
      const count=lines.reduce((sum,l)=>sum+(l.unit===unit?l.total:0),0);
      return count?count+' '+unit:'';
    }).filter(Boolean);
    $('sheet').innerHTML=`<div class="sheet-title"><h1>Лист сборки</h1>
      <b>${label(day(inv.createdAt))} · ${clock(inv)}</b></div>
      <p>Направление · <b>${esc(directionLabel(inv))}</b></p>
      <table><colgroup><col style="width:44%"><col style="width:26%"><col style="width:30%"></colgroup>
      <thead><tr><th>Сорт / товар</th><th>Вес</th><th>Количество</th></tr></thead>
      <tbody>${items.map(l=>`<tr>
        <td>${esc(l.grade)}<small>${l.detail?esc(l.detail)+' · ':''}${esc(short(l.product.code))}</small></td>
        <td>${fmt(l.product.bagWeightKg)} кг<small>${fmt(l.kg)} кг всего</small></td>
        <td><div class="pick"><strong style="--digits:${String(l.total).length}">${l.total}</strong>${l.unit}</div></td>
      </tr>`).join('')}</tbody></table>
      <div class="sheet-total"><b>Итого · ${weight(items)} кг</b><b>${totals.join('　')}</b></div>`;
}
let printing=false;
function printSheet(inv){
  prepareSheet(inv);
  printing=true;
  try{window.print();}finally{printing=false;}
}
window.addEventListener('beforeprint',()=>{
  if(printing||!state)return;
  try{
    if(view!=='desk'||date!==day()||busy||$('dialog').open)
      throw Error('Открой готовую накладную и нажми «Печать накладной»');
    prepareSheet(selected());
  }catch(e){$('sheet').textContent=e.message;}
});
async function confirmRemoval(doc,draft){
  if(!doc||Boolean(doc.draft)!==draft)return;
  const batch=state.invoices.includes(doc)?-1:state.batches.findIndex(b=>b.invoices.includes(doc));
  const docs=batch===-1?state.invoices:state.batches[batch].invoices;
  const location={batch,index:docs.indexOf(doc),id:doc.id,draft};
  const name=draft?'черновик':'накладную';
  const message=[
    'Удалить '+name+' «'+directionLabel(doc)+'»?',
    label(day(doc.createdAt))+' · '+clock(doc)+' · '+weight(doc.items)+' кг',
    'Все позиции будут удалены. Отменить удаление нельзя.'
  ].join('\n');
  if(!confirm(message))return;
  const wasSelected=doc===selected();
  return change(s=>removeInvoice(s,location),()=>{if(wasSelected)resetPanel();});
}
async function handle(action,key){
  if(stale)throw Error(refreshMessage);
  if(view==='desk'&&date!==day()&&!['desk','catalog','history','new'].includes(action)){
    fresh();throw Error('Начался новый день. Проверь накладную и введи позицию заново.');
  }
  const inv=selected();
  const find=s=>s.invoices.find(i=>i.id===active);
  switch(action){
    case 'desk':case 'catalog':case 'history':
      view=action;if(date!==day())fresh();else render();return;
    case 'new':fresh(true);return;
    case 'close':fresh();return;
    case 'select':resetPanel();active=key;render();return;
    case 'start':{
      if(!creating)return;
      const name=checkDirection($('destination').value);
      let id;
      return change(s=>{id=startDraft(s,name);},()=>{resetPanel();active=id;});
    }
    case 'finish':
      if($('code').value.trim()||$('kg').value.trim())throw Error('Добавь текущую позицию или очисти поля');
      return change(s=>finishDraft(s,active));
    case 'reopen':
      if(inv&&!inv.draft&&confirm('Вернуть накладную в черновики? До повторного формирования она не войдёт в сводку.'))
        return change(s=>{find(s).draft=true;});
      return;
    case 'delete-draft':return confirmRemoval(inv,true);
    case 'delete-history':return confirmRemoval(historyDocs[Number(key)],false);
    case 'rename':
      modal('Изменить направление',field('Город или покупатель','direction',inv.direction||'').replace('<input ','<input list="places" '),v=>{
        const name=checkDirection(v.direction);
        return change(s=>find(s).direction=name);
      });return;
    case 'add':{
      if(date!==day()){fresh();throw Error('Начался новый день. Введи позицию заново.');}
      if(!inv?.draft)return;
      const x=checkItem($('code').value,$('kg').value);
      return change(s=>{
        find(s).items=mergeItems(s,[...inv.items,x]);
      },()=>{undo={id:inv.id,before:inv};});
    }
    case 'undo':{
      if(!inv?.draft||undo?.id!==active)return;
      const before=undo.before;
      return change(s=>{s.invoices[s.invoices.findIndex(i=>i.id===active)]=before;});
    }
    case 'edit':{
      const items=mergeItems(state,inv.items);
      const x=items[key];
      modal('Изменить позицию',field('Код товара','code',short(x.code))+field('Вес, кг','kg',x.kg),
        v=>change(s=>{
          const replacement=checkItem(v.code,v.kg);
          const updated=items.map((item,i)=>i===Number(key)?replacement:item);
          find(s).items=mergeItems(s,updated);
        }),()=>{
          const last=items.length===1;
          if(confirm(last?'Удалить последнюю позицию и накладную?':'Удалить позицию?'))
            return change(s=>{if(last)s.invoices=s.invoices.filter(i=>i.id!==active);else find(s).items=items.filter((_,i)=>i!==Number(key));},()=>{if(last)active=null;});
        });return;
    }
    case 'product':{
      const p=key?productByCode(state,key):null;
      modal(p?'Изменить товар':'Новый товар',field('Код товара','code',p?.code)+field('Наименование','name',p?.name,150)+
        field('Вес одной пачки или мешка, кг','kg',p?.bagWeightKg)+
        '<p>В палете 6 пачек по 1 кг, 4 по 2 кг или 4 по 3 кг. Остальные фасовки считаются мешками.</p>',
        v=>change(s=>setCatalogProduct(s,{oldCode:p?.code,code:v.code,name:v.name,bagWeightKg:number(v.kg),confirmedByWarehouse:true})));return;
    }
    case 'archive-print':printSheet(historyDocs[Number(key)]);return;
    case 'print':printSheet(inv);return;
    case 'csv':{
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([csv(output())],{type:'text/csv;charset=utf-8'}));
      a.download='Склад-'+date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
    }
  }
}
async function run(fn){
  if(busy)return;
  busy=true;
  try{await fn();}catch(e){buffer=[];showError(e.message);}finally{busy=false;}
  while(!busy&&buffer.length){
    const key=buffer.shift();
    if(key==='F2'){if(!stale)fresh(true);continue;}
    const input=document.activeElement;
    if(!['kg','code','destination'].includes(input.id)){buffer=[];break;}
    if(key==='Enter')input.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
    else{input.setRangeText(key,input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new Event('input',{bubbles:true}));}
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b)run(()=>handle(b.dataset.act,b.dataset.key));
});
document.addEventListener('input',e=>{if(e.target.id==='destination'){pending=e.target.value;$('toast').textContent='';}if(['code','kg'].includes(e.target.id)){$('toast').textContent='';hint();}});
let buffer=[];
document.addEventListener('keydown',e=>{
  if(!state)return;
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyP'){
    e.preventDefault();
    if(view==='desk'&&!$('dialog').open)run(()=>handle('print'));
    else showError('Нажми «Печать накладной» у нужного направления');
    return;
  }
  if($('dialog').open||view!=='desk')return;
  if(busy){
    if(!e.ctrlKey&&!e.altKey&&(e.key.length===1||e.key==='Enter'||e.key==='F2')){
      e.preventDefault();
      if(!e.repeat)buffer.push(e.key);
    }
    return;
  }
  if(e.key==='F2'){e.preventDefault();run(()=>handle('new'));}
  if(e.ctrlKey&&e.key==='Enter'&&$('code')){e.preventDefault();run(()=>handle('finish'));return;}
  if($('code')&&e.ctrlKey&&e.code==='KeyZ'&&!$('code').value&&!$('kg').value){e.preventDefault();run(()=>handle('undo'));}
  if(e.key!=='Enter'||e.repeat)return;
  if(e.target.id==='destination'){
    e.preventDefault();
    if(!pending.trim()){showError('Укажи направление — город или покупателя');return;}
    run(()=>handle('start'));
  }else if(e.target.id==='code'){
    e.preventDefault();
    if(!productByCode(state,fullCode(e.target.value))?.active){e.target.select();buffer=[];showError('Проверь код в справочнике');return;}
    $('kg').select();
  }else if(e.target.id==='kg'){e.preventDefault();run(()=>handle('add'));}
});
async function init(){
  document.body.insertAdjacentHTML('beforeend','<dialog id="dialog"></dialog><div id="sheet"></div>');
  state=await openStore();
  resetPanel();
  render();
  setInterval(()=>{
    if(!stale&&date!==day()&&!busy&&!$('dialog').open&&!$('code')?.value&&!$('kg')?.value)fresh();
  },15000);
}
init().catch(e=>$('app').textContent='Не удалось открыть накладные. '+e.message);
