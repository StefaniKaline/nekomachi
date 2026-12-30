"""Nekomachi: painel local com PRs do GitHub (via gh), tarefas do dia e pomodoro."""

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from datetime import date, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

from . import rastreio, sessoes

PASTA = Path(__file__).resolve().parent
# Fora da pasta do código, para sobreviver a uma atualização ou se ela for apagada.
PASTA_USUARIO = Path(os.environ.get("LOCALAPPDATA") or os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share") / "nekomachi"
PORTA = int(os.environ.get("NEKOMACHI_PORTA", "7700"))
ARQUIVO_DADOS = Path(os.environ.get("NEKOMACHI_DADOS", PASTA_USUARIO / "dados.json"))
ARQUIVO_CONFIG = Path(os.environ.get("NEKOMACHI_CONFIG", PASTA_USUARIO / "config.json"))
VALIDADE_CACHE_SEG = 180
BACKUPS_GUARDADOS = 14

ESTATICOS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/estilo.css": ("estilo.css", "text/css; charset=utf-8"),
    "/fontes/VT323.ttf": ("fontes/VT323.ttf", "font/ttf"),
    "/fontes/PixelifySans.ttf": ("fontes/PixelifySans.ttf", "font/ttf"),
    **{f"/{nome}": (nome, "text/javascript; charset=utf-8")
       for nome in ("idioma.js", "demo.js", "logica.js", "cena.js", "app.js")},
}


DADOS_INICIAIS = {
    "versao": 0,
    "horasPorDia": 6,
    "tarefas": [],
    "pomodoro": {"fase": "foco", "restanteSeg": 1500, "inicioEm": None, "tarefaId": None},
    "focos": [],
}

CONSULTA = """
query($meus: String!, $revisar: String!) {
  meus: search(query: $meus, type: ISSUE, first: 50) { nodes { ...pr } }
  revisar: search(query: $revisar, type: ISSUE, first: 50) { nodes { ...pr } }
  # do time
}
fragment pr on PullRequest {
  number title url isDraft reviewDecision mergeable updatedAt
  author { login }
  repository { name }
  viewerLatestReview { state }
  commits(last: 1) { nodes { commit { oid statusCheckRollup { state } } } }
  latestOpinionatedReviews(first: 20) { nodes { state submittedAt author { login } } }
  reviewRequests(first: 50) { nodes { requestedReviewer { ... on User { login } } } }
  reviewThreads(first: 100) { nodes { isResolved } }
}
"""

CONSULTA_COM_TIME = CONSULTA.replace("$revisar: String!)", "$revisar: String!, $doTime: String!)").replace(
    "# do time", "doTime: search(query: $doTime, type: ISSUE, first: 50) { nodes { ...pr } }")

CONSULTA_REVISADOS = """
query($busca: String!, $nick: String!, $depois: String) {
  search(query: $busca, type: ISSUE, first: 100, after: $depois) {
    pageInfo { hasNextPage endCursor }
    nodes { ... on PullRequest {
      number title url author { login } repository { name }
      reviews(last: 50, author: $nick) { nodes { submittedAt state } }
    } }
  }
}
"""

CONSULTA_MEUS_RECENTES = """
query($busca: String!) {
  search(query: $busca, type: ISSUE, first: 100) {
    nodes { ... on PullRequest { number title url createdAt mergedAt repository { name } } }
  }
}
"""

trava_dados = threading.RLock()
trava_som = threading.Lock()
tocando = None
config = {"orgs": [], "github": True, "reviewsDoTime": None, "deploys": {}, "prefixos": [], "urlCard": None}
usuario = None
trava_prs = threading.Lock()
cache_prs = {"em": 0.0, "corpo": None}
trava_rastreio = threading.Lock()
cache_rastreio = {"em": 0.0, "cards": None, "corpo": None}


class SemGithub(RuntimeError):
    """O gh não está instalado ou não tem login; a tela mostra como conectar em vez do erro."""

    def __init__(self, codigo, mensagem):
        super().__init__(mensagem)
        self.codigo = codigo


class DadosCorrompidos(ValueError):
    codigo = "dados_corrompidos"

    def __init__(self):
        super().__init__("o arquivo de dados está corrompido")
        ultimo = max(backups_em(pasta_backups()), default=None)
        self.detalhes = {"arquivo": str(ARQUIVO_DADOS), "backup": str(ultimo) if ultimo else None}


def ler_config(caminho):
    """Lê e valida o config.json; sem arquivo, vale o padrão: todos os repositórios e nenhum card."""
    return validar_config(json.loads(caminho.read_text(encoding="utf-8-sig")) if caminho.exists() else {})


