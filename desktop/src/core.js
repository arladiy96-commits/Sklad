// Windows PWA domain logic. No network, framework or browser dependency.
export const SEED_CATALOG = [
  ['H00001955','Мука Тамерлан, 1 сорт, 25 кг',25],
  ['H00001950','Мука Тамерлан, высший сорт, 25 кг',25],
  ['H00001952','Мука Тамерлан, высший сорт, 10 кг',10],
  ['H00001957','Мука Тамерлан, 1 сорт, 5 кг',5],
  ['H00001953','Мука Тамерлан, высший сорт, 5 кг',5],
  ['H00003422','Мука Беляевская, высший сорт, 5 кг',5],
  ['H00003423','Мука Беляевская, высший сорт, 10 кг',10]
].map(([code,name,bagWeightKg]) => ({code,name,bagWeightKg,active:true,confirmedByWarehouse:false}));

export const initialState = () => ({
  version:1,
  catalog:structuredClone(SEED_CATALOG),
  invoices:[],
  batches:[],
  ledger:{schemaVersion:1,sequence:0,products:[],movements:[],counts:[]}
});
export const round = n => Math.round((Number(n) + Number.EPSILON) * 1000) / 1000;
export const number = n => {
  if (typeof n === 'number') return Number.isFinite(n) ? n : NaN;
  const input=String(n??'').trim();
  if(!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{1,3})?$/.test(input))return NaN;
  return Number(input.replace(/\s/g,'').replace(',','.'));
};
export const fmt = n => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3}).format(n);
export const codeOf = raw => {
  const value=String(raw??'').trim().toUpperCase().replace(/Н/g,'H');
  return value;
};
export const uid = () => globalThis.crypto?.randomUUID?.() ?? String(Date.now())+String(Math.random());

const assert = (condition,message) => { if(!condition) throw Error(message); };
export const productByCode = (state,code) => state.catalog.find(p=>p.code===codeOf(code));
export const fullCode = raw => {
  const code=codeOf(raw);
  return /^\d{1,8}$/.test(code)?'H'+code.padStart(8,'0'):code;
};
export function pack(p){
  const kg=Number(p.bagWeightKg);
  const count=kg===1?6:kg===2||kg===3?4:1;
  return {kg:kg*count,count,unit:count===1?'меш.':'пал.'};
}
const grams=kg=>Math.round(kg*1000);
const validKg=kg=>kg>0&&Number.isSafeInteger(grams(kg))&&grams(kg)/1000===kg;
export function quantity(item,p){
  const count=grams(item.kg)/grams(pack(p).kg);
  assert(validKg(item.kg)&&validKg(pack(p).kg)&&Number.isSafeInteger(count),'Нужны целые палеты или мешки');
  return count;
}
export const itemError = (item,state) => {
  const p=productByCode(state,item.code);
  if(!p)return 'Код не найден в справочнике';
  if(!p.active)return 'Товар отключён';
  if(!Number.isFinite(item.kg)||item.kg<=0)return 'Укажи количество в кг';
  if(!validKg(p.bagWeightKg))return 'Некорректная фасовка';
  const size=pack(p);
  
  if(!validKg(item.kg)||grams(item.kg)%grams(size.kg))
    return 'Вес не кратен '+(size.count>1?'целой палете':'фасовке')+' ('+fmt(size.kg)+' кг)';
  if(item.price!=null && item.amount!=null && Math.abs(item.kg*item.price-item.amount)>0.03)
    return 'Цена × количество не совпадает с суммой';
  return null;
};
export function invoiceLines(state,invoices=state.invoices.filter(i=>!i.draft)) {
  const map=new Map();
  for(const inv of invoices)for(const item of inv.items){
    const error=itemError(item,state);
    if(error)throw Error(directionLabel(inv)+' · '+item.code+' — '+error);
    const p=productByCode(state,item.code);
    const bags=quantity(item,p);
    const key=p.code;
    if(!map.has(key))map.set(key,{product:item.savedName?{...p,name:item.savedName}:p,additions:[],total:0,kg:0,unit:pack(p).unit});
    const line=map.get(key);line.additions.push(bags);line.total+=bags;line.kg=round(line.kg+item.kg);
  }
  return [...map.values()].sort((a,b)=>a.product.name.localeCompare(b.product.name,'ru'));
}
export function validateInvoice(state,invoice,excludedId=null) {
  assert(invoice.items?.length>0,'Добавь хотя бы одну позицию');
  if(invoice.direction!=null)checkDirection(invoice.direction);
  else {
  const num=String(invoice.number??'').trim();
  assert(num.length>0,'Укажи номер накладной');
  assert(!documents(state,day(invoice.createdAt)).some(i=>i.id!==excludedId && i.number!=null && i.number.trim().toLowerCase()===num.toLowerCase()),'Номер накладной уже существует за этот день');
  }
  invoice.items.forEach((item,index)=>{
    const problem=itemError(item,state);
    if(problem)throw Error('Строка '+(index+1)+': '+problem);
  });
}
export function setCatalogProduct(state,{oldCode,code,name,bagWeightKg,active=true,confirmedByWarehouse=false}) {
  code=fullCode(code);name=String(name??'').trim();bagWeightKg=Number(bagWeightKg);
  assert(/^H\d{8}$/.test(code),'Код должен выглядеть как H00001955');
  assert(name && name.length<=150,'Укажи название товара');
  assert(validKg(bagWeightKg),'Укажи фасовку, кг');
  assert(!state.catalog.some(p=>p.code===code && p.code!==oldCode),'Код уже занят');
  if(oldCode && oldCode!==code) {
    assert(!state.invoices.some(i=>i.items.some(x=>codeOf(x.code)===oldCode)) &&
      !state.batches.some(b=>b.invoices.some(i=>i.items.some(x=>codeOf(x.code)===oldCode))),
      'Нельзя изменить код товара, использованный в накладных');
  }
  if(oldCode && (!active || productByCode(state,oldCode)?.bagWeightKg!==bagWeightKg))
    assert(![...state.invoices,...state.batches.flatMap(b=>b.invoices)].some(i=>i.items.some(x=>codeOf(x.code)===oldCode)),
      'Товар используется в накладных. Фасовку менять нельзя');
  if(oldCode && productByCode(state,oldCode)?.name!==name){
    for(const inv of [...state.invoices.filter(i=>day(i.createdAt)!==day()),...state.batches.flatMap(b=>b.invoices)])
      for(const x of inv.items)if(codeOf(x.code)===oldCode)x.savedName??=productByCode(state,oldCode).name;
  }
  const product={code,name,bagWeightKg,active,confirmedByWarehouse};
  const index=state.catalog.findIndex(p=>p.code===oldCode);
  if(index<0)state.catalog.push(product);else state.catalog[index]=product;
}
export function csv(rows){
  return '\uFEFF'+rows.map(r=>r.map(v=>{
    let s=typeof v==='number'?String(v).replace('.',','):String(v??'');
    if(typeof v!=='number' && /^[\s]*[=+\-@]/.test(s))s="'"+s; // Preserve numeric negative quantities.
    return '"'+s.replaceAll('"','""')+'"';
  }).join(';')).join('\r\n');
}

