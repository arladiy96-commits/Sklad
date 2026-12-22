import {openStore,save} from './quick.js';
import {day,documents,nextNumber,fullCode,fmt,number,uid,productByCode,itemError,pack,quantity,invoiceLines,setCatalogProduct,csv} from './core.js';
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
const weight=items=>fmt(items.reduce((sum,x)=>sum+x.kg,0));
const label=date=>new Date(date+'T12:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const clock=i=>new Date(i.createdAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const countLabel=n=>n%100>=11&&n%100<=14?'накладных':n%10===1?'накладная':[2,3,4].includes(n%10)?'накладные':'накладных';
let state,active,undo,pending='',busy=false,view='desk',date=day(),batch=-1;
const list=()=>batch>=0?state.batches[batch].invoices:documents(state,date);
const selected=()=>list().find(i=>i.id===active);
const prod=x=>productByCode(state,x.code);
const rows=()=>invoiceLines(state,list());
const problems=()=>list().flatMap(i=>i.items.filter(x=>itemError(x,state)).map(x=>'№ '+i.number+' · '+x.code+' — '+itemError(x,state)));
function titleBar(){
  return `<header><strong>${icon('cubes')}Склад</strong>
    ${[['desk','Накладные'],['catalog','Справочник'],['history','История']].map(([k,t])=>`<button data-act="${k}" class="${view===k?'on':''}">${t}</button>`).join('')}
    <span>${icon('date')}${label(day())}</span><small id="status">Сохранено</small></header>`;
}
function overview(){
  const lines=rows(), errors=problems();
  const total=u=>lines.reduce((n,x)=>n+(x.unit===u?x.total:0),0);
  const n=list().length;
  return `<aside><h2>Сводка за день</h2>
    ${errors.length?`<p class="error">${errors.map(esc).join('<br>')}</p>`:`
    <div class="card"><strong>${weight(lines)} кг</strong>
    <div>Палет <b>${total('пал.')}</b>　Мешков <b>${total('меш.')}</b></div>
    <span>${n} ${countLabel(n)}</span></div>
    ${lines.map(l=>`<details><summary><code>${esc(short(l.product.code))}</code>
      <div>${esc(l.product.name)}<small>${fmt(l.kg)} кг</small></div><b>${l.total} ${l.unit}</b></summary>
      ${list().flatMap(i=>i.items.filter(x=>prod(x)===l.product).map(x=>`<p>№ ${esc(i.number)} · ${fmt(x.kg)} кг · ${quantity(x,l.product)} ${l.unit}</p>`)).join('')}</details>`).join('')}
    <button class="outline" data-act="print" ${n?'':'disabled'}>${icon('print')} Печать сводки</button>
    ${n?'<button class="link" data-act="csv">CSV для Excel</button>':''}`}</aside>`;
}
function desk(){
  const inv=selected(),items=inv?.items??[];
  return `<main><section class="rail"><h2>Накладные</h2>
    <button class="outline" data-act="new">＋ Новая накладная</button>
    ${[...list()].reverse().map(i=>`<button class="doc ${i===inv?'chosen':''}" data-act="select" data-key="${esc(i.id)}">
      ${icon('file')}<div>№ ${esc(i.number)}<small>${clock(i)}</small></div><b>${weight(i.items)} кг</b></button>`).join('')}
    </section><section class="middle"><h1>Накладная № ${esc(inv?.number||pending||nextNumber(list()))} ${pencil('rename','','Номер накладной')}</h1>
    <div class="entry"><label>Код товара<input id="code" autocomplete="off" inputmode="numeric" placeholder="1955"></label>
    <label>Вес, кг<input id="kg" inputmode="decimal" autocomplete="off" placeholder="0"></label>
    <button class="primary" data-act="add">Добавить ↵</button>
    <div id="hint" role="status">Введи цифры кода и нажми Enter</div></div>
    <table><thead><tr><th>Код</th><th>Наименование</th><th>Кг</th><th>Собрать</th><th></th></tr></thead>
    <tbody>${items.map((x,k)=>`<tr><td>${esc(short(x.code))}</td><td>${esc(prod(x)?.name||x.code)}</td><td>${fmt(x.kg)}</td>
      <td><b>${itemError(x,state)?'Ошибка':quantity(x,prod(x))+' '+pack(prod(x)).unit}</b></td><td>${pencil('edit',k,'Изменить строку '+(k+1))}</td></tr>`).join('')}</tbody></table>
    <div class="sum">Итого <b>${weight(items)} кг</b></div>
    <button class="link" data-act="undo" ${undo&&undo.id===inv?.id?'':'disabled'}>${icon('back')} Отменить ввод</button>
    </section>${overview()}</main>
    <footer><kbd>Enter</kbd> Добавить позицию <kbd>F2</kbd> Новая накладная <kbd>Ctrl Z</kbd> Отменить ввод</footer>`;
}
function catalog(){
  return `<article><h1>Справочник <button class="primary" data-act="product">＋ Новый товар</button></h1>
  <table><thead><tr><th>Код</th><th>Наименование</th><th>Вес единицы</th><th>Сборка</th><th></th></tr></thead>
  ${state.catalog.map(p=>`<tr><td>${esc(p.code)}</td><td>${esc(p.name)}${p.active?'':' (отключён)'}</td>
    <td>${fmt(p.bagWeightKg)} кг</td><td>${pack(p).count>1?'Палета · '+pack(p).count+' шт.':'Мешок'} · ${fmt(pack(p).kg)} кг</td>
    <td>${pencil('product',p.code)}</td></tr>`).join('')}</table></article>`;
}
function history(){
  const days=[...new Set(state.invoices.map(i=>day(i.createdAt)))].sort().reverse();
  const section=(name,docs,key)=>`<details><summary><b>${esc(name)}</b><span>${docs.length} ${countLabel(docs.length)} · ${weight(docs.flatMap(i=>i.items))} кг</span></summary>
    ${docs.map(i=>`<h3>№ ${esc(i.number)} · ${clock(i)}</h3>${i.items.map(x=>`<p>${esc(x.code)} · ${esc(prod(x)?.name)} — ${fmt(x.kg)} кг</p>`).join('')}`).join('')}
    <button class="outline" data-act="archive-print" data-key="${key}">Печать сводки</button></details>`;
  return `<article><h1>История</h1>${days.map(d=>section(label(d),documents(state,d),d)).join('')}
  ${state.batches.map((b,i)=>section('Сборка · '+label(day(b.finishedAt)),b.invoices,i)).join('')}
  ${days.length||state.batches.length?'':'Здесь появятся сохранённые накладные.'}</article>`;
}
function render(){
  $('app').innerHTML=titleBar()+({desk,catalog,history}[view])();
  $('code')?.focus();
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
    <button type="button" id="cancel">Отмена</button><button class="primary">Сохранить</button></div></form>`;
  d.querySelector('form').onsubmit=e=>{e.preventDefault();run(()=>submit(Object.fromEntries(new FormData(e.target))));};
  $('cancel').onclick=()=>d.close();
  if(remove)$('remove').onclick=()=>run(remove);
  d.showModal();d.querySelector('input').select();
}
const field=(label,name,value='',max=100)=>`<label>${label}<input name="${name}" required maxlength="${max}" value="${esc(value)}"></label>`;
async function change(fn,after=()=>{}){
  const next=structuredClone(state);
  fn(next);
  $('status').textContent='Сохранение…';
  try{await save(next,state.revision??0);}
  catch(e){$('status').textContent='Не сохранено';throw e;}
  state=next;undo=null;after();$('dialog').close();$('toast').textContent='';render();
}
function checkNumber(num){
  if(!num)throw Error('Введи номер накладной');
  if(list().some(i=>i.id!==active&&i.number.trim().toLowerCase()===num.toLowerCase()))
    throw Error('Такая накладная уже есть за этот день');
}
function checkItem(code,kg){
  const x={code:fullCode(code),kg:number(kg)};
  const err=itemError(x,state);
  if(err)throw Error(err);
  return x;
}
function fresh(){
  active=null;pending='';date=day();render();
}
function output(){
  const err=problems();
  if(err.length)throw Error(err[0]);
  const data=[['Код','Товар','Вес, кг','Собрать','Ед.'],...rows().map(l=>[l.product.code,l.product.name,l.kg,l.total,l.unit])];
  data.push(['','Итого',weight(rows()),'','']);
  return data;
}
function printSheet(key){
  const old=date;
  if(key?.includes('-'))date=key;
  else if(key!=null)batch=Number(key);
  try{
    const data=output();
    $('sheet').innerHTML=`<h1>Сводка · ${label(batch>=0?day(state.batches[batch].finishedAt):date)}</h1>
      <p>Накладные · ${list().map(i=>esc(i.number)).join(', ')}</p>
      <table>${data.map(row=>'<tr>'+row.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</table>`;
    window.print();
  }finally{date=old;batch=-1;}
}
async function handle(action,key){
  const inv=selected(),num=inv?.number||pending||nextNumber(list());
  const find=s=>s.invoices.find(i=>i.id===active);
  switch(action){
    case 'desk':case 'catalog':case 'history':
      view=action;if(date!==day())fresh();else render();return;
    case 'new':fresh();return;
    case 'select':active=key;pending='';render();return;
    case 'rename':
      modal('Номер накладной',field('Номер с бумаги','num',num,60),v=>{
        const n=v.num.trim();checkNumber(n);
        if(inv)return change(s=>find(s).number=n);
        pending=n;$('dialog').close();render();
      },inv?()=>{if(confirm('Удалить накладную со всеми строками?'))return change(s=>s.invoices=s.invoices.filter(i=>i.id!==active),()=>active=null);}:null);return;
    case 'add':{
      if(date!==day()){fresh();throw Error('Начался новый день. Введи позицию заново.');}
      checkNumber(num);
      const x=checkItem($('code').value,$('kg').value);
      const id=inv?.id??uid();
      return change(s=>{
        if(inv)find(s).items.push(x);
        else s.invoices.push({id,number:num,createdAt:new Date().toISOString(),items:[x]});
      },()=>{active=id;pending='';undo={id,before:inv};});
    }
    case 'undo':
      if(!undo||undo.id!==active)return;
      return change(s=>{
        if(undo.before)s.invoices[s.invoices.findIndex(i=>i.id===active)]=undo.before;
        else s.invoices=s.invoices.filter(i=>i.id!==active);
      },()=>{if(!inv||inv.items.length===1){pending=num;active=null;}});
    case 'edit':{
      const x=inv.items[key];
      modal('Изменить позицию',field('Код товара','code',short(x.code))+field('Вес, кг','kg',x.kg),
        v=>change(s=>find(s).items[key]=checkItem(v.code,v.kg)),()=>{
          const last=inv.items.length===1;
          if(confirm(last?'Удалить последнюю позицию и накладную?':'Удалить позицию?'))
            return change(s=>{if(last)s.invoices=s.invoices.filter(i=>i.id!==active);else find(s).items.splice(Number(key),1);},()=>{if(last)active=null;});
        });return;
    }
    case 'product':{
      const p=key?productByCode(state,key):null;
      modal(p?'Изменить товар':'Новый товар',field('Код товара','code',p?.code)+field('Наименование','name',p?.name,150)+
        field('Вес одной пачки или мешка, кг','kg',p?.bagWeightKg)+
        '<p>В палете 6 пачек по 1 кг, 4 по 2 кг или 4 по 3 кг. Остальные фасовки считаются мешками.</p>',
        v=>change(s=>setCatalogProduct(s,{oldCode:p?.code,code:v.code,name:v.name,bagWeightKg:number(v.kg),confirmedByWarehouse:true})));return;
    }
    case 'archive-print':case 'print':printSheet(key);return;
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
  try{await fn();}catch(e){showError(e.message);}finally{busy=false;}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b)run(()=>handle(b.dataset.act,b.dataset.key));
});
document.addEventListener('input',e=>{if(['code','kg'].includes(e.target.id))hint();});
document.addEventListener('keydown',e=>{
  if(!state||$('dialog').open||view!=='desk'||busy)return;
  if(e.key==='F2'){e.preventDefault();fresh();}
  if(e.ctrlKey&&e.code==='KeyZ'&&!$('code').value&&!$('kg').value){e.preventDefault();run(()=>handle('undo'));}
  if(e.key!=='Enter'||e.repeat)return;
  if(e.target.id==='code'){
    e.preventDefault();
    if(!productByCode(state,fullCode(e.target.value))?.active){e.target.select();showError('Проверь код в справочнике');return;}
    $('kg').select();
  }else if(e.target.id==='kg'){e.preventDefault();run(()=>handle('add'));}
});
async function init(){
  document.body.insertAdjacentHTML('beforeend','<dialog id="dialog"></dialog><div id="sheet"></div>');
  state=await openStore();
  active=list().at(-1)?.id;
  render();
  setInterval(()=>{
    if(date!==day()&&!busy&&!$('dialog').open&&!$('code')?.value&&!$('kg')?.value)fresh();
  },15000);
}
init().catch(e=>$('app').textContent='Не удалось открыть накладные. '+e.message);
