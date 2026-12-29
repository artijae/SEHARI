const $=(s,e=document)=>e.querySelector(s),main=$('#main'),dlg=$('#dlg');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const rp=n=>'Rp'+Math.round(n||0).toLocaleString('id-ID');
const hari=(d=new Date())=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const tgl=s=>new Date(s+'T00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=a=>a.reduce((t,x)=>t+(+x.nominal||0),0);
const KAT={tx:['Makanan','Belanja rumah','Transportasi','Pendidikan','Kesehatan','Tagihan','Hiburan','Lainnya'],stok:['Dapur','Kamar mandi','Cuci dan kebersihan','Kebutuhan lainnya']};
const AWAL=['Beras,Minyak,Gula,Telur,Kopi,Bumbu dapur','Sabun,Sampo,Pasta gigi,Sikat gigi,Tisu,Kebutuhan pribadi','Deterjen,Pelembut pakaian,Sabun cuci piring,Pembersih lantai,Karbol','Baterai,Lampu,Kantong sampah,Perlengkapan rumah lainnya'];
const STATUS={ada:'Masih ada',hampir:'Hampir habis',habis:'Habis'};
let page='beranda',bulan=hari().slice(0,7);

function toast(m){const t=$('#toast');(dlg.open?dlg:document.body).append(t);t.textContent=m;t.style.display='block';clearTimeout(t.h);t.h=setTimeout(()=>t.style.display='none',3500)}
const kats=async j=>[...KAT[j],...(await all('kat')).filter(k=>k.jenis===j).map(k=>k.nama)];

// Jendela formulir
function form(judul,isi,simpan,hapus){
  dlg.innerHTML=`<h2>${judul}</h2><form>${isi}<button class="primary">Simpan</button></form>${hapus?'<button id="hapus" class="danger">Hapus</button> ':''}<button id="batal">Batal</button>`;
  $('#batal',dlg).onclick=()=>dlg.close();
  if(hapus)$('#hapus',dlg).onclick=async()=>{if(confirm('Hapus data ini?')){await hapus();dlg.close();render()}};
  $('form',dlg).onsubmit=async e=>{e.preventDefault();const b=$('.primary',dlg);b.disabled=true;
    try{await simpan(Object.fromEntries(new FormData(e.target)));dlg.close();render();toast('Tersimpan')}
    catch(x){b.disabled=false;toast(x.message||'Gagal menyimpan. Cek ruang penyimpanan HP.')}};
  dlg.showModal();
}
const inp=(label,name,v='',attr='')=>`<label>${label}<input name="${name}" value="${esc(v)}" ${attr}></label>`;
const pilih=(label,name,list,v)=>`<label>${label}<select name="${name}">${list.map(k=>`<option ${k===v?'selected':''}>${esc(k)}</option>`).join('')}</select></label>`;
const area=(label,name,v='')=>`<label>${label}<textarea name="${name}" rows="3">${esc(v)}</textarea></label>`;

function katBaru(jenis){form('Kategori baru',inp('Nama kategori','nama','','required maxlength="30"'),async d=>{
  const nama=d.nama.trim();if(!nama||(await kats(jenis)).some(k=>k.toLowerCase()===nama.toLowerCase()))throw Error('Nama kosong atau sudah ada');
  await put('kat',{id:uid(),jenis,nama})})}

// Foto & OCR (semuanya diproses di HP)
const kecilkan=async f=>{const b=await createImageBitmap(f),s=Math.min(1,1800/Math.max(b.width,b.height)),c=document.createElement('canvas');
  c.width=b.width*s;c.height=b.height*s;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.85)};
function barisStruk(teks){return teks.split('\n').map(l=>{const m=l.trim().match(/^(.*[a-z].*?)[\s:]+(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{3,7})$/i);
  return m&&!/total|tunai|cash|kembali|ppn|pajak|diskon|hemat|debit|kredit|telp|npwp|^jl/i.test(m[1])?`${m[1].trim()} = ${m[2].replace(/\D/g,'')}`:null}).filter(Boolean)}