export function day(value=new Date()){
  const d=new Date(value);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function documents(s,date){
  return s.invoices.filter(i=>!i.draft&&day(i.createdAt)===date);
}

export function directionLabel(inv){
  return inv.direction?.trim() || (inv.number!=null?'№ '+inv.number:'Без направления');
}
export function checkDirection(raw){
  const name=String(raw??'').trim();
  assert(name,'Укажи направление — город или покупателя');
  assert(name.length<=100,'Направление не должно превышать 100 символов');
  return name;
}

// Separate a recognizable grade without losing the brand or other product details.
export function printProduct(product){
  const name=product.name.trim();
  const size=name.match(/(?:^|[\s,;(]+)(\d+(?:[.,]\d+)?)\s*кг\.?\)?$/iu);
  const base=size&&number(size[1])===product.bagWeightKg?name.slice(0,size.index).trim()||name:name;
  const match=base.match(/(?:^|[\s,;(])((?:высший|первый|второй|третий|[123](?:-?й)?)\s+сорт(?:а)?|[в123]\s*\/\s*с)(?=$|[\s,;)])/iu);
  if(!match)return {grade:base,detail:''};
  const grade=match[1];
  const clean=s=>s.replace(/^[\s,;()]+|[\s,;()]+$/g,'');
  const detail=[clean(base.slice(0,match.index)),clean(base.slice(match.index+match[0].length))].filter(Boolean).join(' · ');
  return {grade:grade[0].toUpperCase()+grade.slice(1),detail};
}

// Work on one invoice only. Preserve first occurrence order and leave
// invalid legacy rows separate so their errors cannot cancel each other.
export function mergeItems(state,items){
  const result=[],byCode=new Map();
  for(const item of items){
    if(itemError(item,state)){result.push(item);continue;}
    const code=codeOf(item.code);
    const index=byCode.get(code);
    if(index===undefined){
      byCode.set(code,result.length);
      result.push(item);
      continue;
    }
    const previous=result[index];
    const total=grams(previous.kg)+grams(item.kg);
    const merged={code,kg:total/1000};
    assert(Number.isSafeInteger(total)&&grams(merged.kg)===total&&!itemError(merged,state),
      'Слишком большой суммарный вес позиции');
    if(previous.savedName)merged.savedName=previous.savedName;
    if(previous.price!=null||previous.amount!=null||previous.sources||item.price!=null||item.amount!=null)
      merged.sources=[...(previous.sources??[previous]),...(item.sources??[item])];
    result[index]=merged;
  }
  return result;
}

export function startDraft(s,direction){
  const doc={id:uid(),direction:checkDirection(direction),createdAt:new Date().toISOString(),items:[],draft:true};
  s.invoices.push(doc);
  return doc.id;
}
export function finishDraft(s,id){
  const doc=s.invoices.find(i=>i.id===id);
  assert(doc?.draft,'Выбери черновик');
  validateInvoice(s,doc,id);
  doc.finishedAt=new Date().toISOString();
  if(day(doc.createdAt)!==day(doc.finishedAt))doc.createdAt=doc.finishedAt;
  doc.draft=false;
}

// Never default to a daily list when printing a picking sheet.
export function invoiceForPrint(s,invoice){
  assert(invoice&&!invoice.draft&&invoice.items?.length,'Сначала выбери сформированную накладную');
  return invoiceLines(s,[invoice]);
}

// The same destination and even a restored invoice ID can occur in different batches.
export function removeInvoice(s,{batch,index,id,draft}){
  const docs=batch===-1?s.invoices:s.batches[batch]?.invoices;
  const target=docs?.[index];
  assert(target&&target.id===id&&Boolean(target.draft)===draft,'Запись изменилась. Обнови страницу.');
  docs.splice(index,1);
  if(batch!==-1&&!docs.length)s.batches.splice(batch,1);
}
