/* WorkFlow — chefe.js
   Ecrãs do Modo Chefe: Painel, Pedidos (tabela), Novo/Editar pedido, Equipas e pessoas, Campos do pedido, Envios, Cópias e Excel. */
'use strict';

const celulaDe = (p, ped) => (campoDe(p, 'celula') && !campoDe(p, 'celula').arquivado ? textoCampo(p, 'celula', ped.campos.celula) : '') || '';
function pillsPeca(p, pc) {
  return pc.tarefas.map(t => equipaPill(equipaDe(p, t.equipa), t.estado === 'feito' ? fmt(t.feito) : `${fmt(t.feito)}/${fmt(t.qty)}`, t.estado === 'feito' ? 'feito' : t.estado === 'pausa' ? 'pausa' : ''));
}
function exportarExcel() {
  const p = DB.plano;
  descarregar(`workflow_${hojeISO()}.xlsx`, new Blob([xlsxBytes(linhasExcel(p))], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  toast('Excel exportado (nas Transferências).');
}
function avisoCopia() {
  const esp = avisoEspaco();
  if (!precisaLembrarCopia()) return esp;
  return [esp, h('div', {class: 'banner'}, h('span', {class: 'spacer'}, DB.ultimaCopia ? `A última cópia de segurança foi ${quando(DB.ultimaCopia)}.` : 'Ainda não há nenhuma cópia de segurança.'),
    btn('btn sm', 'Guardar cópia', () => { guardarCopia(); render(); }))];
}

/* ---------- Painel ---------- */
const PERIODOS = [['hoje', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês'], ['tudo', 'Tudo']];
function inicioPeriodo(per) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (per === 'semana') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));   // segunda-feira
  else if (per === 'mes') d.setDate(1);
  else if (per !== 'hoje') return null;
  return d.toISOString();
}
const minUn = (min, un) => (un && min ? `${(min / un).toFixed(1).replace('.', ',')} min/un.` : '');
function cartaoProducao(p) {
  const per = UI.prodPer || 'semana', r = producao(p, inicioPeriodo(per));
  const eqs = p.equipas.filter(e => r.porEquipa[e.id] || !e.arquivada);
  const pessoas = Object.values(r.porPessoa).sort((a, b) => b.un - a.un || b.min - a.min);
  const linha = (cab, un, min, extra) => h('div', {class: 'row', style: 'min-height:30px'}, cab, h('span', {class: 'spacer'}), h('b', {class: 'nw'}, `${fmt(un)} un.`), h('span', {class: 'sub nw', style: 'min-width:64px;text-align:right'}, min ? fmtTempo(min) : '—'), extra);
  return h('div', {class: 'card', 'data-cartao': 'producao'},
    h('div', {class: 'row'}, h('b', {style: 'font-size:16px'}, 'Produção'), h('span', {class: 'spacer'}),
      h('div', {class: 'chips'}, PERIODOS.map(([k, l]) => btn('chip' + (per === k ? ' on' : ''), l, () => { UI.prodPer = k; render(); })))),
    h('div', {class: 'kpis', style: 'margin:12px 0 6px'},
      h('div', {class: 'kpi'}, h('b', null, fmt(r.un)), h('span', null, 'unidades feitas')),
      h('div', {class: 'kpi'}, h('b', null, fmt(r.fechadas)), h('span', null, 'IPOs fechadas')),
      h('div', {class: 'kpi'}, h('b', null, r.min ? fmtTempo(r.min) : '0 min'), h('span', null, 'tempo registado'))),
    r.registos ? h('div', {class: 'grid2'},
      h('div', null, h('div', {class: 'sec', style: 'margin-top:6px'}, 'Por equipa'), eqs.filter(e => r.porEquipa[e.id]).map(e => {
        const x = r.porEquipa[e.id];
        return linha(h('span', {class: 'row', style: 'gap:8px'}, h('span', {class: 'dot', style: `--c:${e.cor}`}), h('b', null, e.nome)), x.un, x.min, h('span', {class: 'sub nw', style: 'min-width:86px;text-align:right'}, minUn(x.min, x.un)));
      })),
      h('div', null, h('div', {class: 'sec', style: 'margin-top:6px'}, 'Por pessoa'), pessoas.map(x => linha(h('b', null, x.nome), x.un, x.min))))
      : h('div', {class: 'muted small', style: 'margin-top:6px'}, 'Nenhum registo de trabalho neste período.'));
}
function vPainel() {
  const p = DB.plano, abertos = p.pedidos.filter(x => x.estadoIpo !== 'fechada');
  let tot = 0, feito = 0, pausa = 0, nao = 0;
  for (const ped of abertos) { const g = progressoPedido(ped); tot += g.total; feito += g.feito; for (const pc of ped.pecas) for (const t of pc.tarefas) { if (t.estado === 'pausa') pausa++; if (t.estado === 'nao') nao++; } }
  const novas = notasNovas();
  const equipas = p.equipas.filter(e => !e.arquivada);
  return [h('div', {class: 'hd'}, h('h1', null, 'Painel'), btn('btn', [svg(ICON.plus, 16), 'Novas IPOs'], () => abrirForm())), avisoCopia(),
    cartaoProducao(p),
    h('div', {class: 'sec'}, 'Em curso'),
    h('div', {class: 'kpis'},
      h('button', {class: 'kpi tap', type: 'button', style: 'text-align:left', onclick: () => { UI.filtros.ver = 'abertas'; go('pedidos'); }}, h('b', null, fmt(abertos.length)), h('span', null, 'IPOs abertas')),
      h('div', {class: 'kpi'}, h('b', null, `${tot ? Math.round(100 * feito / tot) : 0}%`), h('span', null, `das abertas (${fmt(feito)} de ${fmt(tot)} un.)`)),
      h('div', {class: 'kpi'}, h('b', {style: pausa ? 'color:var(--am)' : null}, fmt(pausa)), h('span', null, 'tarefas em pausa')),
      h('div', {class: 'kpi'}, h('b', {style: nao ? 'color:var(--rd)' : null}, fmt(nao)), h('span', null, 'tarefas por iniciar'))),
    h('div', {class: 'grid2'},
      h('div', {class: 'card'}, h('b', null, 'Trabalho aberto por equipa'), h('div', {class: 'stack', style: 'margin-top:10px'}, equipas.length ? equipas.map(e => {
        const ab = trabalhoAberto(p, e.id);
        return h('div', {class: 'row'}, h('span', {class: 'dot', style: `--c:${e.cor}`}), h('b', {style: 'min-width:70px'}, e.nome),
          h('span', {class: 'sub spacer'}, ab.pecas ? `${fmt(ab.pecas)} IPO(s) · ${fmt(ab.un)} un. por fazer` : 'sem trabalho aberto'));
      }) : h('div', {class: 'muted small'}, 'Sem equipas.'))),
      h('div', {class: 'card'}, h('div', {class: 'row'}, h('b', null, 'Notas novas'), novas.length ? h('span', {class: 'bdg'}, novas.length) : null),
        h('div', {class: 'stack', style: 'margin-top:10px'}, novas.length ? novas.slice(0, 8).map(({ped, n}) => h('button', {class: 'opt', type: 'button', onclick: () => go('pedido', {pedido: ped.id, foco: n.peca})},
          h('small', null, `${n.autorNome} · ${ped.ipo || 'Sem IPO'} · ${quando(n.ts)}`), n.texto)) : h('div', {class: 'muted small'}, 'Não há notas por ler.')))),
    h('div', {class: 'sec'}, 'Últimos envios recebidos'),
    (DB.recebidos || []).length ? h('div', {class: 'stack'}, [...DB.recebidos].reverse().slice(0, 6).map(r => h('div', {class: 'it'}, h('div', {class: 'tx'}, h('b', null, r.pessoa || r.nome), h('small', null, `${quando(r.em)} · ${r.resumo}`)))))
      : h('div', {class: 'empty'}, 'Ainda não recebeu trabalho. Em "Envios" → "Receber trabalho".')];
}

/* ---------- Pedidos (tabela) ---------- */
function vPedidos() {
  const p = DB.plano, f = UI.filtros;
  const passa = (ped, pc) => {
    if (!passaVer(f, ped)) return false;
    if (f.equipa && !pc.tarefas.some(t => t.equipa === f.equipa)) return false;
    if (f.pessoa && !pc.tarefas.some(t => t.ops.includes(f.pessoa))) return false;
    if (f.estado && estadoPeca(pc) !== f.estado) return false;
    if (f.q && !bate(`${ped.ipo} ${pc.pn} ${pc.nome} ${Object.keys(ped.campos).map(k => textoCampo(p, k, ped.campos[k])).join(' ')} ${Object.keys(pc.campos).map(k => textoCampo(p, k, pc.campos[k])).join(' ')}`, f.q)) return false;
    return true;
  };
  const grupos = new Map();
  for (const ped of [...p.pedidos].reverse()) {
    const pcs = ped.pecas.filter(pc => passa(ped, pc)); if (!pcs.length) continue;
    const c = celulaDe(p, ped) || 'Sem célula';
    if (!grupos.has(c)) grupos.set(c, []);
    grupos.get(c).push([ped, pcs]);
  }
  const abertos = p.pedidos.filter(x => x.estadoIpo !== 'fechada');
  let tot = 0, feito = 0, pausa = 0, nao = 0;
  for (const ped of abertos) { const g = progressoPedido(ped); tot += g.total; feito += g.feito; for (const pc of ped.pecas) { const e = estadoPeca(pc); if (e === 'pausa') pausa++; if (e === 'nao') nao++; } }
  const camposPeca = camposAtivos(p).filter(c => c.id !== 'celula');
  const q = h('input', {class: 'in q', type: 'search', placeholder: 'Procurar IPO, Part-Number, peça…', value: f.q, 'aria-label': 'Procurar'});
  q.addEventListener('input', () => { f.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { render(); const n = document.querySelector('main .q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); });
  const sel = (k, lab, opts) => h('select', {class: 'in', 'aria-label': lab, onchange: e => { f[k] = e.target.value; render(); }}, h('option', {value: ''}, lab), opts.map(o => h('option', {value: o.id, selected: o.id === f[k] ? true : null}, o.nome)));
  const linhas = [];
  for (const [cel, peds] of grupos) {
    linhas.push(h('tr', {class: 'grp'}, h('td', {colspan: 7 + camposPeca.length}, cel)));
    for (const [ped, pcs] of peds) pcs.forEach((pc, i) => {
      const nn = ped.notas.filter(n => !n.peca || n.peca === pc.id).length;
      linhas.push(h('tr', {class: 'lin', onclick: () => go('pedido', {pedido: ped.id, foco: pc.id})},
        h('td', {class: 'nw'}, i === 0 ? h('b', null, ped.ipo || 'Sem IPO') : h('span', {class: 'muted'}, '〃'), i === 0 && ped.estadoIpo !== 'aberta' ? h('div', {class: 'sub'}, ESTADO_IPO_NOME[ped.estadoIpo]) : null),
        h('td', {class: 'nw'}, pc.pn),
        h('td', null, pc.nome),
        camposPeca.map(c => h('td', {class: 'sub'}, textoCampo(p, c.id, valorCampo(p, ped, pc, c.id)))),
        h('td', {class: 'n'}, fmt(pc.qty)),
        h('td', null, h('div', {class: 'pills'}, pillsPeca(p, pc))),
        h('td', null, estadoTag(estadoPeca(pc))),
        h('td', {class: 'sub nw', title: nn ? `${nn} nota(s)` : null}, nn ? [svg(ICON.note, 14), ' ', nn] : '')));
    });
  }
  return [h('div', {class: 'hd'}, h('h1', null, 'IPOs'), btn('btn g', [svg(ICON.excel, 16), 'Exportar Excel'], exportarExcel), btn('btn', [svg(ICON.plus, 16), 'Novas IPOs'], () => abrirForm())),
    avisoCopia(),
    h('div', {class: 'kpis'},
      h('div', {class: 'kpi'}, h('b', null, fmt(abertos.length)), h('span', null, 'IPOs abertas')),
      h('div', {class: 'kpi'}, h('b', null, `${tot ? Math.round(100 * feito / tot) : 0}%`), h('span', null, 'concluído')),
      h('div', {class: 'kpi'}, h('b', {style: pausa ? 'color:var(--am)' : null}, fmt(pausa)), h('span', null, 'peças em pausa')),
      h('div', {class: 'kpi'}, h('b', {style: nao ? 'color:var(--rd)' : null}, fmt(nao)), h('span', null, 'peças por iniciar'))),
    h('div', {class: 'tools'}, q, sel('equipa', 'Todas as equipas', p.equipas), sel('estado', 'Todos os estados', ESTADOS), sel('pessoa', 'Todas as pessoas', p.pessoas),
      h('div', {class: 'chips'}, chipsVer(f, p.pedidos))),
    p.pedidos.length ? (linhas.length ? h('div', {class: 'tbl-wrap'}, h('table', {class: 'tbl'},
      h('thead', null, h('tr', null, h('th', null, 'IPO'), h('th', null, 'Part-Number'), h('th', null, 'Peça'), camposPeca.map(c => h('th', null, c.nome)), h('th', {class: 'n'}, 'QTY'), h('th', null, 'Equipas'), h('th', null, 'Estado'), h('th', null, ''))),
      h('tbody', null, linhas))) : h('div', {class: 'empty'}, 'Nenhuma IPO com estes filtros.'))
      : h('div', {class: 'empty'}, 'Ainda não há IPOs. Carregue em "Novas IPOs" para criar as primeiras.')];
}

/* ---------- Novas IPOs / Editar IPO ---------- */
// Cada IPO é uma peça (um Part-Number com a sua QTY). No "Novas IPOs" cada linha é uma IPO; os campos de cima são comuns a todas.
function linhaVazia(antes) { return {ipo: '', pecaId: null, pn: '', nome: '', qty: '', campos: {}, tarefas: antes ? clone(antes.tarefas) : [], auto: false}; }
function abrirForm(pedidoId, duplicar) {
  const p = DB.plano, ped = pedidoId ? pedidoDe(p, pedidoId) : null;
  let F;
  if (ped) {
    const d = dadosDoPedido(ped, duplicar);
    const linhas = d.pecas.map(pc => ({ipo: d.ipo, pecaId: pc.id, pn: pc.pn, nome: pc.nome, qty: String(pc.qty), campos: pc.campos, tarefas: pc.tarefas, auto: false}));
    F = {id: duplicar ? null : ped.id, dup: !!duplicar, campos: d.campos, nota: '', ipo: d.ipo, estadoIpo: d.estadoIpo, linhas};
  } else F = {id: null, dup: false, campos: {}, nota: '', linhas: [linhaVazia()]};
  UI.form = F;
  go('form', {form: F});
}
// caixa de escolha de equipa (cartão inteiro tocável) + operadores
function escolhaEquipas(p, tarefas, aoMudar) {
  const box = h('div', {class: 'tsels'});
  const desenhar = () => box.replaceChildren(...p.equipas.filter(e => !e.arquivada || tarefas.some(t => t.equipa === e.id)).map(e => {
    const t = tarefas.find(x => x.equipa === e.id), pessoas = p.pessoas.filter(x => !x.arquivada && x.equipa === e.id);
    return h('div', {class: 'tline'},
      h('button', {class: 'tsel' + (t ? ' on' : ''), type: 'button', style: `--c:${e.cor}`, 'aria-pressed': t ? 'true' : 'false', onclick: () => {
        if (t) tarefas.splice(tarefas.indexOf(t), 1); else tarefas.push({equipa: e.id, ops: [], qtyPropria: false});
        desenhar(); aoMudar && aoMudar();
      }}, h('span', {class: 'ck'}, svg(CK, 14)), h('b', null, e.nome), h('span', {class: 'sub spacer', style: 'text-align:right'}, t ? (t.ops.length ? `${t.ops.length} op.` : 'por pegar') : '')),
      t && pessoas.length ? h('div', {class: 'ops'}, pessoas.map(x => btn('chip' + (t.ops.includes(x.id) ? ' on' : ''), x.nome, () => {
        if (t.ops.includes(x.id)) t.ops.splice(t.ops.indexOf(x.id), 1);
        else t.ops.push(x.id);
        desenhar(); aoMudar && aoMudar();
      }))) : null);
  }));
  desenhar();
  return box;
}
function campoInput(p, c, valor, aoMudar, opts) {
  opts = opts || {};
  const ph = opts.placeholder || '';
  if (c.tipo === 'lista') {
    const s = h('select', {class: 'in', 'aria-label': c.nome, 'data-nav': '1', onchange: e => aoMudar(e.target.value)},
      h('option', {value: ''}, opts.excecao ? 'Igual ao pedido' : '—'), c.opcoes.filter(o => !o.arquivado || o.id === valor).map(o => h('option', {value: o.id, selected: o.id === valor ? true : null}, o.nome)));
    return s;
  }
  const inp = h('input', {class: 'in', 'aria-label': c.nome, 'data-nav': '1', value: valor || '', placeholder: opts.excecao ? 'Igual ao pedido' : ph,
    type: c.tipo === 'data' ? 'date' : 'text', inputmode: c.tipo === 'numero' ? 'decimal' : null, autocomplete: 'off'});
  inp.addEventListener('input', () => aoMudar(inp.value));
  return inp;
}
// campo do pedido com opções em botões (lista) ou sugestões (texto)
function campoPedido(p, c, dados) {
  const wrap = h('div', {class: 'f'});
  const desenhar = () => {
    const v = dados.campos[c.id] || '';
    const kids = [h('label', null, c.nome, c.nivel === 'pedido+peca' ? h('span', {class: 'muted', style: 'font-weight:500'}, ' · cada peça pode ter outro') : null)];
    if (c.tipo === 'lista') {
      kids.push(h('div', {class: 'chips'}, c.opcoes.filter(o => !o.arquivado).map(o => btn('chip' + (v === o.id ? ' on' : ''), o.nome, () => { dados.campos[c.id] = v === o.id ? '' : o.id; desenhar(); })),
        btn('chip', '+', async () => {
          const n = await askText({title: `Nova opção em "${c.nome}"`, placeholder: 'Nome da opção'}); if (!n || !n.trim()) return;
          const r = addOpcao(DB.plano, c.id, n, eu()); if (r.erro) { toast(r.erro); return; }
          salvar(); dados.campos[c.id] = r.ok.id; desenhar();
        }, {'aria-label': `Nova opção em ${c.nome}`})));
    } else {
      const inp = campoInput(p, c, v, x => { dados.campos[c.id] = x; });
      kids.push(inp);
      if (c.tipo === 'texto') {
        const usados = valoresUsados(p, c.id).filter(x => x !== v).slice(0, 6);
        if (usados.length) kids.push(h('div', {class: 'sugs'}, 'Já usadas:', usados.map(u => btn('', u, () => { dados.campos[c.id] = u; desenhar(); }))));
      }
    }
    wrap.replaceChildren(...kids);
  };
  desenhar();
  return wrap;
}
function vForm() {
  const p = DB.plano, F = UI.form;
  if (!F) { setTimeout(() => go('pedidos')); return []; }
  const editar = !!F.id, L = F.linhas;
  const camposPed = camposAtivos(p).filter(c => c.nivel !== 'peca');
  const camposPc = camposAtivos(p).filter(c => c.nivel !== 'pedido');
  const erro = h('div', {class: 'card warn', hidden: true, style: 'white-space:pre-line'});
  const linhasBox = h('div', {class: 'lines'});
  const focarLinha = (i, campo) => setTimeout(() => { const el = linhasBox.querySelector(`[data-l="${i}"][data-c="${campo}"]`); if (el) el.focus(); }, 30);
  const novaLinha = () => { L.push(linhaVazia(L[L.length - 1])); desenharLinhas(); focarLinha(L.length - 1, editar ? 'pn' : 'ipo'); };
  const preencher = (ln, cat) => {
    ln.pn = cat.pn; ln.nome = cat.nome; ln.campos = clone(cat.campos || {}); ln.auto = true;
    ln.tarefas = (cat.tarefas || []).filter(t => { const e = equipaDe(p, t.equipa); return e && !e.arquivada; })
      .map(t => ({equipa: t.equipa, ops: t.ops.filter(o => { const x = pessoaDe(p, o); return x && !x.arquivada && x.equipa === t.equipa; }), qtyPropria: false}));
  };
  const entrada = (ln, i, campo, props) => {
    const el = h('input', Object.assign({class: 'in', value: ln[campo], autocomplete: 'off', 'data-l': i, 'data-c': campo, 'data-nav': '1'}, props));
    el.addEventListener('input', () => { if (campo === 'qty') el.value = el.value.replace(/\D/g, ''); ln[campo] = el.value; });
    return el;
  };
  const desenharLinhas = () => {
    linhasBox.replaceChildren(...L.map((ln, i) => {
      const n = i + 1;
      const pn = entrada(ln, i, 'pn', {placeholder: 'Part-Number', 'aria-label': `Part-Number da linha ${n}`});
      const sugl = h('div', {class: 'sugl', hidden: true});
      let selI = -1, sugs = [];
      const escolher = s => { preencher(ln, s); sugl.hidden = true; desenharLinhas(); focarLinha(i, 'qty'); };
      pn.addEventListener('input', () => {
        ln.auto = false;
        sugs = pn.value.trim() ? sugestoesCatalogo(DB.catalogo || {}, pn.value, 6) : []; selI = -1;
        sugl.hidden = !sugs.length;
        sugl.replaceChildren(...sugs.map(s => h('button', {type: 'button', onmousedown: e => { e.preventDefault(); escolher(s); }}, h('b', null, s.pn), ' ', h('small', null, s.nome))));
      });
      pn.addEventListener('blur', () => setTimeout(() => {
        sugl.hidden = true;
        const cat = doCatalogo(DB.catalogo || {}, pn.value);
        if (cat && !ln.nome && !ln.auto) { preencher(ln, cat); desenharLinhas(); }
      }, 120));
      pn.addEventListener('keydown', e => {
        if (sugl.hidden || !sugs.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); selI = (selI + (e.key === 'ArrowDown' ? 1 : -1) + sugs.length) % sugs.length; sugl.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === selI)); }
        else if (e.key === 'Enter' && selI >= 0) { e.preventDefault(); e.stopPropagation(); escolher(sugs[selI]); }
        else if (e.key === 'Escape') sugl.hidden = true;
      });
      const qty = entrada(ln, i, 'qty', {class: 'in num', placeholder: 'QTY', inputmode: 'numeric', 'aria-label': `Quantidade da linha ${n}`, style: 'max-width:none'});
      qty.addEventListener('keydown', e => { if (e.key === 'Enter' && i === L.length - 1) { e.preventDefault(); e.stopPropagation(); novaLinha(); } });
      const tirar = L.length > 1 ? btn('icon', svg(ICON.x, 16), () => { L.splice(i, 1); desenharLinhas(); }, {'aria-label': `Retirar a linha ${n}`, title: 'Retirar esta linha'}) : h('span');
      const extras = camposPc.map(c => h('div', {class: 'f', style: 'margin:0'}, h('label', null, c.nome), campoInput(p, c, ln.campos[c.id], v => { ln.campos[c.id] = v; }, {excecao: c.nivel === 'pedido+peca'})));
      return h('div', {class: 'line'},
        h('div', {class: 'line-top' + (editar ? '' : ' c5')},
          editar ? null : entrada(ln, i, 'ipo', {placeholder: 'Nº IPO', 'aria-label': `Número da IPO da linha ${n}`}),
          h('div', {class: 'sugbox'}, pn, sugl),
          h('div', {class: 'wide'}, entrada(ln, i, 'nome', {placeholder: 'Sub-peça (nome)', 'aria-label': `Nome da linha ${n}`})), qty, tirar),
        ln.auto ? h('div', {class: 'auto'}, '✓ preenchido da última vez — confirme a quantidade') : null,
        extras.length ? h('div', {class: 'row', style: 'align-items:flex-end'}, extras.map(x => h('div', {style: 'flex:1;min-width:150px;max-width:260px'}, x))) : null,
        escolhaEquipas(p, ln.tarefas));
    }));
  };
  desenharLinhas();
  const nota = h('textarea', {class: 'in', placeholder: 'Ex.: prioridade, cuidado com…', 'aria-label': 'Nota do chefe'}, F.nota || '');
  nota.addEventListener('input', () => { F.nota = nota.value; });
  const mostrarErro = t => { erro.textContent = t; erro.hidden = false; erro.scrollIntoView({block: 'center', behavior: 'smooth'}); };
  const pecaDe = ln => ({id: ln.pecaId, pn: ln.pn, nome: ln.nome, qty: Number(ln.qty) || 0, campos: ln.campos, tarefas: ln.tarefas});
  const sair = () => { UI.form = null; go(editar ? 'pedido' : 'pedidos', editar ? {pedido: F.id} : null); };
  const guardar = async () => {
    if (editar) {
      const r = editarPedido(DB.plano, F.id, {ipo: F.ipo, estadoIpo: F.estadoIpo, campos: F.campos, pecas: L.map(pecaDe)}, eu());
      if (r.erro) { mostrarErro(r.erro); return; }
      if (F.nota && F.nota.trim()) addNota(DB.plano, {pedido: r.ok.id, texto: F.nota}, eu());
      DB.catalogo = DB.catalogo || {}; atualizarCatalogo(DB.catalogo, DB.plano, r.ok);
      salvar(); UI.form = null; toast('IPO guardada.'); go('pedido', {pedido: r.ok.id});
      return;
    }
    const usadas = L.filter(ln => ln.ipo.trim() || ln.pn.trim() || ln.nome.trim() || ln.qty);
    if (!usadas.length) { mostrarErro('Escreva pelo menos uma IPO.'); return; }
    const erros = [], vistos = new Map();
    usadas.forEach((ln, k) => {
      const ipo = ln.ipo.trim(), chave = semAcentos(ipo);
      if (ipo && vistos.has(chave)) erros.push(`Linha ${k + 1}: a ${ipo} está repetida (já está na linha ${vistos.get(chave)}).`);
      if (ipo) vistos.set(chave, k + 1);
      for (const e of validarPedido(DB.plano, {ipo, estadoIpo: ipo ? 'aberta' : 'sem', pecas: [pecaDe(ln)]})) erros.push(`Linha ${k + 1}: ${e.replace(/^Peça 1( \([^)]*\))?: /, '')}`);
    });
    if (erros.length) { mostrarErro(erros.join('\n')); return; }
    const sem = usadas.filter(ln => !ln.ipo.trim()).length;
    if (sem && !await ask({title: `${sem} linha(s) sem número de IPO`, text: 'Criar na mesma, com o estado "Sem IPO"? Pode pôr o número mais tarde em Editar.', ok: 'Criar'})) return;
    DB.catalogo = DB.catalogo || {};
    let ultima = null;
    for (const ln of usadas) {
      const ipo = ln.ipo.trim();
      const r = criarPedido(DB.plano, {ipo, estadoIpo: ipo ? 'aberta' : 'sem', campos: F.campos, nota: F.nota, pecas: [pecaDe(ln)]}, eu());
      if (r.ok) { atualizarCatalogo(DB.catalogo, DB.plano, r.ok); ultima = r.ok; }
    }
    salvar(); UI.form = null;
    toast(`${usadas.length === 1 ? '1 IPO criada' : usadas.length + ' IPOs criadas'}. Vão no próximo "Enviar plano".`);
    if (usadas.length === 1 && ultima) go('pedido', {pedido: ultima.id}); else go('pedidos');
  };
  let topoIpo = null;
  if (editar) {
    const ipo = h('input', {class: 'in', value: F.ipo, placeholder: 'Ex.: IPO2334324', autocomplete: 'off', 'aria-label': 'Número da IPO', 'data-nav': '1'});
    ipo.addEventListener('input', () => { F.ipo = ipo.value; });
    const estado = h('div', {class: 'chips'});
    const desenharEstado = () => estado.replaceChildren(...ESTADOS_IPO.map(e => btn('chip' + (F.estadoIpo === e.id ? ' on' : ''), e.nome, () => { F.estadoIpo = e.id; desenharEstado(); })));
    desenharEstado();
    topoIpo = h('div', {class: 'row', style: 'align-items:flex-start'}, h('div', {class: 'f', style: 'flex:1;min-width:180px'}, h('label', null, 'IPO'), ipo), h('div', {class: 'f'}, h('label', null, 'Estado da IPO'), estado));
  }
  const form = h('div', {class: 'stack', style: 'gap:0;max-width:1000px'},
    btn('back', [svg(ICON.back, 16), 'Cancelar'], sair),
    h('div', {class: 'hd'}, h('h1', null, editar ? 'Editar IPO' : F.dup ? 'Duplicar IPO' : 'Novas IPOs'), h('span', {class: 'sub'}, 'Enter ou Tab passa ao campo seguinte')),
    h('div', {class: 'card'}, editar ? null : h('div', {class: 'sub', style: 'margin-bottom:10px'}, 'Estes campos ficam iguais em todas as IPOs de baixo.'),
      camposPed.map(c => campoPedido(p, c, F)), topoIpo),
    h('div', {class: 'sec'}, editar ? 'Peça' : 'IPOs (uma por linha)'),
    linhasBox,
    editar ? null : h('div', {class: 'row', style: 'margin-top:8px'}, btn('btn g sm', [svg(ICON.plus, 14), 'Mais uma IPO'], novaLinha),
      h('span', {class: 'sub'}, 'A linha nova vem com as equipas da de cima. Os Part-Numbers já usados preenchem-se sozinhos.')),
    h('div', {class: 'sec'}, editar ? 'Nota nova para a equipa (opcional)' : 'Nota para a equipa (opcional, vai em todas)'), nota,
    h('div', {style: 'height:12px'}), erro,
    h('div', {class: 'row', style: 'margin-top:12px'}, btn('btn', editar ? 'Guardar alterações' : 'Criar', guardar, {'data-acao': 'criar-pedido'}), btn('btn g', 'Cancelar', sair)));
  form.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;
    const lista = [...form.querySelectorAll('[data-nav]')], i = lista.indexOf(e.target);
    if (i >= 0) { e.preventDefault(); const n = lista[i + 1]; if (n) n.focus(); }
  });
  setTimeout(() => { if (matchMedia('(min-width:900px)').matches) { const f0 = form.querySelector('[data-nav]'); if (f0 && !F._focado && (!document.activeElement || document.activeElement === document.body)) { F._focado = true; f0.focus(); } } }, 60);
  return form;
}

