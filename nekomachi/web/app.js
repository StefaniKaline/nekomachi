const CHAVE_VISTOS = DEMO ? "prs-vistos-demo" : "prs-vistos";
const DURACAO_PADRAO = { foco: 25, pausa: 5 };
const $ = (id) => document.getElementById(id);

let dados = null;
let prs = null;
let sessoes = [];
let rastreio = {};
let cardsBuscados = "";
let config = null;
let comGithub = true;
let faltaGithub = null; // "gh_ausente" ou "gh_sem_login"
let ultimaNova = null;
let arrastada = null;
let fila = Promise.resolve();
let pendentes = 0;

function el(tag, props = {}, ...filhos) {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos.filter((f) => f !== null && f !== undefined));
  return no;
}
const link = (texto, href) => el("a", { href, target: "_blank", rel: "noopener", textContent: texto });
const linkCard = (card) => (urlCard(card) ? link(card, urlCard(card)) : el("span", { textContent: card }));
function botaoCopiar(texto) {
  return el("button", {
    type: "button", className: "quieto", textContent: T("Copiar"), ariaLabel: T("Copiar {texto}", { texto }),
    onclick: async () => {
      try {
        await navigator.clipboard.writeText(texto);
        avisar(T("Copiado!"));
      } catch {
        avisar(T("Não consegui copiar"));
      }
    },
  });
}
// Redesenhar a lista agora atrapalharia quem está arrastando, usando um campo dela ou selecionando texto.
const listaEmUso = () => arrastada || document.activeElement?.closest(".lista") || !getSelection().isCollapsed;
const feitaHoje = (t) => t.feitaEm && chaveDia(t.feitaEm) === chaveDia(Date.now());
const daLista = (lista) => dados.tarefas.filter((t) => t.lista === lista && !t.feitaEm);

let relogioAviso;
function avisar(texto, desfazer = null) {
  const [span, botao] = $("aviso").children;
  span.textContent = texto;
  botao.hidden = !desfazer;
  botao.onclick = () => { $("aviso").classList.remove("visivel"); desfazer(); };
  $("aviso").classList.add("visivel");
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => $("aviso").classList.remove("visivel"), desfazer ? 8000 : 4500);
}

/* O Chrome cancela pedidos, até os locais, quando a rede muda (ex.: um container do Docker sobe); por isso repete. */
async function pedir(url, opcoes) {
  if (DEMO) return respostaDemo(url, opcoes);
  for (let espera = 250; ; espera *= 2) {
    try {
      const r = await fetch(url, opcoes);
      return { ok: r.ok, status: r.status, corpo: await r.json(), repetido: espera > 250 };
    } catch (erro) {
      if (espera > 1000) throw erro;
      await new Promise((ok) => setTimeout(ok, espera));
    }
  }
}

/* Dados: gravações em fila; a versão evita que uma aba apague o que outra gravou. */
function salvar() {
  desenhar();
  pendentes++;
  fila = fila.then(async () => {
    try {
      const { versao } = dados;
      const body = JSON.stringify(dados);
      const { ok, status, corpo, repetido } = await pedir("/api/dados", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body,
      });
      // Na repetição, o 409 pode ser da própria gravação, que chegou ao disco mas perdeu a resposta.
      const jaGravado = repetido && status === 409 && JSON.stringify({ ...corpo, versao }) === body;
      if (ok || jaGravado) dados.versao = corpo.versao;
      else if (status === 409) {
        dados = corpo;
        desenhar();
        avisar(T("O painel mudou em outra aba. Recarreguei; refaça a última alteração."));
      } else throw new Error(corpo.erro);
    } catch (erro) {
      console.error("Falha ao salvar:", erro);
      avisar(T("Não consegui salvar. O Nekomachi ainda está rodando?"));
    } finally {
      pendentes--;
    }
  });
}

/* Fica na tela até o arquivo ser trocado; ao voltar para a aba, o painel tenta ler de novo. */
function avisarCorrompido({ arquivo, backup }) {
  $("lista-hoje").replaceChildren(el("li", { className: "conectar" },
    el("div", { className: "titulo", textContent: T("O arquivo de tarefas está corrompido") }),
    el("div", {}, el("code", { textContent: arquivo })),
    el("div", { textContent: backup ? T("Troque-o pela cópia mais recente e recarregue a página:") : T("Ainda não há cópia de segurança dele.") }),
    backup ? el("div", {}, el("code", { textContent: backup })) : null));
}

async function carregarDados() {
  if (pendentes) return;
  try {
    const { ok, corpo: novos } = await pedir("/api/dados");
    if (novos.codigo === "dados_corrompidos") return avisarCorrompido(novos);
    if (!ok) throw new Error(novos.erro);
    if (pendentes || (dados && novos.versao === dados.versao)) return;
    dados = novos;
    if (dados.daily) desenhar();
    else { daily(); salvar(); }
  } catch {
    avisar(T("Sem resposta do Nekomachi. Ele ainda está rodando no terminal?"));
  }
}

/* Pomodoro: cada fase guarda a própria duração, em minutos. */
const minutosDe = (fase) => dados.duracoes?.[fase] ?? DURACAO_PADRAO[fase];
const duracaoDe = (fase) => minutosDe(fase) * 60;

function decorrido() {
  const p = dados.pomodoro;
  return p.inicioEm ? Math.min((Date.now() - p.inicioEm) / 1000, p.restanteSeg) : 0;
}

function gastoDe(t) {
  const p = dados.pomodoro;
  return t.gastoSeg + (p.fase === "foco" && p.tarefaId === t.id ? decorrido() : 0);
}

function parar() {
  const p = dados.pomodoro;
  const seg = decorrido();
  const t = dados.tarefas.find((x) => x.id === p.tarefaId);
  if (t && p.fase === "foco") t.gastoSeg += seg;
  if (seg && p.fase === "foco") {
    const doDia = ((dados.porDia ??= {})[chaveDia(p.inicioEm + seg * 1000)] ??= {});
    const chave = t ? t.id : "livre";
    doDia[chave] = (doDia[chave] ?? 0) + seg;
  }
  p.restanteSeg -= seg;
  p.inicioEm = null;
}

function iniciar() {
  dados.pomodoro.inicioEm = Date.now();
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
}

function trocarFase() {
  parar();
  const p = dados.pomodoro;
  // Cada pomodoro começa livre; a tarefa só entra pelo botão dela.
  p.tarefaId = null;
  p.fase = p.fase === "foco" ? "pausa" : "foco";
  p.restanteSeg = duracaoDe(p.fase);
}

/* Zera o relógio na nova duração; o tempo já feito continua somado na tarefa. */
function escolherDuracao(min) {
  const p = dados.pomodoro;
  if (min === minutosDe(p.fase)) return;
  const rodava = p.inicioEm;
  parar();
  const antes = { fase: p.fase, min: minutosDe(p.fase), restanteSeg: p.restanteSeg };
  const comecado = antes.restanteSeg < antes.min * 60;
  dados.duracoes = { ...DURACAO_PADRAO, ...dados.duracoes, [p.fase]: min };
  p.restanteSeg = min * 60;
  salvar();
  if (comecado) avisar(T("Relógio zerado em {min} min.", { min }), () => {
    parar();
    dados.duracoes[antes.fase] = antes.min;
    Object.assign(dados.pomodoro, { fase: antes.fase, restanteSeg: antes.restanteSeg });
    if (rodava) iniciar();
    salvar();
  });
}

