/* Demo: responde no lugar do servidor, com dados inventados e só na memória da página. */
const DEMO = location.protocol === "file:" || location.hostname.endsWith(".github.io") || new URLSearchParams(location.search).has("demo");

const respostaDemo = (() => {
  const MIN = 60000;
  const HORA = 60 * MIN;
  const abertura = Date.now();
  const dia = (ms) => new Date(ms).toLocaleDateString("sv-SE");
  const ha = (ms) => new Date(abertura - ms).toISOString();
  const em = (pt, en) => (IDIOMA === "pt" ? pt : en);
  const url = (repo, numero) => `https://example.com/${repo}/pull/${numero}`;

  const tarefa = (id, titulo, estimadoMin, gastoMin, extra = {}) =>
    ({ id, titulo, estimadoMin, gastoSeg: gastoMin * 60, lista: "hoje", feitaEm: null, url: null, ...extra });
  const pr = (repo, numero, titulo, autor, extra = {}) => ({
    numero, titulo, url: url(repo, numero), repo, autor, rascunho: false, revisao: "REVIEW_REQUIRED", conflito: false,
    mergeavel: true, ci: "SUCCESS", commit: `c${numero}`, mudancasPedidasEm: null, naoResolvidos: 0, jaRevisei: false,
    atualizadoEm: ha(2 * HORA), ...extra,
  });

  let dados = {
    versao: 1,
    horasPorDia: 6,
    passosVistos: true,
    tarefas: [
      tarefa("d1", em("CAT-42 Busca por nome na loja", "CAT-42 Search the shop by name"), 120, 50, {
        descricao: em("Busca pronta; falta corrigir o CI antes de pedir review", "Search is done; CI needs a fix before I ask for a review"),
      }),
      tarefa("d6", em("CAT-35 Frete grátis acima de R$ 100", "CAT-35 Free shipping over $100"), 45, 40, { situacao: "deploy" }),
      tarefa("d2", em("CAT-37 Corrigir total do carrinho", "CAT-37 Fix the cart total"), 60, 55, { feitaEm: abertura - MIN }),
      tarefa("d3", em("Revisar PRs do time", "Review the team's PRs"), 45, 25, { situacao: "pausado" }),
      tarefa("d4", em("Estudar índices no Postgres", "Study Postgres indexes"), 60, 0),
      tarefa("d5", em("CAT-51 Escrever guia de deploy", "CAT-51 Write the deploy guide"), 90, 0, { lista: "depois" }),
    ],
    pomodoro: { fase: "foco", restanteSeg: 1500, inicioEm: abertura - 9 * MIN, tarefaId: "d1" },
    focos: [
      { em: abertura - 48 * HORA, tarefaId: null },
      { em: abertura - 24 * HORA, tarefaId: "d1" },
      { em: abertura - 3000, tarefaId: "d2" },
      { em: abertura - 2000, tarefaId: "d2" },
      { em: abertura - 1000, tarefaId: "d1" },
    ],
    porDia: { [dia(abertura)]: { d1: 25 * 60, d2: 55 * 60, d3: 25 * 60, d6: 40 * 60 } },
    daily: { desde: abertura - 24 * HORA, notas: [{ id: "n1", texto: em("Pedir acesso ao ambiente de testes", "Ask for access to the test environment") }] },
  };

  const prs = {
    revisar: [
      pr("shop-api", 128, em("feat(CAT-40): limitar tentativas de login", "feat(CAT-40): rate limit login attempts"), "bia-dev"),
      pr("shop-web", 91, em("fix: foco do teclado no menu", "fix: keyboard focus in the menu"), "leo-codes", { doTime: true, jaRevisei: true, atualizadoEm: ha(26 * HORA) }),
    ],
    meus: [
      pr("shop-api", 131, em("feat(CAT-42): busca por nome", "feat(CAT-42): search by name"), "you", { ci: "FAILURE", naoResolvidos: 2, atualizadoEm: ha(20 * MIN) }),
      pr("shop-web", 88, em("fix(CAT-37): total do carrinho", "fix(CAT-37): cart total"), "you", { revisao: "APPROVED", atualizadoEm: ha(5 * HORA) }),
    ],
  };
  const revisados = [{
    repo: "shop-api", numero: 125, titulo: em("chore: atualizar dependências", "chore: update dependencies"),
    url: url("shop-api", 125), autor: "bia-dev", resultado: "APPROVED", em: ha(HORA),
  }];
  const abertos = prs.meus.map(({ repo, numero, titulo, url: endereco }) => ({ repo, numero, titulo, url: endereco, resultado: "aberto" }));

  let config = { github: true, reviewsDoTime: true, orgs: [], deploys: { "shop-api": "Deploy", "shop-web": "Deploy" }, prefixos: ["CAT"], urlCard: "https://example.com/browse/{card}" };

  const rotas = {
    "/api/config": () => config,
    "/api/dados": () => dados,
    "/api/prs": () => ({ ...prs, revisar: prs.revisar.filter((p) => config.reviewsDoTime || !p.doTime), buscadoEm: Date.now() }),
    "/api/rastreio": () => ({
      "CAT-42": [{ repo: "shop-api", numero: 131, titulo: prs.meus[0].titulo, url: url("shop-api", 131), estado: "aberto", versao: null, temDeploy: true }],
      "CAT-35": [
        { repo: "shop-api", numero: 119, titulo: "feat(CAT-35)", url: url("shop-api", 119), estado: "publicado", versao: "v2.4.0", temDeploy: true },
        { repo: "shop-web", numero: 84, titulo: "feat(CAT-35)", url: url("shop-web", 84), estado: "publicado", versao: "v1.8.0", temDeploy: true },
      ],
    }),
    "/api/revisados": (p) => (p.get("dia") === dia(abertura) ? revisados : []),
    "/api/daily": (p) => (Number(p.get("desde")) < abertura ? { meus: abertos, revisados } : { meus: [], revisados: [] }),
    "/api/sessoes": () => [{
      id: "s1", ferramenta: "Claude", titulo: em("Busca por nome", "Search by name"), card: "CAT-42", ultimoEm: Date.now() - 2 * MIN,
    }],
    "/api/tocar": () => ({ ok: true }),
  };

  return async (endereco, opcoes = {}) => {
    const { pathname, searchParams } = new URL(endereco, "http://demo.invalid");
    if (opcoes.method === "PUT") {
      const novos = JSON.parse(opcoes.body);
      if (pathname === "/api/config") {
        const { github, cards } = novos;
        config = { github: github.ativo, reviewsDoTime: github.reviewsDoTime, orgs: github.orgs, deploys: github.deploys, prefixos: cards.prefixos, urlCard: cards.url };
      } else dados = { ...novos, versao: novos.versao + 1 };
    }
    return { ok: true, status: 200, corpo: structuredClone(rotas[pathname](searchParams)), repetido: false };
  };
})();
