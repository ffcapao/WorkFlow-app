/* WorkFlow — qr.js
   Códigos QR feitos à mão (sem bibliotecas e sem internet): criar (qrCriar) e ler de uma imagem (qrLer).
   Por cima disso, "pacotes": um ficheiro do WorkFlow (JSON) → comprimido → texto base45 → um ou vários QR
   ("WF1" + Z/N + id + parte + total + dados). Também corre no Node (testes). */
'use strict';

/* ---------- Galois GF(256) e Reed-Solomon ---------- */
const QR_EXP = new Uint8Array(512), QR_LOG = new Uint8Array(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { QR_EXP[i] = x; QR_LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; } for (let i = 255; i < 512; i++) QR_EXP[i] = QR_EXP[i - 255]; })();
const gfMul = (a, b) => (a && b ? QR_EXP[QR_LOG[a] + QR_LOG[b]] : 0);
const gfDiv = (a, b) => (a ? QR_EXP[(QR_LOG[a] + 255 - QR_LOG[b]) % 255] : 0);
function rsDivisor(grau) {
  const r = new Array(grau).fill(0); r[grau - 1] = 1; let raiz = 1;
  for (let i = 0; i < grau; i++) { for (let j = 0; j < grau; j++) { r[j] = gfMul(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; } raiz = gfMul(raiz, 2); }
  return r;
}
function rsResto(dados, div) {
  const r = new Array(div.length).fill(0);
  for (const b of dados) { const f = b ^ r.shift(); r.push(0); for (let i = 0; i < div.length; i++) r[i] ^= gfMul(div[i], f); }
  return r;
}
// corrige um bloco (dados + correção) no lugar; devolve false se não der
function rsCorrigir(bloco, nEcc) {
  const n = bloco.length, S = new Array(nEcc).fill(0);
  let erro = false;
  for (let i = 0; i < nEcc; i++) { let s = 0; for (let j = 0; j < n; j++) s = gfMul(s, QR_EXP[i]) ^ bloco[j]; S[i] = s; if (s) erro = true; }
  if (!erro) return true;
  // Berlekamp-Massey: polinómio localizador (coeficientes do grau 0 para cima)
  let C = [1], B = [1], L = 0, m = 1, b = 1;
  for (let k = 0; k < nEcc; k++) {
    let d = S[k]; for (let i = 1; i <= L; i++) d ^= gfMul(C[i] || 0, S[k - i]);
    if (!d) { m++; continue; }
    const T = C.slice(), coef = gfDiv(d, b);
    while (C.length < B.length + m) C.push(0);
    for (let i = 0; i < B.length; i++) C[i + m] ^= gfMul(coef, B[i]);
    if (2 * L <= k) { L = k + 1 - L; B = T; b = d; m = 1; } else m++;
  }
  if (2 * L > nEcc) return false;
  // Chien: posições (pos = n-1-j corresponde a X = α^j)
  const pos = [];
  for (let j = 0; j < n; j++) {
    const xinv = QR_EXP[(255 - j) % 255]; let v = 0, xp = 1;
    for (let i = 0; i < C.length; i++) { v ^= gfMul(C[i], xp); xp = gfMul(xp, xinv); }
    if (!v) pos.push(j);
  }
  if (pos.length !== L) return false;
  // Forney: Ω = S(x)·C(x) mod x^nEcc
  const Om = new Array(nEcc).fill(0);
  for (let i = 0; i < nEcc; i++) for (let j = 0; j <= i && j < C.length; j++) Om[i] ^= gfMul(C[j], S[i - j]);
  for (const j of pos) {
    const X = QR_EXP[j], Xinv = QR_EXP[(255 - j) % 255];
    let om = 0, xp = 1; for (let i = 0; i < nEcc; i++) { om ^= gfMul(Om[i], xp); xp = gfMul(xp, Xinv); }
    let dc = 0; xp = 1; for (let i = 1; i < C.length; i += 2) { dc ^= gfMul(C[i], xp); xp = gfMul(xp, gfMul(Xinv, Xinv)); }
    if (!dc) return false;
    bloco[n - 1 - j] ^= gfMul(X, gfDiv(om, dc));
  }
  for (let i = 0; i < nEcc; i++) { let s = 0; for (let j = 0; j < n; j++) s = gfMul(s, QR_EXP[i]) ^ bloco[j]; if (s) return false; }
  return true;
}

/* ---------- tabelas da norma ---------- */
const QR_NIVEIS = {L: 0, M: 1, Q: 2, H: 3}, QR_FMT_NIVEL = [1, 0, 3, 2];   // bits do formato de L, M, Q, H
const QR_ECC_BLOCO = [
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]];
const QR_N_BLOCOS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]];
const QR_ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
function qrModulosDados(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const na = Math.floor(v / 7) + 2; r -= (25 * na - 10) * na - 55; if (v >= 7) r -= 36; }
  return r;
}
const qrCodewordsDados = (v, n) => Math.floor(qrModulosDados(v) / 8) - QR_ECC_BLOCO[n][v] * QR_N_BLOCOS[n][v];
function qrAlinhamento(v) {
  if (v === 1) return [];
  const na = Math.floor(v / 7) + 2, passo = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, r = [6];
  for (let i = 0, p = v * 4 + 10; i < na - 1; i++, p -= passo) r.splice(1, 0, p);
  return r;
}
function qrBitsFormato(nivel, mascara) {
  const d = (QR_FMT_NIVEL[nivel] << 3) | mascara; let r = d;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  return ((d << 10) | r) ^ 0x5412;
}
function qrBitsVersao(v) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); return (v << 12) | r; }
const qrBitsContagem = (modo, v) => (modo === 'alnum' ? (v < 10 ? 9 : v < 27 ? 11 : 13) : modo === 'num' ? (v < 10 ? 10 : v < 27 ? 12 : 14) : (v < 10 ? 8 : 16));
const QR_MASCARAS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
  (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => (((x + y) % 2) + (x * y) % 3) % 2 === 0];

