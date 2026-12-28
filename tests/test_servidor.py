import json
import sys
import tempfile
import threading
import unittest
from datetime import datetime
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import nekomachi
import rastreio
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
                         {"orgs": [], "github": True, "deploys": {}, "prefixos": [], "urlCard": None})

    def test_exemplo_do_repositorio_e_valido(self):
        nekomachi.ler_config(nekomachi.PASTA / "config.example.json")

    def test_recusa_valores_invalidos(self):
        for ruim in ({"github": {"orgs": ["a b"]}}, {"github": {"orgs": "acme"}}, {"github": {"ativo": "false"}},
                     {"github": {"deploys": ["loja"]}}, {"github": {"deploys": {"loja": 1}}},
                     {"cards": {"prefixos": ["A|B"]}}, {"cards": {"url": "javascript:alert(1)//{card}"}},
                     {"cards": {"url": "https://example.com/"}}, []):
            with self.subTest(ruim), self.assertRaises(ValueError):
                self.ler(ruim)

    def test_busca_com_e_sem_org(self):
        with mock.patch.dict(nekomachi.config, orgs=[]):
            self.assertEqual(nekomachi.busca_prs("is:open"), "is:pr is:open")
        with mock.patch.dict(nekomachi.config, orgs=["a", "b"]):
            self.assertEqual(nekomachi.busca_prs("is:open"), "org:a org:b is:pr is:open")


class Gh(unittest.TestCase):
    def test_falta_de_login_tem_codigo_e_outra_falha_nao(self):
        for codigo_saida, erro, esperado in ((4, "To get started", "gh_sem_login"), (1, "gh: Bad credentials (HTTP 401)", "gh_sem_login"),
                                             (1, "HTTP 500", None)):
            saida = mock.Mock(returncode=codigo_saida, stderr=erro)
            with self.subTest(erro), mock.patch("shutil.which", return_value="gh"), mock.patch("subprocess.run", return_value=saida):
                with self.assertRaises(RuntimeError) as pego:
                    nekomachi.rodar_gh("user")
                self.assertEqual(getattr(pego.exception, "codigo", None), esperado)

    def test_gh_ausente_tem_codigo(self):
        with mock.patch("shutil.which", return_value=None), self.assertRaises(nekomachi.SemGithub) as pego:
            nekomachi.rodar_gh("user")
        self.assertEqual(pego.exception.codigo, "gh_ausente")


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

    def test_configuracao_vale_na_hora_e_a_invalida_nao_grava(self):
        arquivo = self.pasta / "config.json"
        novo = {"github": {"ativo": False, "orgs": ["acme"], "deploys": {}}, "cards": {"prefixos": ["PROJ"], "url": None}}
        tipo = {"Content-Type": "application/json"}
        with mock.patch.object(nekomachi, "ARQUIVO_CONFIG", arquivo), mock.patch.dict(nekomachi.config), \
                mock.patch.dict(nekomachi.cache_prs, em=9e9, corpo={"velho": 1}):
            self.assertEqual(self.pedir("PUT", "/api/config", '{"cards": {"prefixos": ["A B"]}}', **tipo)[0], 400)
            self.assertFalse(arquivo.exists())
            self.assertEqual(self.pedir("PUT", "/api/config", json.dumps(novo), **tipo)[0], 200)
            self.assertIsNone(nekomachi.cache_prs["corpo"])
            lida = json.loads(self.pedir("GET", "/api/config")[1])
            self.assertEqual((lida["github"], lida["orgs"], lida["prefixos"]), (False, ["acme"], ["PROJ"]))
            self.assertEqual(nekomachi.ler_config(arquivo), lida)

    def test_entrega_todos_os_arquivos_da_pagina(self):
        for caminho in nekomachi.ESTATICOS:
            with self.subTest(caminho):
                self.assertEqual(self.pedir("GET", caminho)[0], 200)

    def test_nao_entrega_arquivo_fora_da_lista(self):
        for caminho in ("/config.json", "/dados.json", "/../nekomachi.py"):
            with self.subTest(caminho):
                self.assertEqual(self.pedir("GET", caminho)[0], 404)


