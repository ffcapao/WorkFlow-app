/* WorkFlow — navegacao.js (carrega por último)
   Estado do ecrã (UI), go() = a única porta para mudar de página, render(), ecrãs de entrada (quem és?, PIN) e o arranque. */
'use strict';

const UI = {view: null, pedido: null, foco: null, form: null, filtros: {q: '', equipa: '', estado: '', pessoa: '', ver: 'abertas'}, meuFiltro: 'fazer', planoFiltro: {q: '', equipa: '', ver: 'abertas'}, hist: {q: '', pessoa: '', equipa: '', de: '', ate: '', tipo: '', minha: true, n: 200}};
let ENTRADA = null;   // passo do ecrã de entrada quando ainda não há sessão

// quem está a usar: chefe (desbloqueado nesta sessão) ou pessoa da equipa
function chefeAtual() { const id = sessionStorage.getItem('wf.chefe'); return (DB.chefes || []).find(c => c.id === id) || null; }
function pessoaAtual() { const p = planoAtual(); return p && DB.pessoa ? pessoaDe(p, DB.pessoa) : null; }
function eu() { if (DB.modo === 'chefe') { const c = chefeAtual(); return c ? {id: c.id, nome: c.nome} : null; } const x = pessoaAtual(); return x ? {id: x.id, nome: x.nome} : null; }

function go(view, params) {
  if (view !== UI.view) UI.eqq = '';   // a pesquisa de pessoas não fica presa ao sair de Equipas
  Object.assign(UI, {view, pedido: null, foco: null}, params || {});
  window.scrollTo(0, 0);
  render(true);
}
// alteração do chefe: corre fn(plano), avisa o erro ou grava e redesenha
function mudar(fn, msgOk) {
  const r = fn(DB.plano);
  if (r && r.erro) { toast(r.erro); return null; }
  salvar(); if (msgOk) toast(msgOk); render();
  return r ? r.ok || true : true;
}

function navChefe() {
  const novas = notasNovas().length, por = 0; void por;
  return [
    {v: 'painel', l: 'Painel', i: ICON.chart, b: novas},
    {v: 'pedidos', l: 'IPOs', i: ICON.list},
    {v: 'equipas', l: 'Equipas', i: ICON.team},
    {v: 'campos', l: 'Campos do pedido', i: ICON.sliders, curto: 'Campos'},
    {v: 'historico', l: 'Histórico', i: ICON.history},
    {v: 'envios', l: 'Envios', i: ICON.swap},
    {v: 'dados', l: 'Cópias e Excel', i: ICON.save, curto: 'Dados'}
  ];
}
function navEquipa() {
  const pend = (DB.entradas || []).filter(e => !e._env).length;
  return [
    {v: 'meu', l: 'O meu trabalho', i: ICON.me},
    {v: 'plano', l: 'Plano', i: ICON.list},
    {v: 'historico', l: 'Histórico', i: ICON.history},
    {v: 'enviar', l: 'Enviar', i: ICON.upload, b: pend}
  ];
}

