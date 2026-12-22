import {fullCode,productByCode,itemError,invoiceLines,fmt,number,pack,quantity,uid,validateInvoice} from './core.js';
import './quick.css';

export function issues(s){
  return s.invoices.flatMap(i=>i.items.map(x=>itemError(x,s)?'№ '+i.number+' · '+x.code+' — '+itemError(x,s):'').filter(Boolean));
}
export function quickDesk({getState,change,render,esc,ico,notify}){
  let selected=null, fresh=false, undo=null, busy=false, pendingNumber='';
  const $=id=>document.getElementById(id);
  const current=s=>fresh?null:s.invoices.find(i=>i.id===selected)??s.invoices.at(-1);
  const weight=items=>fmt(items.reduce((n,x)=>n+x.kg,0));
  const nav=(page,name)=>`<button data-act="nav" data-page="${page}">${name}</button>`;
  function view(){
    const s=getState(), inv=current(s), lines=invoiceLines(s), problems=issues(s);
    const units=u=>lines.filter(l=>l.unit===u).reduce((n,l)=>n+l.total,0);
    const items=inv?.items??[];
    return `<div id="desk">
      <div class="qbar"><strong>${ico('box')} Склад</strong><b>Быстрый ввод</b>
        ${nav('catalog','Справочник')}${nav('invoices','Накладные и фото')}${nav('home','Все разделы')}
        <span>${new Date().toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})}</span></div>
      <div class="qgrid">
      <section class="qlist"><h2>Накладные <small>${s.invoices.length}</small></h2>
        <button class="qoutline" data-q="new">＋ Новая накладная</button>
        ${[...s.invoices].reverse().map(i=>`<button class="qdoc ${inv===i?'chosen':''}" data-q="select" data-id="${esc(i.id)}">
          ${ico('file')}<div>№ ${esc(i.number)}<small>${new Date(i.createdAt).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small></div>
          <b>${weight(i.items)} кг</b></button>`).join('')}
        ${s.invoices.length?'<button class="qtext" data-act="finish-batch">Завершить сборку</button>':''}
      </section>
      <section class="qmain">
        ${inv?`<h2>Накладная № ${esc(inv.number)} <button class="qtext" data-act="edit-invoice" data-id="${esc(inv.id)}">Изменить</button></h2>`:
          `<h2>Новая накладная</h2><label>Номер с бумаги<input id="qnum" maxlength="60" value="${esc(pendingNumber)}" placeholder="Номер накладной"></label>`}
        <div class="qform">
          <label>Код товара<input id="qcode" autocomplete="off" placeholder="1955" inputmode="numeric"></label>
          <label>Вес, кг<input id="qkg" inputmode="decimal" autocomplete="off" placeholder="0"></label>
          <button class="qadd" data-q="add">Добавить ↵</button>
          <div id="qhint" role="status">Можно вводить только цифры кода</div>
        </div>
        <table><thead><tr><th>Код</th><th>Наименование</th><th>Вес, кг</th><th>Собрать</th></tr></thead>
        <tbody>${items.map(x=>{
          const p=productByCode(s,x.code);
          return `<tr><td>${esc(x.code)}</td><td>${esc(p?.name)}</td><td>${fmt(x.kg)}</td><td><b>${itemError(x,s)?'Ошибка':quantity(x,p)+' '+pack(p).unit}</b></td></tr>`;
        }).join('')}</tbody></table>
        ${items.length?`<div class="qtotal">Итого <b>${weight(items)} кг</b></div>`:'<p>Первая строка сохранит накладную на этом компьютере.</p>'}
        ${undo&&undo.after===JSON.stringify(inv)?'<button class="qtext" data-q="undo">↶ Отменить ввод</button>':''}
      </section>
      <section class="qsummary"><h2>Сводка по сборке</h2>
        ${problems.length?`<p class="qerror">Исправь накладные перед сборкой<br>${problems.map(esc).join('<br>')}</p>`:
        `<div class="qcard"><strong>${weight(lines)} кг</strong><div>Палет <b>${units('пал.')}</b>　 Мешков <b>${units('меш.')}</b></div></div>
        ${lines.map(l=>`<details><summary><span>${esc(l.product.name)}<small>${esc(l.product.code)} · ${fmt(l.kg)} кг</small></span><b>${l.total} ${l.unit}</b></summary>
          ${s.invoices.flatMap(i=>i.items.filter(x=>fullCode(x.code)===l.product.code).map(x=>`<p>№ ${esc(i.number)} · ${fmt(x.kg)} кг · ${quantity(x,l.product)} ${l.unit}</p>`)).join('')}</details>`).join('')}
        ${lines.length?`<button class="qoutline" data-act="print-report">${ico('print')} Печать сводки</button><button class="qtext" data-act="csv-report">CSV для Excel</button>`:'<p>Здесь появятся итоги по каждому товару.</p>'}`}
      </section></div>
      <div class="qkeys"><kbd>Enter</kbd> Следующее поле / добавить <kbd>F2</kbd> Новая накладная <kbd>Ctrl Z</kbd> Отменить ввод</div>
    </div>`;
  }
  function focus(){ ($('qnum')||$('qcode'))?.focus(); }
  function update(){
    const s=getState(),code=fullCode($('qcode').value),kg=number($('qkg').value);
    const p=productByCode(s,code), hint=$('qhint');
    const error=itemError({code,kg},s);
    hint.className=error && $('qkg').value?'qerror':'';
    hint.textContent=!code?'Можно вводить только цифры кода':!p?'Код не найден в справочнике':
      p.name+' · '+(error && $('qkg').value?error:
        (error?'1':quantity({kg},p))+' '+pack(p).unit+' по '+fmt(pack(p).kg)+' кг');
  }
  async function act(action,id){
    if(busy)return;
    const s=getState(),inv=current(s);
    if(action==='new'||action==='select'){
      fresh=action==='new';selected=id;pendingNumber='';render();return;
    }
    busy=true;
    try{
      if(action==='undo'){
        if(!undo||undo.after!==JSON.stringify(inv))return;
        const previous=undo.before;
        if(!previous){pendingNumber=inv.number;fresh=true;}
        await change(next=>{
          const index=next.invoices.findIndex(i=>i.id===inv.id);
          if(index<0||JSON.stringify(next.invoices[index])!==undo.after)throw Error('Накладная изменилась');
          if(previous)next.invoices[index]=previous;else next.invoices.splice(index,1);
        });
        undo=null;return;
      }
      const num=inv?.number??$('qnum').value.trim();
      if(!num){focus();throw Error('Введи номер накладной');}
      const item={code:fullCode($('qcode').value),kg:number($('qkg').value),price:null,amount:null};
      const problem=itemError(item,s);
      if(problem){
        (productByCode(s,item.code)?.active?$('qkg'):$('qcode')).select();
        throw Error(problem);
      }
      const doc=inv?structuredClone(inv):{id:uid(),number:num,items:[],createdAt:new Date().toISOString()};
      doc.items.push(item);
      validateInvoice(s,doc,doc.id);
      const last=[selected,fresh,undo,pendingNumber];
      selected=doc.id;fresh=false;undo={before:inv,after:JSON.stringify(doc)};pendingNumber='';
      try{
        await change(next=>{
          validateInvoice(next,doc,doc.id);
          if(inv)next.invoices[next.invoices.findIndex(i=>i.id===doc.id)]=doc;
          else next.invoices.push(doc);
        });
      }catch(e){[selected,fresh,undo,pendingNumber]=last;throw e;}
    }catch(e){notify(e.message,true);}finally{busy=false;}
  }
  document.addEventListener('input',e=>{
    if(e.target.id==='qnum')pendingNumber=e.target.value;
    if(['qcode','qkg'].includes(e.target.id))update();
  });
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-q]');
    if(el)act(el.dataset.q,el.dataset.id);
  });
  document.addEventListener('keydown',e=>{
    if(!$('desk')||$('modal').classList.contains('visible'))return;
    if(e.key==='F2'){e.preventDefault();act('new');}
    if(e.ctrlKey&&e.code==='KeyZ'&&!$('qcode').value&&!$('qkg').value&&!$('qnum')){
      e.preventDefault();act('undo');
    }
    if(e.key!=='Enter'||!['qnum','qcode','qkg'].includes(e.target.id))return;
    e.preventDefault();
    if(e.repeat||busy)return;
    if(e.target.id==='qnum')$('qcode').focus();
    else if(e.target.id==='qcode'){
      const p=productByCode(getState(),fullCode(e.target.value));
      if(!p?.active){e.target.select();notify('Проверь код в справочнике',true);return;}
      $('qkg').select();
    }else act('add');
  });
  return {view,focus};
}