function focar(t) {
  const p = dados.pomodoro;
  const antes = { tarefaId: p.tarefaId, rodava: !!p.inicioEm && p.fase === "foco" };
  parar();
  if (p.fase === "pausa") trocarFase();
  p.tarefaId = t.id;
  iniciar();
  salvar();
  avisar(T('Pomodoro contando em "{titulo}".', { titulo: t.titulo }), () => {
    parar();
    dados.pomodoro.tarefaId = antes.tarefaId;
    if (antes.rodava) iniciar();
    salvar();
  });
}

/* Música em estilo 8 bits: duas ondas quadradas e um baixo; cada número é uma nota MIDI, 0 é silêncio. */
const MUSICAS = {
  // Korobeiniki, canção popular russa do século XIX em domínio público; arranjo próprio.
  foco: {
    passo: 0.19,
    solo: [76, 0, 71, 72, 74, 0, 72, 71, 69, 0, 69, 72, 76, 0, 74, 72, 71, 0, 0, 72, 74, 0, 76, 0, 72, 0, 69, 0, 69, 0, 0, 0],
    baixo: [40, 52, 40, 52, 40, 52, 40, 52, 45, 57, 45, 57, 45, 57, 45, 57, 44, 56, 44, 56, 40, 52, 40, 52, 45, 57, 45, 57, 45, 0, 0, 0],
  },
  pausa: {
    passo: 0.11,
    solo: [67, 67, 72, 0, 76, 0, 74, 76, 79, 0, 76, 79, 84, 0, 0, 0],
    baixo: [43, 0, 48, 0, 48, 0, 43, 0, 43, 0, 48, 0, 48, 0, 0, 0],
  },
};
let audio = null;
let musicaLigada = localStorage.getItem("musica") !== "desligada";

function montarMusica(nome, saida, inicio) {
  const { passo, solo, baixo } = MUSICAS[nome];
  const nota = (midi, tipo, forca, t, dura) => {
    if (!midi) return;
    const som = saida.createOscillator();
    const volume = saida.createGain();
    som.type = tipo;
    som.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    volume.gain.setValueAtTime(forca, t);
    volume.gain.exponentialRampToValueAtTime(0.001, t + dura);
    som.connect(volume).connect(saida.destination);
    som.start(t);
    som.stop(t + dura);
  };
  solo.forEach((midi, i) => {
    const t = inicio + i * passo;
    nota(midi, "square", 0.09, t, passo * 1.8);
    nota(midi && midi - 12, "square", 0.03, t + passo / 2, passo * 1.5);
    nota(baixo[i], "triangle", 0.2, t, passo * 2);
  });
}

/* Sem nenhum clique desde que a página abriu, o Chrome bloqueia o som; aí quem toca é o servidor. */
async function tocar(nome) {
  if (!musicaLigada) return;
  try {
    audio ??= new AudioContext();
    await Promise.race([audio.resume(), new Promise((ok) => setTimeout(ok, 300))]);
    if (audio.state === "running") return montarMusica(nome, audio, audio.currentTime + 0.05);
    const { ok, corpo } = await pedir(`/api/tocar?som=${nome}`, { method: "POST", headers: { "Content-Type": "application/json" } });
    if (!ok) throw new Error(corpo.erro);
  } catch (erro) {
    console.error("Falha ao tocar:", erro);
  }
}

/* O navegador só libera som depois de um clique; prepara no primeiro. */
document.addEventListener("pointerdown", () => { audio ??= new AudioContext(); audio.resume(); }, { once: true });

function mostrarMusica() {
  $("musica").textContent = musicaLigada ? T("Música: ligada") : T("Música: desligada");
}
$("musica").onclick = () => {
  musicaLigada = !musicaLigada;
  localStorage.setItem("musica", musicaLigada ? "ligada" : "desligada");
  mostrarMusica();
  if (musicaLigada) tocar("foco");
  else { audio?.close(); audio = null; }
};
mostrarMusica();

/* Pomodoros concluídos: { em, tarefaId }, com tarefaId nulo no pomodoro livre. */
const focos = () => dados.focos ?? [];
const focosDe = (t) => focos().filter((f) => f.tarefaId === t.id).length;
const focosHoje = () => focos().filter((f) => chaveDia(f.em) === chaveDia(Date.now()));

const TOMATE = (() => {
  const c = el("canvas", { width: 10, height: 10 });
  const x = c.getContext("2d");
  ["...g.gg...", "..ggggg...", ".rrgggrrr.", "rwrrgrrrrr", "rwrrrrrrrr", "rrrrrrrrrr", "rrrrrrrrrs", "rrrrrrrrss", ".rrrrrrss.", "...ssss..."]
    .forEach((linha, j) => [...linha].forEach((p, i) => {
      if (p === ".") return;
      x.fillStyle = { g: "#9ece6a", r: "#f7566f", s: "#b8324f", w: "#ffd0d8" }[p];
      x.fillRect(i, j, 1, 1);
    }));
  return c.toDataURL();
})();
const tomates = (n) => Array.from({ length: Math.min(n, 12) }, () => el("img", { className: "tomate", src: TOMATE, alt: "" }));

function soltarTarefa() {
  const rodava = dados.pomodoro.inicioEm;
  parar();
  dados.pomodoro.tarefaId = null;
  if (rodava) iniciar();
  salvar();
}

/* Corrige marcação por engano: o que foi feito hoje na tarefa passa a contar como pomodoro livre. */
function passarParaLivre(t) {
  const hoje = chaveDia(Date.now());
  const p = dados.pomodoro;
  if (p.tarefaId === t.id) {
    const rodava = p.inicioEm;
    parar();
    p.tarefaId = null;
    if (rodava) iniciar();
  }
  for (const f of focos()) if (f.tarefaId === t.id && chaveDia(f.em) === hoje) f.tarefaId = null;
  const doDia = dados.porDia?.[hoje] ?? {};
  if (doDia[t.id]) {
    t.gastoSeg = Math.max(0, t.gastoSeg - doDia[t.id]);
    doDia.livre = (doDia.livre ?? 0) + doDia[t.id];
    delete doDia[t.id];
  }
  salvar();
}

function textoNovidade(antes, dias) {
  const nova = NOVIDADES.find((n) => antes < n.dias && dias >= n.dias);
  if (!nova) return "";
  const proxima = NOVIDADES.find((n) => n.dias > dias);
  return ` ${T("Novidade na cidade: {nome}!", { nome: T(nova.nome) })}${proxima ? ` ${T("A próxima vem em mais {dias} com pomodoro.", { dias: plural(proxima.dias - dias, "dia") })}` : ""}`;
}

function mostrarNovidades() {
  $("novidades").textContent = novidadesVisiveis ? T("Novidades: à mostra") : T("Novidades: escondidas");
}
$("novidades").onclick = () => {
  novidadesVisiveis = !novidadesVisiveis;
  localStorage.setItem("novidades", novidadesVisiveis ? "visiveis" : "escondidas");
  mostrarNovidades();
  desenharCena();
};
mostrarNovidades();

function tique() {
  if (!dados) return;
  const p = dados.pomodoro;
  if (p.inicioEm && decorrido() >= p.restanteSeg) {
    const fase = p.fase;
    const diasAntes = diasComFoco();
    if (fase === "foco") (dados.focos ??= []).push({ em: p.inicioEm + p.restanteSeg * 1000, tarefaId: p.tarefaId });
    const texto = fase === "foco" ? `${T("Foco concluído. Hora da pausa.")}${textoNovidade(diasAntes, diasComFoco())}` : T("Pausa concluída. Bora voltar?");
    trocarFase();
    salvar();
    tocar(fase);
    avisar(texto);
    if ("Notification" in window && Notification.permission === "granted") new Notification(texto);
  }
  desenharRelogio();
}

