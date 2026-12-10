/* WorkFlow — logica.js
   Dados e contas, SEM mexer no ecrã (corre também no Node, para os testes).
   Plano = equipas, pessoas, campos do pedido, pedidos (IPO → peças → tarefas por equipa), histórico.
   O chefe é o dono do plano; a equipa recebe-o por ficheiro e devolve "entradas" de trabalho por ficheiro. */
'use strict';

const WF_VERSAO = 1;   // versão dos ficheiros trocados (plano, trabalho, cópia). Mudar só com migração.

const ESTADOS = [
  {id: 'nao', nome: 'Não iniciado', curto: 'Não inic.'},
  {id: 'and', nome: 'Em andamento', curto: 'Em and.'},
  {id: 'pausa', nome: 'Em pausa', curto: 'Pausa'},
  {id: 'feito', nome: 'Concluído', curto: 'Concluído'}
];
const ESTADO_NOME = Object.fromEntries(ESTADOS.map(e => [e.id, e.nome]));
const ESTADOS_IPO = [{id: 'aberta', nome: 'Aberta'}, {id: 'fechada', nome: 'Fechada'}, {id: 'sem', nome: 'Sem IPO'}];
const ESTADO_IPO_NOME = Object.fromEntries(ESTADOS_IPO.map(e => [e.id, e.nome]));
const CORES_EQUIPA = ['#38bdf8', '#f59e0b', '#a78bfa', '#34d399', '#f472b6', '#fb7185', '#a3e635', '#22d3ee', '#e879f9', '#fbbf24'];
const TIPOS_CAMPO = [{id: 'texto', nome: 'Texto'}, {id: 'lista', nome: 'Lista de opções'}, {id: 'numero', nome: 'Número'}, {id: 'data', nome: 'Data'}];
const NIVEIS_CAMPO = [{id: 'pedido', nome: 'Igual em todas as IPOs (em cima)'}, {id: 'peca', nome: 'Em cada IPO (na linha)'}];   // 'pedido+peca' (exceções por peça) deixou de existir: ver migrarCampos

/* ---------- utilitários ---------- */
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
function agora() { return new Date().toISOString(); }
const clone = o => JSON.parse(JSON.stringify(o));
const semAcentos = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function tokens(q) { return semAcentos(q).replace(/[-_/.]/g, ' ').split(/\s+/).filter(Boolean); }
function bate(texto, q) { const hay = semAcentos(texto).replace(/[-_/.]/g, ' '); return tokens(q).every(t => hay.includes(t)); }
function fmtTempo(min) {
  min = Math.max(0, Math.round(Number(min) || 0));
  if (!min) return '0 min';
  const hh = Math.floor(min / 60), mm = min % 60;
  return hh ? (mm ? `${hh} h ${mm} min` : `${hh} h`) : `${mm} min`;
}
function nomeLivre(lista, nome, excetoId) {
  const n = semAcentos(nome).trim();
  return !!n && !lista.some(x => x.id !== excetoId && semAcentos(x.nome).trim() === n);
}

/* ---------- plano novo ---------- */
function camposIniciais() {
  return [
    {id: 'celula', nome: 'Célula', tipo: 'texto', nivel: 'pedido', opcoes: [], arquivado: false},
    {id: 'tipo', nome: 'Tipo de produto', tipo: 'lista', nivel: 'peca', opcoes: [
      {id: 'prepreg', nome: 'Pré-preg', arquivado: false}, {id: 'seco', nome: 'Seco', arquivado: false}, {id: 'kit', nome: 'Kit', arquivado: false}], arquivado: false}
  ];
}
function planoVazio() {
  return {v: WF_VERSAO, rev: 0, equipas: [], pessoas: [], chefes: [], campos: camposIniciais(), pedidos: [], hist: [], aplicados: [], migr: {tipoLinha: true}};
}
function equipasIniciais(p, autor) {
  ['ZUND', 'Laser', 'Prep'].forEach(n => addEquipa(p, {nome: n}, autor));
  p.hist = [];   // criar as equipas de partida não conta como alteração do chefe
}

/* ---------- histórico ---------- */
// autor = {id, nome}; alvo = {pedido, peca, tarefa} (ids, opcionais); txt = frase curta; antes/depois = texto
function logH(p, autor, acao, txt, extra) {
  const e = Object.assign({id: uid(), ts: agora(), autor: autor ? autor.id : null, autorNome: autor ? autor.nome : '', acao, txt}, extra || {});
  p.hist.push(e);
  return e;
}

/* ---------- procurar ---------- */
const equipaDe = (p, id) => p.equipas.find(e => e.id === id) || null;
const pessoaDe = (p, id) => p.pessoas.find(x => x.id === id) || null;
const nomePessoa = (p, id) => { const x = pessoaDe(p, id) || (p.chefes || []).find(c => c.id === id); return x ? x.nome : '?'; };
const nomeEquipa = (p, id) => { const e = equipaDe(p, id); return e ? e.nome : '?'; };
const pedidoDe = (p, id) => p.pedidos.find(x => x.id === id) || null;
function achar(p, pedidoId, pecaId, tarefaId) {
  const pedido = pedidoDe(p, pedidoId); if (!pedido) return {};
  const peca = pecaId ? pedido.pecas.find(x => x.id === pecaId) : null;
  const tarefa = peca && tarefaId ? peca.tarefas.find(t => t.id === tarefaId) : null;
  return {pedido, peca, tarefa};
}
const campoDe = (p, id) => p.campos.find(c => c.id === id) || null;
// campos antigos "no pedido, com exceções por peça" passam a "no pedido"; como cada IPO é uma peça, o valor da peça (se houver) passa para a IPO,
// para nenhuma IPO mudar o que mostra. Devolve quantos campos mudaram (0 = nada a fazer)
function migrarCampos(p) {
  if (!p || !Array.isArray(p.campos)) return 0;
  let n = 0;
  for (const c of p.campos) {
    if (c.nivel !== 'pedido+peca') continue;
    c.nivel = 'pedido'; n++;
    for (const ped of p.pedidos || []) {
      const vals = (ped.pecas || []).map(pc => pc.campos && pc.campos[c.id]).filter(v => v != null && v !== '');
      if (ped.pecas.length === 1 && vals.length) { ped.campos = ped.campos || {}; ped.campos[c.id] = vals[0]; delete ped.pecas[0].campos[c.id]; }
    }
  }
  // workflow-v15: o Tipo de produto passa a preencher-se em cada IPO (na linha). Só uma vez (p.migr.tipoLinha):
  // se depois o chefe o puser outra vez "em cima", fica como ele escolheu.
  p.migr = p.migr || {};
  if (!p.migr.tipoLinha) {
    p.migr.tipoLinha = true; n++;
    const c = p.campos.find(x => x.id === 'tipo');
    if (c && c.nivel === 'pedido') {
      c.nivel = 'peca';
      for (const ped of p.pedidos || []) {
        const v = ped.campos && ped.campos.tipo; if (v == null || v === '') continue;
        for (const pc of ped.pecas || []) { pc.campos = pc.campos || {}; if (pc.campos.tipo == null || pc.campos.tipo === '') pc.campos.tipo = v; }
        delete ped.campos.tipo;
      }
    }
  }
  return n;
}
function camposAtivos(p, nivel) {
  return p.campos.filter(c => !c.arquivado && (!nivel || c.nivel === nivel));
}
// valor de um campo numa peça (as exceções da peça têm prioridade sobre o valor do pedido)
function valorCampo(p, pedido, peca, campoId) {
  const c = campoDe(p, campoId); if (!c) return '';
  if (peca && c.nivel !== 'pedido' && peca.campos && peca.campos[campoId] != null && peca.campos[campoId] !== '') return peca.campos[campoId];
  if (c.nivel !== 'peca' && pedido.campos && pedido.campos[campoId] != null) return pedido.campos[campoId];
  return '';
}
// texto mostrado de um valor (listas guardam o id da opção)
function textoCampo(p, campoId, valor) {
  const c = campoDe(p, campoId); if (!c || valor == null || valor === '') return '';
  if (c.tipo === 'lista') { const o = c.opcoes.find(o => o.id === valor); return o ? o.nome : ''; }
  if (c.tipo === 'data') { const [y, m, d] = String(valor).split('-'); return d ? `${d}/${m}/${y}` : String(valor); }
  return String(valor);
}