class Rastreio(unittest.TestCase):
    def setUp(self):
        rastreio.contidos.clear()
        rastreio.publicados.clear()

    def pr(self, numero, branch, titulo="x", estado="MERGED"):
        return {"number": numero, "title": titulo, "url": f"u{numero}", "state": estado, "headRefName": branch,
                "mergedAt": "2026-01-01T00:00:00Z", "mergeCommit": {"oid": "abc"},
                "repository": {"name": "loja", "nameWithOwner": "acme/loja"}}

    def listar(self, prs, execucoes=(), contem=(), deploys=None):
        def rest(caminho, **_):
            if "/compare/" in caminho:
                return {"status": "ahead" if caminho.rsplit("...")[-1] in contem else "behind"}
            return {"total_count": len(execucoes), "workflow_runs": [
                {"name": nome, "head_sha": sha, "head_branch": tag, "created_at": em} for nome, sha, tag, em in execucoes]}
        return rastreio.listar(["PROJ-1"], {"loja": "Deploy"} if deploys is None else deploys, lambda f: f,
                               lambda _: {"b0": {"nodes": prs}, "t0": {"nodes": prs}}, rest)["PROJ-1"]

    def test_so_conta_card_na_branch_ou_no_titulo(self):
        prs = [self.pr(1, "proj-1-busca"), self.pr(2, "b", "feat(PROJ-1): x"), self.pr(3, "PROJ-12-outro"),
               self.pr(4, "b", "cita nada"), self.pr(5, "PROJ-1-x", estado="CLOSED")]
        self.assertEqual([p["numero"] for p in self.listar(prs, deploys={})], [1, 2])

    def test_publicado_e_a_primeira_release_com_o_commit(self):
        execucoes = [("Deploy", "s3", "v3", "2026-01-04"), ("Deploy", "s2", "v2", "2026-01-03"),
                     ("Testes", "s2", "v2", "2026-01-03"), ("Deploy", "s1", "v1", "2026-01-02")]
        [pr] = self.listar([self.pr(1, "PROJ-1-x")], execucoes, contem=("s2", "s3"))
        self.assertEqual((pr["estado"], pr["versao"]), ("publicado", "v2"))

    def test_outro_workflow_ou_release_sem_o_commit_nao_prova_deploy(self):
        execucoes = [("Testes", "s2", "v2", "2026-01-03"), ("Deploy", "s1", "v1", "2026-01-02")]
        [pr] = self.listar([self.pr(1, "PROJ-1-x")], execucoes, contem=("s2",))
        self.assertEqual((pr["estado"], pr["versao"]), ("mergeado", None))

    def test_recusa_card_fora_dos_prefixos(self):
        with mock.patch.dict(nekomachi.config, prefixos=["PROJ"]):
            for ruim in ('PROJ-1" x', "OPS-1", ""):
                with self.subTest(ruim), self.assertRaises(ValueError):
                    nekomachi.rastrear([ruim], False)


class Revisados(unittest.TestCase):
    def test_traz_o_autor_do_pr(self):
        def pr(numero, autor):
            return {"number": numero, "title": "x", "url": "u", "author": autor, "repository": {"name": "loja"},
                    "reviews": {"nodes": [{"submittedAt": f"2026-01-02T0{numero}:00:00+00:00", "state": "APPROVED"}]}}
        resposta = {"search": {"pageInfo": {"hasNextPage": False}, "nodes": [pr(1, {"login": "bia"}), pr(2, None)]}}
        inicio, fim = (datetime.fromisoformat(f"2026-01-0{d}T00:00:00+00:00") for d in (2, 3))
        with mock.patch.object(nekomachi, "consultar_github", return_value=resposta), mock.patch.object(nekomachi, "usuario", "eu"):
            self.assertEqual([p["autor"] for p in nekomachi.revisados_entre(inicio, fim)], ["bia", "?"])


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

    def test_prefixo_novo_rele_os_comandos(self):
        sessoes.lidas["x"] = sessoes.nova_leitura()
        sessoes.esquecer()
        self.assertEqual(sessoes.lidas, {})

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