function desenharRelogio() {
  const p = dados.pomodoro;
  const resta = Math.ceil(p.restanteSeg - decorrido());
  const tempo = `${String(Math.floor(resta / 60)).padStart(2, "0")}:${String(resta % 60).padStart(2, "0")}`;
  const t = dados.tarefas.find((x) => x.id === p.tarefaId);
  $("cena").classList.toggle("rodando", !!p.inicioEm);
  $("tempo").textContent = tempo;
  $("em-foco").textContent = p.fase === "pausa" ? T("Pausa: o gato dorme, você levanta e bebe uma água") : t ? tituloDe(t) : T("Pomodoro livre");
  $("soltar").hidden = !t || p.fase === "pausa";
  $("alternar").textContent = p.inicioEm ? T("Pausar") : resta < duracaoDe(p.fase) ? T("Continuar") : p.fase === "foco" ? T("Começar o foco") : T("Começar a pausa");
  $("pular").textContent = p.fase === "foco" ? T("Ir para a pausa") : T("Voltar ao foco");
  const min = minutosDe(p.fase);
  $("duracoes").ariaLabel = p.fase === "foco" ? T("Duração do foco, em minutos") : T("Duração da pausa, em minutos");
  const botoes = [...$("duracoes").querySelectorAll("button")];
  for (const b of botoes) {
    b.classList.toggle("escolhida", Number(b.dataset.min) === min);
    b.ariaPressed = String(Number(b.dataset.min) === min);
  }
  const outra = !botoes.some((b) => Number(b.dataset.min) === min);
  $("outro").classList.toggle("escolhida", outra);
  if (document.activeElement !== $("outro")) $("outro").value = outra ? min : "";
  document.title = p.inicioEm ? `${tempo} ${p.fase === "foco" ? T("Foco") : T("Pausa")}` : "Nekomachi";
}

/* Tarefas */
function adicionar(titulo, minutos, url = null) {
  const t = { id: crypto.randomUUID(), titulo, estimadoMin: minutos, gastoSeg: 0, lista: "hoje", feitaEm: null, url };
  dados.tarefas.push(t);
  ultimaNova = t.id;
  salvar();
}

function mover(id, alvoId, depois = false) {
  if (id === alvoId) return;
  const t = dados.tarefas.find((x) => x.id === id);
  const resto = dados.tarefas.filter((x) => x.id !== id);
  const alvo = resto.findIndex((x) => x.id === alvoId);
  if (!t || alvo < 0) return;
  t.lista = resto[alvo].lista;
  resto.splice(alvo + (depois ? 1 : 0), 0, t);
  dados.tarefas = resto;
  salvar();
}

function comemorar(origem) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { left, top } = origem.getBoundingClientRect();
  for (let i = 0; i < 18; i++) {
    const c = el("div", { className: "confete" });
    c.style.cssText = `left:${left}px;top:${top}px;background:var(--${["rosa", "amarelo", "ciano"][i % 3]})`;
    document.body.append(c);
    const x = (Math.random() - 0.3) * 260;
    c.animate(
      [{ transform: "none", opacity: 1 },
        { transform: `translate(${x / 2}px, ${-40 - Math.random() * 80}px) rotate(200deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x}px, 130px) rotate(500deg)`, opacity: 0 }],
      { duration: 900 + Math.random() * 400, easing: "ease-out" },
    ).onfinish = () => c.remove();
  }
}

function concluir(t, caixa) {
  if (t.feitaEm) t.feitaEm = null;
  else {
    comemorar(caixa);
    if (dados.pomodoro.tarefaId === t.id) {
      parar();
      dados.pomodoro.tarefaId = null;
    }
    t.feitaEm = Date.now();
  }
  salvar();
}

function editar(t) {
  const janela = $("editor");
  $("ed-titulo").value = t.titulo;
  $("ed-descricao").value = t.descricao ?? "";
  $("ed-min").value = t.estimadoMin ?? "";
  $("ed-livre").hidden = !trabalhoNoDia(t.id, chaveDia(Date.now()));
  janela.returnValue = "";
  janela.onclose = () => {
    // Uma recarga pode ter trocado os objetos enquanto a janela estava aberta.
    const atual = dados.tarefas.find((x) => x.id === t.id);
    if (!atual) return;
    if (janela.returnValue === "excluir") excluir(atual);
    if (janela.returnValue === "livre") passarParaLivre(atual);
    if (janela.returnValue !== "salvar") return;
    atual.titulo = $("ed-titulo").value.trim() || atual.titulo;
    atual.descricao = $("ed-descricao").value.trim() || null;
    atual.estimadoMin = Number($("ed-min").value) || null;
    salvar();
  };
  janela.showModal();
}

function excluir(t) {
  if (dados.pomodoro.tarefaId === t.id) {
    parar();
    dados.pomodoro.tarefaId = null;
  }
  const posicao = dados.tarefas.indexOf(t);
  dados.tarefas.splice(posicao, 1);
  salvar();
  avisar(T("Tarefa excluída."), () => { dados.tarefas.splice(posicao, 0, t); salvar(); });
}

/* Sem escolha manual (situacao nula), a marca segue as sessões do Claude e do Codex e, sem sessão, os PRs do card. */
const SITUACOES = { "": M("automático"), execucao: M("em execução"), pausado: M("pausado"), deploy: M("esperando deploy"), concluido: M("concluído") };

const prsDoCard = (t) => rastreio[cardDe(t.titulo)] ?? [];
const tituloDe = (t) => tituloComPr(t.titulo, prsDoCard(t));
const estadoDe = (t) => estadoDoCard(prsDoCard(t));
const manualDe = (t) => situacaoManual(t.situacao, estadoDe(t));
function textoSituacao(t) {
  const manual = manualDe(t);
  return manual ? T(SITUACOES[manual]) : estadoDe(t) ? T(ESTADOS_CARD[estadoDe(t)]) : "";
}
const linkRastreio = (p) => link(`${p.repo} #${p.numero}: ${T(ESTADOS_CARD[p.estado])}${p.versao ? ` (${p.versao})` : ""}`, p.url);

function seletorSituacao(t) {
  const onde = emExecucao(t);
  const estado = estadoDe(t);
  const atual = manualDe(t) ?? (onde ? "execucao" : "");
  const s = el("select", { className: `situacao ${atual || estado || ""}`, title: onde || T("Mudar status"), ariaLabel: T("Status de {titulo}", { titulo: t.titulo }) },
    ...Object.entries(SITUACOES).map(([value, nome]) => el("option", { value, textContent: value || atual ? T(nome) : estado ? T(ESTADOS_CARD[estado]) : "status" })));
  s.value = atual;
  s.onchange = () => {
    if (s.value === "concluido") return concluir(t, s);
    t.situacao = s.value || null;
    salvar();
  };
  return s;
}

