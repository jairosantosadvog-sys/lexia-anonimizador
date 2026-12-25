(function(){
'use strict';
const E = window.LexiaEngine;
const $ = s => document.querySelector(s);
const state = { files: [], manual: [], result: null, keyId: null, stamp: null, srcNames: [], currentKey: null,
  restoredText: '', keys: [], keyLoaded: null, view: 'all', copied: false, folderKeys: [], selTag: null, ignored: new Set(), leakIgnored: new Set() };

/* ---------- utilidades ---------- */
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};
function esc(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function toast(msg, ms){ const t=$('#toast'); t.textContent=msg; t.classList.remove('hidden'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.add('hidden'), ms||2800); }
function download(name, data, type){ const b=new Blob([data],{type:type||'text/plain;charset=utf-8'}); const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();},500); }
async function copy(text){
  try { await navigator.clipboard.writeText(text); toast('Copiado.'); return true; }
  catch(e){ const ta=document.createElement('textarea'); ta.value=text; ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta); ta.select(); let ok=false; try{ok=document.execCommand('copy');}catch(_){} ta.remove(); toast(ok?'Copiado.':'Não foi possível copiar — selecione e copie manualmente.'); return ok; }
}
const pad = n => String(n).padStart(2,'0');
function stampNow(){ const d=new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+' '+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds()); }
const safeName = s => String(s||'texto').replace(/\.[A-Za-z0-9]{1,5}$/,'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().slice(0,80) || 'texto';

/* ---------- tema, abas, ajuda ---------- */
(function(){ const t = store.get('lexia.theme', null); if (t) document.documentElement.dataset.theme = t; })();
$('#themeBtn').onclick = () => {
  const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const nx = cur === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = nx; store.set('lexia.theme', nx);
};
function showTab(n){
  for (const i of [1,2]) { $('#tab'+i).setAttribute('aria-selected', i===n); $('#p'+i).classList.toggle('hidden', i!==n); }
  if (n===2) refreshKeys();
}
$('#tab1').onclick = () => showTab(1); $('#tab2').onclick = () => showTab(2);
$('#helpBtn').onclick = () => { $('#help').classList.remove('hidden'); $('#helpClose').focus(); };
$('#helpClose').onclick = () => $('#help').classList.add('hidden');
$('#help').addEventListener('click', e => { if (e.target.id === 'help') $('#help').classList.add('hidden'); });

/* ---------- preferências ---------- */
const prefs = Object.assign({ groups: {}, always: '', never: '', keepKeys: true, strict: true }, store.get('lexia.prefs', {}));
const gBox = $('#groups');
E.GROUPS.forEach(g => {
  const l = document.createElement('label'); const c = document.createElement('input'); c.type='checkbox'; c.dataset.g = g.id;
  c.checked = prefs.groups[g.id] === undefined ? !g.off : !!prefs.groups[g.id]; c.onchange = savePrefs;
  l.append(c, document.createTextNode(g.label)); gBox.append(l);
});
$('#always').value = prefs.always || ''; $('#never').value = prefs.never || '';
$('#keepKeys').checked = prefs.keepKeys !== false; $('#strict').checked = prefs.strict !== false; $('#strict').onchange = savePrefs;
['#always','#never'].forEach(s => $(s).oninput = savePrefs); $('#keepKeys').onchange = savePrefs;
function savePrefs(){
  const groups = {}; gBox.querySelectorAll('input').forEach(c => groups[c.dataset.g] = c.checked);
  prefs.keepKeys = $('#keepKeys').checked; prefs.strict = $('#strict').checked;
  store.set('lexia.prefs', { groups, always: $('#always').value, never: $('#never').value, keepKeys: prefs.keepKeys, strict: prefs.strict });
}
const lines = s => s.split(/\n/).map(x => x.trim()).filter(Boolean);
function settings(){
  const groups = {}; gBox.querySelectorAll('input').forEach(c => groups[c.dataset.g] = c.checked);
  return { groups, always: lines($('#always').value), never: lines($('#never').value), manual: state.manual, strict: $('#strict').checked };
}

/* ---------- leitura de arquivos ---------- */
let pdfWorkerURL = null;
function initPdf(){
  if (!window.pdfjsLib || pdfWorkerURL) return;
  pdfWorkerURL = URL.createObjectURL(new Blob([window.__PDF_WORKER__], { type: 'text/javascript' }));
  pdfjsLib.GlobalWorkerOptions.workerPort = new Worker(pdfWorkerURL);
}
let ocrWorker = null;
async function getOcrWorker(){
  if (ocrWorker) return ocrWorker;
  try {
  if (!window.Tesseract) {
    await new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'ocr/tesseract.min.js'; sc.onload = resolve; sc.onerror = reject;
      document.head.append(sc);
    });
  }
  ocrWorker = await Tesseract.createWorker('por', 1, {
    workerPath: 'ocr/worker.min.js',
    corePath: 'ocr/tesseract-core-lstm.wasm.js',
    langPath: 'ocr',
    gzip: true,
    cacheMethod: 'none'
  });
  return ocrWorker;
  } catch(e) {
    ocrWorker = null;
    const err = new Error('o motor de OCR local não carregou neste modo de abertura' + (location.protocol === 'file:' ? ' (arquivo aberto direto da pasta)' : '') + '. Use a versão web ou o executável do LexIA, ou faça OCR no NAPS2 e arraste a cópia pesquisável. Detalhe técnico: ' + String(e && e.message ? e.message : e).slice(0, 180));
    err.name = 'LexiaOcrLoad';
    throw err;
  }
}
async function ocrPage(page){
  const viewport = page.getViewport({ scale: 2 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width; canvas.height = viewport.height;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(canvas);
  return (data.text || '').trim();
}
function pageTextFrom(tc){
  let line = '', lastY = null, lastEnd = null, pageText = '';
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || 10;
    if (lastY !== null && Math.abs(y - lastY) > h * 0.5) { pageText += line.replace(/[ \t]+$/,'') + '\n'; line = ''; lastEnd = null; }
    else if (lastEnd !== null && x - lastEnd > h * 0.15 && !/^\s/.test(it.str) && !/\s$/.test(line)) line += ' ';
    line += it.str; lastY = y; lastEnd = x + (it.width || 0);
    if (it.hasEOL) { pageText += line.replace(/[ \t]+$/,'') + '\n'; line = ''; lastY = null; lastEnd = null; }
  }
  return pageText + line;
}
const cancelledError = () => { const e = new Error('Leitura cancelada.'); e.name = 'LexiaCancelled'; return e; };
async function readPdf(buf, hooks){
  hooks = hooks || {};
  const progress = hooks.onProgress || (() => {});
  const checkCancel = () => { if (hooks.isCancelled && hooks.isCancelled()) throw cancelledError(); };
  initPdf();
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true }).promise;
  const texts = new Array(doc.numPages).fill('');
  const scanned = [];
  for (let p = 1; p <= doc.numPages; p++) {
    checkCancel();
    progress('Lendo página ' + p + ' de ' + doc.numPages + '…');
    const page = await doc.getPage(p);
    texts[p - 1] = pageTextFrom(await page.getTextContent());
    if (texts[p - 1].replace(/\s/g,'').length < 15) scanned.push(p);
    page.cleanup();
  }
  let empty = 0, ocrPages = 0, ocrError = '';
  if (scanned.length) {
    const allScanned = scanned.length === doc.numPages;
    const proceed = hooks.confirmOcr ? await hooks.confirmOcr({ pages: doc.numPages, scannedPages: scanned.length, allScanned }) : true;
    checkCancel();
    if (!proceed) {
      const e = new Error('PDF digitalizado sem texto. No NAPS2 gratuito: Importar o PDF, ativar OCR em português, Salvar PDF com outro nome e arrastar a cópia pesquisável para o LexIA. Não envie documento de cliente para site de OCR online.');
      e.name = 'LexiaScannedPdf';
      throw e;
    }
    for (const p of scanned) {
      checkCancel();
      progress('OCR local na página ' + p + ' de ' + doc.numPages + '…');
      const page = await doc.getPage(p);
      try {
        const ocrText = await ocrPage(page);
        checkCancel();
        if (ocrText) { texts[p - 1] = ocrText; ocrPages++; } else empty++;
      } catch(e) {
        if ((e && e.name === 'LexiaCancelled') || (hooks.isCancelled && hooks.isCancelled())) { page.cleanup(); throw cancelledError(); }
        if (e && e.name === 'LexiaOcrLoad') {
          ocrError = e.message;
          empty += scanned.length - scanned.indexOf(p);
          page.cleanup();
          break;
        }
        if (!ocrError) ocrError = 'o OCR local falhou ao reconhecer uma página. Detalhe técnico: ' + String(e && e.message ? e.message : e).slice(0, 180);
        empty++;
      }
      page.cleanup();
    }
  }
  const out = texts.map(t => t.replace(/\n{3,}/g,'\n\n')).join('\n\n');
  return { text: out.trim(), pages: doc.numPages, emptyPages: empty, scannedPages: scanned.length, ocrPages, ocrError };
}
async function readDocx(buf){ const r = await mammoth.extractRawText({ arrayBuffer: buf }); return { text: r.value.trim() }; }
function decodeText(buf){
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch(e){ return new TextDecoder('windows-1252').decode(buf); }
}
async function readFile(f, hooks){
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  const buf = await f.arrayBuffer();
  if (ext === 'pdf') return await readPdf(buf, hooks);
  if (ext === 'docx') return await readDocx(buf);
  if (ext === 'rtf') return { text: E.rtfToText(new TextDecoder('windows-1252').decode(buf)) };
  if (ext === 'txt' || ext === 'md') return { text: decodeText(buf) };
  if (ext === 'doc') throw new Error('Word antigo (.doc): abra no Word e use "Salvar como" .docx.');
  throw new Error('Tipo de arquivo não suportado.');
}
function errMsg(name, e){
  const raw = String(e && (e.name + ' ' + e.message));
  if (/password/i.test(raw)) return name + ': PDF com senha — remova a senha antes.';
  if (/Invalid PDF|InvalidPDF/i.test(raw)) return name + ': PDF inválido ou corrompido.';
  if (e && (e.name === 'LexiaCancelled' || e.name === 'LexiaScannedPdf')) return name + ': ' + e.message;
  return name + ': ' + (e && e.message ? e.message : 'não foi possível ler o arquivo.');
}
async function addFiles(list){
  const msg = $('#readMsg');
  for (const f of Array.from(list)) {
    const token = { cancelled: false };
    const row = document.createElement('div'); row.className = 'note';
    const status = document.createElement('span');
    status.innerHTML = '<span class="spin"></span>Lendo ' + esc(f.name) + '…';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button'; cancelBtn.textContent = 'Cancelar leitura';
    cancelBtn.onclick = async () => {
      token.cancelled = true;
      status.textContent = 'Cancelando a leitura de ' + f.name + '…';
      cancelBtn.disabled = true;
      if (ocrWorker) { try { await ocrWorker.terminate(); } catch(e){} ocrWorker = null; }
    };
    row.append(status, document.createTextNode(' '), cancelBtn);
    msg.append(row);
    const hooks = {
      isCancelled: () => token.cancelled,
      onProgress: text => { status.innerHTML = '<span class="spin"></span>' + esc(f.name) + ' — ' + esc(text); },
      confirmOcr: info => new Promise(resolve => {
        row.className = 'alert err';
        status.textContent = f.name + ': ' + (info.allScanned
          ? 'este PDF é uma imagem digitalizada, sem texto (' + info.pages + ' página(s)).'
          : info.scannedPages + ' de ' + info.pages + ' página(s) parecem digitalizadas, sem texto.')
          + ' O LexIA pode fazer OCR local em português, página por página, e isso pode demorar em arquivo grande. Não envie documento de cliente para site de OCR online.';
        cancelBtn.remove();
        const goBtn = document.createElement('button');
        goBtn.type = 'button'; goBtn.textContent = 'Fazer OCR local agora';
        const napsBtn = document.createElement('button');
        napsBtn.type = 'button'; napsBtn.textContent = 'Cancelar e usar o NAPS2';
        const finish = value => { goBtn.remove(); napsBtn.remove(); row.className = 'note'; row.append(cancelBtn); resolve(value); };
        goBtn.onclick = () => finish(true);
        napsBtn.onclick = () => finish(false);
        row.append(document.createTextNode(' '), goBtn, document.createTextNode(' '), napsBtn);
        goBtn.focus();
      })
    };
    try {
      const r = await readFile(f, hooks);
      if (token.cancelled) throw cancelledError();
      let warn = '';
      if (r.ocrError) warn = 'PDF digitalizado sem texto: ' + r.ocrError;
      else if (r.emptyPages && r.emptyPages >= Math.max(1, Math.round((r.pages||1) * 0.5))) warn = 'Parece digitalizado e o OCR local não reconheceu texto: confira a qualidade da digitalização ou faça OCR no NAPS2 e tente com a cópia pesquisável.';
      else if (r.emptyPages) warn = r.emptyPages + ' página(s) sem texto (possível digitalização). Confira a qualidade da digitalização.';
      else if (r.ocrPages) warn = 'Texto obtido por OCR local em ' + r.ocrPages + ' página(s). Confira nomes, CPF, números e datas: OCR pode trocar letras.';
      if (!r.text || r.text.replace(/\s/g,'').length < 5) warn = warn || 'Nenhum texto encontrado neste arquivo.';
      state.files.push({ name: f.name, text: r.text || '', pages: r.pages, warn });
      row.remove();
    } catch (e) { row.className = 'alert err'; row.textContent = errMsg(f.name, e); }
  }
  renderFiles(); updateGo();
}
function renderFiles(){
  const ul = $('#fileList'); ul.innerHTML = '';
  state.files.forEach((f, i) => {
    const li = document.createElement('li');
    li.innerHTML = '<span class="n" title="' + esc(f.name) + '">📄 ' + esc(f.name) + '</span><small>' + (f.pages ? f.pages + ' pág. · ' : '') + f.text.length.toLocaleString('pt-BR') + ' car.</small>' + (f.warn ? '<span class="w" title="' + esc(f.warn) + '">⚠</span>' : '');
    const b = document.createElement('button'); b.type='button'; b.title='Remover'; b.setAttribute('aria-label','Remover ' + f.name); b.textContent='✕'; b.onclick = () => { state.files.splice(i,1); renderFiles(); updateGo(); };
    li.append(b); ul.append(li);
    if (f.warn) { const w = document.createElement('div'); w.className='alert err'; w.textContent = f.name + ': ' + f.warn; ul.append(w); }
  });
}
function sources(){
  const s = state.files.filter(f => f.text.trim()).map(f => ({ name: f.name, text: f.text }));
  const p = $('#pasted').value; if (p.trim()) s.push({ name: 'Texto colado', text: p });
  return s;
}
function updateGo(){ $('#goBtn').disabled = sources().length === 0; }
$('#pasted').oninput = updateGo;