/* ---------- Equipas e pessoas ---------- */
function vEquipas() {
  const p = DB.plano, ativas = p.equipas.filter(e => !e.arquivada), arq = p.equipas.filter(e => e.arquivada);
  const semEquipa = p.pessoas.filter(x => !x.arquivada && (!x.equipa || !equipaDe(p, x.equipa)));
  const pessoaChip = x => btn('chip', x.nome, () => menuPessoa(x));
  const cartao = e => {
    const ps = p.pessoas.filter(x => !x.arquivada && x.equipa === e.id), ab = trabalhoAberto(p, e.id), tpu = tempoPorUnidade(p, e.id);
    return h('div', {class: 'card', style: e.arquivada ? 'opacity:.65' : null},
      h('div', {class: 'row'}, h('span', {class: 'dot', style: `--c:${e.cor};width:14px;height:14px`}), h('b', {style: 'font-size:17px'}, e.nome), e.arquivada ? h('span', {class: 'st ipo'}, 'Arquivada') : null, h('span', {class: 'spacer'}),
        btn('icon', svg(ICON.dots, 18), () => menuEquipa(e), {'aria-label': `Opções da ${e.nome}`})),
      h('div', {class: 'sub', style: 'margin:4px 0 10px'}, `${ps.length} pessoa(s) · ${ab.pecas ? `${ab.pecas} peça(s) abertas` : 'sem trabalho aberto'}${tpu ? ` · ${tpu.toFixed(1).replace('.', ',')} min/un.` : ''}`),
      h('div', {class: 'chips'}, ps.map(pessoaChip), !e.arquivada ? btn('chip', [svg(ICON.plus, 13), 'Pessoa'], () => novaPessoa(e.id)) : null));
  };
  return [h('div', {class: 'hd'}, h('h1', null, 'Equipas'), btn('btn', [svg(ICON.plus, 16), 'Nova equipa'], novaEquipa)),
    h('div', {class: 'sub', style: 'margin:-6px 0 14px'}, 'Toque numa pessoa para a renomear, mudar de equipa ou arquivar. As pessoas aparecem no "Quem és?" do telemóvel depois de "Enviar plano".'),
    h('div', {class: 'grid2'}, ativas.map(cartao)),
    semEquipa.length ? [h('div', {class: 'sec'}, 'Sem equipa'), h('div', {class: 'chips'}, semEquipa.map(pessoaChip))] : null,
    h('div', {class: 'row', style: 'margin-top:14px'}, btn('btn g sm', [svg(ICON.plus, 14), 'Pessoa sem equipa'], () => novaPessoa(null))),
    arq.length ? [h('div', {class: 'sec'}, 'Arquivadas'), h('div', {class: 'grid2'}, arq.map(cartao))] : null,
    p.pessoas.some(x => x.arquivada) ? [h('div', {class: 'sec'}, 'Pessoas arquivadas'), h('div', {class: 'chips'}, p.pessoas.filter(x => x.arquivada).map(pessoaChip))] : null];
}
async function novaEquipa() {
  const n = await askText({title: 'Nova equipa', placeholder: 'Nome (ex.: Corte)'}); if (!n || !n.trim()) return;
  mudar(p => addEquipa(p, {nome: n}, eu()), 'Equipa criada.');
}
async function menuEquipa(e) {
  const v = await choose(e.nome, null, [{label: 'Renomear', value: 'nome'}, {label: 'Mudar a cor', value: 'cor'},
    e.arquivada ? {label: 'Reativar', value: 'reativar'} : {label: 'Arquivar', sub: 'Deixa de aparecer nos pedidos novos.', value: 'arquivar'}]);
  if (!v) return;
  if (v === 'nome') { const n = await askText({title: 'Renomear equipa', value: e.nome}); if (n && n.trim()) mudar(p => editarEquipa(p, e.id, {nome: n}, eu()), 'Equipa renomeada.'); }
  if (v === 'cor') {
    let cor = null;
    const close = openSheet([h('h3', null, `Cor da ${e.nome}`), h('div', {class: 'chips'}, CORES_EQUIPA.map(c => h('button', {type: 'button', 'aria-label': c, style: `width:40px;height:40px;border-radius:50%;background:${c};${c === e.cor ? 'box-shadow:0 0 0 3px var(--tx)' : ''}`, onclick: () => { cor = c; close(); }}))),
      btn('btn g block', 'Cancelar', () => close())], () => { if (cor) mudar(p => editarEquipa(p, e.id, {cor}, eu())); });
  }
  if (v === 'arquivar') {
    const ab = trabalhoAberto(DB.plano, e.id);
    if (ab.pecas) { toast(`A ${e.nome} tem ${ab.pecas} peça(s) por acabar. Acabe-as ou retire a equipa desses pedidos antes de arquivar.`); return; }
    if (await ask({title: `Arquivar a ${e.nome}?`, text: 'O trabalho feito fica guardado. Pode reativá-la quando quiser.', ok: 'Arquivar'})) mudar(p => arquivarEquipa(p, e.id, true, eu()), 'Equipa arquivada.');
  }
  if (v === 'reativar') mudar(p => arquivarEquipa(p, e.id, false, eu()), 'Equipa reativada.');
}
async function novaPessoa(equipa) {
  const n = await askText({title: equipa ? `Nova pessoa na ${nomeEquipa(DB.plano, equipa)}` : 'Nova pessoa', placeholder: 'Nome'}); if (!n || !n.trim()) return;
  mudar(p => addPessoa(p, {nome: n, equipa}, eu()), 'Pessoa adicionada.');
}
async function menuPessoa(x) {
  const p = DB.plano;
  const v = await choose(x.nome, x.equipa ? nomeEquipa(p, x.equipa) : 'Sem equipa', [{label: 'Renomear', value: 'nome'}, {label: 'Mudar de equipa', value: 'eq'},
    x.arquivada ? {label: 'Reativar', value: 'reativar'} : {label: 'Arquivar', sub: 'Deixa de aparecer no "Quem és?". O trabalho dela fica guardado.', value: 'arquivar'}]);
  if (!v) return;
  if (v === 'nome') { const n = await askText({title: 'Renomear', value: x.nome}); if (n && n.trim()) mudar(pl => editarPessoa(pl, x.id, {nome: n}, eu()), 'Guardado.'); }
  if (v === 'eq') {
    const e = await choose(`Equipa de ${x.nome}`, null, [...p.equipas.filter(e => !e.arquivada).map(e => ({label: e.nome, value: e.id})), {label: 'Sem equipa', value: '-'}]);
    if (e) mudar(pl => editarPessoa(pl, x.id, {equipa: e === '-' ? null : e}, eu()), 'Guardado.');
  }
  if (v === 'arquivar') mudar(pl => editarPessoa(pl, x.id, {arquivada: true}, eu()), 'Pessoa arquivada.');
  if (v === 'reativar') mudar(pl => editarPessoa(pl, x.id, {arquivada: false}, eu()), 'Pessoa reativada.');
}

