import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,validateInvoice,invoiceLines} from '../src/core.js';
test('invoice converts kilograms into bags and detects duplicates',()=>{
  const s=initialState();
  const inv={id:'1',number:'ТДБ123',items:[{code:'Н00001955',kg:50}]};
  validateInvoice(s,inv);
  s.invoices.push({...inv,items:[{code:'H00001955',kg:50}]});
  assert.equal(invoiceLines(s)[0].total,2);
  assert.throws(()=>validateInvoice(s,{...inv,id:'2'}),/существует/);
  assert.throws(()=>validateInvoice(s,{id:'3',number:'3',items:[{code:'H00001955',kg:43}]}),/не кратен/);
});
import {setCatalogProduct,fullCode} from '../src/core.js';
test('Only whole pallets per row, summed across documents',()=>{
  const s=initialState();
  for(const [size,kg] of [[1,6],[2,8],[3,12]]){
    const code=fullCode(String(size));
    setCatalogProduct(s,{code,name:'Мука '+size,bagWeightKg:size});
    const inv={number:'A',items:[{code,kg:kg*2}]};
    validateInvoice(s,inv);
    for(const weight of [0,kg-size,kg+0.001,100])
      assert.throws(()=>validateInvoice(s,{...inv,items:[{code,kg:weight}]}));
    s.invoices=[inv,{number:'B',items:[{code,kg}]}];
    const [line]=invoiceLines(s);
    assert.deepEqual([line.kg,line.total,line.unit,line.additions],[kg*3,3,'пал.',[2,1]]);
    s.invoices=[];
  }
  assert.equal(fullCode('1955'),'H00001955');
  assert.equal(fullCode('Н00001955'),'H00001955');
});

import {documents,day,directionLabel,checkDirection} from '../src/core.js';
test('Daily totals for older invoices',()=>{
  const s=initialState();
  for(const [d,n] of [[10,1],[11,1],[11,3]])
    s.invoices.push({number:String(n),createdAt:new Date(2026,11,d,12).toISOString(),items:[{code:'H00001955',kg:25}]});
  const list=documents(s,day(new Date(2026,11,11)));
  assert.equal(directionLabel(list[0]),'№ 1');
  assert.equal(invoiceLines(s,list)[0].total,2);
});

import {itemError,number,quantity,csv} from '../src/core.js';