/* ---------- desenho dos padrões fixos (também diz ao leitor onde ficam os dados) ---------- */
function qrBase(v) {
  const n = v * 4 + 17, m = [], f = [];
  for (let y = 0; y < n; y++) { m.push(new Array(n).fill(false)); f.push(new Array(n).fill(false)); }
  const pos = (x, y, d) => { m[y][x] = d; f[y][x] = true; };
  for (let i = 0; i < n; i++) { pos(6, i, i % 2 === 0); pos(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < n && y >= 0 && y < n) pos(x, y, d !== 2 && d !== 4);
    }
  const al = qrAlinhamento(v), u = al.length - 1;
  for (let i = 0; i <= u; i++) for (let j = 0; j <= u; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === u) || (i === u && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) pos(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // reservar formato (e versão)
  for (let i = 0; i <= 8; i++) { if (i !== 6) { f[8][i] = true; f[i][8] = true; } }
  for (let i = 0; i < 8; i++) { f[8][n - 1 - i] = true; f[n - 1 - i][8] = true; }
  pos(8, n - 8, true);
  if (v >= 7) for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), b = Math.floor(i / 3); f[b][a] = true; f[a][b] = true; }
  return {n, m, f};
}
function qrPorFormato(q, bits) {
  const {n, m} = q, bit = i => ((bits >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
  m[7][8] = bit(6); m[8][8] = bit(7); m[8][7] = bit(8);
  for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
  for (let i = 0; i < 8; i++) m[8][n - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) m[n - 15 + i][8] = bit(i);
  m[n - 8][8] = true;
}
function qrPorVersao(q, v) {
  if (v < 7) return;
  const bits = qrBitsVersao(v);
  for (let i = 0; i < 18; i++) { const d = ((bits >>> i) & 1) === 1, a = q.n - 11 + (i % 3), b = Math.floor(i / 3); q.m[b][a] = d; q.m[a][b] = d; }
}
// percorre as posições de dados pela ordem da norma
function qrOrdem(q, fn) {
  const n = q.n; let i = 0;
  for (let dir = n - 1; dir >= 1; dir -= 2) {
    if (dir === 6) dir = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? n - 1 - vert : vert;
      if (!q.f[y][x]) fn(x, y, i++);
    }
  }
}

/* ---------- criar ---------- */
// texto → {n, m (matriz de booleanos: true = escuro)}; usa o modo alfanumérico quando dá, senão bytes (UTF-8)
function qrCriar(texto, nivelNome, vMin, vMax) {
  const nivel = QR_NIVEIS[nivelNome || 'M'];
  const alnum = [...texto].every(c => QR_ALNUM.includes(c));
  const bytes = alnum ? null : [...new TextEncoder().encode(texto)];
  const nDados = alnum ? texto.length : bytes.length;
  const bitsDados = alnum ? Math.floor(nDados / 2) * 11 + (nDados % 2) * 6 : nDados * 8;
  let v = vMin || 1;
  for (; v <= (vMax || 40); v++) if (4 + qrBitsContagem(alnum ? 'alnum' : 'byte', v) + bitsDados <= qrCodewordsDados(v, nivel) * 8) break;
  if (v > (vMax || 40)) return null;
  const bb = [], put = (val, len) => { for (let i = len - 1; i >= 0; i--) bb.push((val >>> i) & 1); };
  put(alnum ? 2 : 4, 4); put(nDados, qrBitsContagem(alnum ? 'alnum' : 'byte', v));
  if (alnum) { for (let i = 0; i + 1 < nDados; i += 2) put(QR_ALNUM.indexOf(texto[i]) * 45 + QR_ALNUM.indexOf(texto[i + 1]), 11); if (nDados % 2) put(QR_ALNUM.indexOf(texto[nDados - 1]), 6); }
  else for (const b of bytes) put(b, 8);
  const cap = qrCodewordsDados(v, nivel) * 8;
  put(0, Math.min(4, cap - bb.length)); put(0, (8 - bb.length % 8) % 8);
  for (let p = 0xEC; bb.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
  const dados = []; for (let i = 0; i < bb.length; i += 8) { let x = 0; for (let j = 0; j < 8; j++) x = (x << 1) | bb[i + j]; dados.push(x); }
  // blocos + correção, intercalados
  const nb = QR_N_BLOCOS[nivel][v], ecc = QR_ECC_BLOCO[nivel][v], total = Math.floor(qrModulosDados(v) / 8);
  const nCurtos = nb - total % nb, curto = Math.floor(total / nb), div = rsDivisor(ecc), blocos = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = dados.slice(k, k + curto - ecc + (i < nCurtos ? 0 : 1)); k += d.length;
    const e = rsResto(d, div); if (i < nCurtos) d.push(0); blocos.push(d.concat(e));
  }
  const cw = [];
  for (let i = 0; i < blocos[0].length; i++) for (let j = 0; j < nb; j++) if (i !== curto - ecc || j >= nCurtos) cw.push(blocos[j][i]);
  const q = qrBase(v);
  qrOrdem(q, (x, y, i) => { if (i < cw.length * 8) q.m[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; });
  // escolher a máscara com menos penalização
  let melhor = null;
  for (let mk = 0; mk < 8; mk++) {
    const c = {n: q.n, f: q.f, m: q.m.map(l => l.slice())};
    for (let y = 0; y < c.n; y++) for (let x = 0; x < c.n; x++) if (!c.f[y][x] && QR_MASCARAS[mk](x, y)) c.m[y][x] = !c.m[y][x];
    qrPorFormato(c, qrBitsFormato(nivel, mk)); qrPorVersao(c, v);
    const pen = qrPenalizacao(c);
    if (!melhor || pen < melhor.pen) melhor = {pen, c};
  }
  return {n: melhor.c.n, m: melhor.c.m, versao: v};
}
function qrPenalizacao(q) {
  const {n, m} = q; let p = 0, escuros = 0;
  for (let y = 0; y < n; y++) for (const lin of [0, 1]) {
    let cor = null, run = 0;
    for (let x = 0; x < n; x++) {
      const d = lin ? m[x][y] : m[y][x];
      if (d === cor) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { cor = d; run = 1; }
    }
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) escuros++;
  return p + Math.floor(Math.abs(escuros * 20 - n * n * 10) / (n * n)) * 10;
}
// desenha num <canvas> (com a margem branca de 4 módulos)
function qrDesenhar(canvas, q, px) {
  const t = q.n + 8, esc = Math.max(1, Math.floor(px / t));
  canvas.width = canvas.height = t * esc;
  const c = canvas.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, t * esc, t * esc); c.fillStyle = '#000';
  for (let y = 0; y < q.n; y++) for (let x = 0; x < q.n; x++) if (q.m[y][x]) c.fillRect((x + 4) * esc, (y + 4) * esc, esc, esc);
  return canvas;
}

/* ---------- ler (de uma imagem: {data: RGBA, width, height}) ---------- */
function qrLer(img) {
  const {width: W, height: H} = img, cinza = new Uint8Array(W * H);
  for (let i = 0, j = 0; i < cinza.length; i++, j += 4) cinza[i] = (img.data[j] * 77 + img.data[j + 1] * 150 + img.data[j + 2] * 29) >> 8;
  const bin = qrBinarizar(cinza, W, H);
  for (const inv of [false, true]) {
    const b = inv ? bin.map(x => 1 - x) : bin;
    const cand = qrProcurarFinders(b, W, H);
    for (const trio of qrTrios(cand)) { const r = qrLerCom(b, W, H, trio); if (r != null) return r; }
  }
  return null;
}
// limiar adaptativo por blocos de 8×8 (média local de 5×5 blocos)
function qrBinarizar(g, W, H) {
  const B = 8, bw = Math.ceil(W / B), bh = Math.ceil(H / B), med = new Float32Array(bw * bh), out = new Uint8Array(W * H);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let s = 0, c = 0, mn = 255, mx = 0;
    for (let y = by * B; y < Math.min(H, by * B + B); y++) for (let x = bx * B; x < Math.min(W, bx * B + B); x++) { const v = g[y * W + x]; s += v; c++; if (v < mn) mn = v; if (v > mx) mx = v; }
    med[by * bw + bx] = mx - mn > 24 ? s / c : mn / 2;
  }
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    let s = 0, c = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = Math.min(bh - 1, Math.max(0, by + dy)), xx = Math.min(bw - 1, Math.max(0, bx + dx)); s += med[yy * bw + xx]; c++; }
    const lim = s / c;
    for (let y = by * B; y < Math.min(H, by * B + B); y++) for (let x = bx * B; x < Math.min(W, bx * B + B); x++) out[y * W + x] = g[y * W + x] <= lim ? 1 : 0;
  }
  return out;
}
const qrRacio = (s, tol) => {   // 1:1:3:1:1
  const tot = s[0] + s[1] + s[2] + s[3] + s[4]; if (tot < 7) return 0;
  const u = tot / 7, t = u * (tol || 0.7);
  return Math.abs(u - s[0]) < t && Math.abs(u - s[1]) < t && Math.abs(3 * u - s[2]) < 3 * t && Math.abs(u - s[3]) < t && Math.abs(u - s[4]) < t ? u : 0;
};
// conta a cruz numa direção (dx, dy) a partir de um centro escuro; devolve {c (centro corrigido ao longo da linha), u}
function qrCruz(b, W, H, x0, y0, dx, dy) {
  const px = Math.floor(x0), py = Math.floor(y0);
  const at = (k) => { const x = px + dx * k, y = py + dy * k; return x < 0 || y < 0 || x >= W || y >= H ? -1 : b[y * W + x]; };
  if (at(0) !== 1) return null;
  const s = [0, 0, 0, 0, 0]; let k = 0;
  while (at(k) === 1) { s[2]++; k--; } while (at(k) === 0) { s[1]++; k--; } while (at(k) === 1) { s[0]++; k--; }
  const ini = k + 1; k = 1;
  while (at(k) === 1) { s[2]++; k++; } while (at(k) === 0) { s[3]++; k++; } while (at(k) === 1) { s[4]++; k++; }
  const u = qrRacio(s, 0.8); if (!u) return null;
  const meio = ini + s[0] + s[1] + s[2] / 2;   // em píxeis ao longo da direção, a partir de (px, py)
  return {x: px + dx * meio, y: py + dy * meio, u};
}
function qrProcurarFinders(b, W, H) {
  const cand = [], passo = Math.max(1, Math.floor(H / 400));
  for (let y = 0; y < H; y += passo) {
    const s = [0, 0, 0, 0, 0]; let e = 0;
    for (let x = 0; x < W; x++) {
      if (b[y * W + x]) { if (e & 1) e++; s[e]++; }
      else if (!(e & 1)) {
        if (e === 4) {
          if (qrRacio(s)) qrConfirmar(b, W, H, x - s[4] - s[3] - s[2] / 2, y, cand);
          s[0] = s[2]; s[1] = s[3]; s[2] = s[4]; s[3] = 1; s[4] = 0; e = 3;
        } else { e++; s[e]++; }
      } else s[e]++;
    }
    if (e === 4 && qrRacio(s)) qrConfirmar(b, W, H, W - s[4] - s[3] - s[2] / 2, y, cand);
  }
  return cand.filter(c => c.n >= 2 || cand.length <= 4).sort((a, b) => b.n - a.n).slice(0, 8);
}
function qrConfirmar(b, W, H, cx, cy, cand) {
  const v = qrCruz(b, W, H, cx, cy, 0, 1); if (!v) return;
  const yy = v.y, h = qrCruz(b, W, H, cx, yy, 1, 0); if (!h) return;
  const xx = h.x, d = qrCruz(b, W, H, xx, yy, 1, 1); if (!d) return;
  const u = (v.u + h.u) / 2;
  if (Math.abs(v.u - h.u) > u * 0.6) return;
  const c = cand.find(c => Math.abs(c.x - xx) < u * 2 && Math.abs(c.y - yy) < u * 2 && Math.abs(c.u - u) < u * 0.6);
  if (c) { c.x = (c.x * c.n + xx) / (c.n + 1); c.y = (c.y * c.n + yy) / (c.n + 1); c.u = (c.u * c.n + u) / (c.n + 1); c.n++; }
  else cand.push({x: xx, y: yy, u, n: 1});
}
// combinações de 3 candidatos plausíveis, ordenados: [cima-esquerda, cima-direita, baixo-esquerda]
function qrTrios(c) {
  const out = [], d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) for (let k = j + 1; k < c.length; k++) {
    let p = [c[i], c[j], c[k]];
    const us = p.map(x => x.u); if (Math.max(...us) > Math.min(...us) * 1.6) continue;
    const ab = d(p[0], p[1]), bc = d(p[1], p[2]), ac = d(p[0], p[2]);
    let tl, o1, o2;
    if (bc >= ab && bc >= ac) [tl, o1, o2] = [p[0], p[1], p[2]]; else if (ac >= ab) [tl, o1, o2] = [p[1], p[0], p[2]]; else [tl, o1, o2] = [p[2], p[0], p[1]];
    const l1 = d(tl, o1), l2 = d(tl, o2); if (Math.max(l1, l2) > Math.min(l1, l2) * 1.5) continue;
    const cross = (o1.x - tl.x) * (o2.y - tl.y) - (o1.y - tl.y) * (o2.x - tl.x);
    const [tr, bl] = cross > 0 ? [o1, o2] : [o2, o1];
    out.push({tl, tr, bl, pontos: tl.n + tr.n + bl.n});
  }
  return out.sort((a, b) => b.pontos - a.pontos).slice(0, 6);
}
// transformação de perspetiva (quadrado → quadrilátero), como no ZXing
function qrQuadParaImg(x0, y0, x1, y1, x2, y2, x3, y3) {
  const dx3 = x0 - x1 + x2 - x3, dy3 = y0 - y1 + y2 - y3;
  if (!dx3 && !dy3) return {a11: x1 - x0, a21: x2 - x1, a31: x0, a12: y1 - y0, a22: y2 - y1, a32: y0, a13: 0, a23: 0, a33: 1};
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, den = dx1 * dy2 - dx2 * dy1;
  const a13 = (dx3 * dy2 - dx2 * dy3) / den, a23 = (dx1 * dy3 - dx3 * dy1) / den;
  return {a11: x1 - x0 + a13 * x1, a21: x3 - x0 + a23 * x3, a31: x0, a12: y1 - y0 + a13 * y1, a22: y3 - y0 + a23 * y3, a32: y0, a13, a23, a33: 1};
}
function qrInverter(t) {
  return {a11: t.a22 * t.a33 - t.a23 * t.a32, a21: t.a23 * t.a31 - t.a21 * t.a33, a31: t.a21 * t.a32 - t.a22 * t.a31,
    a12: t.a13 * t.a32 - t.a12 * t.a33, a22: t.a11 * t.a33 - t.a13 * t.a31, a32: t.a12 * t.a31 - t.a11 * t.a32,
    a13: t.a12 * t.a23 - t.a13 * t.a22, a23: t.a13 * t.a21 - t.a11 * t.a23, a33: t.a11 * t.a22 - t.a12 * t.a21};
}
function qrVezes(a, b) {
  return {a11: a.a11 * b.a11 + a.a21 * b.a12 + a.a31 * b.a13, a21: a.a11 * b.a21 + a.a21 * b.a22 + a.a31 * b.a23, a31: a.a11 * b.a31 + a.a21 * b.a32 + a.a31 * b.a33,
    a12: a.a12 * b.a11 + a.a22 * b.a12 + a.a32 * b.a13, a22: a.a12 * b.a21 + a.a22 * b.a22 + a.a32 * b.a23, a32: a.a12 * b.a31 + a.a22 * b.a32 + a.a32 * b.a33,
    a13: a.a13 * b.a11 + a.a23 * b.a12 + a.a33 * b.a13, a23: a.a13 * b.a21 + a.a23 * b.a22 + a.a33 * b.a23, a33: a.a13 * b.a31 + a.a23 * b.a32 + a.a33 * b.a33};
}
function qrTransf(dst, src) {   // pontos (4) de src → dst
  const a = qrQuadParaImg(...dst), b = qrInverter(qrQuadParaImg(...src));
  const t = qrVezes(a, b);
  return (x, y) => { const den = t.a13 * x + t.a23 * y + t.a33; return [(t.a11 * x + t.a21 * y + t.a31) / den, (t.a12 * x + t.a22 * y + t.a32) / den]; };
}
// procura o padrão de alinhamento (escuro-claro-escuro de 1:1:1) perto de (ex, ey)
function qrAlinhar(b, W, H, ex, ey, u) {
  const r = Math.max(6, Math.round(u * 8)); let melhor = null;
  for (let y = Math.max(0, Math.round(ey - r)); y <= Math.min(H - 1, Math.round(ey + r)); y++)
    for (let x = Math.max(0, Math.round(ex - r)); x <= Math.min(W - 1, Math.round(ex + r)); x++) {
      if (!b[y * W + x]) continue;
      let ok = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const k = Math.hypot(dx, dy), px = Math.round(x + dx * u / k * (k > 1 ? 1.41 : 1)), py = Math.round(y + dy * u / k * (k > 1 ? 1.41 : 1));
        const qx = Math.round(x + dx * 2 * u), qy = Math.round(y + dy * 2 * u);
        if (px < 0 || py < 0 || qx < 0 || qy < 0 || px >= W || qx >= W || py >= H || qy >= H || b[py * W + px] || !b[qy * W + qx]) { ok = false; break; }
      }
      if (ok) { const dist = Math.hypot(x - ex, y - ey); if (!melhor || dist < melhor.d) melhor = {x, y, d: dist}; }
    }
  return melhor;
}
function qrLerCom(b, W, H, {tl, tr, bl}) {
  const u = (tl.u + tr.u + bl.u) / 3, d = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
  const dimE = Math.round(((d(tl, tr) + d(tl, bl)) / 2) / u) + 7, vs = [];
  for (const k of [0, -4, 4, -8, 8]) {
    let n = dimE + k; const r = ((n % 4) + 4) % 4; n += r === 0 ? 1 : r === 2 ? -1 : r === 3 ? -2 : 0;
    const v = (n - 17) / 4; if (v >= 1 && v <= 40 && !vs.includes(v)) vs.push(v);
  }
  for (const v of vs) {
    const n = v * 4 + 17;
    for (const usarAl of v >= 2 ? [true, false] : [false]) {
      let brx = tr.x - tl.x + bl.x, bry = tr.y - tl.y + bl.y, mod = n - 3.5;
      if (usarAl) {
        const f = (n - 10) / (n - 7), a = qrAlinhar(b, W, H, tl.x + (brx - tl.x) * f, tl.y + (bry - tl.y) * f, u);
        if (!a) continue;
        brx = a.x; bry = a.y; mod = n - 6.5;
      }
      const t = qrTransf([tl.x, tl.y, tr.x, tr.y, brx, bry, bl.x, bl.y], [3.5, 3.5, n - 3.5, 3.5, mod, mod, 3.5, n - 3.5]);
      const grelha = [];
      for (let y = 0; y < n; y++) {
        const l = [];
        for (let x = 0; x < n; x++) { const [px, py] = t(x + 0.5, y + 0.5), ix = Math.floor(px), iy = Math.floor(py); l.push(ix >= 0 && iy >= 0 && ix < W && iy < H ? b[iy * W + ix] === 1 : false); }
        grelha.push(l);
      }
      const r = qrDescodificar(grelha) ?? qrDescodificar(grelha.map((l, y) => l.map((_, x) => grelha[x][y])));
      if (r != null) return r;
    }
  }
  return null;
}

