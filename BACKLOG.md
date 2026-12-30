# Backlog

Atualizado em 30/12/2026. O painel é só script, sem chamar modelo, com dados locais. A ordem é sugestão.

## Para outras pessoas usarem

Vem antes do resto. Público inicial: devs brasileiros que usam GitHub e Jira. O convite para testar sai em janeiro de 2027; onde as pessoas travarem define a ordem do que falta.

### 1. Chegar até ele

- [x] Repositório público. Histórico, PRs e GIFs revisados em 28/12: só dados fictícios.
- [x] Demo no GitHub Pages, com o link no topo do README.

### 2. Primeiro uso

- [x] Sem o `gh` ou sem login, a tela ensina a conectar ou a usar sem GitHub, em vez de mostrar o erro.
- [x] Primeiros passos: criar tarefa, conectar o GitHub e informar o prefixo dos cards.
- [x] Configurar pela tela, sem reiniciar.

### 3. Instalação e dados

- [x] Instalar com `pipx` ou `uvx`, com `dados.json` e `config.json` na pasta do usuário e cópia dos arquivos de quem já usava.
- [x] Canal para contar problemas: formulário de issue e link no rodapé do painel.
- [ ] Release `v0.9.0`, marcada como beta, antes do convite.
- [x] Backup diário do `dados.json`, e uma mensagem clara quando o arquivo estiver corrompido.

### 4. Outros jeitos de trabalhar

- [x] Opção para mostrar também os reviews pedidos ao time. O padrão continua sendo só os pedidos diretos.
- [ ] Issues do GitHub (`#123`) como card, para quem não usa Jira nem Linear.
- [ ] Rastreio de deploy por workflow que roda no push para a `main` (hoje só release; sem ela, para em "mergeado").

### 5. Mac e Windows

- [x] Testes e instalação no CI em Linux, macOS e Windows.
- [x] No Windows: achar o `gh`, ler a saída dele como UTF-8, tocar o som e recusar um segundo painel na mesma porta.
- [ ] Conferir a tela, o som e o `gh` de verdade em um Mac e em um Windows.

### 6. Público de fora do Brasil

- [ ] README em inglês como principal, e "standup" no lugar de "daily" na tradução.

### 7. Servidor MCP: o agente usa o painel

Depois do primeiro convite, como destaque da `v1.0`. O painel continua sem chave de API; quem traz o modelo é o agente que a pessoa já usa (Claude Code, Codex).

- [ ] 4 ou 5 ferramentas: ver o dia, criar tarefa, mudar o status, anotar na daily e ler o resumo da daily. Nenhuma apaga dados.
- [ ] O que o agente envia é validado, e a gravação dele respeita a versão, para não apagar o que a tela gravou.
- [ ] Desligado por padrão, com aviso: o que o agente lê do painel vai para o modelo que ele usa.
- [ ] Avaliação com uns 20 pedidos em linguagem natural, medindo se o agente escolhe a ferramenta certa.

Fora por enquanto: chat dentro do painel, resumo da daily com IA, conta na nuvem e integração com a API do Jira.

## Depois

### 1. Cidade que cresce

Cada dia com pelo menos um pomodoro conta, seguido ou não, e nada se perde. A lista fica em `NOVIDADES`, no `nekomachi/web/cena.js`.

- [x] 1 dia: lanternas; 2 dias: segundo gato; 3 dias: cerejeiras.
- [ ] 5 dias: barraquinha de lámen; 7: trem ao fundo; 10: neve; 15: roda-gigante; 20: balões; 30: fogos ao terminar um pomodoro. Só depois de aprovar o visual das três primeiras.

### 2. Visão da semana

- [ ] Mostra pomodoros por dia e tarefas concluídas por dia.
- [ ] Uma tarefa pode ser marcada para outro dia e aparece em Hoje quando ele chega.
- [ ] Tarefa pode ter prazo (opcional), com destaque quando estiver perto ou vencido.

O tempo por dia já é gravado em `porDia`, no `dados.json`.

### 3. Aviso de ausência

- [ ] Depois de um tempo sem usar o computador com o foco rodando, o painel pergunta se desconta esse tempo.

A conferir antes: como detectar a ausência no Linux, já que o navegador só enxerga a própria página ou pede permissão.

## Ajustes pequenos

- [ ] Pausa longa automática depois de 4 pomodoros (hoje é escolha manual).

## A conferir no uso

- [ ] Colar o fechamento do dia em um editor de notas e ver se a formatação sai certa.
- [ ] Adicionar tarefa pelo formulário, depois da correção do campo de minutos.
- [ ] Arrastar tarefa com o mouse.
- [ ] Som da música e notificação no fim do pomodoro.
- [ ] Notificação de uma mudança real em PR (só testada com mudanças simuladas).
- [ ] Marca "em execução" com uma sessão real do Codex (só testada com sessão simulada).

## Feitos

- **Daily mais enxuta (30/12):** a descrição da tarefa aparece em destaque, e dá para tirar um assunto sem mexer na tarefa.
- **Do PR ao deploy (27/12):** a tarefa mostra os PRs do card e se já estão em produção, com a versão.
- **Para a daily (23/12):** o que foi feito desde a última daily, resumido por card.
- **PRs que mudaram (23/12):** notificação e marca "Novo".
- **Fechamento do dia (23/12):** resumo do dia, com cópia em Markdown.