def validar_config(lido):
    if not isinstance(lido, dict):
        raise ValueError("o arquivo deve ser um objeto JSON")
    github, cards = lido.get("github", {}), lido.get("cards", {})
    if not isinstance(github, dict) or not isinstance(cards, dict):
        raise ValueError("github e cards devem ser objetos")
    orgs, prefixos, url = github.get("orgs", []), cards.get("prefixos", []), cards.get("url") or None
    ativo = github.get("ativo", True)
    deploys = github.get("deploys", {})
    # Sem a chave (None), valem só os pedidos diretos, e a tela oferece os do time.
    do_time = github.get("reviewsDoTime")
    if not isinstance(ativo, bool):
        raise ValueError("github.ativo deve ser true ou false")
    if do_time is not None and not isinstance(do_time, bool):
        raise ValueError("github.reviewsDoTime deve ser true ou false")
    for nome, lista, formato in (("github.orgs", orgs, r"[A-Za-z0-9-]+"), ("cards.prefixos", prefixos, r"[A-Za-z][A-Za-z0-9_]*")):
        if not isinstance(lista, list) or not all(isinstance(x, str) and re.fullmatch(formato, x) for x in lista):
            raise ValueError(f"{nome} deve ser uma lista de nomes simples")
    if not isinstance(deploys, dict) or not all(
            re.fullmatch(r"[A-Za-z0-9._-]+", repo) and isinstance(w, str) and w for repo, w in deploys.items()):
        raise ValueError("github.deploys deve ligar o nome do repositório ao nome do workflow")
    if url is not None and not (isinstance(url, str) and re.match(r"https?://", url) and "{card}" in url):
        raise ValueError("cards.url deve começar com http:// ou https:// e conter {card}")
    return {"orgs": orgs, "github": ativo, "reviewsDoTime": do_time, "deploys": deploys, "prefixos": prefixos, "urlCard": url}


def gravar_config(novo):
    """Valida, grava e passa a usar a configuração, sem precisar reiniciar."""
    validada = validar_config(novo)
    with trava_prs, trava_rastreio:
        escrever_json(ARQUIVO_CONFIG, novo)
        config.update(validada)
        cache_prs.update(em=0.0, corpo=None)
        cache_rastreio.update(em=0.0, cards=None, corpo=None)
    sessoes.esquecer()
    return config


def busca_prs(filtros):
    return " ".join([*(f"org:{org}" for org in config["orgs"]), "is:pr", filtros])


def quem_sou():
    """Usuário logado no gh."""
    global usuario
    if usuario is None:
        usuario = consultar_github("{ viewer { login } }")["viewer"]["login"]
    return usuario


