/* WorkFlow — equipa.js
   Ecrãs do Modo Equipa (telemóvel): O meu trabalho, Plano (só ver) e Enviar (o meu trabalho, plano novo, cópias, trocar de pessoa). */
'use strict';

function porEnviar() { return (DB.entradas || []).filter(e => !e._env); }
function avisosEquipa() {
  const out = [], pend = porEnviar();
  if (pend.length) {
    const mais = pend.reduce((a, e) => (e.ts < a ? e.ts : a), pend[0].ts);
    const horas = (Date.now() - Date.parse(mais)) / 3600000;
    if (horas > 12) out.push(h('div', {class: 'banner'}, h('span', {class: 'spacer'}, `Tens ${pend.length} registo(s) por enviar desde ${quando(mais)}.`), btn('btn sm', 'Enviar', () => go('enviar'))));
  }
  const esp = avisoEspaco(); if (esp) out.push(esp);
  if (precisaLembrarCopia()) out.push(h('div', {class: 'banner'}, h('span', {class: 'spacer'}, 'Guarda uma cópia de segurança (fica nas Transferências).'), btn('btn sm', 'Guardar', () => { guardarCopia(); render(); })));
  return out;
}
function itemTarefa(p, x, me, de) {
  const {pedido, peca, tarefa} = x, eq = equipaDe(p, tarefa.equipa), pct = tarefa.qty ? 100 * tarefa.feito / tarefa.qty : 0;
  const hoje = tarefa.regs.filter(r => r.pessoa === me.id && r.ts.slice(0, 10) === new Date().toISOString().slice(0, 10)).reduce((a, r) => a + (r.qtd || 0), 0);
  const cron = DB.timers && DB.timers[tarefa.id];
  return h('button', {class: 'it' + (tarefa.estado === 'feito' ? ' dim' : ''), type: 'button', onclick: () => go('pedido', {pedido: pedido.id, foco: peca.id, de})},
    h('div', {class: 'tx'}, h('b', null, tituloPeca(peca)),
      h('small', null, [(pedido.ipo || 'Sem IPO') + (pedido.estadoIpo === 'fechada' ? ' (fechada)' : ''), peca.pn, eq ? eq.nome : '', x.porPegar ? 'por pegar' : ''].filter(Boolean).join(' · ')),
      h('div', {style: 'margin-top:6px'}, barra(pct, tarefa.estado)),
      cron ? h('small', {style: 'color:var(--ac)'}, '⏱ ', h('span', {'data-cron': cron}, cronTexto(cron))) : null),
    h('div', {class: 'rt'}, estadoTag(tarefa.estado, true), h('b', {class: 'nw', style: 'font-size:14px'}, `${fmt(tarefa.feito)}/${fmt(tarefa.qty)}`), hoje ? h('small', null, `hoje +${hoje}`) : null),
    tarefa.estado !== 'feito' && pedido.estadoIpo !== 'fechada' ? h('span', {class: 'icon', role: 'presentation', style: 'width:40px;height:40px', onclick: e => { e.stopPropagation(); registar(pedido.id, peca.id, tarefa.id); }, title: 'Registar'}, svg(ICON.plus, 18)) : null);
}
function vMeu() {
  const p = planoAtual(), me = pessoaAtual();
  const todas = tarefasDaPessoa(p, me.id);
  const f = UI.meuFiltro;
  const lista = (f === 'fazer' ? todas : tarefasDaPessoa(p, me.id, true)).filter(x => f === 'feitas' ? x.tarefa.estado === 'feito' : f === 'todas' ? true : x.tarefa.estado !== 'feito');
  const grupos = new Map();
  for (const x of lista) { const c = celulaDeEq(p, x.pedido) || 'Sem célula'; if (!grupos.has(c)) grupos.set(c, []); grupos.get(c).push(x); }
  const ordenar = arr => arr.sort((a, b) => (a.tarefa.estado === 'feito') - (b.tarefa.estado === 'feito') || (a.porPegar - b.porPegar));
  const minhas = todas.filter(x => !x.porPegar && x.tarefa.estado !== 'feito').length, pegar = todas.filter(x => x.porPegar && x.tarefa.estado !== 'feito').length;
  const hojeISO10 = new Date().toISOString().slice(0, 10);
  let hojeUn = 0, hojeMin = 0;
  for (const ped of p.pedidos) for (const pc of ped.pecas) for (const t of pc.tarefas) for (const r of t.regs) if (r.pessoa === me.id && r.ts.slice(0, 10) === hojeISO10) { hojeUn += r.qtd || 0; hojeMin += r.tempo || 0; }
  const novas = notasNovas();
  return [h('div', {class: 'hd'}, h('div', {style: 'flex:1'}, h('h1', null, `Olá, ${me.nome}`), h('div', {class: 'sub'}, `${nomeEquipa(p, me.equipa)} · plano de ${quando(DB.baseInfo && DB.baseInfo.enviadoEm)}`))),
    ...avisosEquipa(),
    h('div', {class: 'kpis', style: 'grid-template-columns:repeat(3,1fr)'},
      h('div', {class: 'kpi'}, h('b', null, minhas), h('span', null, 'minhas por fazer')),
      h('div', {class: 'kpi'}, h('b', null, pegar), h('span', null, 'por pegar')),
      h('div', {class: 'kpi'}, h('b', null, fmt(hojeUn)), h('span', null, `feitas hoje${hojeMin ? ' · ' + fmtTempo(hojeMin) : ''}`))),
    novas.length ? h('button', {class: 'banner', type: 'button', style: 'width:100%;text-align:left', onclick: () => { const {ped, n} = novas[0]; go('pedido', {pedido: ped.id, foco: n.peca, de: 'meu'}); }},
      svg(ICON.note, 18), h('span', {class: 'spacer'}, `${novas.length} nota(s) nova(s): “${novas[0].n.texto.slice(0, 60)}”`)) : null,
    h('div', {class: 'chips', style: 'margin-bottom:6px'}, [['fazer', 'Por fazer'], ['feitas', 'Concluídas'], ['todas', 'Tudo']].map(([k, l]) => btn('chip' + (f === k ? ' on' : ''), l, () => { UI.meuFiltro = k; render(); }))),
    grupos.size ? [...grupos.entries()].map(([cel, xs]) => {
      const feitas = xs.filter(x => x.tarefa.estado === 'feito').length, pct = Math.round(100 * feitas / xs.length);
      return [h('div', {class: 'grp-h'}, h('b', null, cel), h('span', {class: 'sub'}, `${xs.length} IPO(s)`), h('span', {class: 'spacer'}), barra(pct, pct === 100 ? 'feito' : ''), h('span', {class: 'sub'}, `${feitas}/${xs.length}`)),
        h('div', {class: 'stack'}, ordenar(xs).map(x => itemTarefa(p, x, me, 'meu')))];
    }) : h('div', {class: 'empty'}, f === 'feitas' ? 'Ainda não concluíste nenhuma peça.' : 'Não tens trabalho por fazer. Vê o Plano para ver tudo.')];
}
function agruparCelula(p, peds) { const g = new Map(); for (const ped of peds) { const c = celulaDeEq(p, ped) || 'Sem célula'; if (!g.has(c)) g.set(c, []); g.get(c).push(ped); } return g; }
function celulaDeEq(p, ped) { const c = campoDe(p, 'celula'); return c && !c.arquivado ? textoCampo(p, 'celula', ped.campos.celula) : ''; }
function vPlano() {
  const p = planoAtual(), f = UI.planoFiltro, me = pessoaAtual();
  const q = h('input', {class: 'in q', type: 'search', placeholder: 'Procurar IPO, Part-Number, peça…', value: f.q, 'aria-label': 'Procurar no plano'});
  q.addEventListener('input', () => { f.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.querySelector('main .q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); });
  const peds = [...p.pedidos].reverse().filter(ped => passaVer(f, ped)
    && (!f.equipa || ped.pecas.some(pc => pc.tarefas.some(t => t.equipa === f.equipa)))
    && (!f.q || bate(`${ped.ipo} ${celulaDeEq(p, ped)} ${ped.pecas.map(pc => `${pc.pn} ${pc.nome}`).join(' ')}`, f.q)));
  return [h('div', {class: 'hd'}, h('h1', null, 'Plano'), h('span', {class: 'sub'}, 'Todas as IPOs · só para ver')),
    h('div', {class: 'tools'}, q),
    h('div', {class: 'chips', style: 'margin-bottom:8px'}, chipsVer(f, p.pedidos)),
    h('div', {class: 'chips', style: 'margin-bottom:12px'}, btn('chip' + (!f.equipa ? ' on' : ''), 'Todas as equipas', () => { f.equipa = ''; render(); }),
      p.equipas.filter(e => !e.arquivada).map(e => btn('chip' + (f.equipa === e.id ? ' on' : ''), [h('span', {class: 'dot', style: `--c:${e.cor}`}), e.nome], () => { f.equipa = e.id; render(); }))),
    peds.length ? [...agruparCelula(p, peds)].map(([cel, ps]) => [h('div', {class: 'grp-h'}, h('b', null, cel), h('span', {class: 'sub'}, `${ps.length} IPO(s)`)), h('div', {class: 'stack'}, ps.map(ped => {
      const prog = progressoPedido(ped), est = estadoPedido(ped);
      const minha = ped.pecas.some(pc => pc.tarefas.some(t => podeRegistar(p, me.id, t)));
      const eqs = [...new Set(ped.pecas.flatMap(pc => pc.tarefas.map(t => t.equipa)))];
      return h('button', {class: 'it', type: 'button', onclick: () => go('pedido', {pedido: ped.id, de: 'plano'})},
        h('div', {class: 'tx'}, h('b', null, ped.ipo || 'Sem IPO', minha ? h('span', {class: 'sub', style: 'color:var(--ac);margin-left:8px;font-weight:650'}, '· a tua equipa') : null),
          h('small', null, [ped.pecas.map(pc => tituloPeca(pc)).join(', '), ped.pecas.map(pc => pc.pn).join(', '), `QTY ${fmt(ped.pecas.reduce((a, pc) => a + pc.qty, 0))}`, ped.notas.length ? `${ped.notas.length} nota(s)` : ''].filter(Boolean).join(' · ')),
          h('div', {class: 'chips', style: 'margin-top:6px;gap:4px'}, eqs.map(id => equipaPill(equipaDe(p, id)))),
          h('div', {style: 'margin-top:8px'}, barra(prog.pct, est))),
        h('div', {class: 'rt'}, estadoTag(est, true), h('small', null, `${prog.pct}%`)));
    }))]) : h('div', {class: 'empty'}, 'Nenhuma IPO com estes filtros.')];
}
function enviarMeuTrabalho() {
  const me = pessoaAtual(), pend = porEnviar();
  if (!pend.length) { toast('Não há nada por enviar.'); return; }
  const f = ficheiroTrabalho(pend, me);
  const nome = `workflow_trabalho_${me.nome.replace(/[^\p{L}\p{N}]+/gu, '-')}_${horaFicheiro()}.json`;
  descarregar(nome, JSON.stringify(f));
  for (const e of pend) e._env = agora();
  DB.ultimoEnvio = agora(); salvar(); render();
  toast('Ficheiro guardado nas Transferências. Envia-o ao chefe (WhatsApp, email…).');
}
async function abrirPlanoNovo() {
  const fs = await escolherFicheiros(false); if (!fs.length) return;
  const r = lerFicheiro(fs[0].texto);
  if (r.erro) { toast(r.erro); return; }
  if (r.tipo !== 'plano') { toast(r.tipo === 'copia' ? 'Isto é uma cópia de segurança: use "Restaurar".' : 'Este ficheiro é trabalho de uma pessoa, não um plano.'); return; }
  const atual = DB.baseInfo ? DB.baseInfo.rev : 0;
  if (r.dados.rev < atual && !await ask({title: 'Plano mais antigo', text: `Este plano (versão ${r.dados.rev}) é mais antigo do que o que tens (versão ${atual}). Abrir na mesma?`, ok: 'Abrir'})) return;
  const me = DB.pessoa;
  receberPlano(r.dados);
  if (!pessoaDe(DB.base, me)) { DB.pessoa = null; salvar(); ENTRADA = null; toast('O teu nome já não está neste plano. Escolhe outra vez.'); render(true); return; }
  toast(`Plano aberto (de ${quando(r.dados.enviadoEm)}).`); go('meu');
}
function vEnviar() {
  const me = pessoaAtual(), pend = porEnviar(), info = DB.baseInfo || {};
  return [h('div', {class: 'hd'}, h('h1', null, 'Enviar')),
    h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'O meu trabalho'),
      h('div', {class: 'sub'}, pend.length ? `${pend.length} registo(s) por enviar ao chefe.` : DB.ultimoEnvio ? `Tudo enviado (${quando(DB.ultimoEnvio)}).` : 'Ainda não registaste nada.'),
      pend.length ? h('div', {class: 'tl'}, pend.slice(-5).reverse().map(e => h('div', null, h('b', null, quando(e.ts)), ' · ', e.tipo === 'nota' ? `nota: “${e.nota}”` : e.tipo === 'ipo' ? `IPO ${e.estadoIpo === 'fechada' ? 'fechada' : 'reaberta'}` : [e.qtd ? `${e.qtd > 0 ? '+' : ''}${e.qtd} un.` : '', e.tempo ? fmtTempo(e.tempo) : '', e.estado ? ESTADO_NOME[e.estado] : ''].filter(Boolean).join(' · ')))) : null,
      btn('btn block', [svg(ICON.upload, 18), 'Enviar o meu trabalho'], enviarMeuTrabalho, {disabled: pend.length ? null : true, 'data-acao': 'enviar-trabalho'}),
      h('div', {class: 'sub'}, 'Gera um ficheiro pequeno nas Transferências; envia-o ao chefe no fim do dia.')),
    h('div', {class: 'card stack', style: 'margin-top:12px'}, h('b', {style: 'font-size:16px'}, 'Plano do chefe'),
      h('div', {class: 'sub'}, `Versão ${info.rev || '?'} · enviado por ${info.enviadoPor || '?'} ${quando(info.enviadoEm)} · aberto ${quando(info.abertoEm)}`),
      btn('btn g block', [svg(ICON.download, 18), 'Abrir plano novo'], abrirPlanoNovo, {'data-acao': 'abrir-plano'}),
      h('div', {class: 'sub'}, 'O que registaste e ainda não chegou ao chefe não se perde ao abrir um plano novo.')),
    h('div', {class: 'card stack', style: 'margin-top:12px'}, h('b', {style: 'font-size:16px'}, 'Cópia de segurança'),
      h('div', {class: 'sub'}, DB.ultimaCopia ? `Última: ${quando(DB.ultimaCopia)}.` : 'Ainda não guardaste nenhuma.'),
      h('div', {class: 'row'}, btn('btn g', [svg(ICON.save, 16), 'Guardar cópia'], () => { guardarCopia(); render(); }), btn('btn g', 'Restaurar', async () => { if (await restaurarCopia()) { ENTRADA = null; render(true); } }))),
    h('div', {class: 'row', style: 'margin-top:16px'},
      btn('btn g', [svg(ICON.me, 16), 'Trocar de pessoa'], async () => {
        const pin = DB.pins && DB.pins[me.id];
        if (pin && !await pedirPin(`PIN de ${me.nome}`, async v => await hashPin(v, pin.sal) === pin.hash)) return;
        if (porEnviar().length && !await ask({title: 'Tens trabalho por enviar', text: 'Os teus registos ficam guardados neste telemóvel e vão no próximo envio. Trocar na mesma?', ok: 'Trocar'})) return;
        DB.pessoa = null; salvar(); ENTRADA = null; render(true);
      }))];
}