function itemTarefa(t) {
  const p = dados.pomodoro;
  const card = cardDe(t.titulo);
  const caixa = el("input", { type: "checkbox", checked: !!t.feitaEm, ariaLabel: T("Concluir {titulo}", { titulo: t.titulo }) });
  caixa.onchange = () => concluir(t, caixa);
  const botao = (texto, acao, className = "quieto") => el("button", { type: "button", className, textContent: texto, onclick: acao });
  const gasto = gastoDe(t) / 60;
  const tempo = [gasto >= 1 || t.estimadoMin ? duracao(gasto) : "", t.estimadoMin ? T("de {tempo}", { tempo: duracao(t.estimadoMin) }) : ""].join(" ").trim();
  const n = focosDe(t);
  const detalhe = el("div", { className: "detalhe" },
    t.feitaEm ? null : seletorSituacao(t),
    n ? el("span", { className: "tomates", title: plural(n, "pomodoro") }, ...tomates(n), ` ${n}`) : null,
    tempo ? el("span", { className: t.estimadoMin && gasto > t.estimadoMin ? "estourou" : "", textContent: tempo }) : null,
    card && urlCard(card) ? link(T("Abrir card"), urlCard(card)) : null,
    t.url ? link(T("Abrir PR"), t.url) : null,
    ...(t.feitaEm ? [] : prsDoCard(t).map(linkRastreio)));

  const li = el("li", { className: "tarefa" }, caixa,
    el("div", { className: "meio" }, el("div", { className: "titulo", textContent: tituloDe(t) }),
      t.descricao ? el("div", { className: "descricao", textContent: t.descricao }) : null, detalhe));
  li.dataset.id = t.id;
  if (t.id === ultimaNova) li.classList.add("nova");
  detalhe.append(botaoCopiar(tituloDe(t)));
  const remover = botao(T("Excluir"), () => {
    const atual = dados.tarefas.find((x) => x.id === t.id);
    if (atual) excluir(atual);
  });
  if (t.feitaEm) {
    li.classList.add("feita");
    detalhe.append(remover);
    return li;
  }
  if (p.tarefaId === t.id) li.classList.add("ativa");
  detalhe.append(
    botao(t.lista === "hoje" ? T("Deixar para depois") : T("Trazer para hoje"), () => {
      t.lista = t.lista === "hoje" ? "depois" : "hoje";
      salvar();
    }),
    botao(T("Editar"), () => editar(t)), remover);
  if (p.tarefaId === t.id) li.append(Object.assign(botao(T("Tirar"), soltarTarefa, "focar"), { title: T("Tirar esta tarefa do pomodoro; o relógio continua") }));
  else li.append(Object.assign(botao("Pomodoro", () => focar(t), "focar"), { title: T("Iniciar um pomodoro nesta tarefa") }));

  const pega = el("button", {
    type: "button", className: "pega", textContent: "⠿", title: T("Arraste, ou use as setas do teclado"),
    ariaLabel: T("Reordenar {titulo}", { titulo: t.titulo }),
  });
  pega.dataset.id = t.id;
  pega.onkeydown = (e) => {
    const passo = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const irmas = daLista(t.lista);
    const alvo = irmas[irmas.indexOf(t) + passo];
    if (!alvo) return;
    mover(t.id, alvo.id, passo > 0);
    document.querySelector(`.pega[data-id="${t.id}"]`)?.focus();
  };
  li.prepend(pega);
  // Só o puxador arrasta, para o texto da tarefa poder ser selecionado.
  pega.onpointerdown = () => { li.draggable = true; };
  pega.onpointerup = () => { li.draggable = false; };
  li.ondragstart = (e) => {
    arrastada = t.id;
    e.dataTransfer.setData("text/plain", t.titulo);
    li.classList.add("arrastando");
  };
  li.ondragend = () => { arrastada = null; li.draggable = false; li.classList.remove("arrastando"); };
  li.ondragover = (e) => { if (arrastada) e.preventDefault(); };
  li.ondrop = (e) => {
    e.preventDefault();
    const { top, height } = li.getBoundingClientRect();
    if (arrastada) mover(arrastada, t.id, e.clientY > top + height / 2);
  };
  return li;
}

function preencher(id, itens, vazio) {
  $(id).replaceChildren(...(itens.length ? itens : [el("li", { className: "vazio", textContent: vazio })]));
}

function desenhar() {
  if (cardsAcompanhados() !== cardsBuscados) carregarRastreio();
  const hoje = daLista("hoje");
  const feitas = dados.tarefas.filter(feitaHoje);
  preencher("lista-hoje", hoje.map(itemTarefa), T("Nada para hoje."));
  preencher("lista-depois", daLista("depois").map(itemTarefa), T("Nada guardado para depois."));
  $("lista-feitas").replaceChildren(...feitas.map(itemTarefa));
  $("titulo-feitas").hidden = !feitas.length;
  ultimaNova = null;
  desenharDia(hoje, feitas);
  desenharDaily();
  desenharRelogio();
  desenharPassos();
  if (prs) desenharPrs();
}

/* Primeiros passos: somem quando estão completos ou dispensados, e só aparecem depois de saber como está o GitHub. */
function desenharPassos() {
  const visivel = !dados.passosVistos && (!comGithub || prs || faltaGithub);
  $("passos").hidden = !visivel;
  if (!visivel) return;
  const passos = [
    [dados.tarefas.length > 0, T("Crie a primeira tarefa"), T("Cada tarefa vira um quarteirão da cidade."), T("Criar"), () => $("nova-titulo").focus()],
    [!comGithub || !!prs, T("Conecte o GitHub"), T("Para ver PRs a revisar e o andamento dos seus."), T("Ver como"), () => $("prs-revisar").scrollIntoView({ block: "center", behavior: "smooth" })],
    [config.prefixos.length > 0, T("Informe o prefixo dos cards"), T("Opcional. Liga cada tarefa ao card e aos PRs dele."), T("Configurar"), abrirConfig],
  ];
  if (passos.every(([feito]) => feito)) return dispensarPassos();
  $("passos-lista").replaceChildren(...passos.map(([feito, titulo, texto, acao, onclick]) => el("li", { className: `passo${feito ? " feito" : ""}` },
    el("div", {}, el("div", { className: "titulo", textContent: titulo }), feito ? null : el("div", { className: "detalhe", textContent: texto })),
    feito ? el("span", { textContent: T("Feito") }) : el("button", { type: "button", className: "focar", textContent: acao, onclick }))));
}

function dispensarPassos() {
  dados.passosVistos = true;
  salvar();
}
$("passos-fechar").onclick = dispensarPassos;

function mostrarTarefa(id) {
  const li = document.querySelector(`.tarefa[data-id="${id}"]`);
  li?.scrollIntoView({ block: "center", behavior: "smooth" });
  li?.animate([{ borderColor: "var(--ciano)" }, { borderColor: "var(--ciano)" }], 1500);
}

function desenharDia(hoje, feitas) {
  const agora = new Date();
  const texto = agora.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });
  $("data").textContent = texto[0].toUpperCase() + texto.slice(1);

  montes = [...feitas, ...hoje];
  const meta = dados.horasPorDia * 60;
  const total = montes.reduce((s, t) => s + (t.estimadoMin ?? 0), 0);
  const sobra = meta - total;
  $("resumo").textContent = !total ? plural(montes.length, "tarefa")
    : T("{total} de {meta}", { total: duracao(total), meta: duracao(meta) }) + (sobra < 0 ? T(". Passou {tempo}: deixe algo para depois.", { tempo: duracao(-sobra) }) : "");
  const deHoje = focosHoje();
  const livres = deHoje.filter((f) => !f.tarefaId).length;
  $("placar").hidden = !deHoje.length;
  $("placar").replaceChildren(el("span", { className: "tomates" }, ...tomates(deHoje.length)),
    `${T("{n} hoje", { n: plural(deHoje.length, "pomodoro") })}${livres ? `, ${textoLivres(livres)}` : ""}`);
  $("resumo").classList.toggle("passou", sobra < 0);

  if (document.activeElement !== $("meta")) $("meta").value = dados.horasPorDia;

  const rotulos = montes.map((t, i) => {
    const ativa = dados.pomodoro.tarefaId === t.id;
    const b = el("button", {
      type: "button", className: ativa ? "ativa" : "", textContent: tituloDe(t), title: tituloDe(t),
      onclick: () => mostrarTarefa(t.id),
    });
    b.style.setProperty("--cor", `var(--${NOMES_CORES[i % NOMES_CORES.length]})`);
    b.style.flex = `${peso(t)} 1 0`;
    return b;
  });
  const terreno = meta - montes.reduce((s, t) => s + peso(t), 0);
  if (terreno > 0) {
    const semTempo = montes.some((t) => !t.estimadoMin);
    const livre = el("span", { className: "livre", textContent: semTempo || !montes.length ? "" : T("{tempo} livre", { tempo: duracao(terreno) }) });
    livre.style.flex = `${terreno} 1 0`;
    rotulos.push(livre);
  }
  $("chao").replaceChildren(...rotulos);
  desenharCena();
}