function render(anim) {
  const root = document.getElementById('app');
  document.body.classList.toggle('equipa-mode', DB.modo === 'equipa');
  const sessao = DB.modo === 'chefe' ? chefeAtual() : DB.modo === 'equipa' ? (DB.base && pessoaAtual()) : null;
  if (!sessao) { root.replaceChildren(ecraEntrada()); return; }
  const y = window.scrollY;
  const itens = DB.modo === 'chefe' ? navChefe() : navEquipa();
  if (!UI.view) UI.view = DB.modo === 'chefe' ? 'pedidos' : 'meu';
  const ativa = v => v === UI.view || (UI.view === 'pedido' && v === (DB.modo === 'chefe' ? 'pedidos' : UI.de || 'plano')) || (UI.view === 'form' && v === 'pedidos');
  const main = h('main', {class: anim ? 'enter' : ''});
  let conteudo;
  try { conteudo = vistaAtual(); } catch (e) { console.error(e); conteudo = [h('div', {class: 'card warn'}, 'Ocorreu um erro a mostrar esta página: ' + e.message)]; }
  main.append(...[].concat(conteudo).flat(Infinity).filter(x => x != null && x !== false));
  const side = h('aside', {class: 'side'}, h('div', {class: 'logo'}, 'WorkFlow'), h('small', null, DB.modo === 'chefe' ? 'Modo Chefe' : 'Modo Equipa'),
    itens.map(it => h('button', {class: 'nav' + (ativa(it.v) ? ' on' : ''), type: 'button', onclick: () => go(it.v)}, svg(it.i, 18), it.l, it.b ? h('span', {class: 'bdg'}, it.b) : null)),
    h('div', {class: 'foot'}, `${sessao.nome}`, h('br'), btn('link', 'Bloquear', () => { sessionStorage.removeItem('wf.chefe'); ENTRADA = null; render(); })));
  const bottom = h('nav', {class: 'bottom'}, (DB.modo === 'chefe' ? itens.filter(i => ['painel', 'pedidos', 'equipas', 'envios', 'dados'].includes(i.v)) : itens)
    .map(it => h('button', {class: ativa(it.v) ? 'on' : '', type: 'button', onclick: () => go(it.v)}, svg(it.i, 22), it.curto || it.l, it.b ? h('span', {class: 'bdg'}, it.b) : null)));
  root.replaceChildren(h('div', {class: 'shell'}, side, main), bottom);
  if (!anim) window.scrollTo(0, y);
}
function vistaAtual() {
  const v = UI.view;
  if (DB.modo === 'chefe') {
    if (v === 'painel') return vPainel();
    if (v === 'pedido') return vPedido();
    if (v === 'form') return vForm();
    if (v === 'equipas') return vEquipas();
    if (v === 'campos') return vCampos();
    if (v === 'historico') return vHistorico();
    if (v === 'envios') return vEnvios();
    if (v === 'dados') return vDados();
    return vPedidos();
  }
  if (v === 'pedido') return vPedido();
  if (v === 'plano') return vPlano();
  if (v === 'historico') return vHistorico();
  if (v === 'enviar') return vEnviar();
  return vMeu();
}