const qrHamming = (a, b) => { let x = a ^ b, c = 0; while (x) { c += x & 1; x >>>= 1; } return c; };
// matriz de módulos (true = escuro) → texto, ou null
function qrDescodificar(g) {
  const n = g.length; if ((n - 17) % 4) return null;
  let v = (n - 17) / 4;
  // formato (duas cópias)
  let f1 = 0, f2 = 0;
  for (let i = 0; i <= 5; i++) f1 |= (g[i][8] ? 1 : 0) << i;
  f1 |= (g[7][8] ? 1 : 0) << 6; f1 |= (g[8][8] ? 1 : 0) << 7; f1 |= (g[8][7] ? 1 : 0) << 8;
  for (let i = 9; i < 15; i++) f1 |= (g[8][14 - i] ? 1 : 0) << i;
  for (let i = 0; i < 8; i++) f2 |= (g[8][n - 1 - i] ? 1 : 0) << i;
  for (let i = 8; i < 15; i++) f2 |= (g[n - 15 + i][8] ? 1 : 0) << i;
  let fmt = null, dist = 99;
  for (let nv = 0; nv < 4; nv++) for (let mk = 0; mk < 8; mk++) { const c = qrBitsFormato(nv, mk), dd = Math.min(qrHamming(c, f1), qrHamming(c, f2)); if (dd < dist) { dist = dd; fmt = {nv, mk}; } }
  if (dist > 3) return null;
  if (v >= 7) {
    let b1 = 0, b2 = 0;
    for (let i = 0; i < 18; i++) { const a = n - 11 + (i % 3), bb = Math.floor(i / 3); b1 |= (g[bb][a] ? 1 : 0) << i; b2 |= (g[a][bb] ? 1 : 0) << i; }
    let melhor = null, dm = 99;
    for (let vv = 7; vv <= 40; vv++) { const c = qrBitsVersao(vv), dd = Math.min(qrHamming(c, b1), qrHamming(c, b2)); if (dd < dm) { dm = dd; melhor = vv; } }
    if (dm <= 3 && melhor !== v) return null;
  }
  const q = qrBase(v), bits = [];
  qrOrdem(q, (x, y) => bits.push(g[y][x] !== QR_MASCARAS[fmt.mk](x, y)));
  const total = Math.floor(qrModulosDados(v) / 8), cw = [];
  for (let i = 0; i < total; i++) { let x = 0; for (let j = 0; j < 8; j++) x = (x << 1) | (bits[i * 8 + j] ? 1 : 0); cw.push(x); }
  const nb = QR_N_BLOCOS[fmt.nv][v], ecc = QR_ECC_BLOCO[fmt.nv][v], nCurtos = nb - total % nb, curto = Math.floor(total / nb);
  const blocos = []; for (let j = 0; j < nb; j++) blocos.push([]);
  let k = 0;
  for (let i = 0; i < curto - ecc; i++) for (let j = 0; j < nb; j++) blocos[j].push(cw[k++]);
  for (let j = nCurtos; j < nb; j++) blocos[j].push(cw[k++]);
  for (let i = 0; i < ecc; i++) for (let j = 0; j < nb; j++) blocos[j].push(cw[k++]);
  const dados = [];
  for (const bl of blocos) { if (!rsCorrigir(bl, ecc)) return null; dados.push(...bl.slice(0, bl.length - ecc)); }
  // segmentos
  let p = 0; const ler = len => { let x = 0; for (let i = 0; i < len; i++) { const bi = p++; x = (x << 1) | ((dados[bi >>> 3] >>> (7 - (bi & 7))) & 1); } return x; };
  const tot = dados.length * 8; let out = '';
  while (p + 4 <= tot) {
    const modo = ler(4);
    if (modo === 0) break;
    if (modo === 7) { const a = ler(8); if (a & 0x80) ler(a & 0x40 ? 16 : 8); continue; }
    if (modo === 1) { let c = ler(qrBitsContagem('num', v)); while (c >= 3) { out += String(ler(10)).padStart(3, '0'); c -= 3; } if (c === 2) out += String(ler(7)).padStart(2, '0'); else if (c === 1) out += String(ler(4)); }
    else if (modo === 2) { let c = ler(qrBitsContagem('alnum', v)); while (c >= 2) { const x = ler(11); out += QR_ALNUM[Math.floor(x / 45)] + QR_ALNUM[x % 45]; c -= 2; } if (c) out += QR_ALNUM[ler(6)]; }
    else if (modo === 4) { const c = ler(qrBitsContagem('byte', v)), bs = []; for (let i = 0; i < c; i++) bs.push(ler(8)); out += new TextDecoder().decode(new Uint8Array(bs)); }
    else return out || null;
    if (p > tot) return null;
  }
  return out;
}

