# Backlog

Atualizado em 27/12/2026. Só script (sem IA) e dados locais. A ordem é sugestão.

## Próximos

### 1. Cidade que cresce

Cada dia com pelo menos um pomodoro conta, seguido ou não, e nada se perde. A lista fica em `NOVIDADES`, no `web/cena.js`.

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
- [ ] Rastreio de deploy em repositório que não publica por release do GitHub (hoje para em "mergeado").

## A conferir no uso

- [ ] Colar o fechamento do dia em um editor de notas e ver se a formatação sai certa.
- [ ] Adicionar tarefa pelo formulário, depois da correção do campo de minutos.
- [ ] Arrastar tarefa com o mouse.
- [ ] Som da música e notificação no fim do pomodoro.
- [ ] Notificação de uma mudança real em PR (só testada com mudanças simuladas).
- [ ] Marca "em execução" com uma sessão real do Codex (só testada com sessão simulada).

## Feitos

- **Do PR ao deploy (27/12):** a tarefa mostra os PRs do card e se já estão em produção, com a versão.
- **Para a daily (23/12):** o que foi feito desde a última daily, resumido por card.
- **PRs que mudaram (23/12):** notificação e marca "Novo".
- **Fechamento do dia (23/12):** resumo do dia, com cópia em Markdown.