/* ---------- equipas e pessoas ---------- */
function addEquipa(p, {nome, cor}, autor) {
  nome = String(nome || '').trim();
  if (!nomeLivre(p.equipas, nome)) return {erro: 'Já existe uma equipa com esse nome.'};
  const e = {id: uid(), nome, cor: cor || CORES_EQUIPA[p.equipas.length % CORES_EQUIPA.length], arquivada: false};   // sem limite de operadores (o antigo campo maxOps é ignorado)
  p.equipas.push(e);
  logH(p, autor, 'equipa', `Equipa criada: ${nome}`);
  return {ok: e};
}
function editarEquipa(p, id, patch, autor) {
  const e = equipaDe(p, id); if (!e) return {erro: 'Equipa não encontrada.'};
  if (patch.nome != null) {
    const n = String(patch.nome).trim();
    if (!nomeLivre(p.equipas, n, id)) return {erro: 'Já existe uma equipa com esse nome.'};
    if (n !== e.nome) { logH(p, autor, 'equipa', `Equipa renomeada`, {antes: e.nome, depois: n}); e.nome = n; }
  }
  if (patch.cor) e.cor = patch.cor;
  return {ok: e};
}
function trabalhoAberto(p, equipaId) {
  let pecas = 0, un = 0;
  for (const ped of p.pedidos) if (ped.estadoIpo !== 'fechada') for (const pc of ped.pecas) for (const t of pc.tarefas)
    if (t.equipa === equipaId && t.estado !== 'feito') { pecas++; un += Math.max(0, t.qty - t.feito); }
  return {pecas, un};
}
function arquivarEquipa(p, id, arquivar, autor) {
  const e = equipaDe(p, id); if (!e) return {erro: 'Equipa não encontrada.'};
  e.arquivada = !!arquivar;
  logH(p, autor, 'equipa', `${e.nome} ${arquivar ? 'arquivada' : 'reativada'}`);
  return {ok: e};
}
// pessoas que já trabalharam num Part-Number nesta equipa: {pessoaId: nº de IPOs}
function pessoasNoPN(p, pn, equipa) {
  const k = semAcentos(String(pn || '')).trim(), r = {};
  if (!k) return r;
  for (const ped of p.pedidos) for (const pc of ped.pecas) {
    if (semAcentos(pc.pn || '').trim() !== k) continue;
    for (const t of pc.tarefas) if (t.equipa === equipa) for (const id of new Set([...t.ops, ...t.regs.map(g => g.pessoa)])) r[id] = (r[id] || 0) + 1;
  }
  return r;
}
// IPOs abertas onde a pessoa é operador e a parte dela ainda não acabou
function iposAbertasDe(p, pessoaId) {
  return p.pedidos.filter(ped => ped.estadoIpo !== 'fechada' && ped.pecas.some(pc => pc.tarefas.some(t => t.ops.includes(pessoaId) && t.estado !== 'feito'))).length;
}
// várias pessoas de uma vez (um nome por linha); as repetidas ficam de fora
function addPessoas(p, nomes, equipa, autor) {
  const feitas = [], repetidas = [];
  for (const n of nomes.map(x => String(x || '').trim()).filter(Boolean)) { const r = addPessoa(p, {nome: n, equipa}, autor); if (r.ok) feitas.push(r.ok); else repetidas.push(n); }
  return feitas.length ? {ok: feitas, repetidas} : {erro: repetidas.length ? 'Esses nomes já existem.' : 'Escreva pelo menos um nome.'};
}
function addPessoa(p, {nome, equipa}, autor) {
  nome = String(nome || '').trim();
  if (!nomeLivre(p.pessoas.concat(p.chefes || []), nome)) return {erro: 'Já existe uma pessoa com esse nome.'};
  const x = {id: uid(), nome, equipa: equipa || null, arquivada: false};
  p.pessoas.push(x);
  logH(p, autor, 'pessoa', `Pessoa adicionada: ${nome}${equipa ? ' (' + nomeEquipa(p, equipa) + ')' : ''}`);
  return {ok: x};
}
function editarPessoa(p, id, patch, autor) {
  const x = pessoaDe(p, id); if (!x) return {erro: 'Pessoa não encontrada.'};
  if (patch.nome != null) {
    const n = String(patch.nome).trim();
    if (!nomeLivre(p.pessoas.concat(p.chefes || []), n, id)) return {erro: 'Já existe uma pessoa com esse nome.'};
    if (n !== x.nome) { logH(p, autor, 'pessoa', 'Pessoa renomeada', {antes: x.nome, depois: n}); x.nome = n; }
  }
  if (patch.equipa !== undefined && patch.equipa !== x.equipa) { logH(p, autor, 'pessoa', `${x.nome} mudou de equipa`, {antes: nomeEquipa(p, x.equipa), depois: nomeEquipa(p, patch.equipa)}); x.equipa = patch.equipa; }
  if (patch.arquivada != null && patch.arquivada !== x.arquivada) { x.arquivada = !!patch.arquivada; logH(p, autor, 'pessoa', `${x.nome} ${x.arquivada ? 'arquivada' : 'reativada'}`); }
  return {ok: x};
}