test('Reject typos, accept grouped thousands and fractional kg',()=>{
  for(const bad of ['-1955','19_55','1 955','19-55','0O1955'])
    assert.notEqual(fullCode(bad),'H00001955');
  for(const bad of ['1 0','1 00','1.2.3','NaN','-6','0.0001','2e2',''])
    assert.ok(Number.isNaN(number(bad)));
  for(const good of ['1 500,25','1500.25','1\u202f500,250'])assert.equal(number(good),1500.25);
});
test('No partial totals for invalid lines or unknown codes',()=>{
  const s=initialState();
  const p=s.catalog[0];
  for(const kg of [24,26,49.999,50.001,NaN,Infinity,-25,0]){
    assert.throws(()=>quantity({kg},p));
    assert.throws(()=>invoiceLines(s,[{items:[{code:p.code,kg:25},{code:p.code,kg}]}]));
  }
  assert.throws(()=>invoiceLines(s,[{items:[{code:'H99999999',kg:25}]}]));
});
test('Mixed 100 invoices with 1000 rows, separate codes at same weight',()=>{
  const s=initialState();
  const steps=[6,8,12,5,10,25,50,25,0.125,0.3];
  const expected=steps.map(()=>0);
  for(const [i,kg] of [1,2,3,...steps.slice(3)].entries())
    setCatalogProduct(s,{code:String(i+1),name:'Товар '+i,bagWeightKg:kg});
  for(let n=0;n<100;n++){
    const items=steps.map((step,i)=>{
      const units=1+(n*7+i*3)%23;
      expected[i]+=units;
      const code=fullCode(String(i+1));
      const kg=Number((units*step).toFixed(3));
      assert.ok(itemError({code,kg:kg+0.001},s));
      return {code,kg};
    });
    const doc={number:String(n+1),items};
    validateInvoice(s,doc);s.invoices.push(doc);
  }
  const lines=invoiceLines(s);
  assert.equal(lines.length,steps.length);
  for(const [i,step] of steps.entries()){
    const l=lines.find(x=>x.product.code===fullCode(String(i+1)));
    assert.equal(l.total,expected[i]);
    assert.equal(l.unit,i<3?'пал.':'меш.');
    assert.equal(l.kg,Number((expected[i]*step).toFixed(3)));
  }
});
test('Repeated items and mixed Cyrillic/Latin prefixes count once per code',()=>{
  const s=initialState();
  const [line]=invoiceLines(s,[{items:[{code:'Н00001955',kg:50},{code:'H00001955',kg:25}]}]);
  assert.deepEqual([line.kg,line.total,line.additions],[75,3,[2,1]]);
});
test('Old days and closed batches keep original product names and weights',()=>{
  const s=initialState(),p=s.catalog[0];
  const doc={number:'10',createdAt:'2020-01-01T10:00:00Z',items:[{code:p.code,kg:75}]};
  s.invoices.push(doc);
  s.batches.push({invoices:[structuredClone(doc)]});
  validateInvoice(s,{...doc,createdAt:'2020-01-02T10:00:00Z'});
  assert.throws(()=>validateInvoice(s,doc));
  const edit={...p,oldCode:p.code};
  assert.throws(()=>setCatalogProduct(s,{...edit,bagWeightKg:5}));
  assert.throws(()=>setCatalogProduct(s,{...edit,code:'7777'}));
  setCatalogProduct(s,{...edit,name:'Изменено'});
  for(const docs of [s.invoices,s.batches[0].invoices]){
    const [l]=invoiceLines(s,docs);
    assert.equal(l.product.name,p.name);
    assert.equal(l.total,3);
  }
});
test('CSV exports a numeric decimal comma and escapes names',()=>{
  assert.equal(csv([['Мука "А"; Б',0.25]]),'\uFEFF"Мука ""А""; Б";"0,25"');
});

test('Multiple invoices for one destination stay separate and add up',()=>{
  const s=initialState();
  for(const id of ['a','b']){
    const doc={id,direction:checkDirection('  Булаево '),items:[{code:fullCode('1955'),kg:50}]};
    validateInvoice(s,doc);
    s.invoices.push(doc);
  }
  assert.equal(directionLabel(s.invoices[0]),'Булаево');
  assert.equal(invoiceLines(s)[0].total,4);
  s.invoices[1].direction='ТОО «Покупатель»';
  assert.equal(directionLabel(s.invoices[0]),'Булаево');
  assert.equal(directionLabel({number:'2',direction:'Город'}),'Город');
  assert.throws(()=>checkDirection('   '));
});

import {printProduct} from '../src/core.js';
test('Print grade first, retaining brand and unknown item descriptions',()=>{
  const s=initialState();
  assert.deepEqual(printProduct(s.catalog[0]),{grade:'1 сорт',detail:'Мука Тамерлан'});
  assert.deepEqual(printProduct(s.catalog[1]),{grade:'Высший сорт',detail:'Мука Тамерлан'});
  assert.equal(printProduct({name:'Отруби, 20 кг',bagWeightKg:20}).grade,'Отруби');
  assert.equal(printProduct({name:'Мука в/с 2 кг',bagWeightKg:2}).grade,'В/с');
  assert.equal(printProduct({name:'Смесь 5 кг',bagWeightKg:10}).grade,'Смесь 5 кг');
});