/* PRs. O que já foi avisado fica no navegador: { vistos: { url: { motivo: marca } }, novos: { url: [motivos] } }. */
function lerVistos() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_VISTOS));
  } catch {
    return null;
  }
}

function notificarPrs(novidades) {
  if (!novidades.length) return;
  const textos = novidades.map(({ pr, motivo }) => `${T(MOTIVOS[motivo])}: ${pr.repo} #${pr.numero}`);
  if (!("Notification" in window) || Notification.permission !== "granted") {
    avisar(textos.length > 1 ? T("{n} novidades nos PRs.", { n: textos.length }) : textos[0]);
    return;
  }
  if (textos.length > 3) {
    new Notification(T("{n} novidades nos PRs.", { n: textos.length }), { body: textos.join("\n") }).onclick = () => window.focus();
    return;
  }
  novidades.forEach(({ pr }, i) => {
    new Notification(textos[i], { body: pr.titulo }).onclick = () => { marcarVisto(pr.url); window.open(pr.url, "_blank", "noopener"); };
  });
}

function marcarVisto(url) {
  const guardado = lerVistos();
  if (!guardado?.novos[url]) return;
  delete guardado.novos[url];
  localStorage.setItem(CHAVE_VISTOS, JSON.stringify(guardado));
  desenharPrs();
}

function itemPr(pr, meu, novos = []) {
  const card = cardDe(pr.titulo);
  const [texto, classe] = meu ? situacaoMeu(pr) : pr.jaRevisei ? [M("Revisar de novo"), "agir"] : [M("Revisar"), "agir"];
  const ci = CI[pr.ci];
  const abrir = link(`${pr.repo} #${pr.numero}`, pr.url);
  abrir.onclick = abrir.onauxclick = () => marcarVisto(pr.url);
  const detalhe = el("div", { className: "detalhe" },
    novos.length ? el("button", {
      type: "button", className: "novo", textContent: T("Novo"), onclick: () => marcarVisto(pr.url),
      title: `${novos.map((m) => T(MOTIVOS[m])).join("; ")}. ${T("Clique para marcar como visto.")}`,
    }) : null,
    el("span", { className: `situacao ${classe}`, textContent: T(texto) }),
    ci && !texto.includes("CI") ? el("span", { textContent: T(ci) }) : null,
    abrir,
    pr.naoResolvidos ? el("span", { textContent: pr.naoResolvidos === 1 ? T("1 comentário não resolvido") : T("{n} comentários não resolvidos", { n: pr.naoResolvidos }) }) : null,
    card ? linkCard(card) : null,
    pr.doTime ? el("span", { textContent: T("pedido ao time") }) : null,
    meu ? null : el("span", { textContent: T("por {autor}", { autor: pr.autor }) }),
    el("span", { textContent: T("atualizado {quando}", { quando: haQuanto(pr.atualizadoEm) }) }));
  detalhe.append(botaoCopiar(pr.titulo));
  if (!meu) {
    const jaTem = dados.tarefas.some((t) => t.url === pr.url && !t.feitaEm);
    detalhe.append(el("button", {
      type: "button", className: "quieto", disabled: jaTem, textContent: jaTem ? T("Na lista") : T("Pôr em hoje"),
      onclick: () => adicionar(`${T("Revisar")} ${pr.repo} #${pr.numero}${card ? ` (${card})` : ""}`, null, pr.url),
    }));
  }
  return el("li", {}, el("div", { className: "titulo", textContent: pr.titulo }), detalhe);
}

function desenharPrs() {
  const agir = (pr) => (situacaoMeu(pr)[1] === "agir" ? 0 : 1);
  const novos = lerVistos()?.novos ?? {};
  preencher("prs-revisar", prs.revisar.map((p) => itemPr(p, false, novos[p.url])), config.reviewsDoTime ? T("Nenhum pedido para você ou seus times.") : T("Nenhum pedido direto para você."));
  // Quem ainda não escolheu fica sabendo que os pedidos ao time existem e não estão aqui.
  if (config.reviewsDoTime === null) $("prs-revisar").append(el("li", { className: "vazio" }, `${T("Pedidos feitos a um time não aparecem.")} `,
    el("button", { type: "button", className: "quieto", textContent: T("Mostrar também"), onclick: () => escolherTime(true) }), " ",
    el("button", { type: "button", className: "quieto", textContent: T("Só os diretos"), onclick: () => escolherTime(false) })));
  preencher("prs-meus", [...prs.meus].sort((a, b) => agir(a) - agir(b)).map((p) => itemPr(p, true, novos[p.url])), T("Nenhum PR aberto."));
}

/* Erro da API; o código diz se falta instalar ou conectar o gh. */
const erroDe = (corpo) => Object.assign(new Error(corpo.erro), { codigo: corpo.codigo });

function desenharConexao() {
  const ausente = faltaGithub === "gh_ausente";
  const comando = "gh auth login";
  $("prs-estado").textContent = "";
  $("prs-revisar").replaceChildren(el("li", { className: "conectar" },
    el("div", { className: "titulo", textContent: T("Conecte o GitHub para ver seus PRs") }),
    ausente ? el("div", {}, `${T("Instale o GitHub CLI:")} `, link("cli.github.com", "https://cli.github.com")) : null,
    el("div", {}, `${ausente ? T("Depois, rode no terminal:") : T("Rode no terminal:")} `, el("code", { textContent: comando }), " ", botaoCopiar(comando)),
    el("div", { className: "acoes" },
      el("button", { type: "button", className: "principal", textContent: T("Já conectei"), onclick: atualizarGithub }),
      el("button", { type: "button", textContent: T("Usar sem GitHub"), onclick: usarSemGithub }))));
  preencher("prs-meus", [], T("Aparecem aqui quando o GitHub estiver conectado."));
}

async function carregarPrs(forcar = false) {
  if (!comGithub) return;
  $("atualizar").disabled = true;
  if (!prs) $("prs-estado").textContent = T("Buscando no GitHub…");
  try {
    const { ok, corpo } = await pedir(`/api/prs${forcar ? "?forcar=1" : ""}`);
    if (!ok) throw erroDe(corpo);
    prs = corpo;
    faltaGithub = null;
    const { depois, novidades } = compararPrs(lerVistos(), prs);
    localStorage.setItem(CHAVE_VISTOS, JSON.stringify(depois));
    if (dados) desenharPrs();
    notificarPrs(novidades);
    const hora = new Date(prs.buscadoEm).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" });
    $("prs-estado").textContent = T("Buscado às {hora}", { hora });
  } catch (erro) {
    if (erro.codigo) {
      prs = null;
      faltaGithub = erro.codigo;
      desenharConexao();
      if (forcar) avisar(T("O GitHub ainda não está conectado."));
    } else $("prs-estado").textContent = T("Não consegui buscar os PRs: {erro}", { erro: T(erro.message) });
  } finally {
    $("atualizar").disabled = false;
    if (dados) desenharPassos();
  }
}

/* Marca a tarefa cujo card tem sessão ativa no Claude ou no Codex; não mexe no pomodoro. */
function emExecucao(t) {
  const card = cardDe(t.titulo);
  return sessoes.filter((s) => sessaoDoCard(s, card))
    .map((s) => T("{ferramenta}, há {min} min: {titulo}", { ferramenta: s.ferramenta, min: Math.max(0, Math.floor((Date.now() - s.ultimoEm) / 60000)), titulo: s.titulo })).join("\n");
}