/* ---------- ecrãs de entrada ---------- */
function ecraEntrada() {
  const box = h('div', {class: 'box'});
  const add = (...k) => box.append(...k.flat(Infinity).filter(x => x != null && x !== false));
  const wrap = h('div', {class: 'entry'}, box);
  const titulo = (t, s) => [h('h1', null, t), s ? h('div', {class: 'sub', style: 'font-size:15px'}, s) : null];
  if (DB._erroLeitura) add(h('div', {class: 'banner'}, 'Os dados guardados neste dispositivo não se conseguiram ler. Se tiver uma cópia de segurança, restaure-a.'));

  if (!DB.modo) {
    if (ENTRADA === 'equipa-abrir') {
      add(...titulo('Abrir o plano', 'Abre o ficheiro que o chefe enviou, ou lê o QR que ele mostra no ecrã.'),
        btn('btn block', 'Abrir o ficheiro do plano', abrirPlanoPrimeiraVez, {'data-acao': 'abrir-plano-1'}),
        btn('btn g block', [svg(ICON.scan, 18), 'Ler o plano por QR'], () => lerQR('Ler o plano do chefe', t => abrirPlanoPrimeiraVez([{nome: 'QR', texto: t}])), {'data-acao': 'ler-plano-qr'}),
        btn('link', '‹ Voltar', () => { ENTRADA = null; render(); }));
      return wrap;
    }
    if (ENTRADA === 'novo-chefe') { add(...titulo('Criar a conta de chefe', 'O seu nome fica registado nos pedidos e em todas as alterações.'), ...formChefeNovo(() => { ENTRADA = null; render(true); })); return wrap; }
    add(...titulo('WorkFlow', 'Plano de produção da equipa. Privado: os dados ficam só neste dispositivo e não vão para a internet.'),
      h('button', {class: 'opt', type: 'button', onclick: () => { ENTRADA = 'novo-chefe'; render(); }}, h('b', null, 'Sou chefe'), h('small', null, 'Crio os pedidos e junto o trabalho da equipa (melhor no computador).')),
      h('button', {class: 'opt', type: 'button', onclick: () => { ENTRADA = 'equipa-abrir'; render(); }}, h('b', null, 'Sou da equipa'), h('small', null, 'Abro o plano que o chefe me enviou e registo o meu trabalho.')),
      btn('link', 'Restaurar uma cópia de segurança', async () => { if (await restaurarCopia()) render(true); }));
    return wrap;
  }
  if (DB.modo === 'chefe') {
    if (ENTRADA === 'novo-chefe') { add(...titulo('Novo chefe', 'Outro chefe neste computador (ex.: substituto). Cada um tem o seu nome e PIN.'), ...formChefeNovo(() => { ENTRADA = null; render(true); }, true)); return wrap; }
    const chefes = DB.chefes || [];
    const sel = ENTRADA && ENTRADA.chefe ? chefes.find(c => c.id === ENTRADA.chefe) : chefes.length === 1 ? chefes[0] : null;
    if (!sel) {
      add(...titulo('Quem é?', 'Modo Chefe'), h('div', {class: 'who'}, chefes.map(c => btn('', c.nome, () => { ENTRADA = {chefe: c.id}; render(); }))),
        btn('link', '+ Outro chefe', () => { ENTRADA = 'novo-chefe'; render(); }));
      return wrap;
    }
    const msg = h('div', {class: 'sub', style: 'text-align:center'}, 'Escreva o seu PIN.');
    const pin = pinBox(async v => {
      if (await hashPin(v, sel.sal) === sel.pinHash) { sessionStorage.setItem('wf.chefe', sel.id); ENTRADA = null; UI.view = UI.view || 'pedidos'; render(true); }
      else { msg.textContent = 'PIN errado. Tente outra vez.'; msg.style.color = 'var(--rd)'; pin.limpar(); }
    });
    add(...titulo(`Olá, ${sel.nome}`, 'Modo Chefe protegido com PIN.'), msg, pin,
      chefes.length > 1 ? btn('link', '‹ Outro chefe', () => { ENTRADA = null; render(); }) : btn('link', '+ Outro chefe', () => { ENTRADA = 'novo-chefe'; render(); }));
    setTimeout(() => pin.focar(), 60);
    return wrap;
  }
  // equipa
  if (!DB.base) { add(...titulo('Abrir o plano', 'Abra o ficheiro que o chefe enviou (workflow_plano_….json).'), btn('btn block', 'Abrir o plano', abrirPlanoPrimeiraVez),
    btn('btn g block', [svg(ICON.scan, 18), 'Ler o plano por QR'], () => lerQR('Ler o plano do chefe', t => abrirPlanoPrimeiraVez([{nome: 'QR', texto: t}])), {'data-acao': 'ler-plano-qr'}), btn('link', 'Voltar ao início', () => { DB.modo = null; salvar(); render(); })); return wrap; }
  const p = DB.base;
  const quem = ENTRADA && ENTRADA.pessoa ? pessoaDe(p, ENTRADA.pessoa) : null;
  if (!quem) {
    const vivas = p.pessoas.filter(x => !x.arquivada), q = UI.quemq || '';
    const grupos = [...p.equipas.filter(e => !e.arquivada).map(e => [e, vivas.filter(x => x.equipa === e.id)]),
      [null, vivas.filter(x => !x.equipa || !equipaDe(p, x.equipa) || equipaDe(p, x.equipa).arquivada)]]
      .map(([e, ps]) => [e, ps.filter(x => !q || bate(x.nome, q)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))]).filter(g => g[1].length);
    const linha = (x, cor) => h('button', {class: 'qm-r', type: 'button', onclick: () => { ENTRADA = {pessoa: x.id}; UI.quemq = ''; render(); }},
      avatar(x.nome, cor, 'grande'), h('b', null, x.nome), DB.pins && DB.pins[x.id] ? h('small', null, svg(ICON.lock || CK, 12), 'PIN') : null, h('span', {class: 'qm-seta', 'aria-hidden': 'true'}, '›'));
    let caixa = null;
    if (vivas.length > 8) {
      caixa = h('input', {class: 'in', type: 'search', placeholder: 'Procurar o teu nome…', 'aria-label': 'Procurar o teu nome', value: q, style: 'border-radius:999px'});
      caixa.addEventListener('input', () => { UI.quemq = caixa.value; render(); const c = document.querySelector('[aria-label="Procurar o teu nome"]'); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } });
    }
    add(...titulo('Quem és?', 'Toca no teu nome.'), caixa,
      ...grupos.map(([e, ps]) => h('div', {class: 'qm-grp', style: `--c:${e ? e.cor : 'var(--mu)'}`},
        h('div', {class: 'qm-hd'}, e ? h('span', {class: 'dot'}) : null, h('b', null, e ? e.nome : 'Sem equipa'), h('small', null, ps.length === 1 ? '1 pessoa' : `${ps.length} pessoas`)),
        ps.map(x => linha(x, e ? e.cor : 'var(--mu)')))),
      q && !grupos.length ? h('div', {class: 'empty'}, 'Ninguém com esse nome.') : null,
      !vivas.length ? h('div', {class: 'empty'}, 'O plano ainda não tem pessoas. Peça ao chefe para as acrescentar em Equipas e enviar o plano outra vez.') : null,
      btn('link', 'Abrir outro plano', abrirPlanoPrimeiraVez, {style: 'justify-self:center;margin-top:8px'}));
    return wrap;
  }
  const temPin = DB.pins && DB.pins[quem.id];
  const msg = h('div', {class: 'sub', style: 'text-align:center'}, temPin ? 'Escreve o teu PIN.' : 'Escolhe um PIN de 4 números (fica só neste telemóvel).');
  let primeiro = null;
  const pin = pinBox(async v => {
    if (temPin) {
      if (await hashPin(v, temPin.sal) === temPin.hash) { DB.pessoa = quem.id; salvar(); ENTRADA = null; UI.view = 'meu'; render(true); }
      else { msg.textContent = 'PIN errado.'; msg.style.color = 'var(--rd)'; pin.limpar(); }
      return;
    }
    if (!primeiro) { primeiro = v; msg.textContent = 'Escreve o mesmo PIN outra vez para confirmar.'; pin.limpar(); return; }
    if (v !== primeiro) { primeiro = null; msg.textContent = 'Os PIN não são iguais. Escolhe outra vez.'; msg.style.color = 'var(--rd)'; pin.limpar(); return; }
    const sal = uid(); DB.pins = DB.pins || {}; DB.pins[quem.id] = {sal, hash: await hashPin(v, sal)};
    DB.pessoa = quem.id; salvar(); ENTRADA = null; UI.view = 'meu'; toast(`Olá, ${quem.nome}!`); render(true);
  });
  const eqQ = equipaDe(p, quem.equipa);
  add(h('div', {class: 'qm-pin'}, avatar(quem.nome, eqQ ? eqQ.cor : 'var(--mu)', 'enorme qm-av'), h('h1', null, `Olá, ${quem.nome.split(' ')[0]}`),
    h('div', {class: 'sub'}, eqQ ? eqQ.nome : 'Sem equipa')), msg, pin, btn('link', '‹ Não sou eu', () => { ENTRADA = null; render(); }, {style: 'justify-self:center'}));
  setTimeout(() => pin.focar(), 60);
  return wrap;
}
function formChefeNovo(fim, extra) {
  const nome = h('input', {class: 'in', placeholder: 'O seu nome', autocomplete: 'off', 'aria-label': 'Nome do chefe'});
  const msg = h('div', {class: 'sub'}, 'Escolha um PIN de 4 números para proteger o Modo Chefe neste computador.');
  let primeiro = null;
  const pin = pinBox(async v => {
    const n = nome.value.trim();
    if (!n) { msg.textContent = 'Escreva primeiro o seu nome.'; msg.style.color = 'var(--rd)'; pin.limpar(); nome.focus(); return; }
    if ((DB.chefes || []).some(c => c.nome.toLowerCase() === n.toLowerCase())) { msg.textContent = 'Já existe um chefe com esse nome.'; msg.style.color = 'var(--rd)'; pin.limpar(); return; }
    if (!primeiro) { primeiro = v; msg.textContent = 'Escreva o mesmo PIN outra vez para confirmar.'; msg.style.color = ''; pin.limpar(); return; }
    if (v !== primeiro) { primeiro = null; msg.textContent = 'Os PIN não são iguais. Escolha outra vez.'; msg.style.color = 'var(--rd)'; pin.limpar(); return; }
    const sal = uid(), c = {id: uid(), nome: n, sal, pinHash: await hashPin(v, sal)};
    if (!DB.modo) {
      DB = Object.assign(dbVazia(), {modo: 'chefe', plano: planoVazio(), chefes: [], catalogo: {}, recebidos: [], envios: []});
      DB.plano.chefes = [];
      equipasIniciais(DB.plano, c);
    }
    DB.chefes.push(c); DB.plano.chefes = DB.chefes.map(x => ({id: x.id, nome: x.nome}));
    logH(DB.plano, c, 'chefe', extra ? `Novo chefe: ${n}` : `Plano criado por ${n}`);
    salvar(); sessionStorage.setItem('wf.chefe', c.id); UI.view = 'pedidos';
    toast(`Bem-vindo, ${n}!`); fim();
  });
  return [h('div', {class: 'f'}, h('label', null, 'Nome'), nome), msg, pin, btn('link', '‹ Voltar', () => { ENTRADA = null; render(); })];
}
async function abrirPlanoPrimeiraVez(dados) {
  const fs = Array.isArray(dados) ? dados : await escolherFicheiros(false); if (!fs.length) return;
  const r = lerFicheiro(fs[0].texto);
  if (r.erro) { toast(r.erro); return; }
  if (r.tipo === 'copia') { toast('Isto é uma cópia de segurança: use "Restaurar uma cópia de segurança".'); return; }
  if (r.tipo !== 'plano') { toast('Este ficheiro é trabalho de uma pessoa: primeiro abre o plano do chefe; depois, em Enviar, abre o trabalho dos colegas.'); return; }
  DB = Object.assign(dbVazia(), DB, {modo: 'equipa'});
  receberPlano(r.dados);
  ENTRADA = null; render(true);
}
// a equipa recebe um plano novo do chefe
function receberPlano(f) {
  if (f.leve) juntarHistLeve(f.plano, DB.base);   // plano leve (QR): fica com o histórico antigo que já tinha
  DB.base = f.plano; migrarCampos(DB.base); DB.baseInfo = {rev: f.rev, enviadoEm: f.enviadoEm, enviadoPor: f.enviadoPor, abertoEm: agora(), leve: !!f.leve, nome: f.nome || '', paraEquipa: f.paraEquipa || '', paraEquipaNome: f.paraEquipaNome || ''};
  // as entradas que o chefe já juntou e que já foram enviadas deixam de ser precisas
  const ja = new Set(f.plano.aplicados || []);
  DB.entradas = (DB.entradas || []).filter(e => !(ja.has(e.id) && e._env));
  DB.colegas = (DB.colegas || []).filter(e => !ja.has(e.id));   // o chefe já os juntou: o plano novo já os traz
  DB.timers = DB.timers || {};
  salvar();
}

/* ---------- arranque ---------- */
carregarDB().then(() => { render(true); return Promise.all([iniciarCopiaAuto(), medirEspaco()]); }).then(() => render());
pedirArmazenamentoPersistente();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
setInterval(() => { if (document.querySelector('[data-cron]')) document.querySelectorAll('[data-cron]').forEach(el => { el.textContent = cronTexto(el.dataset.cron); }); }, 1000);