def escrever_json(caminho, conteudo):
    """Escreve à parte e só depois troca, para uma queda não corromper o arquivo."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    temporario = caminho.with_suffix(".tmp")
    temporario.write_text(json.dumps(conteudo, ensure_ascii=False, indent=2), encoding="utf-8")
    temporario.replace(caminho)


def pasta_backups():
    return ARQUIVO_DADOS.parent / "backups"


def trazer_da_pasta_antiga(antiga):
    """Antes da 0.9, os arquivos ficavam na pasta do código. Copia o que ainda não existe no lugar novo e mantém o original."""
    for nome, destino in (("dados.json", ARQUIVO_DADOS), ("config.json", ARQUIVO_CONFIG)):
        origem = antiga / nome
        if destino != PASTA_USUARIO / nome or destino.exists() or not origem.exists():
            continue
        destino.parent.mkdir(parents=True, exist_ok=True)
        temporario = destino.with_suffix(".tmp")
        shutil.copyfile(origem, temporario)
        temporario.replace(destino)
        print(f"Copiei {origem} para {destino}. A partir de agora, vale a cópia.")


def backups_em(pasta):
    return sorted(pasta.glob("dados-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9].json"))


def fazer_backup():
    """Copia os dados antes da primeira gravação do dia; uma falha aqui não impede de salvar."""
    try:
        pasta = pasta_backups()
        copia = pasta / f"dados-{date.today().isoformat()}.json"
        if copia.exists() or not ARQUIVO_DADOS.exists():
            return
        pasta.mkdir(parents=True, exist_ok=True)
        temporario = copia.with_suffix(".tmp")
        shutil.copyfile(ARQUIVO_DADOS, temporario)
        temporario.replace(copia)
        for antigo in backups_em(pasta)[:-BACKUPS_GUARDADOS]:
            antigo.unlink()
    except OSError as erro:
        print(f"Não consegui fazer o backup dos dados: {erro}", file=sys.stderr)


def ler_dados():
    # No Windows, trocar o arquivo falha se alguém o estiver lendo; por isso a leitura também usa a trava.
    with trava_dados:
        if not ARQUIVO_DADOS.exists():
            return DADOS_INICIAIS
        texto = ARQUIVO_DADOS.read_bytes()
    try:
        dados = json.loads(texto.decode("utf-8"))
    except ValueError:
        raise DadosCorrompidos() from None
    if not isinstance(dados, dict) or "versao" not in dados:
        raise DadosCorrompidos()
    return dados


def gravar_dados(novos):
    """Grava se a versão recebida for a atual; devolve (gravou, dados atuais)."""
    with trava_dados:
        atuais = ler_dados()
        if novos.get("versao") != atuais["versao"]:
            return False, atuais
        novos["versao"] += 1
        fazer_backup()
        escrever_json(ARQUIVO_DADOS, novos)
        return True, novos


def simplificar(pr):
    commits = pr["commits"]["nodes"]
    ci = commits[0]["commit"]["statusCheckRollup"] if commits else None
    pedidos = [r for r in pr["latestOpinionatedReviews"]["nodes"] if r["state"] == "CHANGES_REQUESTED"]
    pendentes = {(r["requestedReviewer"] or {}).get("login") for r in pr["reviewRequests"]["nodes"]} - {None}
    return {
        "numero": pr["number"],
        "titulo": pr["title"],
        "url": pr["url"],
        "repo": pr["repository"]["name"],
        "autor": (pr["author"] or {}).get("login", "?"),
        "rascunho": pr["isDraft"],
        "revisao": pr["reviewDecision"],
        "conflito": pr["mergeable"] == "CONFLICTING",
        "mergeavel": pr["mergeable"] == "MERGEABLE",
        "ci": ci["state"] if ci else None,
        "commit": commits[0]["commit"]["oid"] if commits else None,
        "mudancasPedidasEm": max((r["submittedAt"] for r in pedidos), default=None),
        # O GitHub mantém CHANGES_REQUESTED até a nova revisão, mesmo com o review já pedido de novo.
        "revisaoRepedida": bool(pedidos) and all((r["author"] or {}).get("login") in pendentes for r in pedidos),
        "naoResolvidos": sum(not t["isResolved"] for t in pr["reviewThreads"]["nodes"]),
        "jaRevisei": pr["viewerLatestReview"] is not None,
        "atualizadoEm": pr["updatedAt"],
    }


def rodar_gh(*argumentos):
    gh = shutil.which("gh", path=os.pathsep.join([str(Path.home() / ".local/bin"), os.environ.get("PATH", "")]))
    if not gh:
        raise SemGithub("gh_ausente", "GitHub CLI (gh) não encontrado")
    saida = subprocess.run([gh, "api", *argumentos], capture_output=True, encoding="utf-8", timeout=40)
    # O gh sai com 4 quando não há login; com login vencido, o GitHub responde 401.
    if saida.returncode == 4 or "HTTP 401" in saida.stderr:
        raise SemGithub("gh_sem_login", "GitHub CLI (gh) sem login")
    if saida.returncode != 0:
        raise RuntimeError(saida.stderr.strip()[:300] or "gh falhou")
    return json.loads(saida.stdout)


def campos_gh(valores):
    return [parte for nome, valor in valores.items() for parte in ("-f", f"{nome}={valor}")]


def consultar_github(consulta, **variaveis):
    return rodar_gh("graphql", *campos_gh({"query": consulta, **variaveis}))["data"]


def ler_github(caminho, **parametros):
    return rodar_gh("-X", "GET", caminho, *campos_gh(parametros))


def revisados_em(dia):
    inicio = datetime.combine(date.fromisoformat(dia), datetime.min.time()).astimezone()
    return revisados_entre(inicio, inicio + timedelta(days=1))


def desde_a_daily(desde_ms):
    """O que o GitHub registrou desde a última daily: PRs revisados e PRs próprios abertos ou mergeados."""
    inicio = datetime.fromtimestamp(int(desde_ms) // 1000).astimezone()
    busca = busca_prs(f"author:{quem_sou()} updated:>={inicio.isoformat()}")
    meus = []
    for pr in consultar_github(CONSULTA_MEUS_RECENTES, busca=busca)["search"]["nodes"]:
        mergeado = pr["mergedAt"] and datetime.fromisoformat(pr["mergedAt"]) >= inicio
        if mergeado or datetime.fromisoformat(pr["createdAt"]) >= inicio:
            meus.append({"repo": pr["repository"]["name"], "numero": pr["number"], "titulo": pr["title"],
                         "url": pr["url"], "resultado": "mergeado" if mergeado else "aberto"})
    return {"meus": meus, "revisados": revisados_entre(inicio, datetime.now().astimezone() + timedelta(minutes=1))}


def revisados_entre(inicio, fim):
    """PRs de outras pessoas revisados no intervalo, com o último resultado dado nele."""
    nick = quem_sou()
    busca = busca_prs(f"reviewed-by:{nick} -author:{nick} "
                      f"updated:>={inicio.isoformat()} created:<{fim.isoformat(timespec='seconds')}")
    achados, pagina = [], {}
    while True:
        resultado = consultar_github(CONSULTA_REVISADOS, busca=busca, nick=nick, **pagina)["search"]
        for pr in resultado["nodes"]:
            do_dia = [r for r in pr["reviews"]["nodes"] if r["submittedAt"]
                      and inicio <= datetime.fromisoformat(r["submittedAt"]) < fim]
            if do_dia:
                ultimo = max(do_dia, key=lambda r: r["submittedAt"])
                achados.append({"repo": pr["repository"]["name"], "numero": pr["number"], "titulo": pr["title"],
                                "url": pr["url"], "autor": (pr["author"] or {}).get("login", "?"),
                                "resultado": ultimo["state"], "em": ultimo["submittedAt"]})
        if not resultado["pageInfo"]["hasNextPage"]:
            return sorted(achados, key=lambda p: p["em"])
        pagina = {"depois": resultado["pageInfo"]["endCursor"]}


def buscar_prs(forcar):
    with trava_prs:
        idade = time.time() - cache_prs["em"]
        if cache_prs["corpo"] and idade < (5 if forcar else VALIDADE_CACHE_SEG):
            return cache_prs["corpo"]
        # user-review-requested traz só os pedidos diretos; review-requested inclui os dos seus times.
        buscas = {"meus": busca_prs("is:open author:@me sort:updated-desc"),
                  "revisar": busca_prs("is:open user-review-requested:@me sort:updated-desc")}
        if config["reviewsDoTime"]:
            buscas["doTime"] = busca_prs("is:open review-requested:@me -author:@me sort:updated-desc")
        dados = consultar_github(CONSULTA_COM_TIME if config["reviewsDoTime"] else CONSULTA, **buscas)
        diretos = {p["url"] for p in dados["revisar"]["nodes"]}
        do_time = [p for p in dados.get("doTime", {"nodes": []})["nodes"] if p["url"] not in diretos]
        cache_prs["corpo"] = {
            "buscadoEm": int(time.time() * 1000),
            "meus": [simplificar(p) for p in dados["meus"]["nodes"]],
            "revisar": [simplificar(p) for p in dados["revisar"]["nodes"]] + [{**simplificar(p), "doTime": True} for p in do_time],
        }
        cache_prs["em"] = time.time()
        return cache_prs["corpo"]


def rastrear(cards, forcar):
    formato = "|".join(map(re.escape, config["prefixos"]))
    if not formato or not all(re.fullmatch(rf"(?:{formato})-\d+", card, re.I) for card in cards):
        raise ValueError("card inválido")
    with trava_rastreio:
        idade = time.time() - cache_rastreio["em"]
        if cache_rastreio["cards"] != cards or idade >= (5 if forcar else VALIDADE_CACHE_SEG):
            corpo = rastreio.listar(cards, config["deploys"], busca_prs, consultar_github, ler_github)
            cache_rastreio.update(em=time.time(), cards=cards, corpo=corpo)
        return cache_rastreio["corpo"]


def tocar_som(nome):
    """Toca pelo sistema quando o navegador bloqueia o som; não sobrepõe uma música à outra."""
    global tocando
    if nome not in ("foco", "pausa"):
        raise ValueError("som desconhecido")
    arquivo = str(PASTA / "sons" / f"{nome}.wav")
    if sys.platform == "win32":
        import winsound
        winsound.PlaySound(arquivo, winsound.SND_FILENAME | winsound.SND_ASYNC)
        return
    tocador = os.environ.get("NEKOMACHI_TOCADOR") or shutil.which("pw-play") or shutil.which("aplay") or shutil.which("afplay")
    if not tocador:
        raise RuntimeError("nenhum tocador de som encontrado")
    with trava_som:
        if tocando is None or tocando.poll() is not None:
            tocando = subprocess.Popen([tocador, arquivo],
                                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


class Servidor(ThreadingHTTPServer):
    # No Windows, reusar o endereço deixaria dois painéis abertos na mesma porta.
    allow_reuse_address = sys.platform != "win32"


class Painel(BaseHTTPRequestHandler):
    def responder(self, status, corpo, tipo="application/json; charset=utf-8"):
        if not isinstance(corpo, bytes):
            corpo = json.dumps(corpo, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(corpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(corpo)

    def host_local(self):
        """Recusa outro Host, para um site externo não alcançar o painel por DNS."""
        if self.headers.get("Host") in (f"localhost:{PORTA}", f"127.0.0.1:{PORTA}"):
            return True
        self.responder(403, {"erro": "host recusado"})
        return False

    def do_GET(self):
        if not self.host_local():
            return
        caminho, _, parametros = self.path.partition("?")
        try:
            if caminho in ESTATICOS:
                nome, tipo = ESTATICOS[caminho]
                self.responder(200, (PASTA / "web" / nome).read_bytes(), tipo)
            elif caminho == "/api/dados":
                self.responder(200, ler_dados())
            elif caminho == "/api/config":
                self.responder(200, config)
            elif caminho == "/api/sessoes":
                self.responder(200, sessoes.listar(config["prefixos"]))
            elif caminho == "/api/prs":
                self.responder(200, buscar_prs("forcar=1" in parametros))
            elif caminho == "/api/rastreio":
                self.responder(200, rastrear(parse_qs(parametros)["cards"][0].split(","), "forcar=1" in parametros))
            elif caminho == "/api/revisados":
                self.responder(200, revisados_em(parse_qs(parametros)["dia"][0]))
            elif caminho == "/api/daily":
                self.responder(200, desde_a_daily(parse_qs(parametros)["desde"][0]))
            else:
                self.responder(404, {"erro": "não encontrado"})
        except (RuntimeError, OSError, ValueError, KeyError, TypeError, subprocess.TimeoutExpired) as erro:
            self.responder(502, {"erro": str(erro), "codigo": getattr(erro, "codigo", None), **getattr(erro, "detalhes", {})})

    def do_POST(self):
        if not self.host_local():
            return
        caminho, _, parametros = self.path.partition("?")
        if caminho != "/api/tocar" or self.headers.get("Content-Type") != "application/json":
            self.responder(400, {"erro": "pedido inválido"})
            return
        try:
            tocar_som(parse_qs(parametros)["som"][0])
            self.responder(200, {"ok": True})
        except (KeyError, ValueError, RuntimeError, OSError) as erro:
            self.responder(502, {"erro": str(erro)})

    def do_PUT(self):
        if not self.host_local():
            return
        if self.path not in ("/api/dados", "/api/config") or self.headers.get("Content-Type") != "application/json":
            self.responder(400, {"erro": "pedido inválido"})
            return
        try:
            novos = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            if self.path == "/api/config":
                self.responder(200, gravar_config(novos))
                return
            if not isinstance(novos, dict) or not isinstance(novos.get("tarefas"), list) or "pomodoro" not in novos:
                raise ValueError("formato inválido")
            gravou, dados = gravar_dados(novos)
            self.responder(200 if gravou else 409, dados)
        except ValueError as erro:
            self.responder(400, {"erro": str(erro), "codigo": getattr(erro, "codigo", None), **getattr(erro, "detalhes", {})})
        except OSError as erro:
            self.responder(500, {"erro": str(erro)})

    def log_message(self, *_):
        pass


def main():
    endereco = f"http://localhost:{PORTA}"
    try:
        servidor = Servidor(("127.0.0.1", PORTA), Painel)
    except OSError as erro:
        sys.exit(f"Não consegui abrir a porta {PORTA} ({erro}). O Nekomachi já está aberto em {endereco}?")
    # Só depois de abrir a porta: assim nenhum painel antigo ainda está gravando no lugar de antes.
    try:
        trazer_da_pasta_antiga(PASTA.parent)
        config.update(ler_config(ARQUIVO_CONFIG))
    except (OSError, ValueError) as erro:
        sys.exit(f"Erro em {ARQUIVO_CONFIG}: {erro}")
    print(f"Nekomachi em {endereco} (Ctrl+C para fechar)\nSeus dados: {ARQUIVO_DADOS}", flush=True)
    if "--sem-navegador" not in sys.argv:
        webbrowser.open(endereco)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print()