/* ---------- campos do pedido ---------- */
function addCampo(p, {nome, tipo, nivel, opcoes}, autor) {
  nome = String(nome || '').trim();
  if (!nomeLivre(p.campos, nome)) return {erro: 'Já existe um campo com esse nome.'};
  const c = {id: uid(), nome, tipo: tipo || 'texto', nivel: nivel || 'pedido', opcoes: (opcoes || []).map(n => ({id: uid(), nome: String(n).trim(), arquivado: false})).filter(o => o.nome), arquivado: false};
  p.campos.push(c);
  logH(p, autor, 'campo', `Campo criado: ${nome}`);
  return {ok: c};
}
function editarCampo(p, id, patch, autor) {
  const c = campoDe(p, id); if (!c) return {erro: 'Campo não encontrado.'};
  if (patch.nome != null) {
    const n = String(patch.nome).trim();
    if (!nomeLivre(p.campos, n, id)) return {erro: 'Já existe um campo com esse nome.'};
    if (n !== c.nome) { logH(p, autor, 'campo', 'Campo renomeado', {antes: c.nome, depois: n}); c.nome = n; }
  }
  if (patch.nivel && patch.nivel !== c.nivel) { c.nivel = patch.nivel; logH(p, autor, 'campo', `${c.nome}: onde se preenche mudou`); }
  if (patch.arquivado != null && patch.arquivado !== c.arquivado) { c.arquivado = !!patch.arquivado; logH(p, autor, 'campo', `Campo ${c.arquivado ? 'escondido' : 'reativado'}: ${c.nome}`); }
  return {ok: c};
}
function addOpcao(p, campoId, nome, autor) {
  const c = campoDe(p, campoId); if (!c || c.tipo !== 'lista') return {erro: 'Campo não encontrado.'};
  nome = String(nome || '').trim();
  if (!nomeLivre(c.opcoes, nome)) return {erro: 'Essa opção já existe.'};
  const o = {id: uid(), nome, arquivado: false}; c.opcoes.push(o);
  logH(p, autor, 'campo', `${c.nome}: nova opção ${nome}`);
  return {ok: o};
}
function editarOpcao(p, campoId, opId, patch, autor) {
  const c = campoDe(p, campoId), o = c && c.opcoes.find(o => o.id === opId); if (!o) return {erro: 'Opção não encontrada.'};
  if (patch.nome != null) { const n = String(patch.nome).trim(); if (!nomeLivre(c.opcoes, n, opId)) return {erro: 'Essa opção já existe.'}; if (n !== o.nome) { logH(p, autor, 'campo', `${c.nome}: opção renomeada`, {antes: o.nome, depois: n}); o.nome = n; } }
  if (patch.arquivado != null) o.arquivado = !!patch.arquivado;
  return {ok: o};
}
function moverCampo(p, id, delta) {
  const i = p.campos.findIndex(c => c.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= p.campos.length) return;
  [p.campos[i], p.campos[j]] = [p.campos[j], p.campos[i]];
}

/* ---------- pedidos, peças e tarefas ---------- */
function novaTarefa(equipa, qty, ops) { return {id: uid(), equipa, qty: Math.max(0, Number(qty) || 0), qtyPropria: false, ops: (ops || []).slice(), feito: 0, tempo: 0, estado: 'nao', estadoTs: '', regs: []}; }
function limparCampos(obj) { const o = {}; for (const [k, v] of Object.entries(obj || {})) if (v != null && v !== '') o[k] = v; return o; }
// dados = {ipo, estadoIpo, campos, nota, pecas:[{pn, nome, qty, campos, tarefas:[{equipa, ops, qty?}]}]}
function validarPedido(p, dados, excetoId) {
  const erros = [];
  const ipo = String(dados.ipo || '').trim();
  if (dados.estadoIpo !== 'sem' && !ipo) erros.push('Falta o número da IPO (ou escolha "Sem IPO").');
  if (ipo && p.pedidos.some(x => x.id !== excetoId && semAcentos(x.ipo) === semAcentos(ipo))) erros.push(`Já existe a ${ipo}.`);
  if (!dados.pecas || !dados.pecas.length) erros.push('O pedido precisa de pelo menos uma peça.');
  (dados.pecas || []).forEach((pc, i) => {
    const q = `Peça ${i + 1}${pc.pn ? ' (' + pc.pn + ')' : ''}`;
    if (!String(pc.pn || '').trim() && !String(pc.nome || '').trim()) erros.push(`${q}: falta o Part-Number ou o nome.`);
    if (!(Number(pc.qty) > 0)) erros.push(`${q}: a quantidade tem de ser maior que 0.`);
    if (!pc.tarefas || !pc.tarefas.length) erros.push(`${q}: escolha pelo menos uma equipa.`);
  });
  return erros;
}
function criarPedido(p, dados, autor) {
  const erros = validarPedido(p, dados); if (erros.length) return {erro: erros.join('\n')};
  const ped = {id: uid(), ipo: String(dados.ipo || '').trim(), estadoIpo: dados.estadoIpo || 'aberta', campos: limparCampos(dados.campos),
    criadoPor: autor ? autor.id : null, criadoPorNome: autor ? autor.nome : '', criadoEm: agora(), notas: [], pecas: []};
  for (const pc of dados.pecas) ped.pecas.push(novaPeca(pc));
  p.pedidos.push(ped);
  logH(p, autor, 'pedido', `IPO criada: ${ped.ipo || 'sem IPO'} · ${ped.pecas.map(x => x.pn || x.nome).join(', ')}`, {alvo: {pedido: ped.id}});
  if (dados.nota && String(dados.nota).trim()) addNota(p, {pedido: ped.id, texto: dados.nota}, autor);
  return {ok: ped};
}
function novaPeca(pc) {
  const qty = Math.max(0, Number(pc.qty) || 0);
  return {id: uid(), pn: String(pc.pn || '').trim(), nome: String(pc.nome || '').trim(), qty, campos: limparCampos(pc.campos),
    tarefas: (pc.tarefas || []).map(t => { const tt = novaTarefa(t.equipa, t.qty != null && t.qtyPropria ? t.qty : qty, t.ops); tt.qtyPropria = !!t.qtyPropria; return tt; })};
}
// editar um pedido inteiro (mantém o trabalho já feito nas tarefas que continuam)
function editarPedido(p, id, dados, autor) {
  const ped = pedidoDe(p, id); if (!ped) return {erro: 'Pedido não encontrado.'};
  const erros = validarPedido(p, dados, id); if (erros.length) return {erro: erros.join('\n')};
  const mud = [];
  const ipo = String(dados.ipo || '').trim();
  if (ipo !== ped.ipo) mud.push(['IPO', ped.ipo || '—', ipo || '—']);
  if ((dados.estadoIpo || 'aberta') !== ped.estadoIpo) mud.push(['Estado da IPO', ESTADO_IPO_NOME[ped.estadoIpo], ESTADO_IPO_NOME[dados.estadoIpo]]);
  const camposNovos = limparCampos(dados.campos);
  for (const c of p.campos) { const a = textoCampo(p, c.id, ped.campos[c.id]), b = textoCampo(p, c.id, camposNovos[c.id]); if (a !== b) mud.push([c.nome, a || '—', b || '—']); }
  ped.ipo = ipo; ped.estadoIpo = dados.estadoIpo || 'aberta'; ped.campos = camposNovos;
  const antigas = new Map(ped.pecas.map(x => [x.id, x])), novas = [];
  for (const pc of dados.pecas) {
    const velha = pc.id && antigas.get(pc.id);
    if (!velha) { novas.push(novaPeca(pc)); mud.push(['Peça adicionada', '', pc.pn || pc.nome]); continue; }
    antigas.delete(pc.id);
    const qty = Math.max(0, Number(pc.qty) || 0);
    if (velha.pn !== String(pc.pn || '').trim() || velha.nome !== String(pc.nome || '').trim()) mud.push(['Peça', `${velha.pn} ${velha.nome}`.trim(), `${pc.pn || ''} ${pc.nome || ''}`.trim()]);
    if (velha.qty !== qty) mud.push([`QTY ${velha.pn || velha.nome}`, String(velha.qty), String(qty)]);
    velha.pn = String(pc.pn || '').trim(); velha.nome = String(pc.nome || '').trim(); velha.qty = qty; velha.campos = limparCampos(pc.campos);
    const tVelhas = new Map(velha.tarefas.map(t => [t.equipa, t])), tNovas = [];
    for (const t of pc.tarefas) {
      const tv = tVelhas.get(t.equipa);
      if (tv) {
        tVelhas.delete(t.equipa);
        tv.qtyPropria = !!t.qtyPropria; tv.qty = tv.qtyPropria ? Math.max(0, Number(t.qty) || 0) : qty;
        const opsA = tv.ops.map(o => nomePessoa(p, o)).join(', '), opsB = (t.ops || []).map(o => nomePessoa(p, o)).join(', ');
        if (opsA !== opsB) mud.push([`${nomeEquipa(p, t.equipa)} · ${velha.pn || velha.nome}`, opsA || 'por pegar', opsB || 'por pegar']);
        tv.ops = (t.ops || []).slice(); tNovas.push(tv);
      } else { const tt = novaTarefa(t.equipa, t.qtyPropria ? t.qty : qty, t.ops); tt.qtyPropria = !!t.qtyPropria; tNovas.push(tt); mud.push(['Equipa adicionada', '', `${nomeEquipa(p, t.equipa)} · ${velha.pn || velha.nome}`]); }
    }
    for (const tv of tVelhas.values()) mud.push(['Equipa retirada', `${nomeEquipa(p, tv.equipa)} · ${velha.pn || velha.nome}`, '']);
    velha.tarefas = tNovas; novas.push(velha);
  }
  for (const v of antigas.values()) mud.push(['Peça retirada', v.pn || v.nome, '']);
  ped.pecas = novas;
  if (mud.length) logH(p, autor, 'pedido', `IPO ${ped.ipo || 'sem IPO'} editada: ` + mud.map(m => m[0]).join(', '), {alvo: {pedido: ped.id}, detalhes: mud.map(m => ({o: m[0], antes: m[1], depois: m[2]}))});
  return {ok: ped};
}
function apagarPedido(p, id, autor) {
  const i = p.pedidos.findIndex(x => x.id === id); if (i < 0) return {erro: 'Pedido não encontrado.'};
  const ped = p.pedidos[i]; p.pedidos.splice(i, 1);
  logH(p, autor, 'pedido', `IPO apagada: ${ped.ipo || 'sem IPO'} · ${ped.pecas.map(x => x.pn || x.nome).join(', ')}`);
  return {ok: true};
}
// dados para o formulário a partir de um pedido existente (editar ou duplicar)
function dadosDoPedido(ped, duplicar) {
  return {ipo: duplicar ? '' : ped.ipo, estadoIpo: duplicar ? 'aberta' : ped.estadoIpo, campos: clone(ped.campos), nota: '',
    pecas: ped.pecas.map(pc => ({id: duplicar ? null : pc.id, pn: pc.pn, nome: pc.nome, qty: pc.qty, campos: clone(pc.campos),
      tarefas: pc.tarefas.map(t => ({equipa: t.equipa, ops: t.ops.slice(), qty: t.qty, qtyPropria: t.qtyPropria}))}))};
}
// o chefe corrige uma tarefa à mão (estado, feito, tempo)
function corrigirTarefa(p, ids, patch, autor) {
  const {pedido, peca, tarefa} = achar(p, ids.pedido, ids.peca, ids.tarefa); if (!tarefa) return {erro: 'Tarefa não encontrada.'};
  const nm = `${nomeEquipa(p, tarefa.equipa)} · ${peca.pn || peca.nome} (${pedido.ipo || 'sem IPO'})`, det = [];
  if (patch.estado && patch.estado !== tarefa.estado) { det.push({o: 'Estado', antes: ESTADO_NOME[tarefa.estado], depois: ESTADO_NOME[patch.estado]}); tarefa.estado = patch.estado; tarefa.estadoTs = agora(); }
  if (patch.feito != null) { const f = Math.max(0, Number(patch.feito) || 0); if (f !== tarefa.feito) { det.push({o: 'Feito', antes: String(tarefa.feito), depois: String(f)}); tarefa.feito = f; } }
  if (patch.tempo != null) { const tm = Math.max(0, Number(patch.tempo) || 0); if (tm !== tarefa.tempo) { det.push({o: 'Tempo', antes: fmtTempo(tarefa.tempo), depois: fmtTempo(tm)}); tarefa.tempo = tm; } }
  if (det.length) logH(p, autor, 'corrigir', `Corrigido pelo chefe: ${nm}`, {alvo: {pedido: pedido.id, peca: peca.id, tarefa: tarefa.id}, detalhes: det});
  return {ok: tarefa};
}