async function ocr(img){
  if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='tesseract.min.js';s.onload=ok;s.onerror=no;document.head.append(s)});
  const url=p=>new URL(p,location.href).href;
  const w=await Tesseract.createWorker('ind',1,{workerPath:url('worker.min.js'),corePath:url('.').replace(/\/$/,''),langPath:url('.').replace(/\/$/,''),workerBlobURL:false});
  try{return (await w.recognize(img)).data.text}finally{await w.terminate()}
}

async function formTx(t={}){
  const lama=t.fotoId&&await get('foto',t.fotoId);let foto=lama?lama.data:null,berubah=false;
  form(t.id?'Edit transaksi':'Tambah transaksi',
   inp('Nama transaksi','nama',t.nama,'required')+inp('Nominal (Rp)','nominal',t.nominal,'type="number" inputmode="numeric" min="1" required')+
   pilih('Kategori','kategori',await kats('tx'),t.kategori)+inp('Tanggal','tanggal',t.tanggal||hari(),'type="date" required')+area('Catatan (opsional)','catatan',t.catatan)+
   `<label>📷 Potret struk<input type="file" id="kamera" accept="image/*" capture="environment"></label><label>🖼️ Pilih dari galeri<input type="file" id="galeri" accept="image/*"></label>
   <img id="prev" alt="Foto struk" ${foto?`src="${foto}"`:'hidden'}><button type="button" id="baca">Baca struk (OCR)</button> <button type="button" id="buang">Buang foto</button>`+
   area('Daftar barang, satu per baris: nama = harga. Periksa lagi hasil baca.','barang',t.barang)+'<button type="button" id="jumlah">Jadikan jumlah barang sebagai nominal</button>',
   async d=>{if(!d.nama.trim())throw Error('Isi nama transaksi');
     let fotoId=t.fotoId||null;if(berubah){if(fotoId)await del('foto',fotoId);fotoId=null;if(foto){fotoId=uid();await put('foto',{id:fotoId,data:foto})}}
     await put('tx',{...d,id:t.id||uid(),nominal:+d.nominal,fotoId,dibuat:t.dibuat||Date.now()});bulan=d.tanggal.slice(0,7)},
   t.id&&(async()=>{await del('tx',t.id);if(t.fotoId)await del('foto',t.fotoId)}));
  for(const id of ['kamera','galeri'])$('#'+id,dlg).onchange=async e=>{if(!e.target.files[0])return;
    try{foto=await kecilkan(e.target.files[0]);berubah=true;$('#prev',dlg).src=foto;$('#prev',dlg).hidden=false}catch{toast('Foto tidak bisa dibuka')}};
  $('#buang',dlg).onclick=()=>{foto=null;berubah=true;$('#prev',dlg).hidden=true};
  $('#baca',dlg).onclick=async e=>{if(!foto)return toast('Pilih foto dulu');const b=e.target,kotak=$('[name=barang]',dlg);b.disabled=true;b.textContent='Membaca… mohon tunggu';
    try{const h=barisStruk(await ocr(foto));if(h.length){kotak.value=[kotak.value,...h].filter(Boolean).join('\n');toast('Periksa dan koreksi hasilnya')}else toast('Tidak terbaca. Silakan isi manual.')}
    catch{toast('OCR gagal. Silakan isi manual.')}b.disabled=false;b.textContent='Baca struk (OCR)'};
  $('#jumlah',dlg).onclick=()=>{const n=$('[name=barang]',dlg).value.split('\n').reduce((a,l)=>a+(+(l.split('=')[1]||'').replace(/\D/g,'')||0),0);
    if(n)$('[name=nominal]',dlg).value=n;else toast('Belum ada harga')};
}
async function formStok(s={}){form(s.id?'Edit barang':'Tambah barang',
  inp('Nama barang','nama',s.nama,'required')+pilih('Kategori','kategori',await kats('stok'),s.kategori)+
  `<label>Status<select name="status">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}" ${k===s.status?'selected':''}>${v}</option>`).join('')}</select></label>`+
  inp('Jumlah (opsional)','jumlah',s.jumlah)+inp('Satuan (opsional)','satuan',s.satuan),
  d=>put('stok',{...d,id:s.id||uid()}),s.id&&(()=>del('stok',s.id)))}
function formTagihan(b={}){form(b.id?'Edit tagihan':'Tambah tagihan',
  inp('Nama tagihan','nama',b.nama,'required')+inp('Nominal (opsional)','nominal',b.nominal,'type="number" min="0"')+inp('Jatuh tempo','tempo',b.tempo||hari(),'type="date" required')+area('Catatan','catatan',b.catatan),
  d=>put('tagihan',{...d,id:b.id||uid(),lunas:!!b.lunas}),b.id&&(()=>del('tagihan',b.id)))}

const row=(judul,ket,kanan,aksi,id)=>`<div class="row"><div>${esc(judul)}<small>${esc(ket)}</small></div><div class="acts">${kanan} <button data-a="${aksi}" data-id="${id}">Ubah</button></div></div>`;
const rTx=t=>row((t.fotoId?'📷 ':'')+t.nama,`${t.kategori}, ${tgl(t.tanggal)}${t.catatan?'. '+t.catatan:''}`,`<b>${rp(t.nominal)}</b>`,'tx',t.id);
const sisa=b=>Math.round((new Date(b.tempo)-new Date(hari()))/864e5);
const rTag=b=>{const n=sisa(b);return row(b.nama,`${tgl(b.tempo)}${b.nominal?', '+rp(b.nominal):''}${b.catatan?'. '+b.catatan:''}`,
  `<button data-a="bayar" data-id="${b.id}" class="${b.lunas?'ada':n<0?'lewat':'hampir'}">${b.lunas?'✓ Lunas':n<0?'Terlambat':n?n+' hari lagi':'Hari ini'}</button>`,'tagihan',b.id)};
const list=(a,f,kosong)=>a.length?a.map(f).join(''):`<p class="empty">${kosong}</p>`;
const perKat=a=>{const g={},tot=sum(a);a.forEach(t=>g[t.kategori]=(g[t.kategori]||0)+t.nominal);
  return list(Object.entries(g).sort((x,y)=>y[1]-x[1]),([k,v])=>`<div class="row"><div>${esc(k)}<div class="bar" style="width:${v/tot*100}%"></div></div><b>${rp(v)}</b></div>`,'Belum ada data.')};

async function render(){
  const tx=(await all('tx')).sort((a,b)=>b.tanggal.localeCompare(a.tanggal)||b.dibuat-a.dibuat),bln=tx.filter(t=>t.tanggal.startsWith(bulan));
  const tag=(await all('tagihan')).sort((a,b)=>a.tempo.localeCompare(b.tempo)),belum=tag.filter(b=>!b.lunas),stok=(await all('stok')).sort((a,b)=>a.nama.localeCompare(b.nama));
  const total=j=>`<div class="total">${j}<strong>${rp(sum(bln))}</strong>${bln.length} transaksi</div>`;
  const pil=`<label>Bulan dan tahun<input type="month" id="bulan" value="${bulan}"></label>`;
  let h='';
  if(page==='beranda'){const p=await get('profil','saya'),ini=tx.filter(t=>t.tanggal.startsWith(hari().slice(0,7))),dekat=belum.filter(b=>sisa(b)<=3);
    h=`<h2>Halo${p?.nama?', '+esc(p.nama):''}!</h2><div class="total">Pengeluaran bulan ini<strong>${rp(sum(ini))}</strong>${ini.length} transaksi</div>`+
    `<div class="cepat"><button data-a="tx"><i>💸</i>Catat belanja</button><button data-a="stok"><i>🧺</i>Tambah stok</button><button data-a="tagihan"><i>🗓️</i>Tambah tagihan</button></div>`+
    (dekat.length?`<div class="note">⏰ ${dekat.length} tagihan terlambat atau jatuh tempo dalam 3 hari.</div>`:'')+
    `<h2>Tagihan belum dibayar</h2>${list(belum,rTag,'Tidak ada tagihan tertunda.')}<h2>Stok hampir habis atau habis</h2>${list(stok.filter(s=>s.status!=='ada'),rStok,'Stok aman.')}<h2>Aktivitas terbaru</h2>${list(tx.slice(0,5),rTx,'Belum ada transaksi. Buka menu Uang untuk menambah.')}
    <div class="note">Data hanya tersimpan di HP dan browser ini. Bisa hilang jika data browser dihapus, HP rusak, atau hilang. Rutin buat backup lewat ikon profil.${p?.backup?' Backup terakhir dibuat '+tgl(p.backup)+'.':' Belum pernah backup.'}</div>`}
  if(page==='uang')h=pil+total('Total pengeluaran')+`<button class="primary" data-a="tx">+ Tambah transaksi</button><button data-a="katTx">+ Kategori</button><h2>Per kategori</h2>${perKat(bln)}<h2>Riwayat</h2>${list(bln,rTx,'Belum ada transaksi di bulan ini.')}`;
  if(page==='stok'){h='<button class="primary" data-a="stok">+ Tambah barang</button><button data-a="katStok">+ Kategori</button>';
    for(const k of await kats('stok'))h+=`<h2>${esc(k)}</h2>`+list(stok.filter(s=>s.kategori===k),rStok,'Belum ada barang.')}
  if(page==='tagihan')h=`<button class="primary" data-a="tagihan">+ Tambah tagihan</button><p class="empty">Pengingat tampil saat aplikasi dibuka, tidak ada notifikasi saat tertutup.</p><h2>Belum dibayar</h2>${list(belum,rTag,'Tidak ada.')}<h2>Sudah dibayar</h2>${list(tag.filter(b=>b.lunas),rTag,'Belum ada.')}`;
  if(page==='laporan'){const d=new Date(bulan+'-01T00:00'),enam=[...Array(6)].map((_,i)=>{const m=new Date(d.getFullYear(),d.getMonth()-i,1);return [m.toLocaleDateString('id-ID',{month:'long',year:'numeric'}),sum(tx.filter(t=>t.tanggal.startsWith(hari(m).slice(0,7))))]});
    const max=Math.max(1,...enam.map(x=>x[1])),beda=enam[0][1]-enam[1][1];
    h=pil+total('Total pengeluaran')+`<p>${!enam[1][1]?'Belum ada data bulan sebelumnya untuk dibandingkan.':beda?`${beda>0?'Naik':'Turun'} ${rp(Math.abs(beda))} dibanding ${enam[1][0]}.`:'Sama dengan bulan sebelumnya.'}</p><h2>Per kategori</h2>${perKat(bln)}<h2>6 bulan terakhir</h2>`+
    enam.map(([n,v])=>`<div class="row"><div>${n}<div class="bar" style="width:${v/max*100}%"></div></div><b>${rp(v)}</b></div>`).join('')+`<button class="primary" data-a="csv">Ekspor semua pengeluaran (CSV)</button><h2>Riwayat</h2>${list(bln,rTx,'Kosong.')}`}
  main.innerHTML=h;
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.page===page));
}
const rStok=s=>row(s.nama,[s.jumlah,s.satuan].filter(Boolean).join(' ')||s.kategori,`<select data-stok="${s.id}" class="${s.status}" aria-label="Status ${esc(s.nama)}">${Object.entries(STATUS).map(([k,v])=>`<option value="${k}" ${k===s.status?'selected':''}>${v}</option>`).join('')}</select>`,'stok',s.id);

function unduh(nama,isi,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([isi],{type}));a.download=nama;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
async function csv(){const q=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  const r=(await all('tx')).map(t=>[t.tanggal,t.nama,t.kategori,t.nominal,t.catatan,t.barang].map(q).join(';'));
  unduh(`sehari-pengeluaran-${hari()}.csv`,'\ufeff'+['Tanggal;Nama;Kategori;Nominal;Catatan;Barang',...r].join('\r\n'),'text/csv')}
async function backup(){const p=await get('profil','saya')||{id:'saya'};await put('profil',{...p,backup:hari()});
  const data={};for(const s of STORES)data[s]=await all(s);unduh(`sehari-backup-${hari()}.json`,JSON.stringify({app:'SEHARI',versi:1,data}),'application/json');render()}
async function restore(file){try{const j=JSON.parse(await file.text());
  if(j.app!=='SEHARI'||!STORES.every(s=>Array.isArray(j.data?.[s])&&j.data[s].every(v=>typeof v.id==='string'&&/^[\w-]+$/.test(v.id))))throw 0;
  if(!confirm('Semua data sekarang akan DIGANTI dengan isi backup. Lanjutkan?'))return;
  await replaceAll(j.data);dlg.close();await render();toast('Data berhasil dipulihkan')}catch{toast('File backup tidak valid. Data tidak diubah.')}}
async function profil(){const p=await get('profil','saya')||{};
  form('Profil dan pengaturan',inp('Nama','nama',p.nama)+inp('Nomor HP (opsional)','hp',p.hp,'type="tel"')+area('Tentang saya (opsional)','info',p.info),d=>put('profil',{...p,...d,id:'saya'}));
  dlg.insertAdjacentHTML('beforeend','<h2>Data</h2><button id="bk" class="primary">Backup ke file</button><label>Pulihkan dari file backup<input type="file" id="rs" accept=".json,application/json"></label><button id="wipe" class="danger">Hapus seluruh data</button>');
  $('#bk').onclick=backup;$('#rs').onchange=e=>e.target.files[0]&&restore(e.target.files[0]);
  $('#wipe').onclick=async()=>{if(confirm('Hapus SELURUH data? Tidak bisa dibatalkan.')){await replaceAll({});await isiAwal();dlg.close();render();toast('Semua data dihapus')}}}
async function isiAwal(){if(await get('profil','awal'))return;
  await run(['stok','profil'],'readwrite',t=>{AWAL.forEach((g,i)=>g.split(',').forEach(nama=>t.objectStore('stok').put({id:uid(),nama,kategori:KAT.stok[i],status:'ada'})));t.objectStore('profil').put({id:'awal'})})}

document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.page){page=b.dataset.page;await render();scrollTo(0,0)}
  if(b.id==='profil')profil();
  const {a,id}=b.dataset;if(!a)return;
  if(a==='tx')formTx(id?await get('tx',id):{});
  if(a==='stok')formStok(id?await get('stok',id):{});
  if(a==='tagihan')formTagihan(id?await get('tagihan',id):{});
  if(a==='bayar'){const x=await get('tagihan',id);await put('tagihan',{...x,lunas:!x.lunas});render()}
  if(a==='katTx')katBaru('tx');if(a==='katStok')katBaru('stok');if(a==='csv')csv()});
main.addEventListener('change',async e=>{const id=e.target.dataset.stok;
  if(id){await put('stok',{...await get('stok',id),status:e.target.value});render()}
  if(e.target.id==='bulan'&&e.target.value){bulan=e.target.value;render()}});
openDB().then(async()=>{await isiAwal();await render();navigator.storage?.persist?.();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>toast('Mode offline gagal disiapkan'))})
  .catch(()=>main.textContent='Penyimpanan tidak bisa dibuka. Gunakan Chrome biasa, bukan mode penyamaran.');
