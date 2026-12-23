#!/usr/bin/env python3
"""Coleta dados oficiais do Tocantins e de Palmas e gera JSON para o site Radar TO.

Fontes:
- Contas à Vista (espelho do Portal da Transparência do TO / Portal da Transparência
  Federal / PNCP), com link da fonte oficial em cada linha.
- Portal da Transparência da Prefeitura de Palmas (API pública NúcleoGov).
- SAPL da Câmara Municipal de Palmas (API pública).

Uso: python3 coleta/coletar.py
"""
import csv
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone, timedelta

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
SAIDA = os.path.join(RAIZ, "site", "dados")
CACHE = os.path.join(AQUI, "cache")

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 RadarTO/1.0 (dados publicos; contato no site)"

CONTASAVISTA = "https://contasavista.com.br/api/exportar/8/"
PORTAL_PALMAS = "https://acessoainformacao.palmas.to.gov.br"
SAPL_PALMAS = "https://sapl.palmas.to.leg.br/api"


def log(*a):
    print("[coleta]", *a, file=sys.stderr, flush=True)


def baixar(url, dados=None, headers=None, timeout=90, tentativas=3):
    h = {"User-Agent": UA}
    if headers:
        h.update(headers)
    corpo = urllib.parse.urlencode(dados).encode("utf-8") if dados is not None else None
    if corpo is not None:
        h.setdefault("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")
    ultimo = None
    for n in range(tentativas):
        try:
            req = urllib.request.Request(url, data=corpo, headers=h)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            ultimo = e
            log("falha", n + 1, url[:90], e)
            time.sleep(2 + 2 * n)
    raise RuntimeError(f"nao foi possivel baixar {url}: {ultimo}")


def baixar_json(url, **kw):
    return json.loads(baixar(url, **kw).decode("utf-8", "ignore"))


def baixar_csv(url, **kw):
    txt = baixar(url, **kw).decode("utf-8-sig", "ignore")
    return list(csv.DictReader(io.StringIO(txt), delimiter=";"))


def num(v):
    """Converte '1.234,56' ou '1234.56' em float."""
    if v is None:
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip()
    if not s:
        return 0.0
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def money(v):
    return round(num(v), 2)


def escrever(nome, obj):
    os.makedirs(SAIDA, exist_ok=True)
    caminho = os.path.join(SAIDA, nome)
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
    log("gravado", nome, f"{os.path.getsize(caminho)/1024:.0f} KB")


def top(d, n=None):
    itens = sorted(d.items(), key=lambda kv: kv[1], reverse=True)
    if n:
        itens = itens[:n]
    return [{"nome": k, "valor": round(v, 2)} for k, v in itens]


# ---------------------------------------------------------------------------
# 1. Estado do Tocantins (Contas a Vista TO, espelho dos portais oficiais)
# ---------------------------------------------------------------------------

