"""Acompanha os PRs de cada card: abertos, mergeados e já publicados por uma release (só leitura)."""

import re

LOTE = 10

CAMPOS = """nodes { ... on PullRequest {
  number title url state headRefName mergedAt mergeCommit { oid } repository { name nameWithOwner }
} }"""

# O histórico não muda: a release que contém um commit continua contendo.
contidos = {}
publicados = {}


def prs_dos_cards(cards, busca_prs, graphql):
    """PRs próprios com o card na branch ou no título; citar o card só no texto não conta."""
    achados = {}
    for i in range(0, len(cards), LOTE):
        lote = cards[i:i + LOTE]
        partes = []
        for n, card in enumerate(lote):
            for alias, filtro in (("b", f"head:{card}"), ("t", f"{card} in:title")):
                busca = busca_prs(f"author:@me {filtro} sort:updated-desc")
                partes.append(f'{alias}{n}: search(query: "{busca}", type: ISSUE, first: 20) {{ {CAMPOS} }}')
        dados = graphql("{ " + "\n".join(partes) + " }")
        for n, card in enumerate(lote):
            do_card = re.compile(rf"(?<![A-Za-z0-9]){re.escape(card)}(?!\d)", re.I)
            unicos = {pr["url"]: pr for alias in "bt" for pr in dados[f"{alias}{n}"]["nodes"]
                      if pr["state"] != "CLOSED" and (do_card.search(pr["headRefName"]) or do_card.search(pr["title"]))}
            achados[card] = list(unicos.values())
    return achados


def contem(repo, commit, release, rest):
    chave = (repo, commit, release)
    if chave not in contidos:
        contidos[chave] = rest(f"repos/{repo}/compare/{commit}...{release}")["status"] in ("ahead", "identical")
    return contidos[chave]


def versao_publicada(repo, commit, mergeado_em, workflow, rest):
    """Primeira release com o commit cujo workflow de deploy terminou bem; None se ainda não houve."""
    chave = (repo, commit, workflow)
    if chave in publicados:
        return publicados[chave]
    filtros = {"event": "release", "status": "success", "created": f">={mergeado_em}", "per_page": "100"}
    pagina = rest(f"repos/{repo}/actions/runs", **filtros)
    execucoes = pagina["workflow_runs"]
    ultima = -(-min(pagina["total_count"], 1000) // 100)
    if ultima > 1:
        # A lista vem da mais nova para a mais antiga, e a primeira release com o commit está no fim.
        execucoes = execucoes + rest(f"repos/{repo}/actions/runs", **filtros, page=str(ultima))["workflow_runs"]
    for execucao in sorted((e for e in execucoes if e["name"] == workflow), key=lambda e: e["created_at"]):
        if contem(repo, commit, execucao["head_sha"], rest):
            publicados[chave] = execucao["head_branch"]
            return publicados[chave]
    return None


def listar(cards, deploys, busca_prs, graphql, rest):
    """Por card, os PRs com estado aberto, mergeado ou publicado; sem workflow configurado, para em mergeado."""
    resultado = {}
    for card, prs in prs_dos_cards(cards, busca_prs, graphql).items():
        resultado[card] = []
        for pr in prs:
            repo, workflow = pr["repository"], deploys.get(pr["repository"]["name"])
            versao = None
            if pr["state"] == "MERGED" and workflow and pr["mergeCommit"]:
                versao = versao_publicada(repo["nameWithOwner"], pr["mergeCommit"]["oid"], pr["mergedAt"], workflow, rest)
            resultado[card].append({
                "repo": repo["name"], "numero": pr["number"], "titulo": pr["title"], "url": pr["url"],
                "estado": "aberto" if pr["state"] == "OPEN" else "publicado" if versao else "mergeado",
                "versao": versao, "temDeploy": bool(workflow),
            })
    return resultado