const drop = $('#drop');
drop.onclick = () => $('#fileIn').click();
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fileIn').click(); } };
$('#fileIn').onchange = e => { addFiles(e.target.files); e.target.value=''; };
['dragenter','dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave','drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
window.addEventListener('dragover', e => e.preventDefault()); window.addEventListener('drop', e => e.preventDefault());

/* ---------- pasta de trabalho (File System Access API) ---------- */
const fsx = { dir: null, ok: false, supported: typeof window.showDirectoryPicker === 'function' };
const idb = {
  open(){ return new Promise((res, rej) => { const q = indexedDB.open('lexia', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  async get(k){ try { const d = await this.open(); return await new Promise(res => { const t = d.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(null); }); } catch(e){ return null; } },
  async set(k, v){ try { const d = await this.open(); return await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); } catch(e){ return false; } },
  async del(k){ try { const d = await this.open(); return await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); } catch(e){ return false; } }
};
function folderUI(){
  const box = $('#folderBox'), nm = $('#folderName');
  if (!fsx.supported) { nm.textContent = 'indisponível neste navegador (use Chrome ou Edge)'; $('#pickFolder').classList.add('hidden'); $('#forgetFolder').classList.add('hidden'); $('#saveRest').classList.add('hidden'); return; }
  nm.textContent = fsx.dir ? fsx.dir.name + (fsx.ok ? '' : ' — clique em ANONIMIZAR para reautorizar o acesso') : 'nenhuma escolhida';
  $('#forgetFolder').classList.toggle('hidden', !fsx.dir);
  $('#saveRest').classList.toggle('hidden', !(fsx.dir && fsx.ok));
}
async function ensureFolder(){
  const h = fsx.dir; if (!h || fsx.ok) return;
  try {
    let q = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
    if (q !== 'granted' && h.requestPermission) q = await h.requestPermission({ mode: 'readwrite' });
    fsx.ok = (q === 'granted');
  } catch(e){ fsx.ok = false; }
  folderUI();
}
$('#pickFolder').onclick = async () => {
  try {
    const h = await window.showDirectoryPicker({ mode: 'readwrite', id: 'lexia' });
    fsx.dir = h; fsx.ok = true; await idb.set('dir', h); folderUI(); toast('Pasta escolhida: ' + h.name);
    if (state.result) saveToFolder();
  } catch(e){ if (e && e.name !== 'AbortError') toast('Não foi possível abrir a pasta: ' + (e.message || e.name)); }
};
$('#forgetFolder').onclick = async () => { fsx.dir = null; fsx.ok = false; await idb.del('dir'); folderUI(); toast('Pasta esquecida.'); };
async function writeFile(dirH, name, data){
  const fh = await dirH.getFileHandle(name, { create: true });
  const w = await fh.createWritable(); await w.write(data); await w.close();
}
async function saveToFolder(){
  if (!fsx.dir || !fsx.ok || !state.result) return;
  try {
    const base = safeName(state.srcNames[0]) + (state.srcNames.length > 1 ? ' (+' + (state.srcNames.length - 1) + ')' : '');
    const a = await fsx.dir.getDirectoryHandle('Anonimizados', { create: true });
    await writeFile(a, state.stamp + ' - ' + base + '.md', fullText('all'));
    const k = await fsx.dir.getDirectoryHandle('Chaves', { create: true });
    await writeFile(k, state.stamp + ' - ' + base + '.chave.json', JSON.stringify(state.currentKey, null, 1));
    $('#folderMsg').textContent = 'Salvo em ' + fsx.dir.name + ' (Anonimizados e Chaves).';
  } catch(e){ $('#folderMsg').textContent = 'Não foi possível salvar na pasta: ' + (e.message || e.name); }
}
async function loadFolderKeys(){
  state.folderKeys = [];
  if (!fsx.dir || !fsx.ok) return;
  try {
    const kd = await fsx.dir.getDirectoryHandle('Chaves');
    for await (const [name, h] of kd.entries()) {
      if (h.kind !== 'file' || !/\.json$/i.test(name)) continue;
      try { const k = JSON.parse(await (await h.getFile()).text()); if (k && k.id && k.map) state.folderKeys.push(k); } catch(e){}
    }
  } catch(e){}
}
(async function initFolder(){
  if (!fsx.supported) { folderUI(); return; }
  const h = await idb.get('dir');
  if (h) { fsx.dir = h; try { fsx.ok = h.queryPermission ? (await h.queryPermission({ mode: 'readwrite' })) === 'granted' : true; } catch(e){ fsx.ok = false; } }
  folderUI();
})();

/* ---------- anonimizar ---------- */
const PROMPT = '[AVISO PARA A IA: os trechos entre colchetes, como [PESSOA_1], [CPF_1] ou [ENDERECO_1], substituem dados pessoais reais. Mantenha-os EXATAMENTE como estão, sem alterar, traduzir ou numerar de novo, em toda a sua resposta.]\n\n';
async function run(){
  const src = sources(); if (!src.length) return;
  await ensureFolder();
  const btn = $('#goBtn'), old = btn.textContent; btn.disabled = true; btn.textContent = 'Processando…';
  await new Promise(r => setTimeout(r, 30));
  let r; const t0 = performance.now();
  try { r = E.anonymize(src, settings()); }
  catch(e){ btn.textContent = old; updateGo(); toast('Erro ao processar: ' + (e && e.message)); return; }
  btn.textContent = old; updateGo();
  state.result = r; state.srcNames = src.map(s => s.name); state.selTag = null;
  if (state.view !== 'all' && state.view >= r.docs.length) state.view = 'all';
  render(r); saveKey(r, src); saveToFolder();
  $('#copyBtn').disabled = $('#dlTxt').disabled = leakList().length > 0;
  let m = Object.keys(r.map).length + ' dado(s) distinto(s) ocultado(s) em ' + Math.max(1, Math.round(performance.now() - t0)) + ' ms. Revise o texto.';
  if (state.copied) { m = 'Atenção: a numeração dos marcadores pode ter mudado. Copie o texto novamente antes de enviá-lo à IA.'; state.copied = false; }
  toast(m, state.copied ? 3000 : 6000);
}
$('#goBtn').onclick = run;

function viewDocs(){ const r = state.result; if (!r) return []; return state.view === 'all' ? r.docs.map((d, i) => [d, i]) : [[r.docs[state.view], state.view]]; }
function render(r){
  const out = $('#out'); const frag = document.createDocumentFragment();
  const sel = $('#docSel');
  if (r.docs.length > 1) {
    sel.classList.remove('hidden'); sel.innerHTML = '';
    const o0 = document.createElement('option'); o0.value = 'all'; o0.textContent = 'Todos os documentos (' + r.docs.length + ')'; sel.append(o0);
    r.docs.forEach((d, i) => { const o = document.createElement('option'); o.value = i; o.textContent = (i + 1) + ' — ' + d.name; sel.append(o); });
    sel.value = String(state.view);
  } else { sel.classList.add('hidden'); state.view = 'all'; }
  viewDocs().forEach(([d, i]) => {
    if (r.docs.length > 1) { const h = document.createElement('h3'); h.textContent = 'Documento ' + (i + 1); frag.append(h); }
    d.segments.forEach(s => {
      if (s.tag) { const m = document.createElement('mark'); m.className='t'; m.textContent = s.t; m.dataset.tag = s.tag; m.title = 'Clique para revisar'; frag.append(m); }
      else frag.append(document.createTextNode(s.t));
    });
  });
  out.innerHTML = ''; out.append(frag);
  const sum = $('#summary'); sum.innerHTML = '';
  Object.entries(r.counts).sort((a,b) => b[1]-a[1]).forEach(([c, n]) => {
    const el = document.createElement('span'); el.className='chip'; el.innerHTML = esc(E.CATS[c].label) + ' <b>' + n + '</b>'; sum.append(el);
  });
  if (!Object.keys(r.counts).length) sum.innerHTML = '<span class="note">Nada foi identificado para ocultar. Confira as caixas marcadas e a lista "Sempre ocultar".</span>';
  renderManual(); renderResidual(r); selInfo();
}
$('#docSel').onchange = e => { state.view = e.target.value === 'all' ? 'all' : +e.target.value; if (state.result) render(state.result); };
function residualList(){ return state.result ? (state.result.residual || []).filter(x => !state.ignored.has(E.normKey(x.word))) : []; }
function leakList(){ return state.result ? (state.result.leaks || []).filter(x => !state.leakIgnored.has(x.cat + '|' + E.normKey(x.value))) : []; }
function renderResidual(r){
  const box = $('#residual'); const list = residualList(); const leaks = leakList(); box.innerHTML = ''; $('#copyBtn').disabled = $('#dlTxt').disabled = leaks.length > 0;
  if (!list.length && !leaks.length) { box.className = 'resbox ok'; box.textContent = '✓ Escudo contra vazamento: nenhum possível vazamento encontrado e nenhuma palavra com cara de nome ficou visível. Mesmo assim, leia o texto inteiro antes de enviar.'; return; }
  box.className = 'resbox warn';
  if (leaks.length) {
    const lh = document.createElement('div');
    lh.innerHTML = '<b>🛡 ' + leaks.length + ' possível(is) vazamento(s):</b> ' + [...new Set(leaks.map(x => x.label))].join(', ') + '. "Ocultar" esconde todas as variações; "Manter" só se tiver certeza de que não é dado pessoal. Copiar fica bloqueado até limpar.';
    box.append(lh);
    const lwrap = document.createElement('div'); lwrap.className = 'chips';
    leaks.forEach(x => {
      const c = document.createElement('span'); c.className = 'chip'; c.title = x.reason + ' — …' + x.sample + '…';
      const w = document.createElement('b'); w.textContent = x.label + ': ' + x.value;
      const n = document.createElement('span'); n.textContent = ' ×' + x.count + ' (' + x.reason + ') ';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = 'Ocultar'; b.setAttribute('aria-label', 'Ocultar ' + x.value);
      b.onclick = () => { if (!state.manual.some(m => E.normKey(m) === E.normKey(x.value))) state.manual.push(x.value); run(); };
      const keep = document.createElement('button'); keep.type = 'button'; keep.textContent = 'Manter'; keep.title = 'Não é dado pessoal: manter visível'; keep.setAttribute('aria-label', 'Manter ' + x.value);
      keep.onclick = () => { state.leakIgnored.add(x.cat + '|' + E.normKey(x.value)); renderResidual(state.result); };
      c.append(w, n, b, keep); lwrap.append(c);
    });
    box.append(lwrap);
  }
  if (!list.length) return;
  const h = document.createElement('div'); h.innerHTML = '<b>⚠ ' + list.length + ' palavra(s) com cara de nome ainda visível(is).</b> Confira: se for nome de pessoa, clique em "ocultar"; se não for, clique em ✕ para ignorar.'; box.append(h);
  const wrap = document.createElement('div'); wrap.className = 'chips';
  list.forEach(x => {
    const c = document.createElement('span'); c.className = 'chip'; c.title = '…' + x.sample + '…';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = 'ocultar'; b.setAttribute('aria-label', 'Ocultar ' + x.word);
    b.onclick = () => { if (!state.manual.some(m => E.normKey(m) === E.normKey(x.word))) state.manual.push(x.word); run(); };
    const w = document.createElement('b'); w.textContent = x.word; const n = document.createElement('span'); n.textContent = ' ×' + x.count + ' ';
    const ig = document.createElement('button'); ig.type = 'button'; ig.textContent = '✕'; ig.title = 'Não é nome: ignorar'; ig.setAttribute('aria-label', 'Ignorar ' + x.word);
    ig.onclick = () => { state.ignored.add(E.normKey(x.word)); renderResidual(state.result); };
    c.append(w, n, b, ig); wrap.append(c);
  });
  box.append(wrap);
}
function confirmResidual(){
  const l = residualList(), leaks = leakList();
  if (leaks.length) {
    alert('Cópia bloqueada: ainda há ' + leaks.length + ' possível(is) vazamento(s) (' + leaks.slice(0, 4).map(x => x.value).join(', ') + ').\n\nClique em Ocultar nos itens reais, ou em Manter só se tiver certeza de que não é dado pessoal.');
    return false;
  }
  if (!l.length) return true;
  return confirm('Ainda há ' + l.length + ' palavra(s) com cara de nome visível(is) (ex.: ' + l.slice(0, 4).map(x => x.word).join(', ') + '). Copiar/baixar mesmo assim, assumindo o risco?\n\nCancelar = voltar e revisar.');
}
function fullText(view){
  const r = state.result; if (!r) return '';
  const docs = view === 'all' ? r.docs.map((d, i) => [d, i]) : viewDocs();
  let t = '';
  docs.forEach(([d, i], n) => { if (r.docs.length > 1) t += (n ? '\n\n' : '') + '### Documento ' + (i + 1) + '\n\n'; t += E.docToText(d); });
  return ($('#incPrompt').checked ? PROMPT : '') + t;
}
$('#copyBtn').onclick = async () => { if (!confirmResidual()) return; if (await copy(fullText('view'))) state.copied = true; };
$('#dlTxt').onclick = () => { if (!confirmResidual()) return; download('texto-anonimizado.md', fullText('view'), 'text/markdown;charset=utf-8'); state.copied = true; };
function renderManual(){
  const box = $('#manualChips'); box.innerHTML = '';
  state.manual.forEach((m, i) => {
    const c = document.createElement('span'); c.className='chip'; c.innerHTML = 'ocultar: <b>' + esc(m) + '</b>';
    const x = document.createElement('button'); x.type='button'; x.title='Desfazer'; x.setAttribute('aria-label','Desfazer ocultar ' + m); x.textContent='✕'; x.onclick = () => { state.manual.splice(i,1); run(); };
    c.append(x); box.append(c);
  });
}

/* seleção → ocultar */
const out = $('#out');
function selectedInOut(){
  const sel = getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return '';
  const rg = sel.getRangeAt(0); if (!out.contains(rg.commonAncestorContainer)) return '';
  return sel.toString().replace(/\s+/g, ' ').trim();
}
const TAG_RE = /^\[[A-Z]+_\d+\]$/;
function currentTag(){
  const t = selectedInOut(); if (TAG_RE.test(t) && state.result && state.result.byTag[t]) return t;
  return state.selTag;
}
function selInfo(){
  const info = $('#selInfo'), tg = currentTag();
  if (tg && state.result && state.result.byTag[tg]) { const b = state.result.byTag[tg]; info.innerHTML = 'Marcador selecionado: <b>' + esc(tg) + '</b> = <b>' + esc(b.value) + '</b> (' + b.count + 'x no texto). Clique em "Não ocultar este marcador" para deixá-lo visível.'; }
  else info.textContent = 'Ocultado sem necessidade? Clique no marcador amarelo e depois em "Não ocultar este marcador".';
  $('#unhideTag').disabled = !tg; $('#hideSel').disabled = selectedInOut().length < 2 || TAG_RE.test(selectedInOut());
}
document.addEventListener('selectionchange', selInfo);
$('#hideSel').onclick = () => {
  const t = selectedInOut();
  if (t.length < 2) { toast('Primeiro selecione, com o mouse, um trecho do texto que ficou visível.'); return; }
  if (/\[[A-Z]+_\d+\]/.test(t)) { toast('A seleção contém marcadores. Selecione só texto ainda visível.'); return; }
  if (!state.manual.some(x => E.normKey(x) === E.normKey(t))) state.manual.push(t);
  getSelection().removeAllRanges(); run();
};
$('#unhideTag').onclick = () => {
  const tg = currentTag(); const info = tg && state.result && state.result.byTag[tg];
  if (!info) { toast('Primeiro clique num marcador amarelo.'); return; }
  const cur = lines($('#never').value); if (!cur.some(x => E.normKey(x) === E.normKey(info.value))) cur.push(info.value);
  $('#never').value = cur.join('\n'); savePrefs();
  state.manual = state.manual.filter(x => E.normKey(x) !== E.normKey(info.value));
  state.selTag = null; getSelection().removeAllRanges(); run();
};
out.addEventListener('click', e => {
  const m = e.target.closest('mark.t');
  out.querySelectorAll('mark.t.sel').forEach(x => x.classList.remove('sel'));
  if (!m) { state.selTag = null; selInfo(); return; }
  state.selTag = m.dataset.tag; out.querySelectorAll('mark.t').forEach(x => { if (x.dataset.tag === state.selTag) x.classList.add('sel'); });
  getSelection().removeAllRanges(); selInfo();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#help').classList.add('hidden'); });

$('#clearBtn').onclick = () => {
  if ((state.result || state.files.length || $('#pasted').value) && !confirm('Limpar documentos, texto e resultado desta tela? (As chaves salvas não são apagadas.)')) return;
  state.files = []; state.manual = []; state.selTag = null; state.ignored = new Set(); state.leakIgnored = new Set(); $('#residual').classList.add('hidden'); state.result = null; state.keyId = null; state.stamp = null; state.view = 'all'; state.copied = false; state.srcNames = [];
  $('#pasted').value = ''; renderFiles(); updateGo(); $('#readMsg').innerHTML = ''; $('#docSel').classList.add('hidden');
  out.innerHTML = '<span class="ph">O texto anonimizado aparece aqui, com tudo o que foi ocultado destacado em amarelo.</span>';
  $('#summary').innerHTML = ''; $('#manualChips').innerHTML = ''; $('#keybox').classList.add('hidden'); $('#folderMsg').textContent = '';
  $('#copyBtn').disabled = $('#dlTxt').disabled = true;
};

/* ---------- chaves ---------- */
function newId(){ return 'LX-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2,5).toUpperCase(); }
function saveKey(r, src){
  if (!state.keyId) { state.keyId = newId(); state.stamp = stampNow(); }
  const label = safeName(src[0].name) + (src.length > 1 ? ' (+' + (src.length - 1) + ')' : '');
  const key = { id: state.keyId, ts: Date.now(), docs: src.length, label, map: r.map, v: 1 };
  state.currentKey = key;
  let ok = false;
  if (prefs.keepKeys !== false) {
    let keys = store.get('lexia.keys', []).filter(k => k.id !== key.id);
    keys.unshift(key); ok = store.set('lexia.keys', keys.slice(0, 30));
  }
  $('#keybox').classList.remove('hidden');
  $('#keyId').textContent = 'ID ' + key.id + (prefs.keepKeys === false ? ' — não guardada no navegador: baixe o arquivo da chave!' : (ok ? '' : ' — não foi possível guardar no navegador: baixe o arquivo da chave!'));
}
$('#dlKey').onclick = () => { if (state.currentKey) download('chave-lexia-' + state.currentKey.id + '.json', JSON.stringify(state.currentKey, null, 1), 'application/json'); };

async function refreshKeys(){
  await loadFolderKeys();
  const all = new Map();
  [].concat(state.folderKeys, store.get('lexia.keys', []), state.keyLoaded ? [state.keyLoaded] : []).forEach(k => { if (k && k.id && k.map && !all.has(k.id)) all.set(k.id, k); });
  state.keys = Array.from(all.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const sel = $('#keySel'); const prev = sel.value; sel.innerHTML = '';
  state.keys.forEach(k => {
    const o = document.createElement('option'); o.value = k.id;
    o.textContent = new Date(k.ts).toLocaleString('pt-BR') + (k.label ? ' — ' + k.label : '') + ' · ' + Object.keys(k.map).length + ' marcadores' + (k.id === state.keyId ? ' (atual)' : '');
    sel.append(o);
  });
  if (prev && state.keys.some(k => k.id === prev)) sel.value = prev;
  $('#keyInfo').textContent = state.keys.length ? '' : 'Nenhuma chave neste navegador — carregue o arquivo da chave.';
  updateRest();
}
$('#loadKey').onclick = () => $('#keyFile').click();
$('#keyFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value=''; if (!f) return;
  try {
    const k = JSON.parse(await f.text());
    if (!k || typeof k.map !== 'object' || !k.id) throw new Error('x');
    state.keyLoaded = k; await refreshKeys(); $('#keySel').value = k.id; toast('Chave carregada.');
  } catch (err) { toast('Arquivo de chave inválido.'); }
};
$('#wipeKeys').onclick = () => {
  if (!confirm('Apagar TODAS as chaves guardadas neste navegador? Sem a chave não é possível restaurar o documento (a menos que você tenha o arquivo da chave baixado ou salvo na pasta).')) return;
  store.del('lexia.keys'); state.keyLoaded = null; refreshKeys(); toast('Chaves do navegador apagadas.');
};
function updateRest(){ $('#restBtn').disabled = !($('#keySel').value && $('#aiText').value.trim()); }
$('#aiText').oninput = updateRest; $('#keySel').onchange = updateRest;

/* resposta da IA: abrir/soltar arquivo */
async function loadAiFile(f){
  try { const r = await readFile(f); $('#aiText').value = r.text; updateRest(); toast('Arquivo carregado: ' + f.name); }
  catch(e){ toast(errMsg(f.name, e), 4500); }
}
$('#openAi').onclick = () => $('#aiFile').click();
$('#aiFile').onchange = e => { const f = e.target.files[0]; e.target.value=''; if (f) loadAiFile(f); };
const ai = $('#aiText');
['dragenter','dragover'].forEach(ev => ai.addEventListener(ev, e => { e.preventDefault(); ai.classList.add('over'); }));
['dragleave','drop'].forEach(ev => ai.addEventListener(ev, e => { e.preventDefault(); ai.classList.remove('over'); }));
ai.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) loadAiFile(f); });

/* ---------- restaurar ---------- */
$('#restBtn').onclick = () => {
  const key = state.keys.find(k => k.id === $('#keySel').value); if (!key) return;
  const r = E.restore($('#aiText').value, key.map);
  const o = $('#restOut'); const frag = document.createDocumentFragment(); let plain = '';
  r.segments.forEach(s => {
    plain += s.t;
    if (s.restored) { const m = document.createElement('mark'); m.className='r'; m.textContent = s.t; m.title = s.tag; frag.append(m); }
    else if (s.unknown) { const m = document.createElement('mark'); m.className='u'; m.textContent = s.t; m.title = 'Marcador não reconhecido nesta chave'; frag.append(m); }
    else frag.append(document.createTextNode(s.t));
  });
  o.innerHTML = ''; o.append(frag); state.restoredText = plain; state.restoredLabel = key.label || 'minuta';
  const msg = $('#restMsg'); msg.innerHTML = '';
  const a = document.createElement('div'); a.className = r.used ? 'alert ok' : 'alert err';
  a.textContent = r.used ? r.used + ' marcador(es) distinto(s) restaurado(s).' : 'Nenhum marcador desta chave foi encontrado no texto. Confira se escolheu a chave certa.';
  msg.append(a);
  if (r.unknown.length) { const u = document.createElement('div'); u.className='alert err'; u.textContent = 'Marcadores não reconhecidos (destacados em vermelho): ' + r.unknown.join(', ') + '. Corrija-os no quadro da esquerda e restaure de novo.'; msg.append(u); }
  if (r.used && r.notUsed.length) { const n = document.createElement('div'); n.className='note'; n.textContent = r.notUsed.length + ' marcador(es) da chave não apareceram na resposta da IA.'; msg.append(n); }
  $('#copyRest').disabled = $('#dlRestTxt').disabled = $('#dlRestDoc').disabled = $('#saveRest').disabled = false;
};
$('#copyRest').onclick = () => copy(state.restoredText);
$('#dlRestTxt').onclick = () => download('minuta-restaurada.txt', state.restoredText);

/* .docx real (zip sem compressão) */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b){ let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files){
  const enc = new TextEncoder(); const chunks = []; const central = []; let off = 0;
  const u16 = v => [v & 255, (v >> 8) & 255], u32 = v => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
  for (const f of files) {
    const name = enc.encode(f.name), data = enc.encode(f.data), crc = crc32(data);
    const lh = new Uint8Array([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0)));
    chunks.push(lh, name, data);
    central.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), name);
    off += lh.length + name.length + data.length;
  }
  let cdSize = 0; central.forEach(c => cdSize += c.length);
  const eocd = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdSize), u32(off), u16(0)));
  return new Blob(chunks.concat(central, [eocd]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
function buildDocx(text){
  const x = s => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rpr = '<w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/></w:rPr>';
  const body = text.split(/\r?\n/).map(l => l.trim() === '' ? '<w:p/>' : '<w:p><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr><w:r>' + rpr + '<w:t xml:space="preserve">' + x(l) + '</w:t></w:r></w:p>').join('');
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zipStore([
    { name: '[Content_Types].xml', data: H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>' },
    { name: '_rels/.rels', data: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
    { name: 'word/document.xml', data: H + '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1701" w:bottom="1417" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>' }
  ]);
}
$('#dlRestDoc').onclick = () => download('minuta-restaurada.docx', buildDocx(state.restoredText));
$('#saveRest').onclick = async () => {
  await ensureFolder(); if (!fsx.dir || !fsx.ok) { toast('Escolha a pasta de trabalho na aba 1.'); return; }
  try {
    const d = await fsx.dir.getDirectoryHandle('Restaurados', { create: true });
    await writeFile(d, stampNow() + ' - ' + safeName(state.restoredLabel) + '.docx', buildDocx(state.restoredText));
    toast('Minuta salva em ' + fsx.dir.name + ' › Restaurados.');
  } catch(e){ toast('Não foi possível salvar: ' + (e.message || e.name)); }
};

window.__lexia = { state, run, addFiles, buildDocx, fsx, refreshKeys };
selInfo(); updateGo();
})();
