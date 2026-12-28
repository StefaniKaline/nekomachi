/* Cidade em pixel art. Cada tarefa é um quarteirão, com um prédio a cada 30 min estimados;
   as janelas acendem com o tempo gasto e a lua anda com o pomodoro. */
const PX = 3;
const RUA = 13;
const NOMES_CORES = ["roxo", "azul", "rosa", "ciano", "verde", "laranja"];
const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;

let montes = [];
let cor = {};
let fundoPronto = null;
let quadro = 0;

const tela = document.getElementById("cidade");
const ctx = tela.getContext("2d");

const GATO = {
  anda: [
    ["..........#.#", "#.........###", "#.........#o#", ".#.##########", "..##########.", "..#########..", "..#.#...#.#..", "..#.#...#.#.."],
    ["..........#.#", ".#........###", "#.........#o#", "#..##########", ".###########.", "..#########..", "...##...##...", "..#..#.#..#.."],
  ],
  senta: [
    ["..#.#....", "..####...", "..#o#o...", "..####...", "..#####..", "..######.", "..######.", "..#.####."],
    ["..#.#....", "..####...", "..#o#o...", "..####...", "..#####.#", "..#######", "..######.", "..#.####."],
  ],
  dorme: [
    [".#.#.........", ".####.#####..", "##o#########.", "############.", ".##########.."],
    [".............", ".#.#..####...", "###########..", "##o#########.", ".##########.."],
  ],
};

/* Largura do quarteirão em minutos. Sem estimativa, ele ganha um prédio a cada 25 min trabalhados. */
function peso(t) {
  if (t.estimadoMin) return t.estimadoMin;
  const focos = gastoDe(t) / 1500 + 0.001;
  return 30 * Math.max(1, t.feitaEm ? Math.round(focos) : Math.floor(focos) + 1);
}

/* Pseudoaleatório fixo, para o prédio não mudar de forma a cada quadro. */
function acaso(n) {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
}