/* PRs dos cards em aberto e dos concluídos hoje ou desde a última daily; busca de novo quando a lista muda. */
const acompanhada = (t) => !t.feitaEm || feitaHoje(t) || t.feitaEm >= dados.daily?.desde;
const cardsAcompanhados = () => [...new Set(dados.tarefas.filter(acompanhada).map((t) => cardDe(t.titulo)).filter(Boolean))].sort().join();

async function carregarRastreio(forcar = false) {
  if (!dados) return;
  const cards = cardsBuscados = cardsAcompanhados();
  if (!comGithub || !cards) return;
  try {
    const { ok, corpo } = await pedir(`/api/rastreio?cards=${cards}${forcar ? "&forcar=1" : ""}`);
    if (!ok) throw new Error(corpo.erro);
    if (cards !== cardsBuscados) return;
    rastreio = corpo;
    if (!listaEmUso()) desenhar();
  } catch (erro) {
    // Mantém o último estado conhecido; a próxima busca tenta de novo.
    console.error("Falha ao acompanhar os cards:", erro);
  }
}

async function carregarSessoes() {
  if (document.hidden) return;
  try {
    const { ok, corpo } = await pedir("/api/sessoes");
    sessoes = ok ? corpo : [];
  } catch {
    sessoes = [];
  }
  if (dados && !listaEmUso()) desenhar();
}

/* Fechamento do dia: sai dos dados do painel e do GitHub; só as tarefas abertas precisam ser guardadas. */
const RESULTADO = { APPROVED: M("aprovado"), CHANGES_REQUESTED: M("mudanças pedidas"), COMMENTED: M("comentado"), DISMISSED: M("revisado") };
let fechamento = null;

function trabalhoNoDia(id, dia) {
  const p = dados.pomodoro;
  const agora = dia === chaveDia(Date.now()) && p.fase === "foco" && (p.tarefaId ?? "livre") === id ? decorrido() : 0;
  const seg = (dados.porDia?.[dia]?.[id] ?? 0) + agora;
  const n = focos().filter((f) => (f.tarefaId ?? "livre") === id && chaveDia(f.em) === dia).length;
  return [seg >= 60 ? duracao(seg / 60) : "", n ? plural(n, "pomodoro") : ""].filter(Boolean).join(", ");
}

function montarFechamento(dia, revisados) {
  const deHoje = dia === chaveDia(Date.now());
  const linha = (t, extra = "") => ({ id: t.id, titulo: tituloDe(t), extra: [extra, trabalhoNoDia(t.id, dia)].filter(Boolean).join(", ") });
  const pendentes = dados.tarefas.filter((t) => !t.feitaEm || chaveDia(t.feitaEm) > dia);
  const abertas = deHoje
    ? pendentes.filter((t) => t.lista === "hoje" || trabalhoNoDia(t.id, dia))
      .map((t) => linha(t, [textoSituacao(t), t.lista === "depois" ? T("para depois") : ""].filter(Boolean).join(", ")))
    : dados.fechamentos?.[dia]?.abertas ?? pendentes.filter((t) => trabalhoNoDia(t.id, dia)).map((t) => linha(t));
  const doDia = focos().filter((f) => chaveDia(f.em) === dia);
  const seg = Object.values(dados.porDia?.[dia] ?? {}).reduce((s, x) => s + x, 0)
    + (deHoje && dados.pomodoro.fase === "foco" ? decorrido() : 0);
  const livres = doDia.filter((f) => !f.tarefaId).length;
  return {
    dia, deHoje, revisados, abertas,
    feitas: dados.tarefas.filter((t) => t.feitaEm && chaveDia(t.feitaEm) === dia).map((t) => linha(t)),
    foco: `${plural(doDia.length, "pomodoro")}${livres ? ` (${textoLivres(livres)})` : ""}${seg >= 60 ? `, ${T("{tempo} de foco", { tempo: duracao(seg / 60) })}` : ""}`,
  };
}

function textoFechamento(f) {
  const data = new Date(`${f.dia}T12:00`).toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const parte = (nome, itens) => (itens.length ? ["", `### ${nome}`, ...itens] : []);
  const item = (marca) => (t) => `${marca} ${t.titulo}${t.extra ? ` (${t.extra})` : ""}`;
  return [`## ${T("Fechamento: {data}", { data })}`, "", `**${T("Foco")}:** ${f.foco}`,
    ...parte(T("Concluídas"), f.feitas.map(item("-"))),
    ...parte(T("PRs revisados"), (f.revisados ?? []).map((p) => `- [${p.repo} #${p.numero}](${p.url}) ${p.titulo}${p.autor ? `, ${porAutor(p)}` : ""}: ${T(RESULTADO[p.resultado] ?? "revisado")}`)),
    ...parte(T("Continuam abertas"), f.abertas.map(item("- [ ]"))),
  ].join("\n");
}

const linhaRelatorio = (t, ...resto) => el("li", {}, t.titulo, t.extra ? el("span", { className: "extra", textContent: ` (${t.extra})` }) : null, ...resto);
const porAutor = (p) => (p.autor ? T("por {autor}", { autor: p.autor }) : "");
const linhaPr = (p, resultado) => el("li", {}, link(`${p.repo} #${p.numero}`, p.url), ` ${p.titulo}`, el("span", { className: "extra", textContent: ` (${[porAutor(p), resultado].filter(Boolean).join(", ")})` }));

function desenharFechamento(estado = "") {
  const f = fechamento;
  const linha = linhaRelatorio;
  const lista = (nome, itens, vazio) => [el("h3", { textContent: nome }),
    itens.length ? el("ul", {}, ...itens) : el("p", { className: "extra", textContent: vazio })];
  const mudarLista = (item) => {
    const t = f.deHoje && dados.tarefas.find((x) => x.id === item.id);
    if (!t) return null;
    return el("button", {
      type: "button", className: "quieto", textContent: t.lista === "hoje" ? T("Deixar para depois") : T("Trazer para hoje"),
      onclick: () => {
        const atual = dados.tarefas.find((x) => x.id === item.id);
        if (atual) atual.lista = atual.lista === "hoje" ? "depois" : "hoje";
        fechamento = montarFechamento(f.dia, f.revisados);
        guardarFechamento();
        desenharFechamento(estado);
      },
    });
  };
  $("fe-corpo").replaceChildren(
    el("p", { textContent: `${T("Foco")}: ${f.foco}` }),
    ...lista(T("Concluídas"), f.feitas.map((t) => linha(t)), T("Nenhuma tarefa concluída.")),
    ...(!comGithub ? [] : lista(T("PRs revisados"), (f.revisados ?? []).map((p) => linhaPr(p, T(RESULTADO[p.resultado] ?? "revisado"))), estado || T("Nenhum PR revisado."))),
    ...lista(T("Continuam abertas"), f.abertas.map((t) => linha(t, mudarLista(t))), f.deHoje ? T("Nada aberto.") : T("Nada registrado.")));
}

function guardarFechamento() {
  if (fechamento.deHoje) (dados.fechamentos ??= {})[fechamento.dia] = { abertas: fechamento.abertas };
  salvar();
}

async function abrirFechamento(dia) {
  fechamento = montarFechamento(dia, null);
  if (fechamento.deHoje) guardarFechamento();
  $("fe-copiar").disabled = true;
  desenharFechamento(T("Buscando no GitHub…"));
  let revisados = null;
  let falha = "";
  if (comGithub) try {
    const { ok, corpo } = await pedir(`/api/revisados?dia=${dia}`);
    if (!ok) throw erroDe(corpo);
    revisados = corpo;
  } catch (erro) {
    falha = erro.codigo ? T("Conecte o GitHub para incluir os PRs revisados.") : T("Não consegui buscar os PRs, e eles ficam fora da cópia: {erro}", { erro: T(erro.message) });
  }
  if (fechamento.dia !== dia) return;
  fechamento = montarFechamento(dia, revisados);
  $("fe-copiar").disabled = false;
  desenharFechamento(falha);
}

