/* O texto em português é a chave; aqui fica só a tradução. */
const INGLES = {
  // Página
  "O que os dias com pomodoro liberaram na cena": "What your pomodoro days unlocked in the scene",
  "Configurar": "Settings",
  "Ver no GitHub": "See it on GitHub",
  "Primeiros passos": "First steps",
  "Dispensar": "Dismiss",
  "Mostrar meus PRs do GitHub": "Show my GitHub PRs",
  "Prefixos dos cards": "Card prefixes",
  "PROJ é o prefixo de PROJ-123. Com ele, o painel liga tarefas, PRs e sessões do Claude Code e do Codex, lidas só nesta máquina.": "PROJ is the prefix of PROJ-123. It links tasks, PRs and Claude Code and Codex sessions, which are read only on this machine.",
  "Endereço do card (opcional)": "Card address (optional)",
  "https://empresa.example/browse/{card}": "https://company.example/browse/{card}",
  "Só PRs destas organizações (opcional)": "Only PRs from these organizations (optional)",
  "minha-org": "my-org",
  "Deploys em produção (opcional)": "Production deploys (optional)",
  "loja: Deploy": "shop: Deploy",
  "PROJ, OPS": "PROJ, OPS",
  "Um por linha: o repositório e o nome do workflow que publica cada release.": "One per line: the repository and the name of the workflow that ships each release.",
  "Demo com dados fictícios: nada é salvo": "Demo with made-up data: nothing is saved",
  "Outro": "Other",
  "Outra duração, em minutos": "Another duration, in minutes",
  "Sem tarefa": "No task",
  "Tarefas do dia, clique para ver na lista": "Today's tasks, click to see one in the list",
  "Hoje": "Today",
  "Meta": "Goal",
  "Fechar o dia": "Wrap up the day",
  "Escreva uma nova tarefa": "Write a new task",
  "Nova tarefa": "New task",
  "Opcional": "Optional",
  "Estimativa em minutos (opcional)": "Estimate in minutes (optional)",
  "Adicionar": "Add",
  "Depois": "Later",
  "Feitas hoje": "Done today",
  "Para revisar": "To review",
  "Atualizar": "Refresh",
  "Meus PRs": "My PRs",
  "Para a daily": "For the daily",
  "Limpa o registro e começa o da próxima daily": "Clears the log and starts the next one",
  "Passou a daily": "Daily is over",
  "Anote algo para contar na daily": "Note something for the daily",
  "Nova anotação para a daily": "New note for the daily",
  "Anotar": "Add note",
  "Editar tarefa": "Edit task",
  "Tarefa": "Task",
  "Não fiz esta: passar os pomodoros de hoje para livre": "Didn't do this one: turn today's pomodoros into free ones",
  "Salvar": "Save",
  "Cancelar": "Cancel",
  "Excluir": "Delete",
  "Fechamento do dia": "Day wrap-up",
  "Dia": "Day",
  "Copiar em Markdown": "Copy as Markdown",
  "Fechar": "Close",
  "Desfazer": "Undo",
  // Avisos
  "O painel mudou em outra aba. Recarreguei; refaça a última alteração.": "The board changed in another tab. Reloaded; please redo your last change.",
  "Não consegui salvar. O nekomachi.py ainda está rodando?": "Couldn't save. Is nekomachi.py still running?",
  "Sem resposta do nekomachi.py.": "No answer from nekomachi.py.",
  "Configuração salva.": "Settings saved.",
  "Não consegui salvar: {erro}": "Couldn't save: {erro}",
  "Painel sem GitHub. Para ligar de novo, abra Configurar.": "GitHub is off. To turn it back on, open Settings.",
  "Escreva cada deploy como repositório: workflow": "Write each deploy as repository: workflow",
  "github.orgs deve ser uma lista de nomes simples": "Organizations must be plain names, such as my-org",
  "cards.prefixos deve ser uma lista de nomes simples": "Prefixes must be plain names, such as PROJ",
  "github.deploys deve ligar o nome do repositório ao nome do workflow": "Each deploy must map a repository name, without the organization, to a workflow name",
  "cards.url deve começar com http:// ou https:// e conter {card}": "The card address must start with http:// or https:// and contain {card}",
  // Primeiro uso
  "Crie a primeira tarefa": "Create your first task",
  "Cada tarefa vira um quarteirão da cidade.": "Each task becomes a city block.",
  "Criar": "Create",
  "Conecte o GitHub": "Connect GitHub",
  "Para ver PRs a revisar e o andamento dos seus.": "To see PRs to review and how yours are going.",
  "Ver como": "See how",
  "Informe o prefixo dos cards": "Set your card prefix",
  "Opcional. Liga cada tarefa ao card e aos PRs dele.": "Optional. Links each task to its card and PRs.",
  "Feito": "Done",
  "Conecte o GitHub para ver seus PRs": "Connect GitHub to see your PRs",
  "Instale o GitHub CLI:": "Install the GitHub CLI:",
  "Depois, rode no terminal:": "Then run in a terminal:",
  "Rode no terminal:": "Run in a terminal:",
  "O GitHub ainda não está conectado.": "GitHub is not connected yet.",
  "Já conectei": "I'm connected",
  "Usar sem GitHub": "Use without GitHub",
  "Aparecem aqui quando o GitHub estiver conectado.": "They show up here once GitHub is connected.",
  "Conecte o GitHub para incluir os PRs revisados.": "Connect GitHub to include the reviewed PRs.",
  "GitHub CLI (gh) não encontrado": "GitHub CLI (gh) not found",
  "Relógio zerado em {min} min.": "Clock reset to {min} min.",
  'Pomodoro contando em "{titulo}".': 'Pomodoro running on "{titulo}".',
  "Foco concluído. Hora da pausa.": "Focus done. Time for a break.",
  "Pausa concluída. Bora voltar?": "Break is over. Ready to go back?",
  "Novidade na cidade: {nome}!": "New in town: {nome}!",
  "A próxima vem em mais {dias} com pomodoro.": "The next one comes after {dias} more with a pomodoro.",
  "Tarefa excluída.": "Task deleted.",
  "Anotação tirada.": "Note removed.",
  "Registro limpo. Agora conta para a próxima daily.": "Log cleared. Now counting for the next daily.",
  // Cena
  "Música: ligada": "Music: on",
  "Música: desligada": "Music: off",
  "Tema: {nome}": "Theme: {nome}",
  "Novidades: à mostra": "Unlocks: shown",
  "Novidades: escondidas": "Unlocks: hidden",
  "lanternas na rua": "street lanterns",
  "um segundo gato": "a second cat",
  "cerejeiras": "cherry trees",
  // Pomodoro
  "Pausa: o gato dorme, você levanta e bebe uma água": "Break: the cat naps, you stand up and drink some water",
  "Pomodoro livre": "Free pomodoro",
  "Pausar": "Pause",
  "Continuar": "Resume",
  "Começar o foco": "Start focus",
  "Começar a pausa": "Start break",
  "Ir para a pausa": "Skip to break",
  "Voltar ao foco": "Back to focus",
  "Duração do foco, em minutos": "Focus length, in minutes",
  "Duração da pausa, em minutos": "Break length, in minutes",
  "Foco": "Focus",
  "Pausa": "Break",
  "1 livre": "1 free",
  "{n} livres": "{n} free",
  "{n} hoje": "{n} today",
  "{tempo} de foco": "{tempo} of focus",
  // Tarefas
  "tarefa": "task",
  "dia": "day",
  "automático": "automatic",
  "em execução": "running",
  "pausado": "paused",
  "esperando deploy": "waiting for deploy",
  "concluído": "done",
  "em andamento": "in progress",
  "PR aberto": "PR open",
  "mergeado": "merged",
  "em PROD": "in production",
  "Mudar status": "Change status",
  "Status de {titulo}": "Status of {titulo}",
  "Concluir {titulo}": "Complete {titulo}",
  "de {tempo}": "of {tempo}",
  "Abrir card": "Open card",
  "Abrir PR": "Open PR",
  "Deixar para depois": "Leave for later",
  "Trazer para hoje": "Bring to today",
  "Editar": "Edit",
  "Tirar": "Remove",
  "Tirar esta tarefa do pomodoro; o relógio continua": "Take this task off the pomodoro; the clock keeps going",
  "Iniciar um pomodoro nesta tarefa": "Start a pomodoro on this task",
  "Arraste, ou use as setas do teclado": "Drag, or use the arrow keys",
  "Reordenar {titulo}": "Reorder {titulo}",
  "Nada para hoje.": "Nothing for today.",
  "Nada guardado para depois.": "Nothing saved for later.",
  "{total} de {meta}": "{total} of {meta}",
  ". Passou {tempo}: deixe algo para depois.": ". {tempo} over: leave something for later.",
  "{tempo} livre": "{tempo} free",
  "{ferramenta}, há {min} min: {titulo}": "{ferramenta}, {min} min ago: {titulo}",
  // PRs
  "CI verde": "CI passed",
  "CI falhou": "CI failed",
  "CI rodando": "CI running",
  "Pediram seu review": "Your review was requested",
  "CI falhou no seu PR": "CI failed on your PR",
  "Pediram mudanças no seu PR": "Changes requested on your PR",
  "Conflito com a main": "Conflicts with main",
  "Mudanças pedidas": "Changes requested",
  "Rascunho": "Draft",
  "Aprovado, CI verde": "Approved, CI passed",
  "Aprovado": "Approved",
  "Aguardando revisão": "Waiting for review",
  "Revisar de novo": "Review again",
  "Revisar": "Review",
  "Novo": "New",
  "Clique para marcar como visto.": "Click to mark as seen.",
  "{n} novidades nos PRs.": "{n} PR updates.",
  "1 comentário não resolvido": "1 unresolved comment",
  "{n} comentários não resolvidos": "{n} unresolved comments",
  "por {autor}": "by {autor}",
  "atualizado {quando}": "updated {quando}",
  "há menos de 1h": "less than 1h ago",
  "há {n}h": "{n}h ago",
  "há 1 dia": "1 day ago",
  "há {n} dias": "{n} days ago",
  "Na lista": "On the list",
  "Pôr em hoje": "Add to today",
  "Nenhum pedido direto para você.": "No direct requests for you.",
  "Nenhum PR aberto.": "No open PRs.",
  "Buscando no GitHub…": "Asking GitHub…",
  "Buscado às {hora}": "Fetched at {hora}",
  "Não consegui buscar os PRs: {erro}": "Couldn't fetch the PRs: {erro}",
  // Fechamento e daily
  "aprovado": "approved",
  "mudanças pedidas": "changes requested",
  "comentado": "commented",
  "revisado": "reviewed",
  "para depois": "for later",
  "Fechamento: {data}": "Wrap-up: {data}",
  "Concluídas": "Done",
  "PRs revisados": "PRs reviewed",
  "Continuam abertas": "Still open",
  "Nenhuma tarefa concluída.": "No tasks done.",
  "Nenhum PR revisado.": "No PRs reviewed.",
  "Nada aberto.": "Nothing open.",
  "Nada registrado.": "Nothing logged.",
  "Não consegui buscar os PRs, e eles ficam fora da cópia: {erro}": "Couldn't fetch the PRs, so they are left out of the copy: {erro}",
  "Copiar": "Copy",
  "Copiar {texto}": "Copy {texto}",
  "Copiado!": "Copied!",
  "Não consegui copiar": "Couldn't copy",
  "Mergeei": "Merged",
  "Abri": "Opened",
  "Aprovei": "Approved",
  "Pedi mudanças em": "Requested changes on",
  "Revisei": "Reviewed",
  "Tirar anotação: {texto}": "Remove note: {texto}",
  "Meu trabalho": "My work",
  "Revisões": "Reviews",
  "Buscando os PRs no GitHub…": "Asking GitHub for the PRs…",
  "Nada registrado ainda.": "Nothing logged yet.",
  "Desde {quando}": "Since {quando}",
};