/* ---------- Campos do pedido ---------- */
function vCampos() {
  const p = DB.plano;
  const nivelNome = id => (NIVEIS_CAMPO.find(n => n.id === id) || {}).nome || id;
  const tipoNome = id => (TIPOS_CAMPO.find(t => t.id === id) || {}).nome || id;
  return [h('div', {class: 'hd'}, h('h1', null, 'Campos do pedido'), btn('btn', [svg(ICON.plus, 16), 'Novo campo'], novoCampo)),
    h('div', {class: 'sub', style: 'margin:-6px 0 14px'}, 'Os campos aparecem sozinhos em Novas IPOs, na tabela, nos filtros, no telemóvel e no Excel. Fixos (não se mudam): IPO, Part-Number, QTY, Equipas, Pessoas.'),
    h('div', {class: 'stack', style: 'max-width:820px'}, p.campos.map((c, i) => h('div', {class: 'card', style: c.arquivado ? 'opacity:.6' : null},
      h('div', {class: 'row'}, h('div', {style: 'flex:1;min-width:180px'}, h('b', {style: 'font-size:16px'}, c.nome, c.arquivado ? h('span', {class: 'st ipo', style: 'margin-left:8px'}, 'Escondido') : null),
        h('div', {class: 'sub'}, `${tipoNome(c.tipo)} · ${nivelNome(c.nivel)}`)),
        btn('icon', svg(ICON.up, 16), () => { moverCampo(DB.plano, c.id, -1); salvar(); render(); }, {'aria-label': 'Subir', disabled: i === 0 ? true : null}),
        btn('icon', svg(ICON.down, 16), () => { moverCampo(DB.plano, c.id, 1); salvar(); render(); }, {'aria-label': 'Descer', disabled: i === p.campos.length - 1 ? true : null}),
        btn('icon', svg(ICON.dots, 18), () => menuCampo(c), {'aria-label': `Opções de ${c.nome}`})),
      c.tipo === 'lista' ? h('div', {class: 'chips', style: 'margin-top:10px'}, c.opcoes.map(o => btn('chip', [o.nome, o.arquivado ? ' (escondida)' : ''], () => menuOpcao(c, o), {style: o.arquivado ? 'opacity:.6' : null})),
        btn('chip', [svg(ICON.plus, 13), 'Opção'], async () => { const n = await askText({title: `Nova opção em "${c.nome}"`}); if (n && n.trim()) mudar(pl => addOpcao(pl, c.id, n, eu()), 'Opção acrescentada.'); })) : null)))];
}
async function novoCampo() {
  const n = await askText({title: 'Novo campo', placeholder: 'Ex.: Prazo, Prioridade, Cliente'}); if (!n || !n.trim()) return;
  const tipo = await choose(`Tipo de "${n.trim()}"`, null, TIPOS_CAMPO.map(t => ({label: t.nome, value: t.id}))); if (!tipo) return;
  const nivel = await choose('Onde se preenche?', null, NIVEIS_CAMPO.map(x => ({label: x.nome, value: x.id}))); if (!nivel) return;
  let opcoes = [];
  if (tipo === 'lista') { const t = await askText({title: 'Opções', sub: 'Separe por vírgulas (pode acrescentar mais depois).', placeholder: 'Ex.: Alta, Normal, Baixa'}); if (t) opcoes = t.split(',').map(s => s.trim()).filter(Boolean); }
  mudar(p => addCampo(p, {nome: n, tipo, nivel, opcoes}, eu()), 'Campo criado.');
}
async function menuCampo(c) {
  const v = await choose(c.nome, null, [{label: 'Renomear', value: 'nome'}, {label: 'Onde se preenche', value: 'nivel'}, c.arquivado ? {label: 'Mostrar outra vez', value: 'mostrar'} : {label: 'Esconder', sub: 'Os valores já preenchidos ficam guardados.', value: 'esconder'}]);
  if (!v) return;
  if (v === 'nome') { const n = await askText({title: 'Renomear campo', value: c.nome}); if (n && n.trim()) mudar(p => editarCampo(p, c.id, {nome: n}, eu()), 'Guardado.'); }
  if (v === 'nivel') { const n = await choose('Onde se preenche?', null, NIVEIS_CAMPO.map(x => ({label: x.nome + (x.id === c.nivel ? ' ✓' : ''), value: x.id}))); if (n) mudar(p => editarCampo(p, c.id, {nivel: n}, eu()), 'Guardado.'); }
  if (v === 'esconder') mudar(p => editarCampo(p, c.id, {arquivado: true}, eu()), 'Campo escondido.');
  if (v === 'mostrar') mudar(p => editarCampo(p, c.id, {arquivado: false}, eu()), 'Campo visível.');
}
async function menuOpcao(c, o) {
  const v = await choose(o.nome, c.nome, [{label: 'Renomear', value: 'nome'}, o.arquivado ? {label: 'Mostrar outra vez', value: 'mostrar'} : {label: 'Esconder', value: 'esconder'}]);
  if (v === 'nome') { const n = await askText({title: 'Renomear opção', value: o.nome}); if (n && n.trim()) mudar(p => editarOpcao(p, c.id, o.id, {nome: n}, eu()), 'Guardado.'); }
  if (v === 'esconder' || v === 'mostrar') mudar(p => editarOpcao(p, c.id, o.id, {arquivado: v === 'esconder'}, eu()));
}

