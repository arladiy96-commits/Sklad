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
const pencil=(action,index='',title='Изменить')=>`<button class="pen" data-act="${action}" data-key="${esc(index)}" aria-label="${title}">${icon('pen')}</button>`;
const short=code=>String(code).replace(/^H0+(?=\d)/,'');
const kilos=items=>items.reduce((sum,x)=>sum+Math.round(x.kg*1000),0)/1000;
const weight=items=>fmt(kilos(items));
const label=date=>new Date(date+'T12:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const clock=i=>new Date(i.createdAt).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
function prepareSheet(inv){
    $('sheet').replaceChildren();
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
icons.chart='M4 20V9h3v11zM11 20V3h3v17zM18 20V12h3v8z';
icons.book='M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15';
icons.clock='M3 12a9 9 0 1 0 9-9 9 9 0 0 0-9 9M12 6v6l4 2';
icons.arrow='M20 12H4m7-7-7 7 7 7';
const tabs=[['home','Накладные','file'],['summary','Сводка','chart'],['catalog','Товары','book'],['history','История','clock']];
let state,page='home',active=null,undo=null,today=day(),origin='home';
const current=()=>state.invoices.find(x=>x.id===active);
const copy=o=>JSON.parse(JSON.stringify(o));
const btn=(id,text,cls='',key='')=>`<button type="button" data-act="${id}" data-key="${esc(key)}" class="${cls}">${text}</button>`;
const total=(ls,u)=>ls.reduce((n,l)=>n+(l.unit===u?l.total:0),0);
const daily=()=>documents(state,today);
function notify(t){
  $('toast').textContent=t;clearTimeout(notify.timer);
  notify.timer=setTimeout(()=>$('toast').textContent='',3000);
}
function persist(fn,next=()=>{}){
  const s=copy(state);const result=fn(s);
  if(!Device.save(JSON.stringify(s)))throw Error('Запись не удалась. Проверь свободную память.');
  state=s;undo=null;next(result);$('modal').close();render();
}
function navigate(p,id=null){
  if(p==='doc')origin=page;
  page=p;active=id;undo=null;render();
}
function listRow(i){
  return btn('open',`<span class="badge ${i.draft?'amber':''}">${icon('file')}</span>
    <span class="grow">${esc(i.direction)}<small>${i.draft?'Черновик':'Готово'} · ${day(i.createdAt)===today?'':label(day(i.createdAt))+' · '}${clock(i)}</small></span>
    <b>${weight(i.items)} кг</b><span class="chev">›</span>`,'listrow',i.id);
}
function card(lines,n){
  return `<section class="card"><div>Сегодня · ${n} ${n%100>=11&&n%100<=14?'накладных':n%10===1?'накладная':[2,3,4].includes(n%10)?'накладные':'накладных'}</div>
    <strong>${weight(lines)} кг</strong><div class="cardbottom"><span>Палет <b>${total(lines,'пал.')}</b></span><span>Мешков <b>${total(lines,'меш.')}</b></span></div></section>`;
}
function home(){
  const drafts=state.invoices.filter(i=>i.draft).reverse(),docs=daily().reverse();
  return btn('new','＋ Новая накладная','primary')+
    (drafts.length?'<h2>Черновики</h2><section>'+drafts.map(listRow).join('')+'</section>':'')+
    (docs.length?'<h2>Сформированные</h2><section>'+docs.map(listRow).join('')+'</section>':'')+
    (!drafts.length&&!docs.length?`<div class="empty">${icon('file')}<b>Накладных пока нет</b>Создай накладную для первой машины</div>`:'');
}
function summary(){
  const docs=daily(),lines=invoiceLines(state,docs);
  return card(lines,docs.length)+'<p>Только сформированные накладные</p>'+
    '<section>'+lines.map(l=>`<details><summary><code>${short(l.product.code)}</code><span class="grow">${esc(l.product.name)}<small>${fmt(l.kg)} кг</small></span><b>${l.total} ${l.unit}</b></summary>
    ${docs.flatMap(i=>i.items.filter(x=>x.code===l.product.code).map(x=>`<p>${esc(i.direction)} · ${clock(i)} · ${fmt(x.kg)} кг</p>`)).join('')}</details>`).join('')+'</section>'+
    (lines.length?btn('export','Сохранить CSV для Excel','outline'):'');
}
function history(){
  const days=[...new Set(state.invoices.filter(i=>!i.draft).map(i=>day(i.createdAt)))].sort().reverse();
  return days.map(d=>{
    const docs=documents(state,d);
    return `<h2>${label(d)} · ${weight(docs.flatMap(i=>i.items))} кг</h2><section>${docs.reverse().map(listRow).join('')}</section>`;
  }).join('')||'<p>Здесь появятся сформированные накладные.</p>';
}
function catalog(){
  return btn('product','＋ Добавить товар','primary')+'<h2>Справочник · '+state.catalog.length+'</h2><section>'+
    state.catalog.map(p=>btn('product',`<code>${short(p.code)}</code><span class="grow">${esc(p.name)}<small>${pack(p).count>1?fmt(p.bagWeightKg)+' кг × '+pack(p).count+' · палета':'Мешок'} ${fmt(pack(p).kg)} кг</small></span>${icon('pen')}`,'listrow',p.code)).join('')+'</section>';
}
function newDoc(){
  const last=[...new Set([...state.invoices].reverse().map(x=>x.direction))].slice(0,10);
  return `<h1>Новая накладная</h1><label>Направление<input id="direction" maxlength="100" placeholder="Город или покупатель" enterkeyhint="next"></label>
    ${btn('start','К товарам →','primary')}${last.length?'<h2>Недавние направления</h2>':''}
    ${last.map(name=>btn('recent',esc(name),'chip',name)).join('')}`;
}
function doc(){
  const i=current(),draft=i.draft;
  const lines=invoiceLines(state,[i]);
  return `<div class="row"><h1>${esc(i.direction)}</h1>${draft?pencil('rename'):''}</div>
  <div class="sub">${draft?'Черновик':'Сформирована'} · ${label(day(i.createdAt))} · ${clock(i)}</div>
  ${draft?`<div class="entry"><label>Код товара<input id="code" placeholder="1955" inputmode="numeric" enterkeyhint="next"></label>
    <label>Вес, кг<input id="kg" inputmode="decimal" enterkeyhint="done" placeholder="0"></label>
    ${btn('add','＋','add')}<div id="hint">Введи код товара</div></div>`:''}
  <div class="row"><h2>Позиции · ${i.items.length}</h2><b>${weight(i.items)} кг</b></div>
  <section>${i.items.map((x,k)=>{
    const p=productByCode(state,x.code);
    const html=`<code>${short(x.code)}</code><span class="grow">${esc(x.savedName||p.name)}<small>${fmt(x.kg)} кг</small></span><b>${quantity(x,p)} ${pack(p).unit}</b>${draft?icon('pen'):''}`;
    return draft?btn('edit',html,'listrow',k):'<div class="listrow">'+html+'</div>';
  }).join('')}</section>
  ${lines.length?`<div class="totals">Палет <b>${total(lines,'пал.')}</b>　 Мешков <b>${total(lines,'меш.')}</b></div>`:''}
  ${draft?(undo?btn('undo',icon('back')+' Отменить ввод','plain'):'')+
    (lines.length?btn('finish','Сформировать','primary'):'')+
    btn('leave','Сохранить как черновик','outline'):
    btn('print',icon('print')+' Печать накладной','primary')+
    (day(i.createdAt)===today?btn('reopen','Изменить','outline'):'')+btn('new','＋ Новая накладная','outline')}
  ${btn('delete',draft?'Удалить черновик':'Удалить накладную','danger')}`;
}
const headerDate=()=>new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long'});
function render(){
  today=day();
  const inner=page==='doc'||page==='new';
  $('app').innerHTML=`<header>${inner?btn('leave',icon('arrow')):icon('cubes')}
  <b>${inner?'Накладная':page==='home'?'Склад':tabs.find(t=>t[0]===page)[1]}</b>
  <span>${headerDate()}</span></header>
  <main>${({home,summary,history,catalog,new:newDoc,doc}[page])()}</main>
  ${inner?'':'<nav>'+tabs.map(([id,title,ic])=>btn('tab',icon(ic)+title,page===id?'active':'',id)).join('')+'</nav>'}`;
  $('toast').textContent='';
  if(page==='new')$('direction').focus();
  if($('code'))$('code').focus();
}
function hint(){
  const x={code:fullCode($('code').value),kg:number($('kg').value)},p=productByCode(state,x.code);
  const err=itemError(x,state);
  $('hint').textContent=!x.code?'Введи код товара':!p?'Нет в справочнике':p.name+' · '+(!$('kg').value?'1 '+pack(p).unit+' по '+fmt(pack(p).kg)+' кг':err||quantity(x,p)+' '+pack(p).unit);
}
function field(title,key,value='',inputmode='text'){
  return `<label>${title}<input required name="${key}" inputmode="${inputmode}" value="${esc(value)}"></label>`;
}
function modal(title,fields,submit,remove){
  const d=$('modal');
  d.innerHTML=`<form><h2>${title}</h2>${fields}<p id="error"></p><button class="primary">Сохранить</button>
    ${remove?btn('remove','Удалить позицию','danger'):''}${btn('cancel','Отмена','plain')}</form>`;
  d.querySelector('form').onsubmit=e=>{e.preventDefault();attempt(()=>submit(Object.fromEntries(new FormData(e.target))))};
  if(remove)d.querySelector('[data-act=remove]').onclick=()=>attempt(remove);
  d.showModal();d.querySelector('input').select();
}
function checked(code,kg){
  const x={code:fullCode(code),kg:number(kg)},error=itemError(x,state);
  if(error)throw Error(error);
  return x;
}
function action(a,key){
  const i=current(),find=s=>s.invoices.find(d=>d.id===active);
  switch(a){
    case 'tab':navigate(key);break;
    case 'leave':window.goBack();break;
    case 'new':navigate('new');break;
    case 'recent':$('direction').value=key;
    case 'start':persist(s=>startDraft(s,$('direction').value),id=>{page='doc';origin='home';active=id;});break;
    case 'open':navigate('doc',key);break;
    case 'cancel':$('modal').close();break;
    case 'rename':modal('Направление',field('Город или покупатель','direction',i.direction),v=>persist(s=>find(s).direction=checkDirection(v.direction)));break;
    case 'add':{
      const x=checked($('code').value,$('kg').value);
      persist(s=>find(s).items=mergeItems(s,[...i.items,x]),()=>undo=i.items);
      break;
    }
    case 'undo':if(undo)persist(s=>find(s).items=undo);break;
    case 'edit':{
      const x=i.items[key];
      modal('Позиция',field('Код','code',short(x.code),'numeric')+field('Вес, кг','kg',x.kg,'decimal'),
        v=>persist(s=>{const d=find(s);d.items[key]=checked(v.code,v.kg);d.items=mergeItems(s,d.items);}),
        ()=>{if(confirm('Удалить позицию?'))persist(s=>find(s).items.splice(Number(key),1));});
      break;
    }
    case 'finish':
      if($('code').value||$('kg').value)throw Error('Добавь позицию или очисти поля');
      persist(s=>finishDraft(s,active));break;
    case 'delete':
      if(confirm('Удалить '+(i.draft?'черновик':'накладную')+' «'+i.direction+'»?\n'+label(day(i.createdAt))+' · '+clock(i)+' · '+weight(i.items)+' кг\nВернуть запись будет нельзя.'))
        persist(s=>removeInvoice(s,{batch:-1,index:state.invoices.indexOf(i),id:i.id,draft:!!i.draft}),()=>{page=origin;active=null;});
      break;
    case 'reopen':
      if(day(i.createdAt)!==day()){render();throw Error('Изменять можно только сегодняшние накладные');}
      if(confirm('До повторного формирования накладная не войдёт в сводку. Продолжить?'))persist(s=>find(s).draft=true,()=>origin='home');
      break;
    case 'product':{
      const p=key?productByCode(state,key):null;
      modal(p?'Изменить товар':'Добавить товар',field('Код','code',p?short(p.code):'','numeric')+field('Название','name',p?.name)+field('Вес одной пачки или мешка, кг','kg',p?.bagWeightKg,'decimal')+'<p>Палеты · 1 кг × 6, 2 кг × 4, 3 кг × 4</p>',
        v=>persist(s=>setCatalogProduct(s,{oldCode:p?.code,code:v.code,name:v.name,bagWeightKg:number(v.kg),confirmedByWarehouse:true})));
      break;
    }
    case 'print':prepareSheet(i);requestAnimationFrame(()=>requestAnimationFrame(()=>Device.print()));break;
    case 'export':{
      const lines=invoiceLines(state,daily());
      Device.csv(csv([['Код','Товар','Вес, кг','Собрать','Ед.'],...lines.map(l=>[l.product.code,l.product.name,l.kg,l.total,l.unit]),['','Итого',kilos(lines),'',''],['','К сборке','',total(lines,'пал.'),'пал.'],['','К сборке','',total(lines,'меш.'),'меш.']]),today);
    }
  }
}
function attempt(fn){
  try{fn();}catch(e){if($('modal').open)$('error').textContent=e.message;else notify(e.message);}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b)attempt(()=>action(b.dataset.act,b.dataset.key));
});
document.addEventListener('input',e=>{
  if(['code','kg'].includes(e.target.id))hint();
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.repeat||$('modal').open)return;
  const id=e.target.id;
  if(!['direction','code','kg'].includes(id))return;
  e.preventDefault();
  attempt(()=>{
    if(id==='direction')action('start');
    if(id==='kg')action('add');
    if(id==='code'){
      if(!productByCode(state,fullCode(e.target.value))){e.target.select();throw Error('Проверь код товара');}
      $('kg').select();
    }
  });
});
window.goBack=()=>{
  if($('modal').open){$('modal').close();return true;}
  if(page==='home')return false;
  navigate(page==='doc'?origin:'home');return true;
};
window.refreshDay=()=>{
  if(!state||today===day()||$('modal').open)return;
  // Rebuilding the form would discard the pending direction or product.
  if(page==='new'||(page==='doc'&&current()?.draft)){
    today=day();
    document.querySelector('header > span').textContent=headerDate();
    return;
  }
  render();
};
try{
  const raw=Device.load();
  state=raw?JSON.parse(raw):{version:1,catalog:copy(SEED_CATALOG),invoices:[],batches:[]};
  render();setInterval(window.refreshDay,30000);
}catch(e){$('app').textContent='Не удалось открыть локальную базу. Данные не перезаписаны.';}