def coletar_to():
    # Emendas parlamentares federais destinadas ao Tocantins
    log("TO emendas")
    em = baixar_csv(CONTASAVISTA + "emendas")
    itens = []
    por_ano = defaultdict(float)
    por_autor = defaultdict(float)
    por_funcao = defaultdict(float)
    por_tipo = defaultdict(float)
    qtd_ano = Counter()
    qtd_autor = Counter()
    for r in em:
        ano = int(r["ano"]) if r["ano"] else 0
        e = money(r["valor_empenhado"])
        l = money(r["valor_liquidado"])
        p = money(r["valor_pago"])
        item = {
            "ano": ano, "autor": r["autor"].strip(), "tipo": r["tipo"].strip(),
            "codigo": r["codigo"], "numero": r["numero"],
            "localidade": r["localidade"].strip(),
            "funcao": r["funcao"].strip(), "subfuncao": r["subfuncao"].strip(),
            "acao": r["acao"].strip(), "programa": r["programa"].strip(),
            "empenhado": e, "liquidado": l, "pago": p,
            "fonte": r["fonte_url"].strip(),
        }
        itens.append(item)
        por_ano[str(ano)] += e
        por_autor[item["autor"]] += e
        por_funcao[item["funcao"] or "Sem informação"] += e
        por_tipo[item["tipo"]] += e
        qtd_ano[str(ano)] += 1
        qtd_autor[item["autor"]] += 1
    itens.sort(key=lambda x: (-x["ano"], -x["empenhado"]))
    ano_atual = max(qtd_ano) if qtd_ano else ""
    tot = {
        "qtd": len(itens),
        "empenhado": round(sum(x["empenhado"] for x in itens), 2),
        "liquidado": round(sum(x["liquidado"] for x in itens), 2),
        "pago": round(sum(x["pago"] for x in itens), 2),
        "ano_atual": ano_atual,
        "qtd_ano_atual": qtd_ano.get(ano_atual, 0),
        "empenhado_ano_atual": round(por_ano.get(ano_atual, 0), 2),
    }
    escrever("to_emendas.json", {
        "totais": tot,
        "por_ano": [{"ano": a, "qtd": qtd_ano[a], "empenhado": round(por_ano[a], 2)}
                    for a in sorted(por_ano, reverse=True)],
        "por_autor": [
            {"autor": k, "qtd": qtd_autor[k], "empenhado": round(v, 2)}
            for k, v in sorted(por_autor.items(), key=lambda kv: -kv[1])
        ],
        "por_funcao": top(por_funcao),
        "por_tipo": top(por_tipo),
        "itens": itens,
    })

    # Despesas do Estado em 2026 (download por trimestre para trazer o ano todo)
    log("TO despesas")
    despesas = []
    for tri in [(1, 3), (4, 6), (7, 9), (10, 12)]:
        de = f"2026-{tri[0]:02d}-01"
        ate_mes = tri[1]
        ate = f"2026-{ate_mes:02d}-{30 if ate_mes in (4, 6, 9) else 31}"
        if ate_mes == 2:
            ate = "2026-02-28"
        url = f"{CONTASAVISTA}despesas?de={de}&ate={ate}"
        try:
            linhas = baixar_csv(url, timeout=180)
        except Exception as e:  # noqa: BLE001
            log("aviso: trimestre falhou", de, ate, e)
            continue
        log(f"despesas {de}..{ate}: {len(linhas)} linhas")
        despesas.extend(linhas)
    # deduplica por id
    vistos = set()
    unicas = []
    for r in despesas:
        if r["id"] in vistos:
            continue
        vistos.add(r["id"])
        unicas.append(r)
    despesas = unicas
    por_orgao = defaultdict(float)
    por_funcao = defaultdict(float)
    por_mes = defaultdict(float)
    por_favorecido = defaultdict(float)
    por_orgao_qtd = Counter()
    maiores = []
    for r in despesas:
        e = money(r["valor_empenhado"])
        l = money(r["valor_liquidado"])
        p = money(r["valor_pago"])
        por_orgao[r["orgao"]] += e
        por_orgao_qtd[r["orgao"]] += 1
        por_funcao[r["funcao"] or "Sem informação"] += e
        por_mes[(r["data"] or "")[:7]] += e
        if r["favorecido_nome"]:
            por_favorecido[r["favorecido_nome"]] += e
        maiores.append({
            "data": r["data"], "orgao": r["orgao"], "funcao": r["funcao"],
            "favorecido": r["favorecido_nome"], "empenho": r["empenho"],
            "historico": (r["historico"] or "")[:240],
            "empenhado": e, "liquidado": l, "pago": p,
            "fonte": r["fonte_url"],
        })
    maiores.sort(key=lambda x: -x["empenhado"])
    escrever("to_despesas.json", {
        "totais": {
            "qtd": len(despesas),
            "empenhado": round(sum(x["valor"] for x in [{"valor": v} for v in por_orgao.values()]), 2),
            "liquidado": round(sum(money(r["valor_liquidado"]) for r in despesas), 2),
            "pago": round(sum(money(r["valor_pago"]) for r in despesas), 2),
            "periodo": [min((r["data"] for r in despesas), default=""),
                        max((r["data"] for r in despesas), default="")],
        },
        "por_orgao": [{"orgao": k, "qtd": por_orgao_qtd[k], "empenhado": round(v, 2)}
                      for k, v in sorted(por_orgao.items(), key=lambda kv: -kv[1])],
        "por_funcao": top(por_funcao),
        "por_mes": [{"mes": k, "empenhado": round(v, 2)} for k, v in sorted(por_mes.items())],
        "top_favorecidos": top(por_favorecido, 40),
        "maiores": maiores[:150],
    })

    # Diárias do Estado
    log("TO diarias")
    dia = baixar_csv(CONTASAVISTA + "diarias", timeout=180)
    por_orgao = defaultdict(float)
    por_orgao_qtd = Counter()
    por_destino = defaultdict(float)
    por_destino_qtd = Counter()
    por_mes = defaultdict(float)
    maiores = []
    gabinete = defaultdict(float)
    gabinete_qtd = Counter()
    ORGAOS_GOVERNADOR = ("SECRETARIA EXECUTIVA DA GOVERNADORIA", "CASA MILITAR", "CASA CIVIL",
                         "SECRETARIA DA COMUNICACAO")
    for r in dia:
        v = money(r["valor_total"])
        por_orgao[r["orgao"]] += v
        por_orgao_qtd[r["orgao"]] += 1
        dest = (r["destino"] or "Sem informação").strip() or "Sem informação"
        por_destino[dest] += v
        por_destino_qtd[dest] += 1
        por_mes[(r["data_inicio"] or "")[:7]] += v
        if r["orgao"] in ORGAOS_GOVERNADOR:
            gabinete[r["orgao"]] += v
            gabinete_qtd[r["orgao"]] += 1
        maiores.append({
            "orgao": r["orgao"], "destino": r["destino"], "cargo": r["cargo"],
            "inicio": r["data_inicio"], "fim": r["data_fim"],
            "qtd": num(r["quantidade"]), "valor": v,
            "motivo": (r["motivo"] or "")[:220], "fonte": r["fonte_url"],
        })
    maiores.sort(key=lambda x: -x["valor"])
    escrever("to_diarias.json", {
        "totais": {
            "qtd": len(dia),
            "valor": round(sum(money(r["valor_total"]) for r in dia), 2),
            "periodo": [min((r["data_inicio"] for r in dia), default=""),
                        max((r["data_inicio"] for r in dia), default="")],
        },
        "por_orgao": [{"orgao": k, "qtd": por_orgao_qtd[k], "valor": round(v, 2)}
                      for k, v in sorted(por_orgao.items(), key=lambda kv: -kv[1])],
        "por_destino": [{"destino": k, "qtd": por_destino_qtd[k], "valor": round(v, 2)}
                        for k, v in sorted(por_destino.items(), key=lambda kv: -kv[1])[:40]],
        "por_mes": [{"mes": k, "valor": round(v, 2)} for k, v in sorted(por_mes.items())],
        "gabinete_governador": [
            {"orgao": k, "qtd": gabinete_qtd[k], "valor": round(v, 2)}
            for k, v in sorted(gabinete.items(), key=lambda kv: -kv[1])
        ],
        "maiores": maiores[:120],
    })

    # Licitações do Estado
    log("TO licitacoes")
    lic = baixar_csv(CONTASAVISTA + "licitacoes")
    itens = []
    por_modalidade = defaultdict(float)
    for r in lic:
        e = money(r["valor_estimado"])
        h = money(r["valor_homologado"])
        itens.append({
            "numero": r["numero"], "modalidade": r["modalidade"], "orgao": r["orgao"],
            "situacao": r["situacao"], "abertura": r["data_abertura"],
            "estimado": e, "homologado": h,
            "objeto": (r["objeto"] or "")[:300],
            "fornecedor": r["fornecedor_nome"], "fonte": r["fonte_url"],
        })
        por_modalidade[r["modalidade"]] += h or e
    itens.sort(key=lambda x: -(x["homologado"] or x["estimado"]))
    escrever("to_licitacoes.json", {
        "totais": {"qtd": len(lic),
                   "estimado": round(sum(x["estimado"] for x in itens), 2),
                   "homologado": round(sum(x["homologado"] for x in itens), 2)},
        "por_modalidade": top(por_modalidade),
        "itens": itens,
    })