import {mergeItems} from '../src/core.js';
test('Repeated codes add to the original row without modifying undo data',()=>{
  const s=initialState();
  const items=[{code:fullCode('1955'),kg:50},{code:fullCode('1950'),kg:25}];
  const result=mergeItems(s,[...items,{code:'Н00001955',kg:75}]);
  assert.deepEqual(result,[{code:'H00001955',kg:125},items[1]]);
  assert.equal(items[0].kg,50);
  assert.equal(quantity(result[0],s.catalog[0]),5);
  assert.deepEqual(mergeItems(s,items),items);
});
test('Pallet and fractional weights merge exactly, invalid entries stay visible',()=>{
  const s=initialState();
  for(const [size,a,b,expected] of [[2,80,160,240],[0.1,0.1,0.2,0.3]]){
    const code=fullCode(size===2?'222':'333');
    setCatalogProduct(s,{code,name:'Мука',bagWeightKg:size});
    assert.deepEqual(mergeItems(s,[{code,kg:a},{code,kg:b}]),[{code,kg:expected}]);
  }
  const invalid={code:fullCode('222'),kg:4};
  assert.equal(mergeItems(s,[invalid,invalid]).length,2);
});

import {startDraft,finishDraft} from '../src/core.js';
test('Only finished invoices count, old invoices remain in the daily summary',()=>{
  const s=initialState(),item={code:fullCode('1955'),kg:50};
  s.invoices.push({id:'old',number:'1',createdAt:new Date().toISOString(),items:[item]});
  assert.throws(()=>startDraft(s,' '));
  const id=startDraft(s,'Булаево');
  assert.throws(()=>finishDraft(s,id));
  s.invoices[1].items.push(item);
  assert.equal(documents(s,day()).length,1);
  assert.equal(invoiceLines(s)[0].kg,50);
  finishDraft(s,id);
  assert.equal(documents(s,day()).length,2);
  assert.equal(invoiceLines(s)[0].kg,100);
  assert.throws(()=>finishDraft(s,id));
});
test('Unfinished invoices from previous days count on completion only',()=>{
  const s=initialState(),id=startDraft(s,'Город'),doc=s.invoices[0];
  doc.createdAt='2000-01-01T12:00:00Z';
  doc.items.push({code:fullCode('1955'),kg:24});
  assert.throws(()=>finishDraft(s,id));
  assert.equal(invoiceLines(s).length,0);
  doc.items[0].kg=25;
  finishDraft(s,id);
  assert.equal(documents(s,day())[0].id,id);
});

import {invoiceForPrint} from '../src/core.js';
test('Picking sheet is scoped to one truck even for identical destinations',()=>{
  const s=initialState();
  const make=(direction,kg)=>({direction,items:[{code:fullCode('1955'),kg}]});
  s.invoices=[make('Булаево',500),make('Булаево',75),make('Город',100)];
  assert.equal(invoiceForPrint(s,s.invoices[0])[0].total,20);
  assert.equal(invoiceForPrint(s,s.invoices[1])[0].total,3);
  assert.equal(invoiceLines(s)[0].kg,675);
  assert.throws(()=>invoiceForPrint(s));
  assert.throws(()=>invoiceForPrint(s,{...s.invoices[0],draft:true}));
});

import {removeInvoice} from '../src/core.js';
test('Delete only the chosen invoice, preserving other trucks and archived copies',()=>{
  const s=initialState();
  const make=(id,kg)=>({id,direction:'Булаево',createdAt:new Date().toISOString(),items:[{code:fullCode('1955'),kg}]});
  s.invoices=[make('a',500),make('b',75)];
  s.batches=[{invoices:[make('a',100),make('b',200)]}];
  const id=startDraft(s,'Булаево');
  assert.throws(()=>removeInvoice(s,{batch:-1,index:2,id,draft:false}));
  removeInvoice(s,{batch:-1,index:2,id,draft:true});
  assert.equal(invoiceLines(s)[0].kg,575);
  removeInvoice(s,{batch:-1,index:0,id:'a',draft:false});
  assert.equal(invoiceLines(s)[0].kg,75);
  assert.equal(s.batches[0].invoices.length,2);
  assert.throws(()=>removeInvoice(s,{batch:-1,index:0,id:'a',draft:false}));
  removeInvoice(s,{batch:0,index:1,id:'b',draft:false});
  assert.equal(s.batches[0].invoices[0].id,'a');
  removeInvoice(s,{batch:0,index:0,id:'a',draft:false});
  assert.equal(s.batches.length,0);
  assert.equal(s.invoices.length,1);
});
