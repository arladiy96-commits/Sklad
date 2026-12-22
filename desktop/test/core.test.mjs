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

import {documents,day,nextNumber} from '../src/core.js';
test('Daily totals, duplicate numbers and automatic numbering',()=>{
  const s=initialState();
  for(const [d,n] of [[10,1],[11,1],[11,3]])
    s.invoices.push({number:String(n),createdAt:new Date(2026,11,d,12).toISOString(),items:[{code:'H00001955',kg:25}]});
  const list=documents(s,day(new Date(2026,11,11)));
  assert.equal(nextNumber(list),'4');
  assert.equal(invoiceLines(s,list)[0].total,2);
});