$("fechar-dia").onclick = () => {
  const hoje = chaveDia(Date.now());
  $("fe-dia").value = $("fe-dia").max = hoje;
  $("fechamento").showModal();
  abrirFechamento(hoje);
};
$("fe-dia").onchange = () => { if ($("fe-dia").validity.valid) abrirFechamento($("fe-dia").value); };
$("fe-copiar").onclick = async () => {
  try {
    await navigator.clipboard.writeText(textoFechamento(fechamento));
    $("fe-copiar").textContent = T("Copiado!");
  } catch {
    $("fe-copiar").textContent = T("Não consegui copiar");
  }
  setTimeout(() => { $("fe-copiar").textContent = T("Copiar em Markdown"); }, 2500);
};

/* Daily: conta desde o último "Passou a daily", não por dia; guarda só esse momento, as anotações e o que foi tirado. */
let githubDaily = { desde: null };
const daily = () => (dados.daily ??= { desde: new Date().setHours(0, 0, 0, 0), notas: [] });

/* Junta por card o que foi feito; sem card, cada tarefa ou PR próprio é um assunto. */
function assuntosDaily({ desde, notas }, { meus = [], revisados = [] }) {
  const assuntos = new Map();
  const assunto = (texto, chave) => {
    const card = cardDe(texto);
    const id = card ?? chave;
    if (!assuntos.has(id)) assuntos.set(id, { id, card, nomes: [], falas: [], tarefas: [], notas: [], prs: {}, meu: false });
    return assuntos.get(id);
  };
  const porPr = (a, verbo, pr) => (a.prs[verbo] ??= []).push(pr);
  for (const t of dados.tarefas) {
    const n = focos().filter((f) => f.tarefaId === t.id && f.em >= desde).length;
    const situacao = t.situacao || (emExecucao(t) ? "execucao" : null);
    // A tarefa criada por "Pôr em hoje" já aparece como PR revisado.
    if (t.feitaEm ? t.feitaEm < desde || revisados.some((p) => p.url === t.url) : !situacao && !n) continue;
    const a = assunto(t.titulo, t.id);
    a.meu = true;
    a.nomes.push(nomeAssunto(tituloDe(t)));
    if (t.descricao) a.falas.push(t.descricao);
    a.tarefas.push([t.feitaEm ? T("concluído") : !manualDe(t) && emExecucao(t) ? T("em execução") : textoSituacao(t) || T("em andamento"), n ? plural(n, "pomodoro") : ""].filter(Boolean).join(", "));
  }
  for (const p of meus) {
    const a = assunto(p.titulo, p.url);
    a.meu = true;
    porPr(a, p.resultado === "mergeado" ? T("Mergeei") : T("Abri"), p);
  }
  for (const p of revisados) {
    porPr(assunto(p.titulo, p.url), { APPROVED: T("Aprovei"), CHANGES_REQUESTED: T("Pedi mudanças em") }[p.resultado] ?? T("Revisei"), p);
  }
  for (const n of notas) {
    const a = assunto(n.texto, n.id);
    a.meu = true;
    a.notas.push(n);
  }
  for (const a of assuntos.values()) {
    // O nome dado na tarefa vale mais que o título do PR; entre os PRs, o mais curto.
    const dosPrs = Object.values(a.prs).flat().map((p) => nomeAssunto(p.titulo)).sort((x, y) => x.length - y.length);
    a.nome = [...a.nomes, ...dosPrs].find(Boolean) ?? "";
  }
  return [...assuntos.values()];
}

function itemAssunto(a) {
  const nota = (n) => [(a.card && nomeAssunto(n.texto)) || n.texto, " ", el("button", {
    type: "button", className: "quieto", textContent: T("Tirar"), ariaLabel: T("Tirar anotação: {texto}", { texto: n.texto }), onclick: () => tirarNota(n.id),
  })];
  // Anotação sem card é o próprio assunto.
  if (!a.card && a.notas.length) return el("li", {}, ...nota(a.notas[0]));
  const fatos = [
    ...a.tarefas.map((x) => [x[0].toUpperCase() + x.slice(1)]),
    ...Object.entries(a.prs).map(([verbo, lista]) => [`${verbo} `,
      ...lista.flatMap((p, i) => [i ? ", " : "", Object.assign(link(`${p.repo} #${p.numero}`, p.url), { title: p.titulo }), p.autor ? ` ${porAutor(p)}` : ""])]),
  ];
  const tirar = el("button", {
    type: "button", className: "quieto", textContent: T("Tirar"), title: T("Tirar só da daily; a tarefa continua na lista"),
    ariaLabel: T("Tirar da daily: {texto}", { texto: a.nome || a.card }), onclick: () => tirarAssunto(a.id),
  });
  return el("li", {},
    el("div", {}, a.card ? linkCard(a.card) : null, a.card && a.nome ? " " : null, a.nome, " ", tirar),
    ...a.falas.map((fala) => el("div", { className: "fala", textContent: fala })),
    ...a.notas.map((n) => el("div", {}, ...nota(n))),
    fatos.length ? el("div", { className: "extra" }, ...fatos.flatMap((x, i) => (i ? [". ", ...x] : x))) : null);
}

function desenharDaily() {
  const { desde } = daily();
  const doGithub = githubDaily.desde === desde ? githubDaily : {};
  const todos = assuntosDaily(daily(), doGithub);
  const assuntos = todos.filter((a) => !daily().fora?.includes(a.id));
  const tirados = todos.length - assuntos.length;
  const partes = [[T("Meu trabalho"), assuntos.filter((a) => a.meu)], [T("Revisões"), assuntos.filter((a) => !a.meu)]].filter(([, lista]) => lista.length);
  const estado = doGithub.falha ? T("Não consegui buscar os PRs: {erro}", { erro: T(doGithub.falha) })
    : !doGithub.buscou ? T("Buscando os PRs no GitHub…") : partes.length || tirados ? "" : T("Nada registrado ainda.");
  $("daily-desde").textContent = T("Desde {quando}", { quando: new Date(desde).toLocaleString(LOCALE, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) });
  $("daily-corpo").replaceChildren(
    ...partes.flatMap(([nome, lista]) => [el("h3", { textContent: nome }), el("ul", {}, ...lista.map(itemAssunto))]),
    ...(tirados ? [el("p", { className: "extra tirados" }, tirados === 1 ? T("1 tirado") : T("{n} tirados", { n: tirados }), " ",
      el("button", { type: "button", className: "quieto", textContent: T("Trazer de volta"), onclick: () => { daily().fora = []; salvar(); } }))] : []),
    ...(estado ? [el("p", { className: "extra", textContent: estado })] : []));
}

async function carregarDaily() {
  if (!dados) return;
  const { desde } = daily();
  if (!comGithub) {
    githubDaily = { desde, buscou: true };
    return desenharDaily();
  }
  let novo;
  try {
    const { ok, corpo } = await pedir(`/api/daily?desde=${desde}`);
    if (!ok) throw erroDe(corpo);
    novo = { ...corpo, desde, buscou: true };
  } catch (erro) {
    // Uma falha passageira não apaga o que já estava na tela; sem login, o aviso fica só em "Para revisar".
    novo = { ...(githubDaily.desde === desde ? githubDaily : {}), desde, buscou: true, falha: erro.codigo ? null : erro.message };
  }
  if (daily().desde !== desde) return;
  githubDaily = novo;
  desenharDaily();
}

