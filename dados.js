/* WorkFlow — dados.js
   Onde os dados vivem neste dispositivo e as cópias de segurança.
   Desde workflow-v7 os dados ficam no IndexedDB (base "workflow", loja "kv", chave "db", texto JSON), que aguenta centenas de MB;
   antes ficavam no localStorage "wf.db" (5–10 MB). Ao arrancar, se ainda houver "wf.db", é copiado para o IndexedDB, confirmado e só depois apagado.
   Se o IndexedDB não funcionar neste navegador, continua a usar o localStorage.
   guardar/restaurar num ficheiro, cópia automática numa pasta (computador, Chrome/Edge) e lembretes no telemóvel. */
'use strict';

const DB_CHAVE = 'wf.db';
// DB = {v, modo:'chefe'|'equipa'|null,
//   chefe:  plano, chefes:[{id,nome,pinHash,sal}], catalogo, recebidos:[{em, nome, pessoa, resumo}], envios:[{em, rev}],
//   equipa: base (plano recebido), colegas (registos partilhados por colegas: só para ver, nunca vão no envio), baseInfo {rev, enviadoEm, abertoEm}, pessoa (id), pins {pessoaId:{hash,sal}}, entradas:[], timers {tarefaId: iso}, ultimoEnvio,
//   ambos:  vistas (ids de notas já vistas), ultimaCopia}
function dbVazia() { return {v: 1, modo: null, vistas: [], ultimaCopia: null}; }
let DB = dbVazia();
const ARMAZ = {idb: false, fila: Promise.resolve(), uso: 0};   // uso = fração do espaço do navegador já ocupada (0 a 1)
async function carregarDB() {
  let texto = null;
  try {
    texto = await idbGet('db');
    ARMAZ.idb = true;
    const velho = localStorage.getItem(DB_CHAVE);
    if (texto == null && velho != null) {   // migração do localStorage para o IndexedDB
      await idbSet('db', velho);
      if (await idbGet('db') === velho) { localStorage.removeItem(DB_CHAVE); texto = velho; }
      else { ARMAZ.idb = false; texto = velho; }
    } else if (texto != null && velho === texto) localStorage.removeItem(DB_CHAVE);   // migração interrompida a meio: a cópia antiga é igual, já não faz falta
  } catch (e) { ARMAZ.idb = false; }
  if (!ARMAZ.idb) { try { texto = localStorage.getItem(DB_CHAVE); } catch (e) { texto = null; } }
  try { DB = texto ? Object.assign(dbVazia(), JSON.parse(texto)) : dbVazia(); }
  catch (e) { DB = dbVazia(); DB._erroLeitura = true; }
  if (migrarDB()) gravarDB();
}
// acerta dados de versões antigas (sem mudar o que se vê); devolve true se mudou alguma coisa
function migrarDB() {
  let n = 0;
  if (DB.plano) n += migrarCampos(DB.plano);
  if (DB.base) n += migrarCampos(DB.base);
  return n > 0;
}
// grava em segundo plano, por ordem (a última gravação ganha)
function gravarDB() {
  const texto = JSON.stringify(DB);
  if (!ARMAZ.idb) {
    try { localStorage.setItem(DB_CHAVE, texto); return true; }
    catch (e) { toast(MSG_CHEIO()); return false; }
  }
  ARMAZ.fila = ARMAZ.fila.then(() => idbSet('db', texto)).then(ok => { if (!ok) toast(MSG_CHEIO()); }).catch(() => toast(MSG_CHEIO()));
  return true;
}
let _planoVistoCache = null;
function salvar() {
  _planoVistoCache = null;
  const ok = gravarDB();
  if (ok) agendarCopiaAuto();
  return ok;
}
const MSG_CHEIO = () => 'Não foi possível guardar: o espaço deste dispositivo está cheio. Guarde uma cópia de segurança já' +
  (DB.modo === 'chefe' ? ' e arquive IPOs antigas (Cópias e Excel).' : ' e fale com o chefe.');
async function espacoUsado() {
  try { const e = await navigator.storage.estimate(); return {usado: e.usage || 0, total: e.quota || 0}; } catch (e) { return null; }
}
// mede o espaço ocupado (ao arrancar e depois de arquivar); devolve a fração
async function medirEspaco() {
  const e = await espacoUsado();
  ARMAZ.uso = e && e.total ? e.usado / e.total : 0;
  return ARMAZ.uso;
}
// aviso quando o espaço passa dos 80%
function avisoEspaco() {
  if (ARMAZ.uso < 0.8) return null;
  const pct = Math.round(ARMAZ.uso * 100);
  if (DB.modo === 'chefe') return h('div', {class: 'banner', 'data-aviso': 'espaco'}, h('span', {class: 'spacer'}, `O espaço para os dados está quase cheio (${pct}%). Arquive as IPOs fechadas antigas.`),
    btn('btn sm', 'Arquivar', () => go('dados')));
  return h('div', {class: 'banner', 'data-aviso': 'espaco'}, h('span', {class: 'spacer'}, `O espaço da app neste telemóvel está quase cheio (${pct}%). Guarda uma cópia e avisa o chefe.`),
    btn('btn sm', 'Guardar', () => { guardarCopia(); render(); }));
}
// o plano que este dispositivo mostra
function planoAtual() {
  if (DB.modo === 'chefe') return DB.plano;
  if (DB.modo === 'equipa' && DB.base) { if (!_planoVistoCache) _planoVistoCache = planoComEntradas(DB.base, [...(DB.colegas || []), ...(DB.entradas || [])]); return _planoVistoCache; }
  return null;
}
function pedirArmazenamentoPersistente() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* sem suporte */ } }

