import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const ler = (nome) => readFileSync(new URL(`../nekomachi/web/${nome}`, import.meta.url), "utf8");
const puro = (x) => JSON.parse(JSON.stringify(x));

function carregar(idioma = "pt", arquivos = ["idioma.js", "demo.js", "logica.js"]) {
  const contexto = vm.createContext({
    location: { search: `?demo&lang=${idioma}`, protocol: "http:", hostname: "localhost" },
    localStorage: { getItem: () => null }, navigator: { language: "en-US" }, URL, URLSearchParams, structuredClone,
  });
  const nomes = "T, INGLES, DEMO, respostaDemo, configurarCards, cardDe, urlCard, lerFormulario, nomeAssunto, tituloComPr, compararPrs, situacaoMeu, plural, estadoDoCard, situacaoManual, sessaoDoCard";
  return vm.runInContext(`${arquivos.map(ler).join("\n")}\n({ ${nomes} })`, contexto);
}

test("card só existe com prefixo configurado", () => {
  const { configurarCards, cardDe, urlCard, nomeAssunto } = carregar();
  assert.equal(cardDe("feat(PROJ-12): x"), null);
  configurarCards({ prefixos: ["PROJ", "OPS"], urlCard: "https://example.com/{card}" });
  assert.equal(cardDe("feat(proj-12): x"), "PROJ-12");
  assert.equal(cardDe("XPROJ-12 e UTF-8"), null);
  assert.equal(urlCard("OPS-3"), "https://example.com/OPS-3");
  assert.equal(nomeAssunto("feat(PROJ-1): limitar tentativas"), "Limitar tentativas");
  assert.equal(nomeAssunto("[OPS-3] trocar chave"), "Trocar chave");
});

test("formulário vira config.json e recusa deploy sem workflow", () => {
  const { lerFormulario } = carregar();
  const campos = { ativo: true, reviewsDoTime: false, orgs: "acme, , outra", prefixos: "proj-123 OPS, PROJ-", url: " ", deploys: "loja: Deploy: prod\n\n" };
  assert.deepEqual(puro(lerFormulario(campos)), {
    github: { ativo: true, reviewsDoTime: false, orgs: ["acme", "outra"], deploys: { loja: "Deploy: prod" } },
    cards: { prefixos: ["PROJ", "OPS"], url: null },
  });
  assert.throws(() => lerFormulario({ ...campos, deploys: "loja" }), /repositório: workflow/);
});

test("tarefa só com o card ganha o nome do PR mais curto", () => {
  const { configurarCards, tituloComPr } = carregar();
  const prs = [{ titulo: "feat(PROJ-1): alertar quando a fila não esvazia" }, { titulo: "feat(PROJ-1): limitar tentativas" }, { titulo: "PROJ-1" }];
  assert.equal(tituloComPr("PROJ-1", prs), "PROJ-1");
  configurarCards({ prefixos: ["PROJ"], urlCard: null });
  assert.equal(tituloComPr("PROJ-1", prs), "PROJ-1: Limitar tentativas");
  assert.equal(tituloComPr("PROJ-1: meu nome", prs), "PROJ-1: meu nome");
  assert.equal(tituloComPr("PROJ-1"), "PROJ-1");
  assert.equal(tituloComPr("Reviews", prs), "Reviews");
});

test("PR avisa uma vez por motivo e de novo quando a marca muda", () => {
  const { compararPrs } = carregar();
  const pr = (commit) => ({ revisar: [], meus: [{ url: "u", ci: "FAILURE", commit, mudancasPedidasEm: null }] });
  const primeira = compararPrs(null, pr("a"));
  assert.equal(primeira.novidades.length, 0);
  assert.equal(compararPrs(primeira.depois, pr("a")).novidades.length, 0);
  const mudou = compararPrs(primeira.depois, pr("b"));
  assert.deepEqual(puro(mudou.novidades.map((n) => n.motivo)), ["ci"]);
  assert.deepEqual(puro(mudou.depois.novos), { u: ["ci"] });
});

test("pedido ao time avisa com o motivo dele", () => {
  const { compararPrs } = carregar();
  const { novidades } = compararPrs({ vistos: {}, novos: {} }, { meus: [], revisar: [{ url: "a" }, { url: "b", doTime: true }] });
  assert.deepEqual(puro(novidades.map((n) => n.motivo)), ["revisar", "time"]);
});

test("conflito vem antes de aprovação", () => {
  const { situacaoMeu } = carregar();
  assert.equal(situacaoMeu({ conflito: true, revisao: "APPROVED", ci: "SUCCESS", mergeavel: false })[1], "agir");
  assert.equal(situacaoMeu({ revisao: "APPROVED", ci: "SUCCESS", mergeavel: true })[1], "pronto");
});

