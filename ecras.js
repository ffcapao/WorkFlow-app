/* WorkFlow — ecras.js
   Ecrãs partilhados pelo chefe e pela equipa: detalhe do pedido (IPO), notas, registar trabalho (com cronómetro), corrigir (chefe) e histórico. */
'use strict';

function cronTexto(iso) {
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000)), z = n => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`;
}
const minutosDesde = iso => Math.max(1, Math.ceil((Date.now() - Date.parse(iso)) / 60000));
function eDoChefe(p, autorId) { return (p.chefes || []).some(c => c.id === autorId) || (DB.chefes || []).some(c => c.id === autorId); }
function todasNotas(p) { const out = []; for (const ped of p.pedidos) for (const n of ped.notas) out.push({ped, n}); return out; }
function notasNovas() {
  const p = planoAtual(); if (!p) return [];
  const me = eu(), vistas = new Set(DB.vistas || []);
  return todasNotas(p).filter(({n}) => !vistas.has(n.id) && (!me || n.autor !== me.id) && (DB.modo === 'chefe' ? !eDoChefe(p, n.autor) : true));
}
function marcarVistas(ids) {
  const v = new Set(DB.vistas || []); let mudou = false;
  for (const id of ids) if (!v.has(id)) { v.add(id); mudou = true; }
  if (mudou) { DB.vistas = [...v]; gravarDB(); }
}
function textoCamposPedido(p, ped) {
  return camposAtivos(p).filter(c => c.nivel !== 'peca').map(c => [c.nome, textoCampo(p, c.id, ped.campos[c.id])]).filter(x => x[1]);
}
function textoCamposPeca(p, ped, pc) {
  return camposAtivos(p).filter(c => c.nivel !== 'pedido').map(c => [c.nome, textoCampo(p, c.id, valorCampo(p, ped, pc, c.id))]).filter(x => x[1]);
}
const tituloPeca = pc => pc.nome || pc.pn || 'Peça';

/* ---------- detalhe do pedido ---------- */
function vPedido() {
  const p = planoAtual(), ped = pedidoDe(p, UI.pedido), chefe = DB.modo === 'chefe';
  const voltar = chefe ? 'pedidos' : (UI.de || 'plano');
  const back = btn('back', [svg(ICON.back, 16), chefe ? 'IPOs' : voltar === 'meu' ? 'O meu trabalho' : 'Plano'], () => go(voltar));
  if (!ped) return [back, h('div', {class: 'empty'}, 'Esta IPO já não existe no plano.')];
  const me = eu(), vistas = new Set(DB.vistas || []), pessoa = chefe ? null : pessoaAtual();
  setTimeout(() => marcarVistas(ped.notas.map(n => n.id)), 400);
  const prog = progressoPedido(ped), est = estadoPedido(ped);
  const camposPed = textoCamposPedido(p, ped);
  const acoes = chefe ? h('div', {class: 'row'},
    btn('btn g sm', [svg(ICON.edit, 16), 'Editar'], () => abrirForm(ped.id)),
    btn('btn g sm', [svg(ICON.copy, 16), 'Duplicar'], () => abrirForm(ped.id, true)),
    btn('btn red sm', [svg(ICON.trash, 16), 'Apagar'], async () => {
      if (!await ask({title: `Apagar ${ped.ipo || 'este pedido'}?`, text: 'A IPO e todo o trabalho registado nela deixam de aparecer no plano. Fica registado no histórico.', ok: 'Apagar', danger: true})) return;
      if (mudar(pl => apagarPedido(pl, ped.id, eu()), 'IPO apagada.')) go('pedidos');
    })) : acoesIpoEquipa(p, ped, pessoa);
  const notasEl = h('div', {class: 'stack'}, ped.notas.length ? ped.notas.map(n => {
    const pc = n.peca && ped.pecas.find(x => x.id === n.peca);
    return h('div', {class: 'nota' + (eDoChefe(p, n.autor) ? ' chefe' : '') + (!vistas.has(n.id) && (!me || n.autor !== me.id) ? ' nova' : '')},
      h('small', null, `${n.autorNome || '?'}${eDoChefe(p, n.autor) ? ' (chefe)' : ''} · ${quando(n.ts)}${pc ? ' · ' + tituloPeca(pc) : ''}${!vistas.has(n.id) && (!me || n.autor !== me.id) ? ' · nova' : ''}`), n.texto);
  }) : h('div', {class: 'muted small'}, 'Ainda não há notas.'));
  return [back,
    h('div', {class: 'hd'}, h('div', {style: 'flex:1;min-width:200px'}, h('h1', null, ped.ipo || 'Sem IPO'),
      h('div', {class: 'row', style: 'margin-top:6px'}, h('span', {class: 'st ipo'}, ESTADO_IPO_NOME[ped.estadoIpo]), estadoTag(est),
        h('span', {class: 'sub'}, `Criado por ${ped.criadoPorNome || '?'} · ${quando(ped.criadoEm)}`))), acoes),
    h('div', {class: 'grid2'},
      h('div', {class: 'card'}, h('div', {class: 'row'}, h('b', null, `${fmt(prog.feito)} de ${fmt(prog.total)} un.`), h('span', {class: 'spacer'}), h('span', {class: 'sub'}, `${prog.pct}%`)),
        h('div', {style: 'margin:8px 0 10px'}, barra(prog.pct, est)),
        camposPed.length ? h('div', {class: 'stack small'}, camposPed.map(([k, v]) => h('div', {class: 'row'}, h('span', {class: 'muted'}, k), h('span', {class: 'spacer'}), h('b', null, v)))) : ped.pecas.length > 1 ? h('div', {class: 'muted small'}, `${ped.pecas.length} peças`) : null),
      h('div', {class: 'card'}, h('div', {class: 'row', style: 'margin-bottom:8px'}, h('b', null, 'Notas'), h('span', {class: 'spacer'}), btn('btn g sm', [svg(ICON.note, 16), 'Escrever nota'], () => escreverNota(ped))), notasEl)),
    ped.pecas.length > 1 ? h('div', {class: 'sec'}, `Peças (${ped.pecas.length})`) : h('div', {class: 'sec'}, 'Operações'),
    h('div', {class: 'stack'}, ped.pecas.map(pc => cartaoPeca(p, ped, pc, chefe, pessoa)))];
}
function cartaoPeca(p, ped, pc, chefe, pessoa) {
  const camposPc = textoCamposPeca(p, ped, pc);
  const foco = UI.foco === pc.id;
  const el = h('div', {class: 'card', style: foco ? 'border-color:var(--ac)' : null},
    h('div', {class: 'row'}, h('div', {style: 'flex:1;min-width:160px'}, h('b', {style: 'font-size:16px'}, tituloPeca(pc)),
      h('div', {class: 'sub'}, [pc.pn, `QTY ${fmt(pc.qty)}`, ...camposPc.map(x => x[1])].filter(Boolean).join(' · '))), estadoTag(estadoPeca(pc))),
    h('div', {class: 'stack', style: 'margin-top:10px'}, pc.tarefas.map(t => linhaTarefa(p, ped, pc, t, chefe, pessoa))));
  if (foco) setTimeout(() => el.scrollIntoView({block: 'center'}), 80);
  return el;
}
function linhaTarefa(p, ped, pc, t, chefe, pessoa) {
  const eq = equipaDe(p, t.equipa), minha = pessoa && ped.estadoIpo !== 'fechada' && podeRegistar(p, pessoa.id, t), pct = t.qty ? 100 * t.feito / t.qty : 0;
  const cron = DB.timers && DB.timers[t.id];
  const regs = t.regs.length ? h('details', {class: 'regs'}, h('summary', null, `Quem fez o quê (${t.regs.length})`),
    h('div', {class: 'tl', style: 'padding:0 0 10px'}, [...t.regs].reverse().map(r => h('div', null, h('b', null, r.pessoaNome), r.ajuda ? ' (ajuda)' : '', ` · ${quando(r.ts)}`,
      [r.qtd ? ` · ${r.qtd > 0 ? '+' : ''}${r.qtd} un.` : '', r.tempo ? ` · ${fmtTempo(r.tempo)}` : '', r.estado ? ` · ${ESTADO_NOME[r.estado]}` : '', r.nota ? ` · “${r.nota}”` : ''].join(''))))) : null;
  return h('div', {style: `border:1px solid var(--ln);border-radius:12px;padding:10px 12px;${minha ? 'background:color-mix(in srgb,var(--ac) 6%,transparent);border-color:color-mix(in srgb,var(--ac) 40%,transparent)' : ''}`},
    h('div', {class: 'row'}, equipaPill(eq), minha ? h('span', {class: 'sub', style: 'color:var(--ac);font-weight:650'}, pessoa.equipa === t.equipa ? 'A tua operação' : 'A ajudar') : null,
      h('span', {class: 'sub'}, t.ops.length ? t.ops.map(o => nomePessoa(p, o)).join(' · ') : 'por pegar'), h('span', {class: 'spacer'}), estadoTag(t.estado)),
    h('div', {class: 'row', style: 'margin-top:8px'}, h('b', {class: 'nw'}, `${fmt(t.feito)} / ${fmt(t.qty)}`), h('div', {style: 'flex:1;min-width:80px'}, barra(pct, t.estado)),
      h('span', {class: 'sub nw'}, `${fmtTempo(t.tempo)}${t.feito && t.tempo ? ` · ${(t.tempo / t.feito).toFixed(1).replace('.', ',')} min/un.` : ''}`)),
    cron && minha ? h('div', {class: 'sub', style: 'margin-top:6px;color:var(--ac)'}, '⏱ Cronómetro a contar: ', h('b', {'data-cron': cron}, cronTexto(cron))) : null,
    t.estado === 'feito' ? (() => { const r = [...t.regs].reverse().find(x => x.estado === 'feito');
      return h('div', {class: 'sub', style: 'margin-top:6px', 'data-op': 'fechada'}, '✓ Operação fechada', r ? [' por ', h('b', null, r.pessoaNome), ` · ${quando(r.ts)}`] : null); })() : null,
    minha || chefe || (pessoa && ped.estadoIpo !== 'fechada' && t.estado !== 'feito') ? h('div', {class: 'row', style: 'margin-top:8px'},
      minha ? btn('btn sm', 'Registar trabalho', () => registar(ped.id, pc.id, t.id)) : null,
      minha && t.estado !== 'feito' ? btn('btn g sm', [svg(ICON.check, 16), 'Fechar operação'], () => fecharOperacao(ped.id, pc.id, t.id), {'data-acao': 'fechar-operacao'}) : null,
      minha && t.estado === 'feito' ? btn('btn g sm', 'Reabrir operação', () => reabrirOperacao(ped.id, pc.id, t.id), {'data-acao': 'reabrir-operacao'}) : null,
      !minha && !chefe && pessoa ? btn('btn g sm', 'Ajudar nesta operação', () => ajudarParte(p, ped, pc, t, pessoa), {'data-acao': 'ajudar'}) : null,
      chefe ? btn('btn g sm', 'Corrigir', () => corrigir(ped.id, pc.id, t.id)) : null) : null,
    regs);
}
async function escreverNota(ped) {
  const opts = [{label: 'O pedido inteiro', value: ''}, ...ped.pecas.map(pc => ({label: tituloPeca(pc), sub: pc.pn, value: pc.id}))];
  const alvo = ped.pecas.length > 1 ? await choose('Nota sobre…', 'Todos podem ver as notas.', opts) : '';
  if (alvo === undefined) return;
  const texto = await askText({title: 'Escrever nota', sub: alvo ? tituloPeca(ped.pecas.find(x => x.id === alvo)) : `${ped.ipo || 'Sem IPO'}`, area: true, placeholder: 'Ex.: falta resina', ok: 'Guardar nota'});
  if (!texto || !texto.trim()) return;
  if (DB.modo === 'chefe') { mudar(pl => addNota(pl, {pedido: ped.id, peca: alvo || null, texto}, eu()), 'Nota guardada. Vai no próximo "Enviar plano".'); return; }
  const pessoa = pessoaAtual();
  DB.entradas.push(novaEntrada(pessoa, {pedido: ped.id, peca: alvo || null}, {tipo: 'nota', nota: texto.trim()}));
  salvar(); render(); toast('Nota guardada. Vai com o próximo "Enviar o meu trabalho".');
}

/* ---------- fechar operações e a IPO (equipa) ---------- */
// cada equipa fecha a sua operação (= marcar "Concluído", com tempo); a IPO só fecha depois de todas, e nunca sozinha:
// a app pergunta à última. "Fechar IPO" aparece a quem é de uma equipa da IPO, quando todas as operações estão fechadas.
// Quem fechou pode reabrir enquanto não enviou; depois disso só o chefe (em Editar).
function fechoPorEnviar(pedId) { return (DB.entradas || []).find(e => e.tipo === 'ipo' && e.pedido === pedId && !e._env && e.estadoIpo === 'fechada') || null; }
function acoesIpoEquipa(p, ped, pessoa) {
  if (!pessoa) return null;
  if (ped.estadoIpo === 'fechada') {
    const f = fechoPorEnviar(ped.id);
    return f ? h('div', {class: 'row'}, btn('btn g sm', 'Reabrir', () => {
      DB.entradas = DB.entradas.filter(e => e !== f); salvar(); render(); toast('IPO reaberta.');
    }, {'data-acao': 'reabrir-ipo'})) : null;
  }
  if (!ped.pecas.some(pc => pc.tarefas.some(t => podeRegistar(p, pessoa.id, t)))) return null;
  const ts = ped.pecas.flatMap(pc => pc.tarefas), nf = ts.filter(t => t.estado === 'feito').length;
  if (!podeFecharIpo(ped)) return h('div', {class: 'stack', style: 'justify-items:end;gap:4px', 'data-ipo': 'operacoes'},
    h('span', {class: 'st ipo'}, `${nf} de ${ts.length} operações fechadas`), h('span', {class: 'sub'}, 'A IPO fecha depois de todas'));
  return h('div', {class: 'stack', style: 'justify-items:end;gap:4px'}, btn('btn sm', [svg(ICON.check, 16), 'Fechar IPO'], () => fecharIpo(ped.id), {'data-acao': 'fechar-ipo'}),
    h('span', {class: 'sub'}, 'Todas as operações fechadas'));
}
// depois de fechar a última operação que faltava: pergunta (nunca fecha sozinha)
async function perguntarFecharIpo(pedId) {
  const ped = pedidoDe(planoAtual(), pedId);
  if (!ped || ped.estadoIpo === 'fechada' || !podeFecharIpo(ped)) return false;
  const p = planoAtual(), eqs = [...new Set(ped.pecas.flatMap(pc => pc.tarefas.map(t => nomeEquipa(p, t.equipa))))];
  const quem = eqs.length > 1 ? `A ${eqs.slice(0, -1).join(', a ')} e a ${eqs.at(-1)} já fecharam as operações` : `A ${eqs[0]} já fechou a operação`;
  if (await ask({title: 'Todas as operações estão fechadas', text: `${quem} da ${ped.ipo || 'IPO'}.\nFechar também a IPO?`, ok: 'Fechar IPO', no: 'Agora não'})) { fecharIpo(ped.id, true); return true; }
  return false;
}
async function fecharOperacao(pedidoId, pecaId, tarefaId) {
  const p = planoAtual(), {pedido, peca, tarefa} = achar(p, pedidoId, pecaId, tarefaId), pessoa = pessoaAtual();
  if (!tarefa || !pessoa) return;
  if (!tarefa.tempo) { toast('Para fechar a operação, regista o tempo que demorou.'); registar(pedidoId, pecaId, tarefaId, false, 'feito'); return; }
  const eq = nomeEquipa(p, tarefa.equipa), falta = tarefa.qty - tarefa.feito;
  if (!await ask({title: `Fechar a operação ${eq}?`, text: `${pedido.ipo || 'Sem IPO'} · ${tituloPeca(peca)}\n${fmt(tarefa.feito)} de ${fmt(tarefa.qty)} un. · ${fmtTempo(tarefa.tempo)}${falta > 0 ? `\nAinda faltam ${fmt(falta)} un.` : ''}\n\nFica registado com o teu nome e vai com o próximo "Enviar o meu trabalho". Podes reabrir se for preciso.`, ok: 'Fechar operação'})) return;
  if (!tarefa.ops.includes(pessoa.id) && !await ask({title: 'Ficas como operador?', text: `Esta operação ainda não tinha ninguém da ${eq}. Ao fechá-la, ficas como operador dela.`, ok: 'Sim, fechar'})) return;
  const e = novaEntrada(pessoa, {pedido: pedido.id, peca: peca.id, tarefa: tarefa.id}, {qtd: 0, tempo: 0, estado: 'feito', ts: tsDepois(tarefa, agora())});
  const msg = validarEntrada(p, e); if (msg) { toast(msg); return; }
  DB.entradas.push(e); salvar(); render();
  if (!await perguntarFecharIpo(pedido.id)) toast('Operação fechada. Vai com o próximo "Enviar o meu trabalho".');
}
async function reabrirOperacao(pedidoId, pecaId, tarefaId) {
  const p = planoAtual(), {pedido, peca, tarefa} = achar(p, pedidoId, pecaId, tarefaId), pessoa = pessoaAtual();
  if (!tarefa || !pessoa) return;
  if (!await ask({title: `Reabrir a operação ${nomeEquipa(p, tarefa.equipa)}?`, text: 'Volta a "Em andamento". Fica registado com o teu nome.', ok: 'Reabrir'})) return;
  const e = novaEntrada(pessoa, {pedido: pedido.id, peca: peca.id, tarefa: tarefa.id}, {qtd: 0, tempo: 0, estado: 'and', ts: tsDepois(tarefa, agora())});
  const msg = validarEntrada(p, e); if (msg) { toast(msg); return; }
  DB.entradas.push(e); salvar(); render(); toast('Operação reaberta.');
}
async function fecharIpo(pedId, jaPerguntou) {
  const p = planoAtual(), ped = pedidoDe(p, pedId), pessoa = pessoaAtual(); if (!ped || !pessoa) return;
  if (!jaPerguntou && !await ask({title: `Fechar a ${ped.ipo || 'IPO'}?`, text: 'Fica registado com o teu nome e vai com o próximo "Enviar o meu trabalho". Podes reabrir enquanto não enviares.', ok: 'Fechar IPO'})) return;
  const e = novaEntrada(pessoa, {pedido: ped.id}, {tipo: 'ipo', estadoIpo: 'fechada'});
  const msg = validarEntrada(p, e); if (msg) { toast(msg); return; }
  DB.entradas.push(e); salvar(); render();
  toast('IPO fechada. Vai com o próximo "Enviar o meu trabalho".');
}

/* ---------- registar trabalho (equipa) ---------- */
// alguém de outra equipa dá uma ajuda: pergunta e abre o Registar (fica como operador, marcado como ajuda)
async function ajudarParte(p, ped, pc, t, pessoa) {
  const eq = nomeEquipa(p, t.equipa);
  if (!await ask({title: `Ajudar a ${eq}?`, text: `Não és da ${eq}, mas podes registar trabalho nesta operação. Ficas como operador e o trabalho fica com o teu nome, marcado como ajuda.`, ok: 'Sim, ajudar'})) return;
  registar(ped.id, pc.id, t.id, true);
}
function registar(pedidoId, pecaId, tarefaId, jaAjuda, preEstado) {
  const p = planoAtual(), {pedido, peca, tarefa} = achar(p, pedidoId, pecaId, tarefaId), pessoa = pessoaAtual();
  if (!tarefa || !pessoa) return;
  const falta = Math.max(0, tarefa.qty - tarefa.feito);
  let qtd = 0, estado = preEstado || (tarefa.estado === 'nao' ? 'and' : tarefa.estado);
  const qIn = h('input', {inputmode: 'numeric', value: '0', 'aria-label': 'Quantidade feita agora'});
  const setQ = v => { qtd = Math.max(-tarefa.feito, Math.round(Number(v) || 0)); qIn.value = String(qtd); };
  qIn.addEventListener('input', () => { const v = qIn.value.replace(/[^\d-]/g, ''); qIn.value = v; qtd = Math.max(-tarefa.feito, Number(v) || 0); });
  const hIn = h('input', {class: 'in', inputmode: 'numeric', placeholder: '0', 'aria-label': 'Horas'}), mIn = h('input', {class: 'in', inputmode: 'numeric', placeholder: '0', 'aria-label': 'Minutos'});
  const tempoMin = () => Math.max(0, (Number(hIn.value) || 0) * 60 + (Number(mIn.value) || 0));
  const setTempo = m => { m = Math.max(0, Math.round(m)); hIn.value = Math.floor(m / 60) || ''; mIn.value = m % 60 || ''; };
  const somaTempo = m => setTempo(tempoMin() + m);
  const cron = () => DB.timers && DB.timers[tarefa.id];
  const cronBox = h('div');
  const desenharCron = () => {
    const c = cron();
    const horas = c ? (Date.now() - Date.parse(c)) / 3600000 : 0;
    cronBox.replaceChildren(...[h('div', {class: 'timer'}, svg(ICON.history, 20), c ? h('b', {'data-cron': c}, cronTexto(c)) : h('b', {class: 'muted', style: 'font-size:15px;font-weight:600'}, 'Cronómetro parado'),
      c ? btn('btn sm', [svg(ICON.stop, 14), 'Parar e usar'], () => { somaTempo(minutosDesde(c)); delete DB.timers[tarefa.id]; salvar(); desenharCron(); toast('Tempo do cronómetro passado para o registo.'); })
        : btn('btn g sm', [svg(ICON.play, 14), 'Começar'], () => { DB.timers = DB.timers || {}; DB.timers[tarefa.id] = agora(); salvar(); desenharCron(); render(); toast('Cronómetro a contar. Pode fechar a app: continua a contar.'); })),
      c && horas > 10 ? h('div', {class: 'banner', style: 'margin:8px 0 0'}, `O cronómetro está ligado há ${Math.floor(horas)} horas. Se se esqueceu de o parar, escreva o tempo certo à mão em baixo.`) : null,
      c ? btn('link small', 'Descartar o cronómetro', () => { delete DB.timers[tarefa.id]; salvar(); desenharCron(); render(); }) : null].filter(Boolean));
  };
  desenharCron();
  const estBtns = h('div', {class: 'estados'});
  const desenharEstados = () => estBtns.replaceChildren(...ESTADOS.map(e => h('button', {type: 'button', class: 'st-b ' + (estado === e.id ? 'on' : ''), style: `color:var(${{nao: '--rd', and: '--ac', pausa: '--am', feito: '--gd'}[e.id]});background:color-mix(in srgb,currentColor 12%,transparent)`, onclick: () => { estado = e.id; desenharEstados(); }}, e.nome + (estado === e.id ? ' ✓' : ''))));
  desenharEstados();
  const nota = h('textarea', {class: 'in', placeholder: 'Ex.: falta resina', 'aria-label': 'Nota'});
  const erro = h('div', {class: 'sub', style: 'color:var(--rd)'});
  const close = openSheet([
    h('div', null, h('h3', null, tituloPeca(peca)), h('div', {class: 'sub'}, `${pedido.ipo || 'Sem IPO'} · ${nomeEquipa(p, tarefa.equipa)} · feito ${fmt(tarefa.feito)} de ${fmt(tarefa.qty)}${falta ? ` · faltam ${fmt(falta)}` : ''}`),
      h('div', {class: 'sub', style: 'font-size:12.5px', 'data-conta': 'origem'}, (() => {
        const cs = colegasNaTarefa(tarefa.id);
        return `Conta o plano do chefe de ${quando(DB.baseInfo && DB.baseInfo.enviadoEm)}` + (cs.length ? ` e o trabalho partilhado: ${cs.map(c => `${fmt(c.un)} de ${c.nome} (${quando(c.em)})`).join(', ')}.` : '. O que os colegas fizeram depois pode ainda não estar aqui.');
      })())),
    h('div', {class: 'lbl'}, 'Quantas fizeste agora?'),
    h('div', {class: 'stp'}, btn('', '−', () => setQ(qtd - 1), {'aria-label': 'Menos um'}), qIn, btn('', '+', () => setQ(qtd + 1), {'aria-label': 'Mais um'})),
    h('div', {class: 'chips'}, btn('chip', '+1', () => setQ(qtd + 1)), btn('chip', '+5', () => setQ(qtd + 5)), falta ? btn('chip', `+${falta} (tudo)`, () => setQ(falta)) : null),
    h('div', {class: 'lbl'}, 'Tempo que demorou', tarefa.tempo ? h('span', {class: 'muted'}, ` (já registado: ${fmtTempo(tarefa.tempo)})`) : null),
    cronBox,
    h('div', {class: 'row'}, h('div', {class: 'hm'}, hIn, 'h', mIn, 'min'), h('div', {class: 'chips'}, btn('chip', '+15 min', () => somaTempo(15)), btn('chip', '+30 min', () => somaTempo(30)), btn('chip', '+1 h', () => somaTempo(60)))),
    h('div', {class: 'lbl'}, 'Estado'), estBtns,
    h('div', {class: 'lbl'}, 'Nota (opcional; todos podem ver)'), nota,
    h('div', {class: 'sub'}, `Fica registado: ${pessoa.nome} · ${quando(agora())}`), erro,
    h('div', {class: 'row'}, btn('btn g', 'Cancelar', () => close()), btn('btn', 'Guardar', async () => {
      const e = novaEntrada(pessoa, {pedido: pedido.id, peca: peca.id, tarefa: tarefa.id}, {qtd, tempo: tempoMin(), estado: estado !== tarefa.estado ? estado : null, nota: nota.value.trim(), ts: tsDepois(tarefa, agora())});
      if (estado === 'feito' && tarefa.estado !== 'feito') e.estado = 'feito';
      const msg = validarEntrada(p, e);
      if (msg) { erro.textContent = msg; return; }
      if (qtd > 0 && tarefa.feito + qtd > tarefa.qty && !await ask({title: `Isto passa das ${fmt(tarefa.qty)}`, text: `Já estão feitas ${fmt(tarefa.feito)} de ${fmt(tarefa.qty)}; com estas ${fmt(qtd)} ficam ${fmt(tarefa.feito + qtd)}. Confirmas? (Se um colega já registou parte, pede-lhe o trabalho dele.)`, ok: 'Sim, registar', no: 'Corrigir'})) return;
      if (!tarefa.ops.includes(pessoa.id) && !jaAjuda) {
        if (!await ask({title: 'Ficas como operador?', text: `Esta peça ainda não tinha ninguém da ${nomeEquipa(p, tarefa.equipa)}. Ao registar, ficas como operador dela.`, ok: 'Sim, registar'})) return;
      }
      DB.entradas.push(e); salvar(); close(); render();
      // fechou a última operação que faltava: pergunta (nunca fecha sozinha)
      if (e.estado === 'feito' && await perguntarFecharIpo(pedido.id)) return;
      toast('Registado. Não te esqueças de "Enviar" no fim do dia.');
    }, {'data-acao': 'guardar-registo'}))
  ]);
}

/* ---------- corrigir (chefe) ---------- */
function corrigir(pedidoId, pecaId, tarefaId) {
  const p = DB.plano, {pedido, peca, tarefa} = achar(p, pedidoId, pecaId, tarefaId); if (!tarefa) return;
  const feito = h('input', {class: 'in num', inputmode: 'numeric', value: String(tarefa.feito), 'aria-label': 'Quantidade feita'});
  const tempo = h('input', {class: 'in num', inputmode: 'numeric', value: String(tarefa.tempo), 'aria-label': 'Tempo em minutos'});
  const est = h('select', {class: 'in', 'aria-label': 'Estado'}, ESTADOS.map(e => h('option', {value: e.id, selected: e.id === tarefa.estado ? true : null}, e.nome)));
  const close = openSheet([h('h3', null, `Corrigir · ${nomeEquipa(p, tarefa.equipa)}`), h('div', {class: 'sub'}, `${pedido.ipo || 'Sem IPO'} · ${tituloPeca(peca)} · QTY ${tarefa.qty}. Fica registado no histórico com o seu nome.`),
    h('div', {class: 'f'}, h('label', null, 'Quantidade feita'), feito), h('div', {class: 'f'}, h('label', null, 'Tempo total (minutos)'), tempo), h('div', {class: 'f'}, h('label', null, 'Estado'), est),
    h('div', {class: 'row'}, btn('btn g', 'Cancelar', () => close()), btn('btn', 'Guardar', () => { if (mudar(pl => corrigirTarefa(pl, {pedido: pedido.id, peca: peca.id, tarefa: tarefa.id}, {feito: feito.value, tempo: tempo.value, estado: est.value}, eu()), 'Corrigido.')) close(); }))]);
}

/* ---------- histórico ---------- */
// "Hoje", "Ontem", "terça, 8 dez." (dia local)
function nomeDia(iso) {
  const d = new Date(iso), k = x => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`, hoje = new Date(), ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
  if (k(d) === k(hoje)) return 'Hoje';
  if (k(d) === k(ontem)) return 'Ontem';
  const t = d.toLocaleDateString('pt-PT', {weekday: 'long', day: 'numeric', month: 'short'}).replace(/\.$/, '') + (d.getFullYear() !== hoje.getFullYear() ? ` ${d.getFullYear()}` : '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const horaMin = iso => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function vHistorico() {
  const p = planoAtual(), f = UI.hist, me = DB.modo === 'equipa' ? pessoaAtual() : null;
  const tarefaEquipa = new Map(), pedidoEquipas = new Map();
  for (const ped of p.pedidos) for (const pc of ped.pecas) for (const t of pc.tarefas) { tarefaEquipa.set(t.id, t.equipa); (pedidoEquipas.get(ped.id) || pedidoEquipas.set(ped.id, new Set()).get(ped.id)).add(t.equipa); }
  const daEquipa = (e, eq) => !!e.alvo && (e.alvo.tarefa ? tarefaEquipa.get(e.alvo.tarefa) === eq : !!(pedidoEquipas.get(e.alvo.pedido) || new Set()).has(eq));
  const pessoas = [...(p.chefes || []), ...p.pessoas];
  const minha = !!(me && me.equipa && f.minha !== false);
  let lista = [...p.hist].sort((a, b) => (a.ts < b.ts ? 1 : -1));
  if (minha) lista = lista.filter(e => daEquipa(e, me.equipa));
  if (f.tipo) lista = lista.filter(e => tipoHist(e) === f.tipo);
  if (f.q) lista = lista.filter(e => bate(`${e.txt} ${e.autorNome} ${(e.detalhes || []).map(d => `${d.o} ${d.antes} ${d.depois}`).join(' ')}`, f.q));
  if (f.pessoa) lista = lista.filter(e => e.autor === f.pessoa);
  if (f.equipa && !minha) lista = lista.filter(e => daEquipa(e, f.equipa));
  if (f.de) lista = lista.filter(e => new Date(e.ts) >= new Date(f.de + 'T00:00'));
  if (f.ate) lista = lista.filter(e => new Date(e.ts) <= new Date(f.ate + 'T23:59:59'));
  const total = lista.length; lista = lista.slice(0, f.n);
  const sel = (val, lab, opts, on) => h('select', {class: 'in', 'aria-label': lab, onchange: e => { on(e.target.value); render(); }}, h('option', {value: ''}, lab), opts.map(o => h('option', {value: o.id, selected: o.id === val ? true : null}, o.nome)));
  const q = h('input', {class: 'in q', type: 'search', placeholder: 'Procurar no histórico…', value: f.q, 'aria-label': 'Procurar no histórico'});
  q.addEventListener('input', () => { f.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.querySelector('main .q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); });
  const data = (val, lab, on) => h('input', {class: 'in', type: 'date', value: val, 'aria-label': lab, title: lab, style: 'width:auto;border-radius:999px;min-height:34px;padding:4px 12px;font-size:13px', onchange: e => { on(e.target.value); render(); }});
  const chip = (on, txt, fn, attrs) => h('button', Object.assign({class: 'chip' + (on ? ' on' : ''), type: 'button', onclick: () => { fn(); render(); }}, attrs || {}), txt);
  // uma linha (ou um grupo de registos seguidos): hora, cor da equipa, resumo; tocar abre os pormenores
  const linha = g => {
    const e = g.e, r = resumoGrupo(g), eq = e.alvo && e.alvo.tarefa ? equipaDe(p, tarefaEquipa.get(e.alvo.tarefa)) : null;
    const tarde = g.itens.find(x => x.recebidoEm && Date.parse(x.recebidoEm) - Date.parse(x.ts) > 3600000);
    const estranha = g.itens.some(x => x.recebidoEm && Date.parse(x.ts) > Date.parse(x.recebidoEm) + 600000);
    const abrir = e.alvo && e.alvo.pedido && pedidoDe(p, e.alvo.pedido);
    const nt = g.itens.filter(x => x.acao === 'trabalho').length, nn = g.itens.length - nt;
    const quem = [e.autorNome || '?', nt > 1 ? `${nt} registos` + (horaMin(g.itens[g.itens.length - 1].ts) !== horaMin(g.itens[0].ts) ? `, ${horaMin(g.itens[g.itens.length - 1].ts)}–${horaMin(g.itens[0].ts)}` : '') : '', nn && g.itens.length > 1 ? (nn > 1 ? `${nn} notas` : 'com nota') : '', tarde ? `chegou ao chefe ${dataHora(tarde.recebidoEm)}` : ''].filter(Boolean).join(' · ');
    return h('details', {class: 'hl', 'data-grupo': g.itens.length},
      h('summary', null, h('span', {class: 'hh'}, horaMin(e.ts)), h('span', {class: 'hp', style: `--c:${eq ? eq.cor : 'var(--mu)'}`}),
        h('span', {class: 'hx'}, h('b', null, r.titulo), h('small', null, quem)), estranha ? h('span', {class: 'ha', title: 'Hora estranha'}, '⚠') : null),
      h('div', {class: 'hd2'},
        r.detalhes.length ? h('div', null, r.detalhes.map(d => h('div', null, `${d.o ? d.o + ': ' : ''}${d.antes || '—'} → ${d.depois || '—'}`))) : null,
        g.itens.length > 1 ? h('div', {class: 'hsub'}, g.itens.map(x => { const t = x.txt.includes(': ') ? x.txt.slice((x.acao === 'nota' ? x.txt.indexOf(': ') : x.txt.lastIndexOf(': ')) + 2) : x.txt; return h('div', null, `${horaMin(x.ts)} · ${x.acao === 'nota' ? 'Nota: ' + t : t}`); })) : null,
        g.itens.some(x => x.recebidoEm) && !tarde ? h('div', {class: 'hsub'}, `Chegou ao chefe ${dataHora(g.itens[0].recebidoEm || e.recebidoEm)}`) : null,
        estranha ? h('div', {style: 'color:var(--am)'}, '⚠ Hora estranha (no futuro em relação à chegada): o relógio do telemóvel pode estar errado.') : null,
        abrir ? btn('btn g sm', 'Abrir a IPO', () => go('pedido', {pedido: e.alvo.pedido, foco: e.alvo.peca, de: 'historico'})) : null));
  };
  const dias = [];
  for (const g of agruparHist(lista)) { const d = nomeDia(g.e.ts); if (!dias.length || dias[dias.length - 1].d !== d) dias.push({d, gs: []}); dias[dias.length - 1].gs.push(g); }
  const filtrado = f.q || f.pessoa || f.equipa || f.de || f.ate || f.tipo;
  return [h('div', {class: 'hd'}, h('h1', null, 'Histórico'), h('span', {class: 'sub'}, `${fmt(total)} alteração(ões)`)),
    me && me.equipa ? h('div', {class: 'chips', style: 'margin-bottom:10px'},
      chip(minha, 'A minha equipa', () => { f.minha = true; }, {'data-hist': 'minha'}), chip(!minha, 'Tudo', () => { f.minha = false; }, {'data-hist': 'tudo'})) : null,
    h('div', {class: 'chips', style: 'margin-bottom:10px'}, chip(!f.tipo, 'Tudo', () => { f.tipo = ''; }, {'data-tipo': ''}),
      TIPOS_HIST.filter(([k]) => !(minha && k === 'config')).map(([k, l]) => chip(f.tipo === k, l, () => { f.tipo = k; }, {'data-tipo': k}))),
    h('div', {class: 'tools'}, q, sel(f.pessoa, 'Todas as pessoas', pessoas, v => { f.pessoa = v; }), minha ? null : sel(f.equipa, 'Todas as equipas', p.equipas, v => { f.equipa = v; }),
      data(f.de, 'Desde', v => { f.de = v; }), data(f.ate, 'Até', v => { f.ate = v; }),
      filtrado ? btn('link small', 'Limpar filtros', () => { Object.assign(f, {q: '', pessoa: '', equipa: '', de: '', ate: '', tipo: ''}); render(); }) : null),
    dias.length ? h('div', null, dias.map(x => [h('div', {class: 'sec hdia'}, x.d), h('div', {class: 'hlist'}, x.gs.map(linha))]),
      total > f.n ? btn('btn g block', `Mostrar mais (${fmt(total - f.n)})`, () => { f.n += 200; render(); }) : null) : h('div', {class: 'empty'}, 'Nada no histórico com estes filtros.')];
}

/* ---------- QR: mostrar e ler (qr.js faz os códigos; aqui ficam as folhas) ---------- */
// mostra um ficheiro do WorkFlow em QR (um ou uma sequência que muda sozinha). fim = {label, fn} (botão extra)
// o que é um ficheiro do WorkFlow (para escrever nas imagens e dar nome aos ficheiros)
function rotuloQR(texto, extra) {
  let f = null; try { f = JSON.parse(texto); } catch (e) { /* texto solto */ }
  const d = new Date((f && (f.enviadoEm || f.criadoEm)) || Date.now()), z = n => String(n).padStart(2, '0');
  const dia = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`;
  const quandoTxt = `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
  const limpo = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'x';
  if (f && f.workflow === 'plano') {
    const nm = extra && extra.nome, eq = extra && extra.equipa;
    return {t: [nm || 'Plano do chefe', eq].filter(Boolean).join(' · '), d: [`versão ${f.rev || '?'}`, f.enviadoPor, quandoTxt].filter(Boolean).join(' · '),
      nome: ['WorkFlow', nm ? limpo(nm) : 'plano', eq ? limpo(eq) : '', `v${f.rev || 0}`, dia].filter(Boolean).join('_')};
  }
  if (f && f.workflow === 'trabalho') { const n = (f.entradas || []).length;
    return {t: `Trabalho de ${f.pessoa ? f.pessoa.nome : '?'}`, d: `${n} registo${n === 1 ? '' : 's'} · ${quandoTxt}`, nome: `WorkFlow_trabalho_${limpo(f.pessoa && f.pessoa.nome)}_${dia}`}; }
  return {t: 'WorkFlow', d: quandoTxt, nome: `WorkFlow_${dia}`};
}
// imagem PNG de uma parte: o QR com o que é escrito por cima (fundo branco, letra preta)
function imagemQR(q, rot, i, total) {
  const esc = 8, lado = (q.n + 8) * esc, topo = 96, cv = document.createElement('canvas');
  cv.width = Math.max(lado, 560); cv.height = lado + topo;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#111'; c.textAlign = 'center';
  c.font = '600 24px system-ui, sans-serif'; c.fillText(`WorkFlow · ${rot.t}`, cv.width / 2, 34, cv.width - 24);
  c.font = '20px system-ui, sans-serif'; c.fillStyle = '#444';
  c.fillText([rot.d, total > 1 ? `parte ${i + 1} de ${total}` : ''].filter(Boolean).join(' · '), cv.width / 2, 66, cv.width - 24);
  const x0 = Math.round((cv.width - lado) / 2); c.fillStyle = '#000';
  for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.m[y][x]) c.fillRect(x0 + (x + 4) * esc, topo + (y + 4) * esc, esc, esc);
  return new Promise(res => cv.toBlob(res, 'image/png'));
}
// guarda todas as partes como imagens: no telemóvel abre a partilha (galeria, WhatsApp…), senão descarrega uma a uma
async function guardarImagensQR(partes, cache, rot) {
  const total = partes.length, w = String(total).length, ficheiros = [];
  for (let i = 0; i < total; i++) {
    if (!cache.has(i)) cache.set(i, qrCriar(partes[i], 'M'));
    const nome = total > 1 ? `${rot.nome}_parte_${String(i + 1).padStart(w, '0')}_de_${total}.png` : `${rot.nome}.png`;
    ficheiros.push(new File([await imagemQR(cache.get(i), rot, i, total)], nome, {type: 'image/png'}));
  }
  try {
    if (navigator.canShare && navigator.share && navigator.canShare({files: ficheiros})) {
      await navigator.share({files: ficheiros, title: `WorkFlow · ${rot.t}`}); toast(total > 1 ? `${total} imagens partilhadas.` : 'Imagem partilhada.'); return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  for (const f of ficheiros) { descarregar(f.name, f, 'image/png'); await new Promise(r => setTimeout(r, 150)); }
  toast(total > 1 ? `${total} imagens guardadas (${rot.nome}_parte_…). Para ler: "Ler de imagem" e escolher todas.` : 'Imagem guardada.');
}
// alt = {label, fn}: enviar o ficheiro em vez do QR (recomendado quando o QR fica muito grande)
async function mostrarQR(titulo, texto, sub, fim, extra, alt) {
  const partes = await qrPacotes(texto);
  if (!partes) { toast('É demasiado grande para QR. Envie o ficheiro.'); if (alt) alt.fn(); return; }
  if (alt && partes.length > QR_GRANDE) {
    const v = await choose(`QR muito grande (${partes.length} QR)`, 'É grande para passar por QR: os telemóveis demoram a ler tudo e podem falhar partes. É recomendado enviares o ficheiro (WhatsApp, email…).',
      [{value: 'f', label: alt.label + ' (recomendado)'}, {value: 'q', label: 'Mostrar o QR na mesma', sub: `${partes.length} códigos · cerca de ${Math.ceil(partes.length * 0.45)} s por volta`}]);
    if (v === 'f') { alt.fn(); return; }
    if (v !== 'q') return;
  }
  const lado = Math.min(window.innerWidth - 56, 440), cache = new Map();
  const cv = h('canvas', {class: 'qrcv', 'aria-label': 'Código QR', 'data-partes': partes.length}), info = h('div', {class: 'sub', style: 'text-align:center', 'data-qr': 'info'});
  let i = 0, pausa = false, timer = null;
  const mostrar = () => {
    if (!cache.has(i)) cache.set(i, qrCriar(partes[i], 'M'));
    qrDesenhar(cv, cache.get(i), lado * (window.devicePixelRatio || 1)); cv.style.width = cv.style.height = lado + 'px';
    info.textContent = partes.length > 1 ? `Código ${i + 1} de ${partes.length}${pausa ? ' (em pausa)' : ''}` : '';
  };
  const passo = d => { i = (i + d + partes.length) % partes.length; mostrar(); };
  const ctrl = partes.length > 1 ? h('div', {class: 'row', style: 'justify-content:center'},
    btn('btn g sm', '‹', () => { pausa = true; passo(-1); }, {'aria-label': 'Anterior'}),
    btn('btn g sm', 'Pausa', e => { pausa = !pausa; e.currentTarget.textContent = pausa ? 'Continuar' : 'Pausa'; mostrar(); }, {'data-acao': 'qr-pausa'}),
    btn('btn g sm', '›', () => { pausa = true; passo(1); }, {'aria-label': 'Seguinte'})) : null;
  const close = openSheet([h('h3', null, titulo),
    h('div', {class: 'sub', style: 'white-space:pre-line'}, sub || 'No outro aparelho: WorkFlow → Ler QR, e aponta a câmara para aqui.'),
    partes.length > 1 ? h('div', {class: 'sub'}, `São ${partes.length} códigos que mudam sozinhos: mantém a câmara apontada até ler todos (a ordem não importa).`) : null,
    h('div', {class: 'qrbox'}, cv), info, ctrl,
    btn('btn g block', [svg(ICON.download, 16), partes.length > 1 ? `Guardar como imagens (${partes.length})` : 'Guardar como imagem'], async e => {
      const b = e.currentTarget; b.disabled = true; try { await guardarImagensQR(partes, cache, rotuloQR(texto, extra)); } finally { b.disabled = false; } }, {'data-acao': 'qr-guardar'}),
    h('div', {class: 'row'}, btn('btn g', 'Fechar', () => close()), fim ? btn('btn', fim.label, () => { close(); fim.fn(); }, {'data-acao': 'qr-fim'}) : null)],
  () => clearInterval(timer));
  mostrar();
  if (partes.length > 1) timer = setInterval(() => { if (!pausa) passo(1); }, 450);
}
// lê QR do WorkFlow com a câmara ou de imagens; quando tem tudo chama aoLer(texto)
function lerQR(titulo, aoLer) {
  const col = qrColetor(), estado = h('div', {class: 'sub', style: 'text-align:center', 'data-qr': 'estado'}, 'A ligar a câmara…');
  const video = h('video', {class: 'qrvid', playsinline: true, muted: true, autoplay: true});
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', {willReadFrequently: true});
  let stream = null, vivo = true, ocupado = false, det = null, n = 0;
  try { if ('BarcodeDetector' in window) det = new BarcodeDetector({formats: ['qr_code']}); } catch (e) { det = null; }
  const parar = () => { vivo = false; if (stream) stream.getTracks().forEach(t => t.stop()); };
  // tenta ler uma imagem/fotograma; devolve o texto ou null
  const ler = async (fonte, w, hh) => {
    if (det && n++ % 2 === 0) { try { const r = await det.detect(fonte); if (r.length) return r.map(x => x.rawValue); } catch (e) { /* usa o leitor da app */ } }
    const esc = Math.min(1, 1000 / Math.max(w, hh)); cv.width = Math.round(w * esc); cv.height = Math.round(hh * esc);
    ctx.drawImage(fonte, 0, 0, cv.width, cv.height);
    const t = qrLer(ctx.getImageData(0, 0, cv.width, cv.height));
    return t ? [t] : [];
  };
  const tratar = async textos => {
    for (const t of textos) {
      const r = await col.juntar(t);
      if (r.estado === 'outro') estado.textContent = 'Este QR não é do WorkFlow.';
      else if (r.estado === 'erro') estado.textContent = 'Não foi possível ler os dados. Tenta outra vez.';
      else if (r.estado === 'parte') { estado.textContent = `Lidos ${r.tem} de ${r.total} códigos… continua a apontar.`; if (navigator.vibrate) navigator.vibrate(30); }
      else if (r.estado === 'fim') { if (navigator.vibrate) navigator.vibrate(80); parar(); close(); aoLer(r.texto); return true; }
    }
    return false;
  };
  const ciclo = async () => {
    if (!vivo) return;
    if (!ocupado && video.readyState >= 2 && video.videoWidth) {
      ocupado = true;
      try { await tratar(await ler(video, video.videoWidth, video.videoHeight)); } catch (e) { /* fotograma seguinte */ }
      ocupado = false;
    }
    if (vivo) setTimeout(ciclo, 120);
  };
  const imagens = async () => {
    const fs = await new Promise(res => {
      const inp = h('input', {type: 'file', accept: 'image/*', multiple: true, style: 'display:none'});
      inp.addEventListener('change', () => { const l = [...inp.files]; inp.remove(); res(l); }); document.body.append(inp); inp.click();
    });
    let algum = false;
    for (const f of fs) {
      let bmp; try { bmp = await createImageBitmap(f); } catch (e) { continue; }
      const ts = await ler(bmp, bmp.width, bmp.height); if (ts.length) algum = true;
      if (await tratar(ts)) return;
    }
    if (fs.length && !algum) estado.textContent = 'Não encontrei nenhum QR nessa imagem.';
  };
  const close = openSheet([h('h3', null, titulo), h('div', {class: 'qrbox'}, video), estado,
    h('div', {class: 'row'}, btn('btn g', 'Fechar', () => close()), btn('btn g', [svg(ICON.download, 16), 'Ler de imagem'], imagens, {'data-acao': 'qr-imagem'}))], parar);
  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}}, audio: false});
      if (!vivo) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream; await video.play().catch(() => {});
      estado.textContent = 'Aponta para o QR.'; ciclo();
    } catch (e) { video.remove(); estado.textContent = 'Sem câmara (ou sem autorização). Podes ler a partir de uma imagem: tira uma fotografia ou captura de ecrã ao QR.'; }
  })();
  return close;
}