/* ---------- Envios ---------- */
function enviarPlano(qr) {
  const f = ficheiroPlano(DB.plano, eu());
  DB.envios = DB.envios || []; DB.envios.push({em: f.enviadoEm, rev: f.rev});
  salvar();
  if (qr === true) { render(); mostrarQR('Plano por QR', JSON.stringify(f), 'Nos telemóveis: WorkFlow → Enviar → Ler QR (ou, na primeira vez, "Ler o plano por QR") e aponta a câmara para aqui.'); return; }
  descarregar(`workflow_plano_${horaFicheiro()}.json`, JSON.stringify(f));
  render();
  toast('Plano guardado nas Transferências. Envie-o à equipa (WhatsApp, email…).');
}
async function receberTrabalhoUI(dados) {
  const fs = Array.isArray(dados) ? dados : await escolherFicheiros(true); if (!fs.length) return;
  const bons = [], maus = [];
  for (const f of fs) {
    const r = lerFicheiro(f.texto);
    if (r.erro) maus.push(`${f.nome}: ${r.erro}`);
    else if (r.tipo !== 'trabalho') maus.push(`${f.nome}: não é um ficheiro de trabalho (é ${r.tipo === 'plano' ? 'um plano' : 'uma cópia de segurança'}).`);
    else bons.push({nome: f.nome, dados: r.dados});
  }
  if (!bons.length) { await ask({title: 'Nada para receber', text: maus.join('\n'), ok: 'OK'}); return; }
  const teste = clone(DB.plano), prev = receberTrabalho(teste, bons.map(b => b.dados), agora());
  const linha = (n, t) => n ? `${n} ${t}` : null;
  const txt = [linha(prev.aplicadas, 'registo(s) novo(s)'), linha(prev.notas, 'com nota'), linha(prev.ja, 'já recebido(s) antes (não duplica)'), linha(prev.naoEncontradas, 'de peças que já não existem'), linha(prev.invalidas, 'inválido(s)')].filter(Boolean).join('\n') || 'Nada de novo.';
  const extra = [...maus, ...prev.avisos.map(a => '⚠ ' + a), ...prev.problemas.slice(0, 6)].join('\n');
  const pessoas = [...new Set(bons.map(b => b.dados.pessoa && b.dados.pessoa.nome).filter(Boolean))].join(', ');
  if (!await ask({title: `Receber trabalho de ${pessoas || '?'}`, text: txt + (extra ? '\n\n' + extra : ''), ok: prev.aplicadas ? 'Juntar ao plano' : 'OK'}) || !prev.aplicadas) return;
  const em = agora(), r = receberTrabalho(DB.plano, bons.map(b => b.dados), em);
  DB.recebidos = DB.recebidos || [];
  for (const b of bons) DB.recebidos.push({em, nome: b.nome, pessoa: b.dados.pessoa ? b.dados.pessoa.nome : '', resumo: `${b.dados.entradas.length} registo(s)`});
  DB.recebidos = DB.recebidos.slice(-50);
  salvar(); render();
  toast(`${r.aplicadas} registo(s) juntos ao plano.${r.notas ? ` ${r.notas} nota(s) nova(s).` : ''} Envie o plano outra vez para a equipa ver os valores certos.`);
}
function vEnvios() {
  const envs = DB.envios || [], ult = envs[envs.length - 1], recs = DB.recebidos || [];
  const mudouDesde = ult ? DB.plano.hist.some(e => e.ts > ult.em) : DB.plano.pedidos.length > 0;
  return [h('div', {class: 'hd'}, h('h1', null, 'Envios')),
    h('div', {class: 'sub', style: 'margin:-6px 0 14px'}, '1) Enviar plano → a equipa abre-o no telemóvel. 2) No fim do dia cada pessoa envia o seu trabalho. 3) Receber trabalho junta tudo aqui.'),
    h('div', {class: 'grid2'},
      h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Enviar plano'),
        h('div', {class: 'sub'}, ult ? `Último envio: ${quando(ult.em)} (versão ${ult.rev}).` : 'Ainda não enviou o plano.'),
        mudouDesde ? h('div', {class: 'sub', style: 'color:var(--am)'}, 'Há alterações desde o último envio.') : null,
        h('div', {class: 'row'}, btn('btn', [svg(ICON.upload, 16), 'Enviar plano'], () => enviarPlano(), {'data-acao': 'enviar-plano'}),
          btn('btn g', [svg(ICON.qr, 16), 'Mostrar em QR'], () => enviarPlano(true), {'data-acao': 'plano-qr'}))),
      h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Receber trabalho'),
        h('div', {class: 'sub'}, 'Escolha um ou vários ficheiros "workflow_trabalho_…". As quantidades somam-se; o mesmo ficheiro duas vezes não duplica.'),
        h('div', {class: 'row'}, btn('btn', [svg(ICON.download, 16), 'Receber trabalho'], () => receberTrabalhoUI(), {'data-acao': 'receber'}),
          btn('btn g', [svg(ICON.scan, 16), 'Ler por QR'], () => lerQR('Ler trabalho por QR', t => receberTrabalhoUI([{nome: 'QR', texto: t}])), {'data-acao': 'receber-qr'})),
        h('div', {class: 'sub'}, 'Ler por QR: o telemóvel mostra "Mostrar em QR" e aponta-se para a webcam do computador (ou lê-se de uma imagem).'))),
    h('div', {class: 'sec'}, 'Recebidos'),
    recs.length ? h('div', {class: 'stack'}, [...recs].reverse().slice(0, 20).map(r => h('div', {class: 'it'}, h('div', {class: 'tx'}, h('b', null, r.pessoa || '?'), h('small', null, `${dataHora(r.em)} · ${r.nome} · ${r.resumo}`)))))
      : h('div', {class: 'empty'}, 'Ainda não recebeu nenhum ficheiro de trabalho.')];
}

