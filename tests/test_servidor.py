import json
import sys
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import nekomachi
import sessoes


class ComPasta(unittest.TestCase):
    def setUp(self):
        pasta = tempfile.TemporaryDirectory()
        self.addCleanup(pasta.cleanup)
        self.pasta = Path(pasta.name)


class Config(ComPasta):
    def ler(self, conteudo):
        caminho = self.pasta / "config.json"
        caminho.write_text(json.dumps(conteudo), encoding="utf-8")
        return nekomachi.ler_config(caminho)

    def test_sem_arquivo_usa_o_padrao(self):
        self.assertEqual(nekomachi.ler_config(self.pasta / "nada.json"),
                         {"orgs": [], "github": True, "prefixos": [], "urlCard": None})

    def test_exemplo_do_repositorio_e_valido(self):
        nekomachi.ler_config(nekomachi.PASTA / "config.example.json")

    def test_recusa_valores_invalidos(self):
        for ruim in ({"github": {"orgs": ["a b"]}}, {"github": {"orgs": "acme"}}, {"github": {"ativo": "false"}},
                     {"cards": {"prefixos": ["A|B"]}}, {"cards": {"url": "javascript:alert(1)//{card}"}},
                     {"cards": {"url": "https://example.com/"}}, []):
            with self.subTest(ruim), self.assertRaises(ValueError):
                self.ler(ruim)

    def test_busca_com_e_sem_org(self):
        with mock.patch.dict(nekomachi.config, orgs=[]):
            self.assertEqual(nekomachi.busca_prs("is:open"), "is:pr is:open")
        with mock.patch.dict(nekomachi.config, orgs=["a", "b"]):
            self.assertEqual(nekomachi.busca_prs("is:open"), "org:a org:b is:pr is:open")


class Dados(ComPasta):
    def test_versao_antiga_nao_apaga_a_nova(self):
        with mock.patch.object(nekomachi, "ARQUIVO_DADOS", self.pasta / "dados.json"):
            base = {"versao": 0, "tarefas": [], "pomodoro": {}}
            self.assertTrue(nekomachi.gravar_dados({**base, "marca": "primeira"})[0])
            gravou, atuais = nekomachi.gravar_dados({**base, "marca": "atrasada"})
            self.assertFalse(gravou)
            self.assertEqual((atuais["versao"], atuais["marca"]), (1, "primeira"))


class Servidor(ComPasta):
    def setUp(self):
        super().setUp()
        servidor = ThreadingHTTPServer(("127.0.0.1", 0), nekomachi.Painel)
        self.porta = servidor.server_address[1]
        for alvo, valor in (("PORTA", self.porta), ("ARQUIVO_DADOS", self.pasta / "dados.json")):
            troca = mock.patch.object(nekomachi, alvo, valor)
            troca.start()
            self.addCleanup(troca.stop)
        threading.Thread(target=servidor.serve_forever, daemon=True).start()
        self.addCleanup(servidor.server_close)
        self.addCleanup(servidor.shutdown)

    def pedir(self, metodo, caminho, corpo=None, **cabecalhos):
        conexao = HTTPConnection("127.0.0.1", self.porta, timeout=5)
        self.addCleanup(conexao.close)
        conexao.request(metodo, caminho, corpo, cabecalhos)
        resposta = conexao.getresponse()
        return resposta.status, resposta.read()

    def test_recusa_outro_host(self):
        self.assertEqual(self.pedir("GET", "/api/dados", Host="site.example")[0], 403)

    def test_gravar_exige_json(self):
        self.assertEqual(self.pedir("PUT", "/api/dados", "{}", **{"Content-Type": "text/plain"})[0], 400)

    def test_entrega_todos_os_arquivos_da_pagina(self):
        for caminho in nekomachi.ESTATICOS:
            with self.subTest(caminho):
                self.assertEqual(self.pedir("GET", caminho)[0], 200)

    def test_nao_entrega_arquivo_fora_da_lista(self):
        for caminho in ("/config.json", "/dados.json", "/../nekomachi.py"):
            with self.subTest(caminho):
                self.assertEqual(self.pedir("GET", caminho)[0], 404)


class Sessoes(ComPasta):
    def setUp(self):
        super().setUp()
        sessoes.configurar(["PROJ", "OPS"])

    def test_card_vem_do_titulo(self):
        self.assertEqual(sessoes.card_da(sessoes.nova_leitura(), "ajustes no proj-12"), "PROJ-12")

    def test_card_vem_dos_comandos_quando_um_domina(self):
        leitura = sessoes.nova_leitura()
        for _ in range(3):
            sessoes.anotar_comando(leitura, {"cmd": "git switch PROJ-7-busca"})
        self.assertEqual(sessoes.card_da(leitura, None), "PROJ-7")
        for _ in range(2):
            sessoes.anotar_comando(leitura, {"cmd": "git switch OPS-7-outro"})
        self.assertIsNone(sessoes.card_da(leitura, None))

    def test_sem_prefixo_nao_le_nada(self):
        with mock.patch.object(sessoes, "recentes", side_effect=AssertionError("leu arquivos")):
            self.assertEqual(sessoes.listar([]), [])

    def test_le_so_o_que_entrou_e_espera_a_linha_completa(self):
        arquivo = self.pasta / "s.jsonl"
        linha = json.dumps({"type": "user", "timestamp": "2026-01-02T03:04:05+00:00", "aiTitle": "um"}) + "\n"
        arquivo.write_text(linha + '{"aiTitle": "do', encoding="utf-8")
        self.assertEqual(sessoes.ler_arquivo(arquivo, sessoes.linha_claude)["titulo"], "um")
        with arquivo.open("a", encoding="utf-8") as f:
            f.write('is"}\n')
        self.assertEqual(sessoes.ler_arquivo(arquivo, sessoes.linha_claude)["titulo"], "dois")


if __name__ == "__main__":
    unittest.main()