test("mudanças pedidas viram espera quando o review é pedido de novo", () => {
  const { situacaoMeu } = carregar();
  assert.deepEqual(puro(situacaoMeu({ revisao: "CHANGES_REQUESTED", revisaoRepedida: false })), ["Mudanças pedidas", "agir"]);
  assert.deepEqual(puro(situacaoMeu({ revisao: "CHANGES_REQUESTED", revisaoRepedida: true })), ["Aguardando revisão", ""]);
  assert.equal(situacaoMeu({ revisao: "CHANGES_REQUESTED", revisaoRepedida: true, ci: "FAILURE" })[0], "CI falhou");
});

test("card só está publicado quando todos os PRs com deploy saíram", () => {
  const { estadoDoCard, situacaoManual } = carregar();
  const pr = (estado, temDeploy = true) => ({ estado, temDeploy });
  assert.equal(estadoDoCard([]), null);
  assert.equal(estadoDoCard([pr("publicado"), pr("aberto", false)]), "aberto");
  assert.equal(estadoDoCard([pr("publicado"), pr("mergeado")]), "mergeado");
  assert.equal(estadoDoCard([pr("mergeado", false)]), "mergeado");
  assert.equal(estadoDoCard([pr("publicado"), pr("mergeado", false)]), "publicado");
  assert.equal(situacaoManual("deploy", "publicado"), null);
  assert.equal(situacaoManual("deploy", "mergeado"), "deploy");
  assert.equal(situacaoManual("pausado", "publicado"), "pausado");
});

test("sessão é ligada pelo card ou pelo número dele no título", () => {
  const { sessaoDoCard } = carregar();
  const s = (titulo, card = null) => ({ titulo, card });
  assert.equal(sessaoDoCard(s("x", "PROJ-1234"), "PROJ-1234"), true);
  assert.equal(sessaoDoCard(s("Deploy do 1234"), "PROJ-1234"), true);
  for (const outro of [s("PR #1234"), s("11234 itens"), s("v1.1234"), s("Deploy do 1234", "PROJ-7")]) assert.equal(sessaoDoCard(outro, "PROJ-1234"), false);
  assert.equal(sessaoDoCard(s("fase 42"), "PROJ-42"), false);
  assert.equal(sessaoDoCard(s("1234"), null), false);
});

test("todo texto da interface tem tradução", () => {
  const { INGLES } = carregar();
  const falta = new Set();
  for (const nome of ["app.js", "cena.js", "logica.js"]) {
    const codigo = ler(nome);
    for (const [, , texto] of codigo.matchAll(/\b[TM]\((["'])(.*?)\1/g)) if (!INGLES[texto]) falta.add(texto);
    for (const [, texto] of codigo.matchAll(/plural\([^()]*(?:\([^()]*\))?[^()]*, "(\w+)"\)/g)) if (!INGLES[texto] && texto !== "pomodoro") falta.add(texto);
  }
  const pagina = ler("index.html").split("<body>")[1];
  for (const [, texto] of pagina.matchAll(/>([^<>]*[A-Za-zÀ-ú]{2}[^<>]*)</g)) if (!INGLES[texto.trim()]) falta.add(texto.trim());
  for (const [, , texto] of pagina.matchAll(/(title|placeholder|aria-label)="([^"]+)"/g)) if (!INGLES[texto]) falta.add(texto);
  for (const igual of ["min", "Pomodoro", "h"]) falta.delete(igual);
  assert.deepEqual([...falta], []);
});

test("tradução mantém os mesmos valores do original", () => {
  const { INGLES, T } = carregar("en");
  const valores = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const [pt, en] of Object.entries(INGLES)) assert.deepEqual(valores(en), valores(pt), pt);
  assert.equal(T("há {n} dias", { n: 3 }), "3 days ago");
});

test("demo responde às rotas e guarda só na memória", async () => {
  const { DEMO, respostaDemo } = carregar("en");
  assert.equal(DEMO, true);
  for (const rota of ["/api/config", "/api/prs", "/api/sessoes", "/api/rastreio?cards=CAT-42", "/api/daily?desde=0", "/api/revisados?dia=2000-01-01"]) {
    assert.equal((await respostaDemo(rota)).ok, true, rota);
  }
  const { corpo } = await respostaDemo("/api/dados");
  const gravado = await respostaDemo("/api/dados", { method: "PUT", body: JSON.stringify({ ...corpo, horasPorDia: 3 }) });
  assert.equal(gravado.corpo.versao, corpo.versao + 1);
  assert.equal((await respostaDemo("/api/dados")).corpo.horasPorDia, 3);
  const nova = { github: { ativo: false, orgs: [], deploys: {} }, cards: { prefixos: ["DOG"], url: null } };
  assert.deepEqual(puro((await respostaDemo("/api/config", { method: "PUT", body: JSON.stringify(nova) })).corpo.prefixos), ["DOG"]);
  assert.equal((await respostaDemo("/api/dados")).corpo.horasPorDia, 3);
});