# ---------------------------------------------------------------------------
# 2. Prefeitura de Palmas (API pública NúcleoGov)
# ---------------------------------------------------------------------------

def api_palmas(caminho, campos, **kw):
    headers = {
        "X-NucleoGov-Services": "true",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": PORTAL_PALMAS + "/cidadao/transparencia/sgdespesas",
        "Origin": PORTAL_PALMAS,
    }
    return baixar_json(PORTAL_PALMAS + "/api/" + caminho, dados=campos, headers=headers, **kw)


def coletar_palmas():
    # Emendas parlamentares recebidas pela Prefeitura (federal, estadual, municipal)
    log("Palmas emendas")
    STATUS = {x["id"]: x["valor"] for x in api_palmas("emendas_parlamentares",
                                                       {"acao": "listarStatusExecucao"})}
    itens = []
    for esfera, nome in [("1", "Federal"), ("2", "Estadual"), ("3", "Municipal")]:
        d = api_palmas("emendas_parlamentares",
                       {"acao": "buscaAvancada", "esfera": esfera, "limit": "0, 1000"})
        dados = d.get("dados", []) if isinstance(d, dict) else []
        log("emendas", nome, len(dados), "de", d.get("total") if isinstance(d, dict) else "?")
        for r in dados:
            itens.append({
                "esfera": nome,
                "numero": r.get("numero"),
                "ano": r.get("ano"),
                "autoria": (r.get("autoria") or "Sem informação").strip(),
                "partido": r.get("partido") or "",
                "tipo": r.get("tipo") or "",
                "funcao": r.get("funcao_governo") or "Sem informação",
                "objeto": (r.get("objeto") or "").strip(),
                "localidade": r.get("localidade_beneficiada") or "",
                "responsavel": r.get("responsavel_execucao") or "",
                "previsto": money(r.get("valor_previsto")),
                "realizado": money(r.get("valor_realizado")),
                "status": STATUS.get(str(r.get("status_execucao")), str(r.get("status_execucao") or "")),
                "link": r.get("link") or "",
            })
    por_ano = defaultdict(lambda: {"qtd": 0, "previsto": 0.0, "realizado": 0.0})
    por_autor = defaultdict(lambda: {"qtd": 0, "previsto": 0.0, "realizado": 0.0, "esfera": set()})
    por_funcao = defaultdict(float)
    por_status = defaultdict(float)
    por_esfera = defaultdict(lambda: {"qtd": 0, "previsto": 0.0, "realizado": 0.0})
    for x in itens:
        a = str(x["ano"])
        por_ano[a]["qtd"] += 1
        por_ano[a]["previsto"] += x["previsto"]
        por_ano[a]["realizado"] += x["realizado"]
        pa = por_autor[x["autoria"]]
        pa["qtd"] += 1
        pa["previsto"] += x["previsto"]
        pa["realizado"] += x["realizado"]
        pa["esfera"].add(x["esfera"])
        por_funcao[x["funcao"]] += x["previsto"]
        por_status[x["status"] or "Sem informação"] += x["previsto"]
        pe = por_esfera[x["esfera"]]
        pe["qtd"] += 1
        pe["previsto"] += x["previsto"]
        pe["realizado"] += x["realizado"]
    itens.sort(key=lambda x: (-int(x["ano"] or 0), -x["previsto"]))
    ano_atual = max((str(x["ano"]) for x in itens), default="")
    escrever("palmas_emendas.json", {
        "totais": {
            "qtd": len(itens),
            "previsto": round(sum(x["previsto"] for x in itens), 2),
            "realizado": round(sum(x["realizado"] for x in itens), 2),
            "ano_atual": ano_atual,
            "qtd_ano_atual": por_ano[ano_atual]["qtd"] if ano_atual in por_ano else 0,
            "previsto_ano_atual": round(por_ano[ano_atual]["previsto"], 2) if ano_atual in por_ano else 0,
            "realizado_ano_atual": round(por_ano[ano_atual]["realizado"], 2) if ano_atual in por_ano else 0,
        },
        "por_esfera": [{"esfera": k, "qtd": v["qtd"], "previsto": round(v["previsto"], 2),
                        "realizado": round(v["realizado"], 2)}
                       for k, v in por_esfera.items()],
        "por_ano": [{"ano": k, "qtd": v["qtd"], "previsto": round(v["previsto"], 2),
                     "realizado": round(v["realizado"], 2)}
                    for k, v in sorted(por_ano.items(), reverse=True)],
        "por_autor": [
            {"autor": k, "qtd": v["qtd"], "previsto": round(v["previsto"], 2),
             "realizado": round(v["realizado"], 2), "esfera": ", ".join(sorted(v["esfera"]))}
            for k, v in sorted(por_autor.items(), key=lambda kv: -kv[1]["previsto"])
        ],
        "por_funcao": top(por_funcao),
        "por_status": top(por_status),
        "itens": itens,
    })

    # Diárias da Prefeitura (lidas antes para aproveitar a lista de órgãos com nome)
    log("Palmas diarias")
    dados = []
    off = 0
    while True:
        d = api_palmas("sgdiarias/listar", {"acao": "listar", "limit": f"{off}, 2000"}, timeout=120)
        lote = d.get("dados", [])
        total = int(d.get("total") or 0)
        dados.extend(lote)
        if not lote or len(dados) >= total:
            break
        off += len(lote)
    nomes_orgao = {}
    for r in dados:
        if r.get("orgao_id") and r.get("orgao_nome"):
            nomes_orgao[str(r["orgao_id"])] = r["orgao_nome"]

    # Despesas da Prefeitura (movimentos de empenho/liquidação/pagamento)
    log("Palmas despesas")
    dados = []
    off = 0
    while True:
        d = api_palmas("sgdespesas/listar", {"acao": "listar", "limit": f"{off}, 2000"}, timeout=120)
        lote = d.get("dados", [])
        total = int(d.get("total") or 0)
        dados.extend(lote)
        log(f"despesas {len(dados)}/{total}")
        if not lote or len(dados) >= total:
            break
        off += len(lote)
    por_orgao = defaultdict(float)
    por_orgao_qtd = Counter()
    por_fornecedor = defaultdict(float)
    por_mes = defaultdict(float)
    por_movimento = defaultdict(float)
    maiores = []
    for r in dados:
        v = money(r.get("valor")) or money(r.get("valor_mov"))
        cod = str(r.get("orgao") or "")
        nome_org = nomes_orgao.get(cod, "Órgão " + cod if cod else "Sem informação")
        por_orgao[nome_org] += v
        por_orgao_qtd[nome_org] += 1
        if r.get("fornecedor"):
            por_fornecedor[r["fornecedor"]] += v
        data = r.get("data") or ""
        if "/" in data:
            dd, mm, aa = data.split("/")
            data_iso = f"{aa}-{mm}-{dd}"
        else:
            data_iso = data
        por_mes[data_iso[:7]] += v
        mov = r.get("movimento", "Sem informação")
        por_movimento[mov] += v
        maiores.append({
            "data": data_iso, "orgao": nome_org, "fornecedor": r.get("fornecedor", ""),
            "empenho": r.get("numero") or r.get("empenho"),
            "movimento": mov, "valor": v,
            "descricao": (r.get("descricao") or "")[:240],
            "fonte": PORTAL_PALMAS + "/cidadao/transparencia/sgdespesas",
        })
    maiores.sort(key=lambda x: -x["valor"])
    tot = api_palmas("sgdespesas/relatorioTotais", {"acao": "relatorioTotais"})
    escrever("palmas_despesas.json", {
        "totais": {"qtd": len(dados),
                   "empenhado": round(por_movimento.get("Empenho", 0), 2),
                   "liquidado": round(por_movimento.get("Liquidação", 0), 2),
                   "pago": round(por_movimento.get("Pagamento", 0), 2),
                   "relatorio": {"empenhado": money(tot.get("total_empenhado")),
                                 "liquidado": money(tot.get("total_liquidado")),
                                 "pago": money(tot.get("total_pago"))},
                   "periodo": [min((x["data"] for x in maiores), default=""),
                               max((x["data"] for x in maiores), default="")]},
        "por_orgao": [{"orgao": k, "qtd": por_orgao_qtd[k], "valor": round(v, 2)}
                      for k, v in sorted(por_orgao.items(), key=lambda kv: -kv[1])],
        "por_movimento": top(por_movimento),
        "por_mes": [{"mes": k, "valor": round(v, 2)} for k, v in sorted(por_mes.items())],
        "top_fornecedores": top(por_fornecedor, 40),
        "maiores": maiores[:150],
    })

    por_orgao = defaultdict(float)
    por_orgao_qtd = Counter()
    por_destino = defaultdict(float)
    por_destino_qtd = Counter()
    por_mes = defaultdict(float)
    maiores = []
    for r in dados:
        v = money(r.get("valor"))
        org = r.get("orgao_nome") or r.get("orgao") or "Sem informação"
        por_orgao[org] += v
        por_orgao_qtd[org] += 1
        dest = (r.get("destino") or r.get("cidade") or "Sem informação").strip() or "Sem informação"
        por_destino[dest] += v
        por_destino_qtd[dest] += 1
        por_mes[(r.get("data_inicio") or "")[:7]] += v
        maiores.append({
            "orgao": org, "favorecido": r.get("favorecido") or "", "cargo": r.get("cargo") or "",
            "inicio": r.get("data_inicio") or "", "fim": r.get("data_fim") or "",
            "destino": dest, "qtd": num(r.get("quantidade")), "valor": v,
            "descricao": (r.get("descricao") or "")[:220],
            "fonte": PORTAL_PALMAS + "/cidadao/transparencia/sgdiarias",
        })
    maiores.sort(key=lambda x: -x["valor"])
    escrever("palmas_diarias.json", {
        "totais": {"qtd": len(dados), "valor": round(sum(x["valor"] for x in maiores), 2),
                   "periodo": [min((x["inicio"] for x in maiores), default=""),
                               max((x["inicio"] for x in maiores), default="")]},
        "por_orgao": [{"orgao": k, "qtd": por_orgao_qtd[k], "valor": round(v, 2)}
                      for k, v in sorted(por_orgao.items(), key=lambda kv: -kv[1])],
        "por_destino": [{"destino": k, "qtd": por_destino_qtd[k], "valor": round(v, 2)}
                        for k, v in sorted(por_destino.items(), key=lambda kv: -kv[1])[:40]],
        "por_mes": [{"mes": k, "valor": round(v, 2)} for k, v in sorted(por_mes.items())],
        "maiores": maiores[:120],
    })

    # Licitações da Prefeitura
    log("Palmas licitacoes")
    dados = []
    off = 0
    while True:
        d = api_palmas("sglicitacoes/listar", {"acao": "listar", "limit": f"{off}, 2000"}, timeout=120)
        lote = d.get("dados", [])
        total = int(d.get("total") or 0)
        dados.extend(lote)
        if not lote or len(dados) >= total:
            break
        off += len(lote)
    por_modalidade = Counter()
    por_situacao = Counter()
    itens = []
    import re as _re
    for r in dados:
        por_modalidade[r.get("modalidade") or "Sem informação"] += 1
        por_situacao[r.get("situacao") or "Sem informação"] += 1
        num_limpo = _re.sub(r"<[^>]+>", "", str(r.get("numero") or r.get("label") or "")).strip()
        itens.append({
            "numero": num_limpo,
            "modalidade": r.get("modalidade") or "",
            "situacao": r.get("situacao") or "",
            "orgao": r.get("orgao") or "",
            "data": (r.get("data_publicacao") or r.get("data_abertura") or "")[:10],
            "objeto": (r.get("descricao") or r.get("objeto") or "").strip()[:300],
            "valor": money(r.get("valor_estimado") or 0),
            "homologado": money(r.get("valor_homologado") or 0),
            "fonte": PORTAL_PALMAS + "/cidadao/informacao/sglicitacoes",
        })
    itens.sort(key=lambda x: (x["data"] or ""), reverse=True)
    escrever("palmas_licitacoes.json", {
        "totais": {"qtd": len(dados)},
        "por_modalidade": [{"nome": k, "valor": v} for k, v in por_modalidade.most_common()],
        "por_situacao": [{"nome": k, "valor": v} for k, v in por_situacao.most_common()],
        "itens": itens[:600],
    })