/* ---------- notas (conversa por pedido/peça; todos veem) ---------- */
function addNota(p, {pedido, peca, texto, id, ts}, autor, recebidoEm) {
  const ped = pedidoDe(p, pedido); if (!ped) return {erro: 'Pedido não encontrado.'};
  texto = String(texto || '').trim(); if (!texto) return {erro: 'Nota vazia.'};
  const n = {id: id || uid(), ts: ts || agora(), autor: autor ? autor.id : null, autorNome: autor ? autor.nome : '', peca: peca || null, texto};
  if (recebidoEm) n.recebidoEm = recebidoEm;
  ped.notas.push(n);
  const pc = peca && ped.pecas.find(x => x.id === peca);
  logH(p, autor, 'nota', `Nota em ${ped.ipo || 'sem IPO'}${pc ? ' · ' + (pc.pn || pc.nome) : ''}: ${texto}`, {alvo: {pedido: ped.id, peca: peca || null}, ts: n.ts, recebidoEm});
  return {ok: n};
}

/* ---------- estados calculados ---------- */
function estadoPeca(peca) {
  const ts = peca.tarefas; if (!ts.length) return 'nao';
  if (ts.every(t => t.estado === 'feito')) return 'feito';
  if (ts.some(t => t.estado === 'and')) return 'and';
  if (ts.some(t => t.estado === 'pausa')) return 'pausa';
  if (ts.some(t => t.estado === 'feito' || t.feito > 0)) return 'and';
  return 'nao';
}
function estadoPedido(ped) {
  if (!ped.pecas.length) return 'nao';
  const es = ped.pecas.map(estadoPeca);
  if (es.every(e => e === 'feito')) return 'feito';
  if (es.some(e => e === 'and')) return 'and';
  if (es.some(e => e === 'pausa')) return 'pausa';
  if (es.some(e => e === 'feito')) return 'and';
  return 'nao';
}
function progressoPedido(ped) {
  let feito = 0, total = 0;
  for (const pc of ped.pecas) for (const t of pc.tarefas) { total += t.qty; feito += Math.min(t.qty, t.feito); }
  return {feito, total, pct: total ? Math.round(100 * feito / total) : 0};
}
// tempo por unidade de uma equipa (só conta tarefas com tempo e quantidade feita)
function tempoPorUnidade(p, equipaId) {
  let min = 0, un = 0;
  for (const ped of p.pedidos) for (const pc of ped.pecas) for (const t of pc.tarefas) if (t.equipa === equipaId && t.tempo > 0 && t.feito > 0) { min += t.tempo; un += t.feito; }
  return un ? min / un : null;
}
// tarefas de uma pessoa: as dela + as "por pegar" da equipa dela
// incluirFechadas: também as das IPOs fechadas onde a pessoa foi operadora (para "Concluídas")
function tarefasDaPessoa(p, pessoaId, incluirFechadas) {
  const x = pessoaDe(p, pessoaId); const out = [];
  for (const ped of p.pedidos) {
    const fechada = ped.estadoIpo === 'fechada';
    if (fechada && !incluirFechadas) continue;
    for (const pc of ped.pecas) for (const t of pc.tarefas) {
      const minha = t.ops.includes(pessoaId), porPegar = !fechada && x && x.equipa === t.equipa && !t.ops.length;
      if (minha || porPegar) out.push({pedido: ped, peca: pc, tarefa: t, porPegar: !minha});
    }
  }
  return out;
}
// produção num período (desde = ISO ou null para tudo): conta os registos de trabalho, estejam as IPOs abertas ou fechadas
function producao(p, desde, ate) {
  const dentro = ts => (!desde || ts >= desde) && (!ate || ts < ate);
  const r = {un: 0, min: 0, registos: 0, fechadas: 0, porEquipa: {}, porPessoa: {}};
  for (const ped of p.pedidos) for (const pc of ped.pecas) for (const t of pc.tarefas) for (const g of t.regs) {
    if (!dentro(g.ts)) continue;
    r.un += g.qtd || 0; r.min += g.tempo || 0; r.registos++;
    const e = r.porEquipa[t.equipa] || (r.porEquipa[t.equipa] = {un: 0, min: 0, unComTempo: 0});
    e.un += g.qtd || 0; e.min += g.tempo || 0;
    const x = r.porPessoa[g.pessoa] || (r.porPessoa[g.pessoa] = {nome: g.pessoaNome, un: 0, min: 0});
    x.un += g.qtd || 0; x.min += g.tempo || 0;
  }
  for (const h of p.hist) if (dentro(h.ts) && (h.detalhes || []).some(d => d.o === 'Estado da IPO' && d.depois === ESTADO_IPO_NOME.fechada)) r.fechadas++;
  // IPOs arquivadas: só ficou o resumo por mês; conta o mês inteiro se começar dentro do período
  for (const [mes, m] of Object.entries((p.resumo && p.resumo.meses) || {})) {
    const ini = mes + '-01';
    if ((desde && ini < desde.slice(0, 10)) || (ate && ini >= ate.slice(0, 10))) continue;
    r.un += m.un; r.min += m.min; r.registos += m.registos; r.fechadas += m.fechadas;
    for (const [id, x] of Object.entries(m.porEquipa)) { const e = r.porEquipa[id] || (r.porEquipa[id] = {un: 0, min: 0}); e.un += x.un; e.min += x.min; }
    for (const [id, x] of Object.entries(m.porPessoa)) { const e = r.porPessoa[id] || (r.porPessoa[id] = {nome: x.nome, un: 0, min: 0}); e.un += x.un; e.min += x.min; }
  }
  return r;
}
// quando foi fechada (último fecho no histórico; senão o último registo; senão a criação)
function fechadaEm(p, ped) {
  let ts = '';
  for (const h of p.hist) if (h.alvo && h.alvo.pedido === ped.id && (h.detalhes || []).some(d => d.o === 'Estado da IPO' && d.depois === ESTADO_IPO_NOME.fechada) && h.ts > ts) ts = h.ts;
  if (!ts) for (const pc of ped.pecas) for (const t of pc.tarefas) for (const g of t.regs) if (g.ts > ts) ts = g.ts;
  return ts || ped.criadoEm;
}
// IPOs fechadas antes de uma data (AAAA-MM-DD) que podem ser arquivadas
function paraArquivar(p, antesDe) { return p.pedidos.filter(ped => ped.estadoIpo === 'fechada' && fechadaEm(p, ped).slice(0, 10) < antesDe); }
// tira as IPOs da app, deixando um resumo por mês para a "Produção"; o histórico delas sai também
// (o Excel e o ficheiro de arquivo guardam-nos antes). Os ids já recebidos (aplicados) ficam, para nada duplicar.
function arquivarIpos(p, ids, antesDe, autor) {
  const sai = new Set(ids); if (!sai.size) return {erro: 'Não há IPOs para arquivar.'};
  p.resumo = p.resumo || {meses: {}};
  const mesDe = ts => ts.slice(0, 7), M = p.resumo.meses;
  const balde = ts => M[mesDe(ts)] || (M[mesDe(ts)] = {un: 0, min: 0, registos: 0, fechadas: 0, porEquipa: {}, porPessoa: {}});
  for (const ped of p.pedidos) if (sai.has(ped.id)) {
    for (const pc of ped.pecas) for (const t of pc.tarefas) for (const g of t.regs) {
      const m = balde(g.ts); m.un += g.qtd || 0; m.min += g.tempo || 0; m.registos++;
      const e = m.porEquipa[t.equipa] || (m.porEquipa[t.equipa] = {un: 0, min: 0}); e.un += g.qtd || 0; e.min += g.tempo || 0;
      const x = m.porPessoa[g.pessoa] || (m.porPessoa[g.pessoa] = {nome: g.pessoaNome, un: 0, min: 0}); x.un += g.qtd || 0; x.min += g.tempo || 0;
    }
  }
  for (const h of p.hist) if (h.alvo && sai.has(h.alvo.pedido) && (h.detalhes || []).some(d => d.o === 'Estado da IPO' && d.depois === ESTADO_IPO_NOME.fechada)) balde(h.ts).fechadas++;
  const n = p.pedidos.filter(x => sai.has(x.id)).length;
  p.pedidos = p.pedidos.filter(x => !sai.has(x.id));
  p.hist = p.hist.filter(h => !(h.alvo && sai.has(h.alvo.pedido)));
  logH(p, autor, 'arquivo', `${n} IPO(s) fechada(s) antes de ${antesDe.split('-').reverse().join('/')} arquivada(s)`);
  return {ok: n};
}

