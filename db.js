// Penyimpanan IndexedDB
const STORES=['tx','foto','stok','tagihan','kat','profil'];
let idb;
const openDB=()=>new Promise((ok,no)=>{const r=indexedDB.open('sehari',1);
  r.onupgradeneeded=()=>STORES.forEach(s=>r.result.createObjectStore(s,{keyPath:'id'}));
  r.onsuccess=()=>ok(idb=r.result);r.onerror=()=>no(r.error)});
// Satu transaksi atomik: semua berhasil, atau tidak ada yang berubah
const run=(stores,mode,fn)=>new Promise((ok,no)=>{const t=idb.transaction(stores,mode),r=fn(t);
  t.oncomplete=()=>ok(r&&r.result);t.onabort=t.onerror=()=>no(t.error)});
const all=s=>run(s,'readonly',t=>t.objectStore(s).getAll());
const get=(s,id)=>run(s,'readonly',t=>t.objectStore(s).get(id));
const put=(s,v)=>run(s,'readwrite',t=>t.objectStore(s).put(v));
const del=(s,id)=>run(s,'readwrite',t=>t.objectStore(s).delete(id));
const replaceAll=data=>run(STORES,'readwrite',t=>STORES.forEach(s=>{const o=t.objectStore(s);o.clear();(data[s]||[]).forEach(v=>o.put(v))}));
