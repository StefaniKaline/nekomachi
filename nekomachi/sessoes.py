"""Sessões recentes do Claude Code e do Codex, lidas dos arquivos locais (só leitura)."""

import json
import os
import re
import sqlite3
import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path

CLAUDE = Path(os.environ.get("NEKOMACHI_CLAUDE", Path.home() / ".claude/projects"))
CODEX = Path(os.environ.get("NEKOMACHI_CODEX", Path.home() / ".codex"))
JANELA_SEG = 60 * 60
ULTIMOS_COMANDOS = 60

NUNCA = re.compile(r"(?!)")
card_no_titulo = card_em_uso = NUNCA

trava = threading.Lock()
lidas = {}


def configurar(prefixos):
    global card_no_titulo, card_em_uso
    nomes = "|".join(map(re.escape, prefixos))
    card_no_titulo = re.compile(rf"\b((?:{nomes})-\d+)", re.I) if prefixos else NUNCA
    # Só pasta ou branch do card (PROJ-123-descricao): citar o card não significa trabalhar nele.
    card_em_uso = re.compile(rf"\b((?:{nomes})-\d+)-[a-z]", re.I) if prefixos else NUNCA


def esquecer():
    """Com outros prefixos, os comandos já lidos precisam ser lidos de novo."""
    with trava:
        lidas.clear()


def nova_leitura():
    return {"posicao": 0, "titulo": None, "tituloManual": None, "ultimo": 0.0,
            "auxiliar": False, "id": None, "comandos": deque(maxlen=ULTIMOS_COMANDOS)}


def anotar_comando(leitura, entrada):
    texto = json.dumps(entrada, ensure_ascii=False)
    leitura["comandos"].append({card.upper() for card in card_em_uso.findall(texto)})


def linha_claude(leitura, d):
    leitura["titulo"] = d.get("aiTitle") or leitura["titulo"]
    leitura["tituloManual"] = d.get("customTitle") or leitura["tituloManual"]
    if d.get("type") != "assistant":
        return d.get("type") == "user"
    conteudo = (d.get("message") or {}).get("content")
    for bloco in conteudo if isinstance(conteudo, list) else []:
        if bloco.get("type") == "tool_use":
            anotar_comando(leitura, bloco.get("input"))
    return True


def linha_codex(leitura, d):
    dados = d.get("payload") or {}
    if d.get("type") == "session_meta":
        leitura["id"] = dados.get("id")
        leitura["auxiliar"] = isinstance(dados.get("source"), dict)
    elif dados.get("type") in ("custom_tool_call", "function_call"):
        anotar_comando(leitura, dados.get("input") or dados.get("arguments"))
    return d.get("type") in ("response_item", "event_msg")


def ler_arquivo(caminho, tratar):
    """Lê só o que entrou no arquivo desde a última vez."""
    leitura = lidas.setdefault(caminho, nova_leitura())
    if caminho.stat().st_size < leitura["posicao"]:
        leitura = lidas[caminho] = nova_leitura()
    with caminho.open("rb") as arquivo:
        arquivo.seek(leitura["posicao"])
        for linha in arquivo:
            if not linha.endswith(b"\n"):
                break
            leitura["posicao"] += len(linha)
            try:
                d = json.loads(linha)
                if tratar(leitura, d) and d.get("timestamp"):
                    leitura["ultimo"] = datetime.fromisoformat(d["timestamp"]).timestamp()
            except (ValueError, AttributeError, TypeError):
                continue
    return leitura


def card_da(leitura, titulo):
    """Card do título; sem ele, o que domina os últimos comandos. Na dúvida, None."""
    no_titulo = card_no_titulo.search(titulo or "")
    if no_titulo:
        return no_titulo[1].upper()
    contagem = {}
    for cards in leitura["comandos"]:
        for n in cards:
            contagem[n] = contagem.get(n, 0) + 1
    ordem = sorted(contagem.items(), key=lambda item: -item[1])
    if not ordem or ordem[0][1] < 3 or (len(ordem) > 1 and ordem[0][1] < 2 * ordem[1][1]):
        return None
    return ordem[0][0]


def titulos_codex():
    banco = CODEX / "state_5.sqlite"
    if not banco.exists():
        return {}
    try:
        conexao = sqlite3.connect(f"{banco.as_uri()}?mode=ro", uri=True, timeout=1)
        try:
            return dict(conexao.execute(
                "select id, coalesce(name, title) from threads order by updated_at desc limit 50"))
        finally:
            conexao.close()
    except sqlite3.Error:
        return {}


def recentes(raiz, padrao, limite):
    for caminho in raiz.glob(padrao):
        try:
            if caminho.stat().st_mtime >= limite:
                yield caminho
        except OSError:
            continue


def listar(prefixos):
    """Sem prefixo de card não há o que ligar às tarefas, então nenhum arquivo é lido."""
    if not prefixos:
        return []
    configurar(prefixos)
    limite = time.time() - JANELA_SEG
    achadas = []
    with trava:
        for caminho in recentes(CLAUDE, "*/*.jsonl", limite):
            leitura = ler_arquivo(caminho, linha_claude)
            achadas.append(("Claude", caminho.stem, leitura, leitura["tituloManual"] or leitura["titulo"]))
        do_codex = [ler_arquivo(c, linha_codex) for c in recentes(CODEX, "sessions/*/*/*/*.jsonl", limite)]
        titulos = titulos_codex() if do_codex else {}
        achadas += [("Codex", x["id"], x, titulos.get(x["id"])) for x in do_codex if not x["auxiliar"]]
        sessoes = [{
            "id": id_,
            "ferramenta": ferramenta,
            "titulo": (titulo or "Sessão sem título").strip()[:120],
            "card": card_da(leitura, titulo),
            "ultimoEm": int(leitura["ultimo"] * 1000),
        } for ferramenta, id_, leitura, titulo in achadas if leitura["ultimo"] >= limite]
    return sorted(sessoes, key=lambda s: -s["ultimoEm"])