// fechar a IPO: só quando todas as operações (equipas) de todas as peças estão fechadas (Concluído)
function podeFecharIpo(ped) { return ped.pecas.length > 0 && ped.pecas.every(pc => pc.tarefas.length > 0 && pc.tarefas.every(t => t.estado === 'feito')); }
function podeRegistar(p, pessoaId, tarefa) { const x = pessoaDe(p, pessoaId); return !!x && (tarefa.ops.includes(pessoaId) || x.equipa === tarefa.equipa); }

/* ---------- entradas da equipa (trabalho e notas) ---------- */
// e = {id, ts, tipo:'trabalho'|'nota', pessoa:{id,nome}, pedido, peca, tarefa, qtd, tempo, estado, nota}
function novaEntrada(pessoa, ids, dados) {
  return Object.assign({id: uid(), ts: agora(), tipo: 'trabalho', pessoa: {id: pessoa.id, nome: pessoa.nome}, pedido: ids.pedido, peca: ids.peca || null, tarefa: ids.tarefa || null,
    qtd: 0, tempo: 0, estado: null, nota: ''}, dados);
}
// hora de um registo novo: nunca antes do que o telemóvel já via nessa tarefa (um relógio atrasado
// poria uma correção −1 antes do trabalho que corrige e o chefe, que junta por ordem de hora, perdia-a)
function tsDepois(tarefa, ts) {
  let m = ts || agora();
  for (const x of [...tarefa.regs.map(g => g.ts), tarefa.estadoTs]) if (x && x >= m) m = new Date(Date.parse(x) + 1000).toISOString();
  return m;
}
function validarEntrada(p, e) {
  if (e.tipo === 'nota') return String(e.nota || '').trim() ? null : 'Escreva a nota.';
  if (e.tipo === 'ipo') {
    const ped = pedidoDe(p, e.pedido); if (!ped) return 'Esta IPO já não existe no plano.';
    if (e.estadoIpo === 'fechada' && !podeFecharIpo(ped)) return 'Só se pode fechar a IPO quando todas as operações estiverem fechadas.';
    return null;
  }
  const {tarefa} = achar(p, e.pedido, e.peca, e.tarefa);
  if (!tarefa) return 'Esta tarefa já não existe no plano.';
  if (!(e.qtd || e.tempo || e.estado || String(e.nota || '').trim())) return 'Não há nada para registar.';
  if (tarefa.feito + (e.qtd || 0) < 0) return 'A quantidade não pode ficar negativa.';
  if (e.estado === 'feito' && tarefa.tempo + (e.tempo || 0) <= 0) return 'Para concluir, registe o tempo que demorou.';
  return null;
}
// aplica uma entrada ao plano. Devolve {ok} | {ja} | {erro, motivo:'nao_encontrada'|'invalida'} e avisos
function aplicarEntrada(p, e, recebidoEm) {
  if (!e || !e.id || !e.pessoa) return {erro: 'Entrada inválida.', motivo: 'invalida'};
  if (p.aplicados.includes(e.id)) return {ja: true};
  const avisos = [];
  if (recebidoEm && Date.parse(e.ts) > Date.parse(recebidoEm) + 10 * 60000) avisos.push(`hora no futuro (${e.ts})`);
  if (e.tipo === 'ipo') {   // a equipa fecha (ou reabre) a IPO; a app nunca a fecha sozinha
    const ped = pedidoDe(p, e.pedido); if (!ped) return {erro: 'IPO não encontrada no plano.', motivo: 'nao_encontrada'};
    const novo = e.estadoIpo === 'fechada' ? 'fechada' : 'aberta';
    if (ped.estadoIpo !== novo) {
      logH(p, e.pessoa, 'ipo', `IPO ${ped.ipo || 'sem IPO'} ${novo === 'fechada' ? 'fechada' : 'reaberta'} por ${e.pessoa.nome}`,
        {id: 'h' + e.id, ts: e.ts, recebidoEm, alvo: {pedido: ped.id}, detalhes: [{o: 'Estado da IPO', antes: ESTADO_IPO_NOME[ped.estadoIpo], depois: ESTADO_IPO_NOME[novo]}]});
      ped.estadoIpo = novo;
    }
    p.aplicados.push(e.id); return {ok: true, avisos};
  }
  if (e.tipo === 'nota') {
    const r = addNota(p, {pedido: e.pedido, peca: e.peca, texto: e.nota, id: e.id, ts: e.ts}, e.pessoa, recebidoEm);
    if (r.erro) return {erro: r.erro, motivo: 'nao_encontrada'};
    p.aplicados.push(e.id); return {ok: true, avisos};
  }
  const {pedido, peca, tarefa} = achar(p, e.pedido, e.peca, e.tarefa);
  if (!tarefa) return {erro: 'Tarefa não encontrada no plano.', motivo: 'nao_encontrada'};
  const eq = equipaDe(p, tarefa.equipa), det = [], quem = pessoaDe(p, e.pessoa.id), ajuda = !!quem && quem.equipa !== tarefa.equipa;
  if (!tarefa.ops.includes(e.pessoa.id)) {
    tarefa.ops.push(e.pessoa.id); det.push({o: 'Operador', antes: '', depois: e.pessoa.nome});
  }
  if (e.qtd) {
    const antes = tarefa.feito; tarefa.feito = Math.max(0, tarefa.feito + Number(e.qtd)); det.push({o: 'Feito', antes: String(antes), depois: String(tarefa.feito)});
    if (antes <= tarefa.qty && tarefa.feito > tarefa.qty) avisos.push(`${eq ? eq.nome + ' · ' : ''}${peca.pn || peca.nome} (${pedido.ipo || 'sem IPO'}) ficou com ${tarefa.feito}/${tarefa.qty}: passou da quantidade`);
  }
  if (e.tempo) { const antes = tarefa.tempo; tarefa.tempo = Math.max(0, tarefa.tempo + Number(e.tempo)); det.push({o: 'Tempo', antes: fmtTempo(antes), depois: fmtTempo(tarefa.tempo)}); }
  if (e.estado && e.estado !== tarefa.estado) {
    if (!tarefa.estadoTs || e.ts >= tarefa.estadoTs) { det.push({o: 'Estado', antes: ESTADO_NOME[tarefa.estado], depois: ESTADO_NOME[e.estado]}); tarefa.estado = e.estado; tarefa.estadoTs = e.ts; }
    else avisos.push('estado mais antigo do que o atual (ignorado)');
  }
  tarefa.regs.push({id: e.id, ts: e.ts, pessoa: e.pessoa.id, pessoaNome: e.pessoa.nome, qtd: e.qtd || 0, tempo: e.tempo || 0, estado: e.estado || null, nota: e.nota || '', ...(ajuda ? {ajuda: true} : {})});
  const nm = `${eq ? eq.nome : '?'} · ${peca.pn || peca.nome} (${pedido.ipo || 'sem IPO'})`;
  const partes = [e.qtd ? `${e.qtd > 0 ? '+' : ''}${e.qtd} un.` : '', e.tempo ? fmtTempo(e.tempo) : '', e.estado ? ESTADO_NOME[e.estado] : '', ajuda ? 'ajuda' : ''].filter(Boolean).join(' · ');
  logH(p, e.pessoa, 'trabalho', `${nm}: ${partes || 'registo'}`, {id: 'h' + e.id, ts: e.ts, recebidoEm, alvo: {pedido: pedido.id, peca: peca.id, tarefa: tarefa.id}, detalhes: det});
  if (String(e.nota || '').trim()) addNota(p, {pedido: pedido.id, peca: peca.id, texto: e.nota, id: e.id + 'n', ts: e.ts}, e.pessoa, recebidoEm);
  p.aplicados.push(e.id);
  return {ok: true, avisos};
}
// o que a equipa vê = plano do chefe + as entradas deste telemóvel que o chefe ainda não juntou
function planoComEntradas(base, entradas) {
  const p = clone(base);
  for (const e of [...entradas].sort((a, b) => (a.ts < b.ts ? -1 : 1))) aplicarEntrada(p, e);
  return p;
}
// o chefe junta ficheiros de trabalho: mexe no plano e devolve o resumo
function receberTrabalho(p, ficheiros, recebidoEm) {
  recebidoEm = recebidoEm || agora();
  const r = {aplicadas: 0, ja: 0, naoEncontradas: 0, invalidas: 0, notas: 0, avisos: [], problemas: []};
  const todas = [];
  for (const f of ficheiros) for (const e of f.entradas || []) todas.push(e);
  todas.sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  const vistos = new Set();
  for (const e of todas) {
    if (vistos.has(e.id)) { r.ja++; continue; } vistos.add(e.id);
    const x = aplicarEntrada(p, e, recebidoEm);
    if (x.ja) r.ja++;
    else if (x.ok) { r.aplicadas++; if (e.tipo === 'nota' || String(e.nota || '').trim()) r.notas++; for (const a of x.avisos || []) r.avisos.push(`${e.pessoa.nome}: ${a}`); }
    else { if (x.motivo === 'nao_encontrada') r.naoEncontradas++; else r.invalidas++; r.problemas.push(`${e.pessoa ? e.pessoa.nome : '?'} (${e.ts}): ${x.erro}`); }
  }
  return r;
}