/* ---------- Cópias e Excel ---------- */
async function mudarPinChefe() {
  const c = chefeAtual(); if (!c) return;
  if (!await pedirPin('PIN atual', async pin => await hashPin(pin, c.sal) === c.pinHash)) return;
  let primeiro = null;
  const msg = h('div', {class: 'sub', style: 'text-align:center'}, 'Escolha o PIN novo.');
  const box = pinBox(async v => {
    if (!primeiro) { primeiro = v; msg.textContent = 'Escreva o PIN novo outra vez.'; box.limpar(); return; }
    if (v !== primeiro) { primeiro = null; msg.textContent = 'Não são iguais. Escolha outra vez.'; box.limpar(); return; }
    c.sal = uid(); c.pinHash = await hashPin(v, c.sal); salvar(); close(); toast('PIN mudado.');
  });
  const close = openSheet([h('h3', null, 'PIN novo'), msg, box, btn('btn g block', 'Cancelar', () => close())]);
  setTimeout(() => box.focar(), 60);
}
// "Espaço usado neste aparelho" (preenche-se quando o navegador responder)
function linhaEspaco() {
  const el = h('span', null, ARMAZ.idb ? 'Os dados ficam guardados no armazenamento do navegador (IndexedDB).' : 'Os dados ficam no armazenamento simples do navegador (localStorage).');
  espacoUsado().then(e => { if (e && e.total) el.textContent += ` Espaço usado: ${(e.usado / 1048576).toFixed(1).replace('.', ',')} MB de ${fmt(Math.round(e.total / 1048576))} MB disponíveis.`; });
  return el;
}
/* ---------- Arquivar IPOs antigas ---------- */
// data por defeito: 3 meses atrás
function dataArquivoPadrao() { const d = new Date(); d.setMonth(d.getMonth() - 3); return d.toISOString().slice(0, 10); }
function cartaoArquivo() {
  if (!UI.arqData) UI.arqData = dataArquivoPadrao();
  const conta = h('div', {class: 'sub', 'data-arquivo': 'conta'});
  const atualizar = () => { const n = paraArquivar(DB.plano, UI.arqData).length; conta.textContent = n ? `${n} IPO(s) fechada(s) antes desta data.` : 'Nenhuma IPO fechada antes desta data.'; };
  const data = h('input', {class: 'in', type: 'date', value: UI.arqData, 'aria-label': 'Fechadas antes de', style: 'width:auto', oninput: e => { UI.arqData = e.target.value; atualizar(); }});
  atualizar();
  return h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Arquivar IPOs antigas'),
    h('div', {class: 'sub'}, 'Tira da app as IPOs fechadas há muito tempo, para não encher o espaço. Antes, guarda-as num Excel e num ficheiro de arquivo. A Produção (Painel) continua a contá-las.'),
    h('label', {class: 'row'}, h('span', null, 'Fechadas antes de'), data), conta,
    btn('btn g', [svg(ICON.save, 16), 'Arquivar…'], arquivarUI, {'data-acao': 'arquivar'}));
}
async function arquivarUI() {
  const ate = UI.arqData, p = DB.plano;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ate || '')) { toast('Escolha uma data.'); return; }
  const lista = paraArquivar(p, ate);
  if (!lista.length) { toast('Não há IPOs fechadas antes dessa data.'); return; }
  const dt = ate.split('-').reverse().join('/');
  if (!await ask({title: `Arquivar ${lista.length} IPO(s)?`, text: `As IPOs fechadas antes de ${dt} vão ser guardadas num Excel e num ficheiro de arquivo (nas Transferências) e depois saem da app. As abertas e as fechadas mais recentes ficam.`, ok: 'Continuar'})) return;
  if (!await pedirPin('Confirme com o seu PIN', async pin => { const c = chefeAtual(); return !!c && await hashPin(pin, c.sal) === c.pinHash; })) return;
  // 1) guardar primeiro: Excel só com estas IPOs (e o histórico delas) + cópia completa de tudo como está agora
  const ids = new Set(lista.map(x => x.id));
  const sub = Object.assign({}, p, {pedidos: lista, hist: p.hist.filter(x => x.alvo && ids.has(x.alvo.pedido))});
  descarregar(`workflow_arquivo_ate_${ate}.xlsx`, new Blob([xlsxBytes(linhasExcel(sub))], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  await new Promise(r => setTimeout(r, 400));
  descarregar(`workflow_arquivo_ate_${ate}.json`, JSON.stringify(ficheiroCopia(DB)));
  // 2) só tira da app depois de confirmar que os ficheiros ficaram guardados
  if (!await ask({title: 'Os ficheiros ficaram guardados?', text: `Confirme que estão nas Transferências: workflow_arquivo_ate_${ate}.xlsx e .json. Guarde-os num sítio seguro. Para voltar a ver estas IPOs na app, restaure o ficheiro .json noutro navegador ou numa janela anónima.`, ok: 'Sim, arquivar', no: 'Ainda não'})) { toast('Nada foi tirado da app.'); return; }
  if (mudar(pl => arquivarIpos(pl, [...ids], ate, chefeAtual()), `${lista.length} IPO(s) arquivada(s).`)) medirEspaco().then(() => render());
}
function vDados() {
  const A = COPIA_AUTO;
  return [h('div', {class: 'hd'}, h('h1', null, 'Cópias e Excel')),
    h('div', {class: 'grid2'},
      h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Cópia de segurança'),
        h('div', {class: 'sub'}, `Guarda tudo (plano, histórico, catálogo, chefes) num ficheiro. ${DB.ultimaCopia ? `Última: ${quando(DB.ultimaCopia)}.` : 'Ainda não há nenhuma.'}`),
        h('div', {class: 'row'}, btn('btn', [svg(ICON.save, 16), 'Guardar cópia'], () => { guardarCopia(); render(); }), btn('btn g', 'Restaurar', async () => { if (await restaurarCopia()) { ENTRADA = null; render(true); } }))),
      h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Cópia automática numa pasta'),
        !A.suportada ? h('div', {class: 'sub'}, 'Este navegador não deixa gravar numa pasta. Use o Chrome ou o Edge no computador, ou guarde cópias à mão.')
          : A.ativa ? [h('div', {class: 'sub'}, `Ligada: grava na pasta "${A.pasta && A.pasta.name}" depois de cada alteração (guarda as últimas 10).`), btn('btn g sm', 'Desligar', async () => { await desligarCopiaAuto(); render(); })]
          : A.precisaPermissao ? [h('div', {class: 'sub', style: 'color:var(--am)'}, `A pasta "${A.pasta && A.pasta.name}" precisa de autorização outra vez.`), h('div', {class: 'row'}, btn('btn sm', 'Autorizar', async () => { await retomarCopiaAuto(); render(); }), btn('btn g sm', 'Outra pasta', async () => { await escolherPastaCopias(); render(); }))]
          : [h('div', {class: 'sub'}, 'Escolha uma pasta (ex.: Documentos\\WorkFlow) e a app grava lá uma cópia depois de cada alteração.'), btn('btn sm', [svg(ICON.folder, 16), 'Escolher pasta'], async () => { await escolherPastaCopias(); render(); })]),
      h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Exportar para Excel'),
        h('div', {class: 'sub'}, 'Folha "Plano" (uma linha por peça, colunas por equipa, estados com cores, filtros) e folha "Histórico".'),
        btn('btn', [svg(ICON.excel, 16), 'Exportar Excel'], exportarExcel, {'data-acao': 'excel'})),
      h('div', {class: 'card stack'}, h('b', {style: 'font-size:16px'}, 'Chefes neste computador'),
        h('div', {class: 'chips'}, (DB.chefes || []).map(c => h('span', {class: 'chip' + (c.id === (chefeAtual() || {}).id ? ' on' : '')}, c.nome))),
        h('div', {class: 'row'}, btn('btn g sm', 'Mudar o meu PIN', mudarPinChefe), btn('btn g sm', '+ Outro chefe', () => { sessionStorage.removeItem('wf.chefe'); ENTRADA = 'novo-chefe'; render(); }),
          btn('btn g sm', [svg(ICON.lock, 14), 'Bloquear'], () => { sessionStorage.removeItem('wf.chefe'); ENTRADA = null; render(); }))),
      cartaoArquivo()),
    h('div', {class: 'sub', style: 'margin-top:14px'}, linhaEspaco()),
    h('div', {class: 'sec'}, 'Zona de perigo'),
    btn('btn red sm', 'Apagar tudo e começar do zero', async () => {
      if (!await ask({title: 'Apagar tudo neste computador?', text: 'Pedidos, equipas, histórico e chefes desaparecem deste computador. Guarde antes uma cópia de segurança.', ok: 'Apagar tudo', danger: true})) return;
      if (!await pedirPin('Confirme com o seu PIN', async pin => { const c = chefeAtual(); return !!c && await hashPin(pin, c.sal) === c.pinHash; })) return;
      DB = dbVazia(); salvar(); sessionStorage.removeItem('wf.chefe'); ENTRADA = null; UI.view = null; render(true);
    })];
}