# ---------------------------------------------------------------------------
# 3. Câmara Municipal de Palmas (API SAPL)
# ---------------------------------------------------------------------------

def sapl(caminho, **params):
    params.setdefault("format", "json")
    url = f"{SAPL_PALMAS}{caminho}?{urllib.parse.urlencode(params)}"
    return baixar_json(url)


def sapl_todos(caminho, page_size=100, **params):
    out = []
    page = 1
    while True:
        d = sapl(caminho, page_size=page_size, page=page, **params)
        out.extend(d.get("results", []))
        pag = d.get("pagination", {})
        if not pag.get("next_page"):
            break
        page = pag["next_page"]
    return out


def coletar_camara():
    log("Camara parlamentares")
    parls = sapl_todos("/parlamentares/parlamentar/")
    partidos = {p["id"]: p["sigla"] for p in sapl_todos("/parlamentares/partido/")}
    filiacoes = sapl_todos("/parlamentares/filiacao/")
    partido_atual = {}
    for f in sorted(filiacoes, key=lambda x: x.get("data") or ""):
        if not f.get("data_desfiliacao"):
            partido_atual[f["parlamentar"]] = partidos.get(f["partido"], "")
    autores = {a["id"]: a for a in sapl_todos("/base/autor/parlamentar/")}
    mapa_autor_parl = {}
    for aid, a in autores.items():
        oid = a.get("object_id")
        mapa_autor_parl[aid] = oid
    parlamentares = []
    for p in parls:
        parlamentares.append({
            "id": p["id"], "nome": p["nome_parlamentar"], "nome_completo": p["nome_completo"],
            "ativo": bool(p["ativo"]), "partido": partido_atual.get(p["id"], ""),
            "email": p.get("email") or "", "telefone": p.get("telefone") or "",
            "gabinete": p.get("numero_gab_parlamentar") or "",
        })
    parlamentares.sort(key=lambda x: (not x["ativo"], x["nome"]))
    ativos = [p for p in parlamentares if p["ativo"]]

    log("Camara materias")
    tipos = {t["id"]: t["descricao"] for t in sapl_todos("/materia/tipomaterialegislativa/")}
    materias = []
    for ano in (2024, 2023, 2022):
        try:
            ms = sapl_todos("/materia/materialegislativa/", ano=ano)
        except Exception as e:  # noqa: BLE001
            log("aviso materias", ano, e)
            continue
        log("materias", ano, len(ms))
        for m in ms:
            materias.append({
                "id": m["id"], "ano": m["ano"], "numero": m["numero"],
                "tipo_id": m["tipo"], "tipo": tipos.get(m["tipo"], str(m["tipo"])),
                "data": m["data_apresentacao"], "ementa": (m.get("ementa") or "").strip(),
                "autores": m.get("autores") or [],
                "link": f"https://sapl.palmas.to.leg.br/materia/{m['id']}",
            })
    # Contagem por tipo e ano, e por autor em 2024
    def grupo(tipo):
        if tipo in ("Projeto de Lei Ordinária", "Projeto de Lei Complementar",
                    "Projeto de Decreto Legislativo", "Projeto de Resolução",
                    "Proposta de Emenda à Lei Orgânica", "Medida Provisória"):
            return "Proposta de lei"
        if tipo in ("Voto de Congratulações", "Voto de Pesar", "Moção"):
            return "Homenagem"
        if tipo == "Indicação":
            return "Indicação (pedido de melhoria)"
        if tipo == "Requerimento":
            return "Requerimento (pedido ou cobrança)"
        return "Outros"
    por_tipo = Counter()
    por_grupo = Counter()
    por_ano = Counter()
    por_autor = Counter()
    por_autor_grupo = defaultdict(Counter)
    for m in materias:
        por_tipo[m["tipo"]] += 1
        por_grupo[grupo(m["tipo"])] += 1
        por_ano[str(m["ano"])] += 1
        for aid in m["autores"]:
            pid = mapa_autor_parl.get(aid)
            if pid:
                por_autor[pid] += 1
                por_autor_grupo[pid][grupo(m["tipo"])] += 1
    nomes = {p["id"]: p["nome"] for p in parlamentares}
    ranking = []
    for pid, q in por_autor.most_common():
        ranking.append({"parlamentar": nomes.get(pid, str(pid)), "total": q,
                        "por_grupo": dict(por_autor_grupo[pid])})
    # lista enxuta das proposições (para busca), limitada
    materias_2024 = [m for m in materias if m["ano"] == 2024]
    materias_2024.sort(key=lambda x: x["data"] or "", reverse=True)
    escrever("camara.json", {
        "sap":{"qtd": len(parlamentares), "ativos": len(ativos)},
        "parlamentares": parlamentares,
        "materias": {
            "qtd": len(materias),
            "por_ano": [{"ano": a, "qtd": q} for a, q in sorted(por_ano.items(), reverse=True)],
            "por_grupo": [{"grupo": g, "qtd": q} for g, q in por_grupo.most_common()],
            "por_tipo": [{"tipo": t, "qtd": q} for t, q in por_tipo.most_common()],
            "autores_2024": ranking,
        },
        "itens_2024": [{
            "id": m["id"], "numero": m["numero"], "tipo": m["tipo"], "grupo": grupo(m["tipo"]),
            "data": m["data"], "ementa": m["ementa"][:400],
            "autores": [nomes.get(mapa_autor_parl.get(a), "") for a in m["autores"] if mapa_autor_parl.get(a)],
            "link": m["link"],
        } for m in materias_2024],
    })


