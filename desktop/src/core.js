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
  const s=String(n??'').trim().replace(/\s/g,'').replace(',','.');
  return /^\d+(?:\.\d{1,3})?$/.test(s) ? Number(s) : NaN;
};
export const fmt = n => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:3}).format(n);
export const codeOf = raw => {
  const value=String(raw??'').toUpperCase().replace(/Н/g,'H').replace(/О/g,'0').replace(/[\s_-]/g,'');
  return value.startsWith('H') ? 'H'+value.slice(1).replace(/O/g,'0') : value;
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
export function quantity(item,p){
  return Math.round(item.kg/pack(p).kg);
}
export const itemError = (item,state) => {
  const p=productByCode(state,item.code);
  if(!p)return 'Код не найден в справочнике';
  if(!p.active)return 'Товар отключён';
  if(!Number.isFinite(item.kg)||item.kg<=0)return 'Укажи количество в кг';
  if(!Number.isFinite(p.bagWeightKg)||p.bagWeightKg<=0)return 'Некорректная фасовка';
  const size=pack(p);
  const grams=Math.round(item.kg*1000), step=Math.round(size.kg*1000);
  if(!Number.isSafeInteger(grams)||grams/1000!==item.kg||!step||grams%step)
    return 'Вес не кратен '+(size.count>1?'целой палете':'фасовке')+' ('+fmt(size.kg)+' кг)';
  if(item.price!=null && item.amount!=null && Math.abs(item.kg*item.price-item.amount)>0.03)
    return 'Цена × количество не совпадает с суммой';
  return null;
};
export function invoiceLines(state,invoices=state.invoices) {
  const map=new Map();
  for(const inv of invoices)for(const item of inv.items){
    if(itemError(item,state))continue;
    const p=productByCode(state,item.code);
    const bags=quantity(item,p);
    if(!map.has(p.code))map.set(p.code,{product:p,additions:[],total:0,kg:0,unit:pack(p).unit});
    const line=map.get(p.code);line.additions.push(bags);line.total+=bags;line.kg=round(line.kg+item.kg);
  }
  return [...map.values()].sort((a,b)=>a.product.name.localeCompare(b.product.name,'ru'));
}
export function validateInvoice(state,invoice,excludedId=null) {
  assert(invoice.items?.length>0,'Добавь хотя бы одну позицию');
  const num=String(invoice.number??'').trim();
  assert(num.length>0,'Укажи номер накладной');
  assert(!state.invoices.some(i=>i.id!==excludedId && i.number.trim().toLowerCase()===num.toLowerCase()),'Номер накладной уже существует за этот день');
  invoice.items.forEach((item,index)=>{
    const problem=itemError(item,state);
    if(problem)throw Error('Строка '+(index+1)+': '+problem);
  });
}
export function setCatalogProduct(state,{oldCode,code,name,bagWeightKg,active=true,confirmedByWarehouse=false}) {
  code=fullCode(code);name=String(name??'').trim();bagWeightKg=Number(bagWeightKg);
  assert(/^H\d{8}$/.test(code),'Код должен выглядеть как H00001955');
  assert(name && name.length<=150,'Укажи название товара');
  assert(bagWeightKg>0 && Number.isFinite(bagWeightKg),'Укажи фасовку, кг');
  assert(!state.catalog.some(p=>p.code===code && p.code!==oldCode),'Код уже занят');
  if(oldCode && oldCode!==code) {
    assert(!state.invoices.some(i=>i.items.some(x=>codeOf(x.code)===oldCode)) &&
      !state.batches.some(b=>b.invoices.some(i=>i.items.some(x=>codeOf(x.code)===oldCode))),
      'Нельзя изменить код товара, использованный в накладных');
  }
  if(oldCode && (!active || productByCode(state,oldCode)?.bagWeightKg!==bagWeightKg))
    assert(![...state.invoices,...state.batches.flatMap(b=>b.invoices)].some(i=>i.items.some(x=>codeOf(x.code)===oldCode)),
      'Товар используется в накладных. Фасовку менять нельзя');
  const product={code,name,bagWeightKg,active,confirmedByWarehouse};
  const index=state.catalog.findIndex(p=>p.code===oldCode);
  if(index<0)state.catalog.push(product);else state.catalog[index]=product;
}
export function csv(rows){
  return '\uFEFF'+rows.map(r=>r.map(v=>{
    let s=String(v??'');
    if(typeof v!=='number' && /^[\s]*[=+\-@]/.test(s))s="'"+s; // Preserve numeric negative quantities.
    return '"'+s.replaceAll('"','""')+'"';
  }).join(';')).join('\r\n');
}

export function day(value=new Date()){
  const d=new Date(value);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function documents(s,date){
  return s.invoices.filter(i=>day(i.createdAt)===date);
}
export function nextNumber(list){
  const used=new Set(list.map(i=>String(i.number)));
  let n=list.length+1;
  while(used.has(String(n)))n++;
  return String(n);
}
