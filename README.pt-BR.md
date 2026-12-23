# Nekomachi 猫町

**Uma cidade em pixel art para o seu dia de dev.** [Read in English](README.md)

![A cidade à noite: prédios com janelas acesas, um gato no telhado e o relógio do pomodoro](docs/nekomachi.gif)

Nekomachi (*cidade dos gatos*, em japonês) é um painel local para devs. Cada tarefa é um quarteirão, as janelas acendem conforme você trabalha, e um gato patrulha os telhados durante o foco e dorme na pausa.

Por trás da cena, ele junta o que ajuda a decidir o que fazer agora:

- **Tarefas e pomodoro**, com estimativa e tempo gasto por tarefa.
- **Pull requests** que pedem a sua revisão diretamente, e os seus PRs com CI, conflitos e comentários não resolvidos. Ele avisa quando algo muda.
- **Resumo para a daily**, com tarefas, PRs e revisões desde a última.
- **Fechamento do dia**, para copiar em Markdown.
- **Agentes de código:** a tarefa com sessão ativa do Claude Code ou do Codex aparece em execução.
- **Novidades:** lanternas, um segundo gato e cerejeiras chegam nos primeiros dias de foco.

A interface tem português e inglês.

## Ver a demo

Abra `web/index.html` no navegador. Ela usa dados fictícios e não salva o que você mudar no painel.

## Usar

Precisa de Python 3.11 ou mais novo. Não há pacotes para instalar.

```bash
python3 nekomachi.py
```

Ele abre `http://localhost:7700`. Para os pull requests, instale o [GitHub CLI](https://cli.github.com) e rode `gh auth login`.

## Configurar

Opcional. Copie `config.example.json` para `config.json`, edite e reinicie:

| Chave | O que faz | Sem ela |
|---|---|---|
| `github.ativo` | `false` esconde tudo sobre PRs | `true` |
| `github.orgs` | Busca só PRs dessas organizações | Todos os repositórios a que você tem acesso |
| `cards.prefixos` | Prefixos dos cards, como `PROJ` em `PROJ-123` | Nenhum card é reconhecido e nenhuma sessão de agente é lida |
| `cards.url` | Endereço do card, com `{card}` no lugar do código | Cards sem link |

## Privacidade

- As tarefas ficam no `dados.json`, na sua máquina. Não há conta nem telemetria.
- O servidor só atende em `127.0.0.1` e recusa pedidos para outro host.
- O GitHub é consultado com o seu login do `gh`, só para leitura.
- Com `cards.prefixos` preenchido, ele lê os arquivos locais das sessões do Claude Code e do Codex da última hora, para saber de qual card cada uma trata. Nada deles é enviado.

## Como funciona

Um servidor em Python só com a biblioteca padrão e uma página em JavaScript puro, sem etapa de build.

| Arquivo | Papel |
|---|---|
| `nekomachi.py` | Servidor, arquivo de dados e consultas ao GitHub |
| `sessoes.py` | Lê as sessões dos agentes, só as linhas novas desde a última leitura |
| `web/cena.js` | Desenha a cidade em um canvas |
| `web/app.js` | Painel, pomodoro, PRs e daily |
| `web/logica.js` | Regras sem tela nem rede |
| `web/idioma.js` | Traduções |
| `web/demo.js` | Dados fictícios da demo |

Algumas decisões:

- **Uma aba não apaga o que a outra gravou.** Cada gravação leva uma versão; a antiga é recusada e a aba recarrega.
- **Uma queda não corrompe os dados.** O arquivo é escrito à parte e só depois trocado.
- **O relógio não atrasa em segundo plano.** O timer roda em um worker, e o tempo é contado pela hora de início.
- **Movimento reduzido é respeitado.** A cena fica parada se o sistema pedir.

## Testes

```bash
python3 -m unittest discover tests
node --test tests/logica.test.mjs
```

## Limites

Por enquanto, só foi testado no Linux com Chrome. Quando o navegador bloqueia o som, a alternativa usa `pw-play` ou `aplay`, que são do Linux.

## Licença

[MIT](LICENSE). As fontes [VT323](web/fontes/VT323-OFL.txt) e [Pixelify Sans](web/fontes/PixelifySans-OFL.txt) usam a SIL Open Font License. A música do foco é um arranjo próprio de *Korobeiniki*, canção popular russa do século XIX em domínio público.