# ---------------------------------------------------------------------------

def main():
    os.makedirs(SAIDA, exist_ok=True)
    agora = datetime.now(timezone(timedelta(hours=-3))).isoformat(timespec="seconds")
    erros = []
    pedidos = [a for a in sys.argv[1:] if not a.startswith("-")]
    blocos = [("to", coletar_to), ("palmas", coletar_palmas), ("camara", coletar_camara)]
    if pedidos:
        blocos = [(n, f) for n, f in blocos if n in pedidos]
    for nome, fn in blocos:
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            log("ERRO na coleta", nome, repr(e))
            erros.append({"bloco": nome, "erro": str(e)})
    repo = os.environ.get("RADAR_REPO") or ""
    if not repo and os.environ.get("GITHUB_REPOSITORY"):
        servidor = os.environ.get("GITHUB_SERVER_URL", "https://github.com")
        repo = servidor + "/" + os.environ["GITHUB_REPOSITORY"]
    escrever("meta.json", {
        "gerado_em": agora,
        "repo": repo,
        "fontes": [
            {"nome": "Contas à Vista – Tocantins",
             "url": "https://contasavista.com.br/to",
             "descricao": "Espelho dos dados do Portal da Transparência do Tocantins, do Portal da Transparência Federal e do PNCP. Cada linha traz o link da fonte oficial."},
            {"nome": "Portal da Transparência da Prefeitura de Palmas",
             "url": "https://acessoainformacao.palmas.to.gov.br/",
             "descricao": "Emendas parlamentares (federais, estaduais e municipais), despesas, diárias e licitações do município."},
            {"nome": "Portal da Transparência do Estado do Tocantins",
             "url": "https://transparencia.to.gov.br/",
             "descricao": "Fonte oficial das despesas, diárias e licitações estaduais."},
            {"nome": "SAPL – Câmara Municipal de Palmas",
             "url": "https://sapl.palmas.to.leg.br/",
             "descricao": "Parlamentares, proposições e sessões da Câmara de Palmas."},
        ],
        "erros": erros,
    })
    if erros:
        log("coleta terminou com erro em", [e["bloco"] for e in erros])
        sys.exit(2)
    log("ok")


if __name__ == "__main__":
    main()