/* ---------- catálogo de peças (enche-se sozinho) ---------- */
function atualizarCatalogo(cat, p, ped) {
  for (const pc of ped.pecas) {
    const k = semAcentos(pc.pn).trim(); if (!k) continue;
    cat[k] = {pn: pc.pn, nome: pc.nome, campos: clone(pc.campos), tarefas: pc.tarefas.map(t => ({equipa: t.equipa, ops: t.ops.slice()})), usado: agora()};
  }
}
const doCatalogo = (cat, pn) => cat[semAcentos(pn).trim()] || null;
function sugestoesCatalogo(cat, q, max) {
  const lista = Object.values(cat).filter(c => !q || bate(`${c.pn} ${c.nome}`, q));
  lista.sort((a, b) => (a.usado < b.usado ? 1 : -1));
  return lista.slice(0, max || 8);
}
function valoresUsados(p, campoId) {
  const s = new Map();
  for (const ped of [...p.pedidos].reverse()) { const v = ped.campos[campoId]; if (v && !s.has(semAcentos(v))) s.set(semAcentos(v), v); }
  return [...s.values()];
}

/* ---------- ficheiros trocados ---------- */
// rotulo (opcional) = {nome, equipaId}: só identifica a quem se destina; o plano vai sempre completo
function ficheiroPlano(p, autor, rotulo) {
  p.rev = (p.rev || 0) + 1;
  const plano = clone(p);
  plano.chefes = (p.chefes || []).map(c => ({id: c.id, nome: c.nome}));   // nunca enviar os PIN
  const f = {workflow: 'plano', versao: WF_VERSAO, rev: p.rev, enviadoEm: agora(), enviadoPor: autor ? autor.nome : '', plano};
  if (rotulo && rotulo.nome) f.nome = String(rotulo.nome).trim().slice(0, 40);
  if (rotulo && rotulo.equipaId && equipaDe(p, rotulo.equipaId)) { f.paraEquipa = rotulo.equipaId; f.paraEquipaNome = equipaDe(p, rotulo.equipaId).nome; }
  return f;
}
// plano leve para o QR: o histórico só dos últimos QR_HIST_DIAS dias (os registos dentro das IPOs vão todos, nada se perde)
const QR_HIST_DIAS = 7, QR_GRANDE = 20;   // a partir de QR_GRANDE códigos, a app recomenda o ficheiro
function planoLeve(f, dias = QR_HIST_DIAS) {
  const desde = new Date(Date.parse(f.enviadoEm) - dias * 864e5).toISOString(), hist = f.plano.hist || [];
  const g = Object.assign({}, f, {plano: Object.assign({}, f.plano)});
  g.plano.hist = hist.filter(x => (x.ts || '') >= desde || (x.recebidoEm || '') >= desde);
  g.leve = {desde, tirados: hist.length - g.plano.hist.length};
  return g;
}
// o telemóvel junta ao histórico do plano leve o que já tinha (menos o das IPOs que o chefe tirou)
function juntarHistLeve(novo, antigo) {
  const ids = new Set((novo.hist || []).map(x => x.id)), peds = new Set(novo.pedidos.map(x => x.id));
  const fica = ((antigo && antigo.hist) || []).filter(x => x && x.id && !ids.has(x.id) && (!x.alvo || !x.alvo.pedido || peds.has(x.alvo.pedido)));
  if (fica.length) novo.hist = [...fica, ...(novo.hist || [])].sort((a, b) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));
  return fica.length;
}
function ficheiroTrabalho(entradas, pessoa) {
  return {workflow: 'trabalho', versao: WF_VERSAO, criadoEm: agora(), pessoa: {id: pessoa.id, nome: pessoa.nome}, entradas: clone(entradas)};
}
function ficheiroCopia(db) { return {workflow: 'copia', versao: WF_VERSAO, criadoEm: agora(), db: clone(db)}; }
// lê qualquer ficheiro do WorkFlow; devolve {tipo, dados} ou {erro}
function lerFicheiro(texto) {
  let j; try { j = JSON.parse(texto); } catch (x) { return {erro: 'O ficheiro não é um ficheiro do WorkFlow (não se consegue ler).'}; }
  if (!j || typeof j !== 'object' || !['plano', 'trabalho', 'copia'].includes(j.workflow)) return {erro: 'Este ficheiro não é do WorkFlow.'};
  if (Number(j.versao) > WF_VERSAO) return {erro: 'Este ficheiro é de uma versão mais nova da app. Atualize a app.'};
  if (j.workflow === 'plano' && !(j.plano && Array.isArray(j.plano.pedidos))) return {erro: 'O ficheiro do plano está incompleto.'};
  if (j.workflow === 'trabalho' && !Array.isArray(j.entradas)) return {erro: 'O ficheiro de trabalho está incompleto.'};
  if (j.workflow === 'copia' && !(j.db && typeof j.db === 'object')) return {erro: 'A cópia de segurança está incompleta.'};
  return {tipo: j.workflow, dados: j};
}