const devolverAssunto = (id) => { daily().fora = (daily().fora ?? []).filter((x) => x !== id); };

/* Só esconde da daily atual; "Passou a daily" recomeça a lista. */
function tirarAssunto(id) {
  devolverAssunto(id);
  daily().fora.push(id);
  salvar();
  avisar(T("Tirado da daily."), () => { devolverAssunto(id); salvar(); });
}

function tirarNota(id) {
  const { notas } = daily();
  const posicao = notas.findIndex((n) => n.id === id);
  if (posicao < 0) return;
  const [nota] = notas.splice(posicao, 1);
  salvar();
  avisar(T("Anotação tirada."), () => { daily().notas.splice(posicao, 0, nota); salvar(); });
}

$("daily-passou").onclick = () => {
  const antes = daily();
  dados.daily = { desde: Date.now(), notas: [] };
  salvar();
  carregarDaily();
  avisar(T("Registro limpo. Agora conta para a próxima daily."), () => {
    // Mantém o que foi anotado depois do clique.
    dados.daily = { desde: antes.desde, notas: [...antes.notas, ...daily().notas], fora: [...(antes.fora ?? []), ...(daily().fora ?? [])] };
    salvar();
    carregarDaily();
  });
};
$("daily-nova").onsubmit = (e) => {
  e.preventDefault();
  const texto = $("daily-texto").value.trim();
  if (!texto) return;
  daily().notas.push({ id: crypto.randomUUID(), texto });
  // Anotar em um card tirado o traz de volta; senão a anotação ficaria escondida.
  devolverAssunto(cardDe(texto));
  $("daily-texto").value = "";
  salvar();
};

$("alternar").onclick = () => {
  if (dados.pomodoro.inicioEm) parar();
  else iniciar();
  salvar();
};
$("pular").onclick = () => { trocarFase(); salvar(); };
$("soltar").onclick = soltarTarefa;
for (const b of $("duracoes").querySelectorAll("button")) b.onclick = () => escolherDuracao(Number(b.dataset.min));
$("outro").onchange = () => {
  const min = Math.round(Number($("outro").value));
  if (min > 0) escolherDuracao(Math.min(180, min));
};
$("outro").onkeydown = (e) => { if (e.key === "Enter") $("outro").blur(); };
function atualizarGithub() {
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission();
  carregarPrs(true);
  carregarRastreio(true);
  carregarDaily();
}
$("atualizar").onclick = atualizarGithub;
$("nova").onsubmit = (e) => {
  e.preventDefault();
  const titulo = $("nova-titulo").value.trim();
  if (!titulo) return;
  adicionar(titulo, Number($("nova-min").value) || null);
  $("nova-titulo").value = $("nova-min").value = "";
};

$("meta").onchange = () => {
  dados.horasPorDia = Math.min(14, Math.max(1, Number($("meta").value) || 6));
  salvar();
};

/* Configuração */
function aplicarConfig(nova) {
  config = nova;
  comGithub = config.github;
  configurarCards(config);
  for (const s of document.querySelectorAll(".github")) s.hidden = !comGithub;
}

async function carregarConfig() {
  try {
    const { ok, corpo } = await pedir("/api/config");
    if (!ok) throw new Error(corpo.erro);
    aplicarConfig(corpo);
  } catch (erro) {
    console.error("Falha ao ler a configuração:", erro);
    aplicarConfig({ github: true, reviewsDoTime: null, orgs: [], deploys: {}, prefixos: [], urlCard: null });
  }
}

/* A configuração em uso, no formato do config.json. */
const comoArquivo = ({ github, reviewsDoTime, orgs, deploys, prefixos, urlCard }) => ({ github: { ativo: github, reviewsDoTime, orgs, deploys }, cards: { prefixos, url: urlCard } });

async function gravarConfig(nova) {
  const { ok, corpo } = await pedir("/api/config", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nova) });
  if (!ok) throw new Error(corpo.erro);
  // Com outro filtro, a primeira busca só registra os PRs, sem avisar de todos eles.
  if (String(corpo.orgs) !== String(config.orgs) || !!corpo.reviewsDoTime !== !!config.reviewsDoTime) localStorage.removeItem(CHAVE_VISTOS);
  aplicarConfig(corpo);
  prs = faltaGithub = null;
  rastreio = {};
  cardsBuscados = "";
  githubDaily = { desde: null };
  desenhar();
  carregarPrs();
  carregarSessoes();
  carregarDaily();
}

async function escolherTime(reviewsDoTime) {
  const atual = comoArquivo(config);
  try {
    await gravarConfig({ ...atual, github: { ...atual.github, reviewsDoTime } });
    avisar(T("Configuração salva."));
  } catch (erro) {
    avisar(T("Não consegui salvar: {erro}", { erro: T(erro.message) }));
  }
}

async function usarSemGithub() {
  const antes = comoArquivo(config);
  try {
    await gravarConfig({ ...antes, github: { ...antes.github, ativo: false } });
    avisar(T("Painel sem GitHub. Para ligar de novo, abra Configurar."), () => gravarConfig(antes).catch((erro) => avisar(T(erro.message))));
  } catch (erro) {
    avisar(T("Não consegui salvar: {erro}", { erro: T(erro.message) }));
  }
}

function mostrarErroConfig(texto = "") {
  $("cf-erro").textContent = texto;
  $("cf-erro").hidden = !texto;
}

function abrirConfig() {
  $("cf-github").checked = config.github;
  $("cf-time").checked = !!config.reviewsDoTime;
  $("cf-orgs").value = config.orgs.join(", ");
  $("cf-prefixos").value = config.prefixos.join(", ");
  $("cf-url").value = config.urlCard ?? "";
  $("cf-deploys").value = Object.entries(config.deploys).map(([repo, workflow]) => `${repo}: ${workflow}`).join("\n");
  mostrarErroConfig();
  $("config").showModal();
}
$("configurar").onclick = abrirConfig;
$("cf-cancelar").onclick = () => $("config").close();
$("config").querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await gravarConfig(lerFormulario({
      ativo: $("cf-github").checked, reviewsDoTime: $("cf-time").checked, orgs: $("cf-orgs").value, prefixos: $("cf-prefixos").value, url: $("cf-url").value, deploys: $("cf-deploys").value,
    }));
    $("config").close();
    avisar(T("Configuração salva."));
  } catch (erro) {
    mostrarErroConfig(T(erro.message));
  }
};

traduzirPagina();
$("demo").hidden = !DEMO;
$("idioma").textContent = IDIOMA === "pt" ? "English" : "Português";
$("idioma").onclick = () => trocarIdioma(IDIOMA === "pt" ? "en" : "pt");
const observador = new ResizeObserver(ajustarCena);
observador.observe($("cena"));
aplicarTema(localStorage.getItem("tema") === "dracula" ? "dracula" : "tokyo");
if (!parado) setInterval(() => { if (!document.hidden) { quadro++; desenharCena(); } }, 110);
window.addEventListener("focus", carregarDados);
// Num worker, porque o navegador atrasa em até 1 min os timers de aba em segundo plano.
const relogio = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"])));
relogio.onmessage = tique;
setInterval(() => { if (dados && !listaEmUso()) desenhar(); }, 60000);
setInterval(() => { carregarPrs(); carregarRastreio(); carregarDaily(); }, 5 * 60000);
setInterval(carregarSessoes, 30000);
document.addEventListener("visibilitychange", carregarSessoes);
carregarConfig().then(carregarDados).then(() => { carregarPrs(); carregarSessoes(); carregarDaily(); });
