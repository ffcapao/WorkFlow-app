/* WorkFlow — base.js
   Peças de montar a interface: h() e svg(), ícones, avisos (toast), folhas (openSheet), perguntas (ask, askText, choose),
   PIN, descarregar e abrir ficheiros. Um botão é sempre um <button> (já traz a animação ao tocar). */
'use strict';

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) { if (kid == null || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return el;
}
function btn(cls, label, onclick, extra) { return h('button', Object.assign({class: cls, type: 'button', onclick}, extra || {}), label); }
const svg = (inner, size = 20) => { const w = h('span'); w.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`; return w.firstChild; };
const ICON = {
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  team: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2A5 5 0 0 1 21 19"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  swap: '<path d="M7 4v14M3 14l4 4 4-4M17 20V6M13 10l4-4 4 4"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  chev: '<path d="M9 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  note: '<path d="M4 5h16v11H8l-4 4z"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  dots: '<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
  up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  excel: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l8 8M16 8l-8 8"/>'
};
const CK = '<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="3.2"/>';
const fmt = n => Number(n || 0).toLocaleString('pt-PT');
function quando(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  const hoje = new Date(), ont = new Date(); ont.setDate(hoje.getDate() - 1);
  const hm = d.toLocaleTimeString('pt-PT', {hour: '2-digit', minute: '2-digit'});
  if (d.toDateString() === hoje.toDateString()) return `hoje ${hm}`;
  if (d.toDateString() === ont.toDateString()) return `ontem ${hm}`;
  return `${d.toLocaleDateString('pt-PT', {day: 'numeric', month: 'short'})} ${hm}`;
}
function hojeISO() { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
function horaFicheiro() { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${hojeISO()}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; }
const estadoTag = (id, curto) => h('span', {class: 'st ' + id}, curto ? ESTADOS.find(e => e.id === id).curto : ESTADO_NOME[id]);
// iniciais de um nome ("Tiago Silva" → "TS") e a bolinha com elas na cor da equipa
function iniciais(nome) { const ps = String(nome || '?').trim().split(/\s+/); return ((ps[0] || '?')[0] + (ps.length > 1 ? ps[ps.length - 1][0] : (ps[0][1] || ''))).toUpperCase(); }
function avatar(nome, cor, cls) { return h('span', {class: 'av ' + (cls || ''), style: `--c:${cor || 'var(--mu)'}`, 'aria-hidden': 'true'}, iniciais(nome)); }
function equipaPill(eq, txt, estado) { return h('span', {class: 'tp ' + (estado || ''), style: `--c:${eq ? eq.cor : '#888'}`}, eq ? eq.nome : '?', txt != null && txt !== '' ? h('i', null, txt) : null); }
// Abertas · Fechadas · Todas (com contagens); f.ver guarda a escolha
function chipsVer(f, peds) {
  const nf = peds.filter(x => x.estadoIpo === 'fechada').length;
  return [['abertas', 'Abertas', peds.length - nf], ['fechadas', 'Fechadas', nf], ['todas', 'Todas', peds.length]]
    .map(([k, l, n]) => btn('chip' + ((f.ver || 'abertas') === k ? ' on' : ''), `${l} (${n})`, () => { f.ver = k; render(); }, {'data-ver': k}));
}
const passaVer = (f, ped) => (f.ver || 'abertas') === 'todas' || ((f.ver || 'abertas') === 'fechadas') === (ped.estadoIpo === 'fechada');
function barra(pct, estado) { return h('div', {class: 'bar ' + (estado || '')}, h('i', {style: `width:${Math.max(0, Math.min(100, pct))}%`})); }

/* ---------- avisos e folhas ---------- */
let toastTimer = null;
function toast(msg, action) {
  const t = document.getElementById('toast');
  t.replaceChildren(h('span', null, msg));
  if (action) t.append(btn('', action.label, () => { clearTimeout(toastTimer); t.hidden = true; action.fn(); }));
  t.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 7000 : 4200);
}
function openSheet(content, onClose) {
  const host = document.getElementById('sheets');
  const back = h('div', {class: 'backdrop'});
  const sheet = h('div', {class: 'sheet', role: 'dialog', 'aria-modal': 'true'}, h('div', {class: 'grab', 'aria-hidden': 'true'}), content);
  back.append(sheet);
  let closed = false;
  const close = () => { if (closed) return; closed = true; document.removeEventListener('keydown', onKey); back.remove(); document.documentElement.style.overflow = host.children.length ? 'hidden' : ''; if (onClose) onClose(); };
  const onKey = e => { if (e.key === 'Escape' && host.lastChild === back) close(); };
  back.addEventListener('click', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  host.append(back); document.documentElement.style.overflow = 'hidden';
  return close;
}
function ask({title, text, ok = 'Confirmar', no = 'Cancelar', danger = false}) {
  return new Promise(res => {
    let v = false;
    const close = openSheet([h('h3', null, title), text ? h('div', {class: 'sub', style: 'white-space:pre-line;font-size:14px'}, text) : null,
      h('div', {class: 'row'}, btn('btn g', no, () => close()), btn('btn ' + (danger ? 'red' : ''), ok, () => { v = true; close(); }))], () => res(v));
  });
}
function askText({title, sub, value = '', placeholder = '', ok = 'Guardar', area = false, type = 'text'}) {
  return new Promise(res => {
    let v = null;
    const input = h(area ? 'textarea' : 'input', {class: 'in', type: area ? null : type, autocomplete: 'off', placeholder, 'aria-label': title, value});
    const go = () => { v = input.value; close(); };
    if (!area) input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    const close = openSheet([h('div', null, h('h3', null, title), sub ? h('div', {class: 'sub'}, sub) : null), input,
      h('div', {class: 'row'}, btn('btn g', 'Cancelar', () => close()), btn('btn', ok, go))], () => res(v));
    setTimeout(() => { if (matchMedia('(min-width:900px)').matches) input.focus(); }, 50);
  });
}
function choose(title, sub, options) {
  return new Promise(res => {
    let v;
    const close = openSheet([h('div', null, h('h3', null, title), sub ? h('div', {class: 'sub'}, sub) : null),
      ...options.map(o => h('button', {class: 'opt', type: 'button', onclick: () => { v = o.value; close(); }}, o.label, o.sub ? h('small', null, o.sub) : null)),
      btn('btn g block', 'Cancelar', () => close())], () => res(v));
  });
}

/* ---------- PIN ---------- */
async function hashPin(pin, sal) {
  const dados = new TextEncoder().encode(`workflow:${sal}:${pin}`);
  if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', dados); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  let x = 0; for (const c of dados) x = (x * 31 + c) >>> 0; return 'h' + x.toString(16);   // sem crypto (não devia acontecer)
}
// caixas de 4 números; chama fim(pin) quando estão cheias
function pinBox(fim) {
  const ins = [0, 1, 2, 3].map(i => h('input', {inputmode: 'numeric', maxlength: 1, autocomplete: 'off', 'aria-label': `Número ${i + 1} do PIN`, type: 'password'}));
  ins.forEach((inp, i) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/\D/g, '').slice(-1);
      if (inp.value && i < 3) ins[i + 1].focus();
      if (ins.every(x => x.value)) fim(ins.map(x => x.value).join(''));
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Backspace' && !inp.value && i > 0) { ins[i - 1].focus(); ins[i - 1].value = ''; } });
  });
  const box = h('div', {class: 'pin'}, ins);
  box.limpar = () => { ins.forEach(x => { x.value = ''; }); ins[0].focus(); };
  box.focar = () => ins[0].focus();
  return box;
}
// pede o PIN numa folha e confirma com verificar(pin) → true/false
function pedirPin(titulo, verificar) {
  return new Promise(res => {
    let ok = false;
    const msg = h('div', {class: 'sub', style: 'text-align:center'}, 'Escreva o PIN de 4 números.');
    const box = pinBox(async pin => { if (await verificar(pin)) { ok = true; close(); } else { msg.textContent = 'PIN errado. Tente outra vez.'; msg.style.color = 'var(--rd)'; box.limpar(); } });
    const close = openSheet([h('h3', null, titulo), msg, box, btn('btn g block', 'Cancelar', () => close())], () => res(ok));
    setTimeout(() => box.focar(), 60);
  });
}

/* ---------- ficheiros ---------- */
function descarregar(nome, conteudo, tipo) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], {type: tipo || 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = h('a', {href: url, download: nome}); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
// abre a partilha do telemóvel (WhatsApp, Bluetooth…) com o ficheiro; sem partilha, descarrega-o.
// O Chrome do Android só partilha alguns tipos (não .json), por isso vai como .txt (o conteúdo é o mesmo e a app abre os dois).
// Devolve 'partilhado' | 'descarregado' | null (a pessoa cancelou)
async function partilharFicheiro(nome, texto, titulo) {
  try {
    const f = new File([texto], nome.replace(/\.json$/, '.txt'), {type: 'text/plain'});
    if (navigator.canShare && navigator.share && navigator.canShare({files: [f]})) { await navigator.share({files: [f], title: titulo}); return 'partilhado'; }
  } catch (e) { if (e && e.name === 'AbortError') return null; }
  descarregar(nome, texto); return 'descarregado';
}
// abre a escolha de ficheiros e devolve [{nome, texto}]
function escolherFicheiros(multiplos) {
  return new Promise(res => {
    const inp = h('input', {type: 'file', accept: '.json,.txt,application/json,text/plain', multiple: multiplos ? true : null, style: 'display:none'});
    inp.addEventListener('change', async () => { const fs = [...inp.files]; inp.remove(); res(await Promise.all(fs.map(async f => ({nome: f.name, texto: await f.text()})))); });
    document.body.append(inp); inp.click();
  });
}