/* ---------- cópia num ficheiro ---------- */
function guardarCopia() {
  DB.ultimaCopia = agora(); salvar();
  descarregar(`workflow_copia_${horaFicheiro()}.json`, JSON.stringify(ficheiroCopia(DB)));
  toast('Cópia de segurança guardada (nas Transferências).');
}
async function restaurarCopia() {
  const fs = await escolherFicheiros(false); if (!fs.length) return false;
  const r = lerFicheiro(fs[0].texto);
  if (r.erro || r.tipo !== 'copia') { toast(r.erro || 'Este ficheiro não é uma cópia de segurança. (Para planos ou trabalho use "Envios".)'); return false; }
  const d = r.dados.db;
  const ok = await ask({title: 'Restaurar esta cópia?', text: `Cópia de ${dataHora(r.dados.criadoEm)}.\nTudo o que está agora neste dispositivo é substituído pelo que está na cópia.`, ok: 'Restaurar', danger: true});
  if (!ok) return false;
  DB = Object.assign(dbVazia(), d); migrarDB(); salvar();
  sessionStorage.removeItem('wf.chefe');
  toast('Cópia restaurada.');
  return true;
}
function precisaLembrarCopia() {
  if (!DB.modo) return false;
  if (DB.modo === 'equipa' && !(DB.entradas || []).some(e => !e._env)) return false;
  const ult = DB.ultimaCopia ? Date.parse(DB.ultimaCopia) : 0;
  return Date.now() - ult > 2 * 86400000 && !COPIA_AUTO.ativa;
}

/* ---------- cópia automática numa pasta (Chrome/Edge no computador) ---------- */
const COPIA_AUTO = {suportada: typeof window !== 'undefined' && 'showDirectoryPicker' in window, pasta: null, ativa: false, precisaPermissao: false, timer: null, erro: ''};
let _idb = null;
function idb() {
  if (!_idb) _idb = new Promise((res, rej) => { const r = indexedDB.open('workflow', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })
    .catch(e => { _idb = null; throw e; });
  return _idb;
}
async function idbGet(k) { const d = await idb(); return new Promise(res => { const t = d.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => res(t.result); t.onerror = () => res(null); }); }
async function idbSet(k, v) { const d = await idb(); return new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(true); t.onerror = () => res(false); }); }
async function iniciarCopiaAuto() {
  if (!COPIA_AUTO.suportada) return;
  try {
    COPIA_AUTO.pasta = await idbGet('pasta');
    if (!COPIA_AUTO.pasta) return;
    const perm = await COPIA_AUTO.pasta.queryPermission({mode: 'readwrite'});
    COPIA_AUTO.ativa = perm === 'granted'; COPIA_AUTO.precisaPermissao = perm !== 'granted';
  } catch (e) { COPIA_AUTO.erro = String(e.message || e); }
}
async function escolherPastaCopias() {
  try {
    const hd = await window.showDirectoryPicker({id: 'workflow-copias', mode: 'readwrite'});
    await idbSet('pasta', hd);
    COPIA_AUTO.pasta = hd; COPIA_AUTO.ativa = true; COPIA_AUTO.precisaPermissao = false;
    await gravarCopiaAuto();
    toast(`Cópias automáticas na pasta "${hd.name}".`);
  } catch (e) { if (e.name !== 'AbortError') toast('Não foi possível usar essa pasta.'); }
}
async function retomarCopiaAuto() {
  if (!COPIA_AUTO.pasta) return;
  try { const p = await COPIA_AUTO.pasta.requestPermission({mode: 'readwrite'}); COPIA_AUTO.ativa = p === 'granted'; COPIA_AUTO.precisaPermissao = p !== 'granted'; if (COPIA_AUTO.ativa) await gravarCopiaAuto(); }
  catch (e) { toast('Não foi possível retomar as cópias automáticas.'); }
}
async function desligarCopiaAuto() { await idbSet('pasta', null); COPIA_AUTO.pasta = null; COPIA_AUTO.ativa = false; COPIA_AUTO.precisaPermissao = false; }
function agendarCopiaAuto() {
  if (!COPIA_AUTO.ativa || !DB.modo) return;
  clearTimeout(COPIA_AUTO.timer);
  COPIA_AUTO.timer = setTimeout(gravarCopiaAuto, 3000);
}
async function gravarCopiaAuto() {
  const hd = COPIA_AUTO.pasta; if (!hd || !COPIA_AUTO.ativa) return;
  try {
    const nome = `workflow_copia_${horaFicheiro()}.json`;
    const fh = await hd.getFileHandle(nome, {create: true});
    const w = await fh.createWritable(); await w.write(JSON.stringify(ficheiroCopia(DB))); await w.close();
    DB.ultimaCopia = agora();
    gravarDB();
    const nomes = [];
    for await (const [n, x] of hd.entries()) if (x.kind === 'file' && /^workflow_copia_.*\.json$/.test(n)) nomes.push(n);
    nomes.sort();
    for (const n of nomes.slice(0, Math.max(0, nomes.length - 10))) await hd.removeEntry(n);
    COPIA_AUTO.erro = '';
  } catch (e) { COPIA_AUTO.erro = String(e.message || e); COPIA_AUTO.ativa = false; COPIA_AUTO.precisaPermissao = true; }
}