/* ---------- Histórico: tipos e agrupar (só para mostrar; o guardado não muda) ---------- */
const TIPOS_HIST = [['trabalho', 'Trabalho'], ['notas', 'Notas'], ['ipos', 'IPOs'], ['config', 'Configuração']];
function tipoHist(e) {
  if (e.acao === 'trabalho' || e.acao === 'corrigir') return 'trabalho';
  if (e.acao === 'nota') return 'notas';
  if (e.acao === 'pedido' || e.acao === 'ipo' || e.acao === 'arquivo') return 'ipos';
  return 'config';
}
function lerTempo(t) { const m = /(?:(\d+) h)?\s*(?:(\d+) min)?/.exec(String(t || '')); return m ? (Number(m[1]) || 0) * 60 + (Number(m[2]) || 0) : 0; }
// junta registos de trabalho seguidos da mesma pessoa na mesma tarefa (até `min` minutos entre eles);
// as notas da mesma pessoa e IPO deixadas pelo meio (ex.: ao registar) entram no grupo.
// lista do mais recente para o mais antigo; devolve [{e (o registo principal), itens: [...] do mais recente ao mais antigo}]
function agruparHist(lista, min) {
  const lim = (min == null ? 15 : min) * 60000, out = [];
  const junta = (g, e) => {
    const u = g.itens[g.itens.length - 1];
    if (!e.autor || e.autor !== g.autor || !e.alvo || e.alvo.pedido !== g.pedido || Math.abs(Date.parse(u.ts) - Date.parse(e.ts)) > lim) return false;
    if (e.acao === 'trabalho') return !g.tarefa || g.tarefa === e.alvo.tarefa;
    return e.acao === 'nota' && !!g.tarefa;   // uma nota só se junta a um grupo que já tem trabalho
  };
  for (const e of lista) {
    const g = out[out.length - 1];
    if (g && (e.acao === 'trabalho' || e.acao === 'nota') && (g.e.acao === 'trabalho' || g.e.acao === 'nota') && junta(g, e)) {
      g.itens.push(e);
      if (e.acao === 'trabalho' && !g.tarefa) { g.tarefa = e.alvo.tarefa; g.e = e; }
    } else out.push({e, itens: [e], autor: e.autor, pedido: e.alvo && e.alvo.pedido, tarefa: e.acao === 'trabalho' && e.alvo ? e.alvo.tarefa : null});
  }
  return out.map(g => ({e: g.e, itens: g.itens}));
}
// resumo de um grupo: título, partes ("+12 un. · 1 h · Em pausa") e detalhes juntos (1.º antes → último depois)
function resumoGrupo(g) {
  const trab = g.itens.filter(x => x.acao === 'trabalho');
  if (trab.length <= 1) return {titulo: g.e.txt, detalhes: g.e.detalhes || (g.e.antes != null ? [{o: '', antes: g.e.antes, depois: g.e.depois}] : [])};
  if (g.itens.length === 1) return {titulo: g.e.txt, detalhes: g.e.detalhes || (g.e.antes != null ? [{o: '', antes: g.e.antes, depois: g.e.depois}] : [])};
  const cron = [...trab].reverse(), por = new Map();
  for (const x of cron) for (const d of x.detalhes || []) { const c = por.get(d.o); if (c) c.depois = d.depois; else por.set(d.o, {o: d.o, antes: d.antes, depois: d.depois}); }
  const det = [...por.values()], F = por.get('Feito'), T = por.get('Tempo'), E = por.get('Estado');
  const un = F ? Number(F.depois) - Number(F.antes) : 0, tm = T ? lerTempo(T.depois) - lerTempo(T.antes) : 0;
  const partes = [un ? `${un > 0 ? '+' : ''}${un} un.` : '', tm ? fmtTempo(tm) : '', E ? E.depois : ''].filter(Boolean).join(' · ');
  const nm = g.e.txt.includes(': ') ? g.e.txt.slice(0, g.e.txt.lastIndexOf(': ')) : g.e.txt;
  return {titulo: `${nm}: ${partes || 'registos'}`, detalhes: det};
}