const IDIOMA = (() => {
  const pedido = new URLSearchParams(location.search).get("lang");
  const escolhido = pedido ?? localStorage.getItem("idioma") ?? navigator.language;
  return escolhido.toLowerCase().startsWith("pt") ? "pt" : "en";
})();
const LOCALE = IDIOMA === "pt" ? "pt-BR" : "en-US";

/* Traduz e troca {nome} pelo valor. */
function T(texto, valores = {}) {
  const modelo = IDIOMA === "en" ? INGLES[texto] ?? texto : texto;
  return modelo.replace(/\{(\w+)\}/g, (tudo, nome) => valores[nome] ?? tudo);
}

/* Só marca o texto de uma tabela para o teste de tradução; quem mostra chama T. */
const M = (texto) => texto;

function traduzirPagina() {
  document.documentElement.lang = LOCALE;
  if (IDIOMA === "pt") return;
  const textos = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (textos.nextNode()) {
    const no = textos.currentNode;
    const chave = no.data.trim();
    if (INGLES[chave]) no.data = no.data.replace(chave, INGLES[chave]);
  }
  for (const no of document.querySelectorAll("[title], [placeholder], [aria-label]")) {
    for (const nome of ["title", "placeholder", "aria-label"]) {
      const traduzido = INGLES[no.getAttribute(nome)];
      if (traduzido) no.setAttribute(nome, traduzido);
    }
  }
}

function trocarIdioma(novo) {
  localStorage.setItem("idioma", novo);
  const endereco = new URL(location.href);
  endereco.searchParams.delete("lang");
  if (endereco.href === location.href) location.reload();
  else location.replace(endereco);
}