/* ---------- pacotes do WorkFlow (vários QR) ---------- */
const B45 = QR_ALNUM;
function base45(bytes) {
  let s = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) { let x = bytes[i] * 256 + bytes[i + 1]; const c = x % 45; x = (x - c) / 45; const d = x % 45; s += B45[c] + B45[d] + B45[(x - d) / 45]; }
  if (bytes.length % 2) { const x = bytes[bytes.length - 1]; s += B45[x % 45] + B45[Math.floor(x / 45)]; }
  return s;
}
function deBase45(s) {
  const out = [];
  for (let i = 0; i < s.length; i += 3) {
    const c = B45.indexOf(s[i]), d = B45.indexOf(s[i + 1]);
    if (c < 0 || d < 0) return null;
    if (i + 2 < s.length) { const e = B45.indexOf(s[i + 2]); if (e < 0) return null; const x = c + d * 45 + e * 2025; if (x > 65535) return null; out.push(x >> 8, x & 255); }
    else { const x = c + d * 45; if (x > 255) return null; out.push(x); }
  }
  return new Uint8Array(out);
}
async function comprimir(bytes, sentido) {
  const S = sentido === 'in' ? DecompressionStream : CompressionStream;
  const st = new Blob([bytes]).stream().pipeThrough(new S('deflate-raw'));
  return new Uint8Array(await new Response(st).arrayBuffer());
}
const QR_PARTE = 600;   // caracteres por QR (versão ~17 com correção M: lê-se bem de um ecrã)
// texto (JSON) → lista de textos para QR: "WF1" + Z|N + id(4) + parte(2) + total(2) + dados base45
async function qrPacotes(texto) {
  let bytes = new TextEncoder().encode(texto), z = 'N';
  if (typeof CompressionStream !== 'undefined') { try { const c = await comprimir(bytes, 'out'); if (c.length < bytes.length) { bytes = c; z = 'Z'; } } catch (e) { /* sem compressão */ } }
  const b = base45(bytes), n = Math.max(1, Math.ceil(b.length / QR_PARTE));
  if (n > 1295) return null;
  const id = Math.floor(Math.random() * 1679616).toString(36).toUpperCase().padStart(4, '0'), c2 = x => x.toString(36).toUpperCase().padStart(2, '0');
  const out = [];
  for (let i = 0; i < n; i++) out.push(`WF1${z}${id}${c2(i)}${c2(n)}${b.slice(i * QR_PARTE, (i + 1) * QR_PARTE)}`);
  return out;
}
// junta as partes lidas: novo coletor() → .juntar(texto) devolve {estado:'parte', tem, total} | {estado:'fim', texto} | {estado:'outro'}
function qrColetor() {
  let id = null, total = 0, partes = new Map(), z = 'N';
  return {
    get tem() { return partes.size; }, get total() { return total; },
    async juntar(t) {
      const m = /^WF1([ZN])([0-9A-Z]{4})([0-9A-Z]{2})([0-9A-Z]{2})(.*)$/s.exec(t || '');
      if (!m) return {estado: 'outro'};
      const i = parseInt(m[3], 36), n = parseInt(m[4], 36);
      if (m[2] !== id) { id = m[2]; total = n; partes = new Map(); z = m[1]; }
      partes.set(i, m[5]);
      if (partes.size < total) return {estado: 'parte', tem: partes.size, total};
      let s = ''; for (let k = 0; k < total; k++) { if (!partes.has(k)) return {estado: 'parte', tem: partes.size, total}; s += partes.get(k); }
      let bytes = deBase45(s); if (!bytes) return {estado: 'erro'};
      if (z === 'Z') { try { bytes = await comprimir(bytes, 'in'); } catch (e) { return {estado: 'erro'}; } }
      return {estado: 'fim', texto: new TextDecoder().decode(bytes)};
    }
  };
}

if (typeof module !== 'undefined') module.exports = {qrCriar, qrLer, qrTransf, qrDescodificar, rsCorrigir, rsResto, rsDivisor, base45, deBase45, qrPacotes, qrColetor, QR_PARTE};
