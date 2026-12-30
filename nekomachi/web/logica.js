/* Regras sem tela nem rede, para poderem ser testadas sozinhas. */
const chaveDia = (ms) => new Date(ms).toLocaleDateString("sv-SE");
const plural = (n, nome) => `${n} ${T(nome)}${n === 1 ? "" : "s"}`;
const textoLivres = (n) => (n === 1 ? T("1 livre") : T("{n} livres", { n }));

/* Cards: prefixos e endereço vêm do config.json; sem prefixo, nenhum texto é tratado como card. */
let regraCard = null;
let modeloUrlCard = null;

function configurarCards({ prefixos, urlCard }) {
  regraCard = prefixos.length ? `\\b(?:${prefixos.join("|")})-\\d+` : null;
  modeloUrlCard = urlCard;
}
const cardDe = (texto) => (regraCard && texto.match(new RegExp(regraCard, "i"))?.[0].toUpperCase()) || null;
const urlCard = (card) => modeloUrlCard?.replaceAll("{card}", card) ?? null;

/* Campos da tela de configuração no formato do config.json; aceita "PROJ-123" colado como prefixo. */
function lerFormulario({ ativo, reviewsDoTime, orgs, prefixos, url, deploys }) {
  const nomes = (texto) => [...new Set(texto.split(/[\s,;]+/).filter(Boolean))];
  const pares = deploys.split("\n").map((linha) => linha.trim()).filter(Boolean).map((linha) => {
    const [, repo, workflow] = linha.match(/^([^:]+):(.+)$/) ?? [];
    if (!workflow?.trim()) throw new Error(M("Escreva cada deploy como repositório: workflow"));
    return [repo.trim(), workflow.trim()];
  });
  return {
    github: { ativo, reviewsDoTime, orgs: nomes(orgs), deploys: Object.fromEntries(pares) },
    cards: { prefixos: [...new Set(nomes(prefixos).map((p) => p.replace(/-\d*$/, "").toUpperCase()))], url: url.trim() || null },
  };
}

/* "feat(PROJ-1): limitar X" vira "Limitar X". */
function nomeAssunto(titulo) {
  const semTipo = titulo.replace(/^\w+(\([^)]*\))?!?:\s*/, "");
  const semCard = regraCard ? semTipo.replace(new RegExp(`[([]?${regraCard}[)\\]]?`, "gi"), "") : semTipo;
  const nome = semCard.replace(/^[\s:–-]+|[\s:–-]+$/g, "");
  return nome && nome[0].toUpperCase() + nome.slice(1);
}

/* Tarefa só com o código do card ganha o nome do PR; entre vários, o mais curto. */
function tituloComPr(titulo, prs = []) {
  const card = cardDe(titulo);
  if (!card || nomeAssunto(titulo)) return titulo;
  const [nome] = prs.map((p) => nomeAssunto(p.titulo)).filter(Boolean).sort((x, y) => x.length - y.length);
  return nome ? `${card}: ${nome}` : titulo;
}

function duracao(min) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${m / 60}h`;
}

function haQuanto(iso) {
  const h = (Date.now() - new Date(iso)) / 3600000;
  if (h < 1) return T("há menos de 1h");
  if (h < 24) return T("há {n}h", { n: Math.floor(h) });
  const d = Math.floor(h / 24);
  return d === 1 ? T("há 1 dia") : T("há {n} dias", { n: d });
}

/* Situação do card pelos PRs; só é "publicado" quando todos os PRs com deploy acompanhado saíram. */
const ESTADOS_CARD = { aberto: M("PR aberto"), mergeado: M("mergeado"), publicado: M("em PROD") };

function estadoDoCard(prs = []) {
  if (!prs.length) return null;
  if (prs.some((p) => p.estado === "aberto")) return "aberto";
  const comDeploy = prs.filter((p) => p.temDeploy);
  return comDeploy.length && comDeploy.every((p) => p.estado === "publicado") ? "publicado" : "mergeado";
}

/* "Esperando deploy" perde o sentido quando o deploy é confirmado; as outras escolhas manuais ficam. */
const situacaoManual = (situacao, estado) => (situacao === "deploy" && estado === "publicado" ? null : situacao ?? null);

/* Sessão sem card reconhecido vale quando o título cita o número dele: "Deploy do 1234". */
function sessaoDoCard(sessao, card) {
  if (!card || sessao.card) return !!card && sessao.card === card;
  const numero = card.split("-").pop();
  return numero.length >= 3 && new RegExp(`(?<![\\w#.-])${numero}(?![\\w-]|\\.\\d)`).test(sessao.titulo);
}

/* PRs: os textos ficam em português aqui e são traduzidos só na hora de mostrar. */
const CI = { SUCCESS: M("CI verde"), FAILURE: M("CI falhou"), ERROR: M("CI falhou"), PENDING: M("CI rodando"), EXPECTED: M("CI rodando") };
const MOTIVOS = { revisar: M("Pediram seu review"), time: M("Pediram review ao seu time"), ci: M("CI falhou no seu PR"), mudancas: M("Pediram mudanças no seu PR") };

function situacaoMeu(pr) {
  if (pr.conflito) return [M("Conflito com a main"), "agir"];
  if (CI[pr.ci] === "CI falhou") return [M("CI falhou"), "agir"];
  if (pr.revisao === "CHANGES_REQUESTED" && !pr.revisaoRepedida) return [M("Mudanças pedidas"), "agir"];
  if (pr.rascunho) return [M("Rascunho"), ""];
  if (pr.revisao === "APPROVED") {
    return pr.mergeavel && pr.ci === "SUCCESS" ? [M("Aprovado, CI verde"), "pronto"] : [M("Aprovado"), ""];
  }
  return [M("Aguardando revisão"), ""];
}

/* Marca nova ou diferente da anterior é novidade; na primeira vez (antes nulo) só registra. */
function compararPrs(antes, { revisar, meus }) {
  const depois = { vistos: {}, novos: {} };
  const novidades = [];
  const marcar = (pr, marcas) => {
    const atuais = Object.entries(marcas).filter(([, marca]) => marca);
    if (!atuais.length) return;
    depois.vistos[pr.url] = Object.fromEntries(atuais);
    const mudou = antes ? atuais.filter(([m, marca]) => antes.vistos[pr.url]?.[m] !== marca).map(([m]) => m) : [];
    novidades.push(...mudou.map((motivo) => ({ pr, motivo })));
    const novos = atuais.map(([m]) => m).filter((m) => mudou.includes(m) || antes?.novos[pr.url]?.includes(m));
    if (novos.length) depois.novos[pr.url] = novos;
  };
  for (const pr of revisar) marcar(pr, pr.doTime ? { time: "pedido" } : { revisar: "pedido" });
  for (const pr of meus) marcar(pr, { ci: CI[pr.ci] === "CI falhou" ? pr.commit : null, mudancas: pr.mudancasPedidasEm });
  return { depois, novidades };
}
