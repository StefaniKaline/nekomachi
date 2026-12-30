# Nekomachi 猫町

**Uma cidade em pixel art para o seu dia de dev.** [Ver a demo](https://stefanikaline.github.io/nekomachi/?lang=pt) · [Read in English](README.en.md)

![A cidade à noite com o pomodoro rodando e, embaixo, um card que passa de esperando deploy para em PROD](docs/nekomachi.gif)

Nekomachi (*cidade dos gatos*, em japonês) é um painel local para devs. Cada tarefa é um quarteirão, as janelas acendem conforme você trabalha, e um gato patrulha os telhados durante o foco e dorme na pausa.

## Funcionalidades

**Tarefas e foco**

- **Tarefas de hoje e para depois**, com estimativa, tempo gasto e ordem que você arrasta. A meta de horas mostra quanto do dia ainda está livre.
- **Pomodoro** ligado a uma tarefa ou livre, com duração à sua escolha, música no foco e aviso no fim.
- **Cidade que cresce:** lanternas, um segundo gato e cerejeiras chegam nos primeiros dias de foco.

**Pull requests e cards**

- **PRs para revisar**, os pedidos feitos diretamente a você e, se quiser, os feitos aos seus times, e **os seus PRs**, com CI, conflitos e comentários não resolvidos. Ele avisa quando algo muda.
- **Do PR ao deploy:** a tarefa com card mostra se os seus PRs estão abertos, mergeados ou em produção, e em qual versão. Se a tarefa tiver só o código do card, o nome vem do título do PR.
- **Agentes de código:** a tarefa com sessão recente do Claude Code ou do Codex aparece em execução.

**Resumos**

- **Para a daily:** tarefas, PRs, revisões e anotações desde a última, agrupados por card. A descrição da tarefa aparece em destaque, e o que não precisa ser dito sai com um clique.
- **Fechamento do dia:** o que foi concluído, revisado e continua aberto, para copiar em Markdown.

**Aparência**

- Temas Tokyo Night e Dracula.

A interface tem português e inglês.

## Ver a demo

[Abra a demo no navegador](https://stefanikaline.github.io/nekomachi/?lang=pt), sem instalar nada. Ela usa dados fictícios e não salva o que você mudar no painel.

## Usar

Precisa de Python 3.11 ou mais novo. Com o [uv](https://docs.astral.sh/uv/), um comando baixa e abre:

```bash
uvx --from git+https://github.com/StefaniKaline/nekomachi nekomachi
```

Para deixar instalado, use o [pipx](https://pipx.pypa.io) e depois rode `nekomachi`:

```bash
pipx install git+https://github.com/StefaniKaline/nekomachi
```

Ou direto do código, sem instalar nada:

```bash
git clone https://github.com/StefaniKaline/nekomachi.git
cd nekomachi
python3 nekomachi.py
```

Ele abre `http://localhost:7700` e mostra os primeiros passos. Para os pull requests, instale o [GitHub CLI](https://cli.github.com) e rode `gh auth login`. Dá para usar sem GitHub.

## Configurar

Opcional. O botão **Configurar** salva no `config.json`, na mesma pasta dos dados, e vale na hora. Se preferir editar o arquivo, copie o `config.example.json` para lá e reinicie:

| Chave | O que faz | Sem ela |
|---|---|---|
| `github.ativo` | `false` esconde tudo sobre PRs | `true` |
| `github.reviewsDoTime` | `true` mostra também os reviews pedidos aos seus times | Só os pedidos diretos |
| `github.orgs` | Busca só PRs dessas organizações | Todos os repositórios a que você tem acesso |
| `github.deploys` | Liga o repositório ao nome do workflow que publica em produção a cada release, como `{"loja": "Deploy"}` | O card para em "mergeado" |
| `cards.prefixos` | Prefixos dos cards, como `PROJ` em `PROJ-123` | Nenhum card é reconhecido e nenhuma sessão de agente é lida |
| `cards.url` | Endereço do card, com `{card}` no lugar do código | Cards sem link |

## Privacidade

- As tarefas ficam no `dados.json`, na sua máquina, em `~/.local/share/nekomachi` (no Windows, `%LOCALAPPDATA%\nekomachi`). Quem usava uma versão que gravava na pasta do código tem os arquivos copiados na primeira vez. Não há conta nem telemetria.
- Uma vez por dia, antes de gravar, ele copia esse arquivo para a subpasta `backups` e guarda as 14 cópias mais recentes. Para restaurar, feche o Nekomachi e ponha a cópia no lugar do `dados.json`.
- O servidor só atende em `127.0.0.1` e recusa pedidos para outro host.
- O GitHub é consultado com o seu login do `gh`, só para leitura.
- Com `cards.prefixos` preenchido, ele lê os arquivos locais das sessões do Claude Code e do Codex da última hora, para saber de qual card cada uma trata. Nada deles é enviado.

## Como funciona

Um servidor em Python só com a biblioteca padrão e uma página em JavaScript puro, sem etapa de build.

| Arquivo | Papel |
|---|---|
| `nekomachi/servidor.py` | Servidor, arquivo de dados e consultas ao GitHub |
| `nekomachi/sessoes.py` | Lê as sessões dos agentes, só as linhas novas desde a última leitura |
| `nekomachi/rastreio.py` | Acompanha os PRs de cada card até a release |
| `nekomachi/web/cena.js` | Desenha a cidade em um canvas |
| `nekomachi/web/app.js` | Painel, pomodoro, PRs e daily |
| `nekomachi/web/logica.js` | Regras sem tela nem rede |
| `nekomachi/web/idioma.js` | Traduções |
| `nekomachi/web/demo.js` | Dados fictícios da demo |

Algumas decisões:

- **Uma aba não apaga o que a outra gravou.** Cada gravação leva uma versão; a antiga é recusada e a aba recarrega.
- **Uma queda não corrompe os dados.** O arquivo é escrito à parte e só depois trocado.
- **O relógio não atrasa em segundo plano.** O timer roda em um worker, e o tempo é contado pela hora de início.
- **"Em PROD" exige prova.** O commit do merge precisa estar em uma release cujo workflow terminou bem. A tarefa nunca é concluída sozinha.
- **Movimento reduzido é respeitado.** A cena fica parada se o sistema pedir.

## Testes

```bash
python3 -m unittest discover tests
node --test tests/logica.test.mjs
```

## Limites

O rastreio procura o card na branch ou no título dos seus PRs, só entende deploy feito por release do GitHub e não percebe rollback.

A instalação e o servidor são testados a cada mudança no Linux, no macOS e no Windows. A tela, por enquanto, só foi conferida no Linux com Chrome.

Travou em algo? [Conte aqui](https://github.com/StefaniKaline/nekomachi/issues/new?template=problema.yml).

## Licença

[MIT](LICENSE). As fontes [VT323](nekomachi/web/fontes/VT323-OFL.txt) e [Pixelify Sans](nekomachi/web/fontes/PixelifySans-OFL.txt) usam a SIL Open Font License. A música do foco é um arranjo próprio de *Korobeiniki*, canção popular russa do século XIX em domínio público.
