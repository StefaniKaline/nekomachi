# Nekomachi 猫町

**A pixel city for your dev day.** [Try the demo](https://stefanikaline.github.io/nekomachi/?lang=en) · [Leia em português](README.md)

![The city at night with a pomodoro running and, below, a card going from waiting for deploy to in production](docs/nekomachi.en.gif)

Nekomachi (*cat town* in Japanese) is a local board for developers. Each task is a city block, its windows light up as you work, and a cat patrols the roofs while you focus and naps on your breaks.

## Features

**Tasks and focus**

- **Tasks for today and for later**, with estimates, time spent and an order you set by dragging. The daily goal shows how much of the day is still free.
- **Pomodoro** tied to a task or free, with the length you choose, music while you focus and an alert at the end.
- **A city that grows:** lanterns, a second cat and cherry trees arrive with your first days of focus.

**Pull requests and cards**

- **PRs to review**, the ones that ask for you directly and, if you want, the ones that ask your teams, and **your own PRs** with CI, conflicts and unresolved comments. It notifies you when something changes.
- **From PR to deploy:** tasks with a card show whether your PRs are open, merged or in production, and in which version. If a task has only the card key, its name comes from the PR title.
- **Coding agents:** tasks with a recent Claude Code or Codex session are marked as running.

**Summaries**

- **Daily notes:** tasks, PRs, reviews and notes since the last daily, grouped by card. A task's description is highlighted, and one click removes what you don't need to mention.
- **Day wrap-up:** what you finished, reviewed and left open, ready to copy as Markdown.

**Looks**

- Tokyo Night and Dracula themes.

The interface is available in English and Portuguese.

## Try the demo

[Open the demo in your browser](https://stefanikaline.github.io/nekomachi/?lang=en), with nothing to install. It uses made-up data and saves none of your changes to the board.

## Run it

You need Python 3.11 or newer. With [uv](https://docs.astral.sh/uv/), one command downloads and opens it:

```bash
uvx --from git+https://github.com/StefaniKaline/nekomachi nekomachi
```

To keep it installed, use [pipx](https://pipx.pypa.io) and then run `nekomachi`:

```bash
pipx install git+https://github.com/StefaniKaline/nekomachi
```

Or straight from the code, with nothing to install:

```bash
git clone https://github.com/StefaniKaline/nekomachi.git
cd nekomachi
python3 nekomachi.py
```

It opens `http://localhost:7700` and shows the first steps. For the pull requests, install the [GitHub CLI](https://cli.github.com) and run `gh auth login`. It also works without GitHub.

## Configure

Optional. The **Settings** button saves to `config.json`, next to your data, and applies right away. To edit the file yourself, copy `config.example.json` there and restart:

| Key | What it does | Without it |
|---|---|---|
| `github.ativo` | `false` hides everything about PRs | `true` |
| `github.reviewsDoTime` | `true` also shows reviews requested from your teams | Only direct requests |
| `github.orgs` | Only looks at PRs from these organizations | All the repositories you can access |
| `github.deploys` | Maps a repository to the workflow that ships each release to production, such as `{"shop": "Deploy"}` | Cards stop at "merged" |
| `cards.prefixos` | Issue prefixes, such as `PROJ` for `PROJ-123` | No card detection, and no agent session is read |
| `cards.url` | Issue address, with `{card}` where the key goes | Cards have no link |

## Privacy

- Your tasks stay in `dados.json`, on your machine, under `~/.local/share/nekomachi` (on Windows, `%LOCALAPPDATA%\nekomachi`). If you used a version that saved to the code folder, your files are copied over the first time. There is no account and no telemetry.
- Once a day, before saving, it copies that file to the `backups` subfolder and keeps the 14 latest copies. To restore one, close Nekomachi and put the copy in place of `dados.json`.
- The server only listens on `127.0.0.1` and rejects requests for any other host.
- GitHub is queried through your own `gh` login, and only to read.
- With `cards.prefixos` set, it reads local Claude Code and Codex session files from the last hour to find which card each one is about. Nothing from them is sent anywhere.

## How it works

A Python server using only the standard library, and a page in plain JavaScript with no build step. The code and its comments are in Portuguese.

| File | Role |
|---|---|
| `nekomachi/servidor.py` | Server, data file and GitHub queries |
| `nekomachi/sessoes.py` | Reads agent sessions, only the lines added since the last read |
| `nekomachi/rastreio.py` | Follows each card's PRs up to the release |
| `nekomachi/web/cena.js` | Draws the city on a canvas |
| `nekomachi/web/app.js` | Board, pomodoro, PRs and daily |
| `nekomachi/web/logica.js` | Rules with no screen or network |
| `nekomachi/web/idioma.js` | Translations |
| `nekomachi/web/demo.js` | Made-up data for the demo |

Some decisions:

- **Two tabs never overwrite each other.** Every save carries a version; an old one is refused and the tab reloads.
- **A crash does not corrupt the data.** The file is written aside and then swapped in.
- **The clock does not drift in background tabs.** The timer runs in a worker, and elapsed time comes from the start time.
- **"In production" needs proof.** The merge commit must be in a release whose workflow succeeded. Tasks are never completed for you.
- **Reduced motion is respected.** The scene stands still if your system asks for it.

## Tests

```bash
python3 -m unittest discover tests
node --test tests/logica.test.mjs
```

## Limits

Tracking looks for the card in the branch or title of your own PRs, only understands deploys made by GitHub releases, and does not notice rollbacks.

Installation and the server are tested on Linux, macOS and Windows on every change. The page itself has only been checked on Linux with Chrome so far.

Stuck on something? [Tell me here](https://github.com/StefaniKaline/nekomachi/issues/new?template=problema.yml).

## License

[MIT](LICENSE). The fonts [VT323](nekomachi/web/fontes/VT323-OFL.txt) and [Pixelify Sans](nekomachi/web/fontes/PixelifySans-OFL.txt) use the SIL Open Font License. The focus tune is an original arrangement of *Korobeiniki*, a 19th-century Russian folk song in the public domain.
