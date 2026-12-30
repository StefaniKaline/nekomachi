"""Abre o comando `nekomachi` já instalado, com uma pasta de usuário vazia, e confere página, dados e porta ocupada."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import Request, urlopen

PORTA = "7799"
BASE = f"http://localhost:{PORTA}"


def pedir(caminho, corpo=None):
    dados = json.dumps(corpo).encode() if corpo is not None else None
    pedido = Request(BASE + caminho, dados, {"Content-Type": "application/json"}, method="PUT" if dados else "GET")
    with urlopen(pedido, timeout=5) as resposta:
        return resposta.read()


def esperar(processo):
    for _ in range(60):
        try:
            return pedir("/")
        except OSError:
            if processo.poll() is not None:
                sys.exit(f"fechou sozinho com {processo.returncode}")
            time.sleep(0.25)
    sys.exit("não abriu em 15 s")


comando = [sys.argv[1] if len(sys.argv) > 1 else shutil.which("nekomachi") or sys.exit("comando nekomachi não encontrado"), "--sem-navegador"]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as pasta:
    ambiente = {k: v for k, v in os.environ.items() if not k.startswith("NEKOMACHI_")}
    ambiente |= {"NEKOMACHI_PORTA": PORTA, "XDG_DATA_HOME": pasta, "LOCALAPPDATA": pasta}
    processo = subprocess.Popen(comando, env=ambiente)
    try:
        assert "Nekomachi" in esperar(processo).decode()
        assert pedir("/app.js") and pedir("/fontes/VT323.ttf")
        dados = json.loads(pedir("/api/dados"))
        for titulo in ("Revisão às 9h", "Segunda gravação"):
            dados = json.loads(pedir("/api/dados", {**dados, "tarefas": [{"titulo": titulo}]}))
        gravado = json.loads((Path(pasta) / "nekomachi" / "dados.json").read_text(encoding="utf-8"))
        assert gravado["tarefas"][0]["titulo"] == "Segunda gravação"
        [copia] = (Path(pasta) / "nekomachi" / "backups").glob("dados-*.json")
        assert "Revisão às 9h" in copia.read_text(encoding="utf-8")
        pedir("/api/config", {"cards": {"prefixos": ["PROJ"]}})
        assert (Path(pasta) / "nekomachi" / "config.json").exists()
        segundo = subprocess.run(comando, env=ambiente, capture_output=True, timeout=15)
        assert segundo.returncode == 1, "a segunda cópia abriu na mesma porta"
    finally:
        processo.terminate()
        processo.wait(10)
print("instalação ok")