function ret(c, x, y, w, h, alvo = ctx) {
  alvo.fillStyle = c;
  alvo.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function sprite(linhas, x, y, corpo) {
  linhas.forEach((linha, j) => [...linha].forEach((p, i) => {
    if (p !== ".") ret(p === "o" ? cor.fundo : corpo, x + i, y + j, 1, 1);
  }));
}

function disco(cx, cy, r, c, alvo = ctx) {
  for (let y = -r; y <= r; y++) {
    const m = Math.floor(Math.sqrt(r * r - y * y + r * 0.6));
    ret(c, cx - m, cy + y, m * 2 + 1, 1, alvo);
  }
}

function lerCores() {
  const estilo = getComputedStyle(document.documentElement);
  for (const n of [...NOMES_CORES, "fundo", "escuro", "ceu1", "ceu2", "ceu3", "ceu4", "longe", "perto", "apagada", "amarelo", "texto"]) {
    cor[n] = estilo.getPropertyValue(`--${n}`).trim();
  }
}

/* Céu com pontilhado, Fuji e prédios distantes: desenhados uma vez por tamanho ou tema. */
function prepararFundo() {
  const W = tela.width;
  const H = tela.height;
  fundoPronto = document.createElement("canvas");
  fundoPronto.width = W;
  fundoPronto.height = H;
  const f = fundoPronto.getContext("2d");
  const faixas = [cor.ceu1, cor.ceu2, cor.ceu3, cor.ceu4];
  const alt = Math.ceil((H - RUA) / 4);
  faixas.forEach((c, i) => {
    ret(c, 0, i * alt, W, alt, f);
    if (!i) return;
    for (let y = 0; y < 12; y++) {
      const passo = y < 4 ? 4 : 2;
      for (let x = (y % 2) * (passo / 2); x < W; x += passo) if (y < 8 || (x + y) % 4) ret(c, x, i * alt - 12 + y, 1, 1, f);
    }
  });

  const cx = Math.round(W * 0.7);
  const topo = H - RUA - 86;
  for (let y = 0; y < 86; y++) {
    const m = 9 + Math.round(y * 0.95 + (y * y) / 90);
    ret(cor.longe, cx - m, topo + y, m * 2, 1, f);
    const neve = 15 + Math.round(4 * Math.sin(y * 1.7));
    if (y < 13) ret(cor.texto, cx - m, topo + y, m * 2, 1, f);
    else if (y < 24) for (let x = -m; x < m; x++) if (acaso(Math.floor(x / 3)) * 12 + 12 > y && y < neve + 9) ret(cor.texto, cx + x, topo + y, 1, 1, f);
  }

  for (let x = 0, n = 1; x < W; n++) {
    const w = 10 + Math.floor(acaso(n) * 16);
    const h = 18 + Math.floor(acaso(n + 50) * 34);
    ret(cor.perto, x, H - RUA - h, w, h, f);
    for (let k = 0; k < 5; k++) {
      if (acaso(n * 9 + k) > 0.45) ret(cor.apagada, x + 2 + Math.floor(acaso(n + k * 3) * (w - 4)), H - RUA - h + 3 + k * 5, 1, 2, f);
    }
    x += w + (acaso(n + 9) > 0.7 ? 3 : 0);
  }
}

function predio(x, w, h, semente, corBase, luz, feita) {
  const base = tela.height - RUA;
  const y = base - h;
  ret(cor.escuro, x - 1, y - 1, w + 2, h + 1);
  ret(corBase, x, y, w, h);
  ctx.globalAlpha = 0.62;
  ret(cor.escuro, x, y + 2, w, h - 2);
  ctx.globalAlpha = 0.35;
  ret(cor.escuro, x + w - 4, y + 2, 4, h - 2);
  ctx.globalAlpha = 1;

  const colunas = Math.max(1, Math.floor((w - 5) / 6));
  const linhas = Math.floor((h - 9) / 7);
  const folga = Math.floor((w - (colunas * 6 - 3)) / 2);
  const acesas = Math.round(luz * colunas * linhas);
  for (let i = 0; i < colunas * linhas; i++) {
    const wx = x + folga + (i % colunas) * 6;
    const wy = base - 9 - Math.floor(i / colunas) * 7;
    const acesa = i < acesas;
    ret(acesa ? cor.amarelo : cor.apagada, wx, wy, 3, 4);
    if (acesa && acaso(semente + i) > 0.72) ret(corBase, wx, wy + 2, 1, 2);
  }

  const enfeite = acaso(semente + 3);
  if (feita) {
    ret(cor.texto, x + w / 2, y - 13, 1, 13);
    const onda = parado ? 0 : Math.floor(quadro / 3) % 2;
    ret(cor.verde, x + w / 2 + 1, y - 13, 4, 5);
    ret(cor.verde, x + w / 2 + 5, y - 13 + onda, 4, 5);
  } else if (enfeite > 0.6) {
    ret(corBase, x + 4, y - 9, 1, 9);
    if (parado || Math.floor(quadro / 6) % 2) ret(cor.rosa, x + 3, y - 10, 3, 2);
  } else if (enfeite > 0.3) {
    ret(cor.escuro, x + w - 11, y - 6, 8, 6);
    ret(corBase, x + w - 10, y - 6, 6, 1);
  }
}

/* Cada dia com pelo menos um pomodoro conta, seguido ou não; por isso nada se perde. */
const NOVIDADES = [
  { dias: 1, id: "lanternas", nome: M("lanternas na rua") },
  { dias: 2, id: "gato", nome: M("um segundo gato") },
  { dias: 3, id: "cerejeiras", nome: M("cerejeiras") },
];
let novidadesVisiveis = localStorage.getItem("novidades") !== "escondidas";

const diasComFoco = () => new Set((dados.focos ?? []).map((f) => chaveDia(f.em))).size;

function lanternas() {
  const chao = tela.height - RUA;
  for (let x = 22, i = 0; x < tela.width - 8; x += 58, i++) {
    const balanco = parado ? 0 : Math.round(Math.sin(quadro / 9 + i));
    ret(cor.escuro, x, chao - 24, 2, 24);
    ret(cor.escuro, x, chao - 24, 9, 1);
    const lx = x + 5 + balanco;
    ctx.globalAlpha = 0.22;
    disco(lx + 2, chao - 18, 8, cor.amarelo);
    ctx.globalAlpha = 1;
    ret(cor.escuro, lx + 1, chao - 23, 3, 1);
    ret(cor.rosa, lx, chao - 22, 5, 7);
    ret(cor.rosa, lx - 1, chao - 21, 7, 5);
    ret(cor.amarelo, lx + 1, chao - 20, 3, 3);
    ret(cor.escuro, lx + 1, chao - 15, 3, 1);
  }
}

function arvore(x, i, florida) {
  const chao = tela.height - RUA;
  ret(cor.apagada, x + 3, chao - 5, 2, 5);
  const r = 4 + (i % 2) + (florida ? 1 : 0);
  disco(x + 4, chao - 9, r, florida ? cor.rosa : cor.verde);
  ctx.globalAlpha = florida ? 0.25 : 0.5;
  disco(x + 5, chao - 8, r - 1, cor.escuro);
  ctx.globalAlpha = 1;
  if (!florida) return;
  for (const [dx, dy] of [[1, -12], [5, -13], [7, -9], [2, -8], [5, -6]]) ret(cor.texto, x + dx, chao + dy, 1, 1);
  for (let k = 0; k < 3; k++) {
    const queda = parado ? 4 + k * 4 : (quadro * 0.4 + k * 9 + i * 5) % 26;
    if (queda < 13) ret(cor.rosa, x + 1 + k * 4 + Math.sin(queda / 2 + k) * 2, chao - 13 + queda, 1, 1);
  }
}

function desenharGato(torre, corpo = cor.laranja, atraso = 0) {
  const p = dados.pomodoro;
  const y = tela.height - RUA - torre.h;
  const troca = parado ? 0 : Math.floor(quadro / 3) % 2;
  if (p.fase === "pausa") {
    const lento = parado ? 0 : Math.floor(quadro / 8) % 2;
    const x = torre.x + torre.w / 2 - 6;
    sprite(GATO.dorme[lento], x, y - 5, corpo);
    const z = parado ? 0 : Math.floor(quadro / 5) % 4;
    sprite(["####", "..#.", ".#..", "####"], x + 13 + (z % 2), y - 11 - z * 2, cor.texto);
  } else if (p.inicioEm && !parado) {
    const curso = Math.max(1, torre.w - 13);
    const volta = (quadro + Math.round(curso * atraso)) % (curso * 2);
    const indo = volta < curso;
    const linhas = GATO.anda[troca];
    const gatoX = torre.x + (indo ? volta : curso * 2 - volta);
    sprite(indo ? linhas : linhas.map((l) => [...l].reverse().join("")), gatoX, y - 8, corpo);
  } else {
    sprite(GATO.senta[parado ? 0 : Math.floor(quadro / 7) % 2], torre.x + torre.w / 2 - 4, y - 8, corpo);
  }
}

function desenharRua() {
  const W = tela.width;
  const y = tela.height - RUA;
  ret(cor.apagada, 0, y, W, 2);
  ret(cor.escuro, 0, y + 2, W, RUA - 2);
  for (let x = 0; x < W; x += 12) ret(cor.apagada, x, y + 7, 6, 1);
  if (parado) return;
  [[1.7, 0, "rosa"], [1.1, 170, "ciano"], [2.3, 330, "verde"]].forEach(([vel, atraso, c]) => {
    const x = ((quadro * vel + atraso) % (W + 160)) - 40;
    ret(cor[c], x + 3, y + 2, 9, 3);
    ret(cor.fundo, x + 5, y + 3, 2, 2);
    ret(cor.fundo, x + 8, y + 3, 2, 2);
    ret(cor[c], x, y + 5, 16, 3);
    ret(cor.fundo, x + 2, y + 8, 3, 2);
    ret(cor.fundo, x + 11, y + 8, 3, 2);
    ret(cor.amarelo, x + 16, y + 5, 2, 2);
    ctx.globalAlpha = 0.25;
    ret(cor.amarelo, x + 18, y + 5, 9, 4);
    ctx.globalAlpha = 1;
  });
}

function desenharCena() {
  if (!dados || !fundoPronto) return;
  const W = tela.width;
  const H = tela.height;
  const p = dados.pomodoro;
  ret(cor.ceu1, 0, 0, W, H);
  ctx.drawImage(fundoPronto, 0, 0);

  for (let i = 0; i < 60; i++) {
    const brilho = parado ? 1 : (quadro + i * 7) % 40;
    if (brilho < 3) continue;
    const [x, y] = [Math.floor(acaso(i) * W), Math.floor(acaso(i + 200) * H * 0.42)];
    ret(i % 5 ? cor.texto : cor.ciano, x, y, 1, 1);
    if (i % 11 === 0) {
      ret(cor.texto, x - 1, y, 3, 1);
      ret(cor.texto, x, y - 1, 1, 3);
    }
  }
  const cadente = quadro % 220;
  if (!parado && cadente < 14) for (let k = 0; k < 7; k++) ret(cor.texto, W * 0.5 + cadente * 7 - k * 2, 10 + cadente * 2 - k * 0.6, 2, 1);

  const f = 1 - (p.restanteSeg - decorrido()) / duracaoDe(p.fase);
  const lx = Math.round(W * (W < 230 ? 0.74 + f * 0.14 : 0.48 + f * 0.44));
  const ly = Math.round(52 - Math.sin((0.15 + f * 0.7) * Math.PI) * 28);
  disco(lx, ly, 14, cor.amarelo);
  ctx.globalAlpha = 0.28;
  disco(lx - 5, ly - 4, 3, cor.fundo);
  disco(lx + 5, ly + 4, 4, cor.fundo);
  disco(lx + 4, ly - 7, 1, cor.fundo);
  ctx.globalAlpha = 1;

  const dias = novidadesVisiveis ? diasComFoco() : 0;
  const tem = (id) => NOVIDADES.some((n) => n.id === id && dias >= n.dias);
  const total = Math.max(montes.reduce((s, t) => s + peso(t), 0), dados.horasPorDia * 60);
  let x = 0;
  let torreDoGato = null;
  montes.forEach((t, i) => {
    const w = (peso(t) / total) * W;
    const n = Math.max(1, Math.min(Math.round(peso(t) / 30), Math.floor(w / 14)));
    const feito = t.feitaEm ? 1 : Math.min(1, gastoDe(t) / 60 / (t.estimadoMin ?? (peso(t) / 30) * 25));
    const largura = (w - 5) / n;
    const atual = Math.min(n - 1, Math.floor(feito * n));
    for (let k = 0; k < n; k++) {
      const semente = i * 13 + k * 5 + 2;
      const torre = { x: Math.round(x + 3 + k * largura), w: Math.max(5, Math.round(largura) - 2), h: 30 + Math.floor(acaso(semente) * 32) };
      predio(torre.x, torre.w, torre.h, semente, cor[NOMES_CORES[i % NOMES_CORES.length]], Math.max(0, Math.min(1, feito * n - k)), t.feitaEm && k === 0);
      if (p.tarefaId === t.id && k === atual) torreDoGato = torre;
    }
    x += w;
  });
  for (let k = 0; x + 8 + k * 17 < W - 6; k++) arvore(Math.round(x + 8 + k * 17), k, tem("cerejeiras") && k % 2 === 0);
  if (tem("lanternas")) lanternas();
  if (tem("gato")) desenharGato({ x: W * 0.55, w: W * 0.4, h: 0 }, cor.texto, 1.5);
  if (torreDoGato) desenharGato(torreDoGato);
  else desenharGato({ x: 6, w: W - 12, h: 0 });
  desenharRua();
}

function ajustarCena() {
  const { clientWidth, clientHeight } = tela.parentElement;
  tela.width = Math.ceil(clientWidth / PX);
  tela.height = Math.ceil((clientHeight - 46) / PX);
  tela.style.width = `${tela.width * PX}px`;
  tela.style.height = `${tela.height * PX}px`;
  lerCores();
  prepararFundo();
  desenharCena();
}

function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  localStorage.setItem("tema", tema);
  document.getElementById("tema").textContent = T("Tema: {nome}", { nome: tema === "tokyo" ? "Tokyo Night" : "Dracula" });
  ajustarCena();
}

document.getElementById("tema").onclick = () =>
  aplicarTema(document.documentElement.dataset.tema === "tokyo" ? "dracula" : "tokyo");

function tarefaNoPonto(e) {
  const total = Math.max(montes.reduce((s, t) => s + peso(t), 0), dados.horasPorDia * 60);
  let minuto = (e.offsetX / tela.clientWidth) * total;
  if (e.offsetY < tela.clientHeight - (RUA + 66) * PX) return null;
  return montes.find((t) => (minuto -= peso(t)) < 0 && !t.feitaEm) ?? null;
}
tela.onclick = (e) => { const t = tarefaNoPonto(e); if (t) focar(t); };
tela.onmousemove = (e) => { tela.style.cursor = tarefaNoPonto(e) ? "pointer" : ""; };
