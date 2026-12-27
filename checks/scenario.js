(()=>{
const $=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
function check(ok,err){if(!ok)throw Error(err+' '+$('#toast').textContent+' '+($('#error')?.textContent||''))}
function click(a,n=0){
 const b=all('[data-act="'+a+'"]')[n];
 check(b,'missing '+a);b.click();
}
function tab(k){$('nav [data-key="'+k+'"]').click()}
function field(q,v){let e=$(q);check(e,q);e.focus();e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));}
function enter(q){$(q).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))}
function add(c,kg){field('#code',c);enter('#code');field('#kg',kg);enter('#kg')}
function edit(n,code,kg){
 click('edit',n);field('[name=code]',code);field('[name=kg]',kg);$('#modal form').requestSubmit();check(!$('#modal').open,'edit');
}
function db(){return JSON.parse(Device.load())}
function setup(){
 tab('catalog')
 for(let k=1;k<=3;k++){
  click('product');field('[name=code]',200+k);field('[name=name]','Мука Проба, 1 сорт, '+k+' кг');field('[name=kg]',k);
  $('#modal form').requestSubmit();check(!$('#modal').open,'catalog')
 }
 tab('home');
}
function create({name,values}){
 click('new');field('#direction',name);enter('#direction');
 for(const [c,kg] of [[99999,50],[201,0],[202,100],[203,13],[1955,26],[201,-6],[201,'6,001']]){
  add(c,kg);check(!all('main .listrow').length,'invalid accepted')
 }
 for(const [c,w] of values)add(c,w);
 check(all('main .listrow').length===values.length,'size')
 add(201,12);check(all('main .listrow').length===values.length,'duplicate')
 click('undo');check(db().invoices.at(-1).items[0].kg===values[0][1],'undo')
 add(201,6);edit(1,202,values[1][1]+8)
 add(3423,10);click('edit',values.length);click('remove')
 check(all('main .listrow').length===values.length,'remove')
 click('rename');field('[name=direction]',name+' тест');$('#modal form').requestSubmit()
 click('rename');field('[name=direction]',name);$('#modal form').requestSubmit()
 click('leave');tab('summary')
 check($('.card strong').textContent.replace(/\s/g,'')===window.before+'кг','draft weight')
 tab('home')
}
function finish(){
 click('open')
 field('#code','1955');click('finish');check($('#code'),'unexpected finish');field('#code','')
 click('finish');check($('[data-act=print]'),'finish')
 click('reopen');check($('#code'),'reopen')
 add(1955,25);click('finish');click('print')
 return {
 rows:all('main .listrow').map(x=>[x.querySelector('code').textContent,x.querySelector('small').textContent,x.querySelector('b').textContent]),
 sheet:all('#sheet tbody tr').map(x=>[x.querySelector('small').textContent.split(' · ').at(-1),x.cells[1].querySelector('small').textContent,x.cells[2].textContent]),
 doc:db().invoices.at(-1)
 }
}
function report(){
 tab('summary')
 if($('[data-act=export]'))click('export');else window.reportCsv=''
 return {card:$('.card').innerText,lines:all('details summary').map(x=>[x.querySelector('code').textContent,x.querySelector('small').textContent,x.querySelector('b').textContent]),csv:window.reportCsv}
}
window.audit={setup,create,finish,report,click,tab,db,add,field,enter}
})()