/* ---------- Excel: linhas para exportar ---------- */
function linhasExcel(p) {
  const equipas = p.equipas.filter(e => !e.arquivada || p.pedidos.some(ped => ped.pecas.some(pc => pc.tarefas.some(t => t.equipa === e.id))));
  const campos = p.campos.filter(c => !c.arquivado);
  const colunas = [{t: 'IPO', w: 14}, {t: 'Estado IPO', w: 11}, ...campos.map(c => ({t: c.nome, w: 16})), {t: 'Part-Number', w: 16}, {t: 'Sub-peça (Name)', w: 30}, {t: 'QTY', w: 7},
    {t: 'Operações', w: 16}, {t: 'Estado da peça', w: 14}];
  for (const e of equipas) colunas.push({t: `${e.nome} Operadores`, w: 18}, {t: `Qª Produzida ${e.nome}`, w: 12}, {t: `Status ${e.nome}`, w: 14}, {t: `Tempo ${e.nome} (min)`, w: 12});
  colunas.push({t: 'Criado por', w: 14}, {t: 'Criado em', w: 17}, {t: 'Notas', w: 40});
  const linhas = [];
  for (const ped of p.pedidos) for (const pc of ped.pecas) {
    const l = [ped.ipo || '', ESTADO_IPO_NOME[ped.estadoIpo] || '', ...campos.map(c => textoCampo(p, c.id, valorCampo(p, ped, pc, c.id))), pc.pn, pc.nome, pc.qty,
      pc.tarefas.map(t => nomeEquipa(p, t.equipa)).join('+'), {v: ESTADO_NOME[estadoPeca(pc)], estado: estadoPeca(pc)}];
    for (const e of equipas) {
      const t = pc.tarefas.find(t => t.equipa === e.id);
      if (!t) l.push('', '', '', ''); else l.push(t.ops.map(o => nomePessoa(p, o)).join(', '), t.feito, {v: ESTADO_NOME[t.estado], estado: t.estado}, t.tempo || 0);
    }
    l.push(ped.criadoPorNome || '', dataHora(ped.criadoEm), ped.notas.filter(n => !n.peca || n.peca === pc.id).map(n => `${n.autorNome}: ${n.texto}`).join(' | '));
    linhas.push(l);
  }
  const hcol = [{t: 'Data e hora', w: 17}, {t: 'Recebido pelo chefe', w: 17}, {t: 'Quem', w: 14}, {t: 'O quê', w: 60}, {t: 'Antes → depois', w: 40}];
  const hlin = [...p.hist].sort((a, b) => (a.ts < b.ts ? 1 : -1)).map(h => [dataHora(h.ts), h.recebidoEm ? dataHora(h.recebidoEm) : '', h.autorNome || '', h.txt,
    (h.detalhes || (h.antes != null ? [{o: '', antes: h.antes, depois: h.depois}] : [])).map(d => `${d.o ? d.o + ': ' : ''}${d.antes || '—'} → ${d.depois || '—'}`).join('; ')]);
  return [{nome: 'Plano', colunas, linhas}, {nome: 'Histórico', colunas: hcol, linhas: hlin}];
}
function dataHora(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  const z = n => String(n).padStart(2, '0');
  return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
}

if (typeof module !== 'undefined') module.exports = {WF_VERSAO, ESTADOS, ESTADO_NOME, ESTADOS_IPO, CORES_EQUIPA, uid, agora, clone, bate, fmtTempo, planoVazio, equipasIniciais,
  addEquipa, editarEquipa, arquivarEquipa, trabalhoAberto, addPessoa, editarPessoa, addCampo, editarCampo, addOpcao, editarOpcao, moverCampo, valorCampo, textoCampo,
  criarPedido, editarPedido, apagarPedido, dadosDoPedido, corrigirTarefa, addNota, estadoPeca, estadoPedido, progressoPedido, tempoPorUnidade, tarefasDaPessoa, podeRegistar, migrarCampos, pessoasNoPN, iposAbertasDe, addPessoas, podeFecharIpo, producao, fechadaEm, paraArquivar, arquivarIpos,
  QR_HIST_DIAS, QR_GRANDE, planoLeve, juntarHistLeve, novaEntrada, tsDepois, validarEntrada, aplicarEntrada, planoComEntradas, receberTrabalho, atualizarCatalogo, doCatalogo, sugestoesCatalogo, valoresUsados,
  ficheiroPlano, ficheiroTrabalho, ficheiroCopia, lerFicheiro, linhasExcel, TIPOS_HIST, tipoHist, agruparHist, resumoGrupo, achar, pessoaDe, equipaDe};
