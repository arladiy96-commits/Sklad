// Keep the original database and preserve unrelated records from prior versions.
import {initialState} from './core.js';
let db;
export async function openStore(){
  db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('sklad-desktop-v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('state');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return new Promise((resolve,reject)=>{
    const read=db.transaction('state').objectStore('state').get('current');
    read.onsuccess=()=>resolve(read.result??initialState());
    read.onerror=()=>reject(read.error);
  });
}
export function save(s,expected){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('state','readwrite'), store=tx.objectStore('state');
    const r=store.get('current');
    r.onsuccess=()=>{
      if((r.result?.revision??0)!==expected){
        reject(Error('Данные изменены в другой вкладке. Обнови страницу.'));
        tx.abort();return;
      }
      s.revision=expected+1;
      store.put(s,'current');
    };
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить изменения'));
  });
}
