#!/usr/bin/env python3
"""Coleta dados oficiais do Tocantins e de Palmas e gera JSON para o site Radar TO.

Fontes:
- Contas à Vista (espelho do Portal da Transparência do TO / Portal da Transparência
  Federal / PNCP), com link da fonte oficial em cada linha.
- Portal da Transparência da Prefeitura de Palmas (API pública NúcleoGov).
- SAPL da Câmara Municipal de Palmas (API pública).

Uso: python3 coleta/coletar.py
"""
import base64
import csv
import html as _html
import io
import json
import os
import re
import sys
import time
import unicodedata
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
NEXLEGIS_PALMAS = "https://palmas.nexlegis.com.br/api"
PORTAL_CAMARA = "https://acessoainformacao.palmas.to.leg.br"
PORTAL_CAMARA_FOLHA = PORTAL_CAMARA + "/cidadao/transparencia/folhas"
QUEMRESOLVE = "https://quemresolve.org"
TCE_TO = "https://transparencia.tceto.tc.br"
MESES = ["", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]

# A coleta tem um limite de tempo (25 min por padrão) menor que o tempo máximo do job (40 min).
# Assim, se um portal oficial parar de responder, a coleta termina com erro registrado em vez de
# ser cortada no meio pelo GitHub (o que impediria a agenda de registrar a falha e a nova tentativa).
PRAZO_MIN = float(os.environ.get("RADAR_PRAZO_MIN") or 25)
PRAZO_FIM = None


def log(*a):
    print("[coleta]", *a, file=sys.stderr, flush=True)


def prazo_restante():
    """Segundos que ainda faltam para o limite de tempo da coleta (None = sem limite)."""
    return None if PRAZO_FIM is None else PRAZO_FIM - time.time()


def baixar(url, dados=None, headers=None, timeout=90, tentativas=3):
    h = {"User-Agent": UA}
    if headers:
        h.update(headers)
    corpo = urllib.parse.urlencode(dados).encode("utf-8") if dados is not None else None
    if corpo is not None:
        h.setdefault("Content-Type", "application/x-www-form-urlencoded; charset=UTF-8")
    ultimo = None
    for n in range(tentativas):
        resta = prazo_restante()
        if resta is not None and resta <= 5:
            raise RuntimeError(f"prazo da coleta esgotado antes de {url[:90]}")
        try:
            req = urllib.request.Request(url, data=corpo, headers=h)
            with urllib.request.urlopen(req, timeout=timeout if resta is None else max(5, min(timeout, resta))) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            ultimo = e
            log("falha", n + 1, url[:90], e)
            pausa = 2 + 2 * n
            if prazo_restante() is not None:
                pausa = min(pausa, max(0, prazo_restante() - 3))
            time.sleep(pausa)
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


def limpar_texto(v):
    """Devolve texto limpo; descarta valores que alguns sistemas mandam como texto ('undefined', 'null')."""
    s = str(v or "").strip()
    return "" if s.lower() in ("undefined", "null", "none", "nan") else s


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

    coletar_camara_nexlegis()


def grupo_materia(tipo):
    t = (tipo or "").strip()
    if t.lower() in ("req", "reque", "requie", "requerimento"):
        return "Requerimento (pedido ou cobrança)"
    if t in ("Projeto de Lei", "Projeto de Lei Ordinária", "Projeto de Lei Complementar",
            "Projeto de Lei do Executivo", "Projeto de Lei do Legislativo",
            "Projeto de Lei de autoria da Mesa Diretora", "Projeto de Lei de Diretrizes Orçamentárias",
            "Projeto de Lei do Plano Plurianual", "Projeto de Lei Orçamentária Anual",
            "Projeto de Decreto Legislativo", "Projeto de Resolução",
            "Projeto de Resolução de autoria da Mesa Diretora",
            "Proposta de Emenda à Lei Orgânica", "Projeto de Emenda à Lei Orgânica",
            "Medida Provisória", "proje de lei"):
        return "Proposta de lei"
    if t in ("Voto de Congratulações", "Voto de Pesar", "Moção", "Moções de Outras Edilidades"):
        return "Homenagem"
    if t == "Indicação":
        return "Indicação (pedido de melhoria)"
    if t.startswith("Veto"):
        return "Veto"
    return "Outros"


def nexlegis(caminho, **params):
    url = f"{NEXLEGIS_PALMAS}/{caminho}?{urllib.parse.urlencode(params)}"
    return baixar_json(url, timeout=90)


def coletar_camara_nexlegis():
    """Proposições de 2025 e 2026 no sistema legislativo novo da Câmara (Nexlegis)."""
    log("Camara Nexlegis 2025-2026")
    tipos_ignorar = {"Ata", "Ofício", "Ofício de Comissão", "Ofício do Executivo", "Ofício Resposta",
                     "Despacho", "Despacho de Comissão", "Parecer", "Pareceres de Comissão",
                     "Memorando", "Portaria", "Protocolo", "Protocolo Externo", "Documentos Diversos"}
    itens = []
    for ano in (2026, 2025):
        pg = 1
        total = None
        while True:
            d = None
            for tentativa in range(4):
                try:
                    d = nexlegis("materias", layout="cidadao", per_page=100, page=pg, ano=ano)
                    break
                except Exception as e:  # noqa: BLE001
                    log("aviso nexlegis", ano, pg, tentativa + 1, e)
                    time.sleep(4 + 4 * tentativa)
            if d is None:
                raise RuntimeError(f"nexlegis: falha ao baixar ano {ano} pagina {pg}")
            total = d.get("total") or 0
            lote = d.get("data") or []
            for m in lote:
                tipo = ((m.get("tipo") or {}).get("descricao") or "Sem tipo").strip()
                if tipo in tipos_ignorar:
                    continue
                if tipo == "reque":
                    tipo = "Requerimento"
                elif tipo == "proje de lei":
                    tipo = "Projeto de Lei"
                vereadores = []
                for v in (m.get("vereadores") or []):
                    vv = v.get("vereador") or {}
                    nome = (vv.get("nome_exibicao") or vv.get("nome_politico") or vv.get("nome") or "").strip()
                    if nome:
                        vereadores.append(nome)
                itens.append({
                    "id": m.get("id"), "ano": m.get("ano") or ano,
                    "numero": str(m.get("numero") or ""), "tipo": tipo,
                    "grupo": grupo_materia(tipo),
                    "data": m.get("data_publicacao") or "",
                    "ultima_movimentacao": m.get("ultima_movimentacao") or "",
                    "situacao": (m.get("situacao") or "").strip(),
                    "ementa": (m.get("ementa") or "").strip()[:500],
                    "autores": vereadores,
                    "link": f"https://palmas.nexlegis.com.br/materias/{m.get('id')}",
                })
            log("nexlegis", ano, pg, len(itens))
            if not lote or pg >= (d.get("last_page") or 1):
                break
            pg += 1
            time.sleep(0.12)
    # remove ids repetidos (se a paginacao mudar durante a coleta)
    vistos = set()
    unicos = []
    for x in itens:
        if x["id"] in vistos:
            continue
        vistos.add(x["id"])
        unicos.append(x)
    itens = unicos
    itens.sort(key=lambda x: (x["data"] or "", x["id"] or 0), reverse=True)

    por_ano = Counter()
    por_grupo = Counter()
    por_tipo = Counter()
    por_situacao = Counter()
    por_autor = defaultdict(lambda: {"total": 0, "grupos": Counter(), "anos": Counter()})
    for x in itens:
        por_ano[str(x["ano"])] += 1
        por_grupo[x["grupo"]] += 1
        por_tipo[x["tipo"]] += 1
        por_situacao[x["situacao"] or "Sem informação"] += 1
        for nome in x["autores"]:
            a = por_autor[nome]
            a["total"] += 1
            a["grupos"][x["grupo"]] += 1
            a["anos"][str(x["ano"])] += 1
    ranking = [{
        "parlamentar": k, "total": v["total"],
        "por_grupo": dict(v["grupos"]),
        "por_ano": dict(v["anos"]),
    } for k, v in sorted(por_autor.items(), key=lambda kv: (-kv[1]["total"], kv[0]))]
    datas = [x["data"] for x in itens if x["data"]]
    saida = {
        "fonte": {"nome": "Sistema Legislativo (Nexlegis) – Câmara Municipal de Palmas",
                  "url": "https://palmas.nexlegis.com.br/materias"},
        "totais": {
            "qtd": len(itens),
            "anos": [2026, 2025],
            "por_ano": [{"ano": a, "qtd": q} for a, q in sorted(por_ano.items(), reverse=True)],
            "periodo": [min(datas, default=""), max(datas, default="")],
        },
        "por_grupo": [{"grupo": g, "qtd": q} for g, q in por_grupo.most_common()],
        "por_tipo": [{"tipo": t, "qtd": q} for t, q in por_tipo.most_common()],
        "por_situacao": [{"situacao": s, "qtd": q} for s, q in por_situacao.most_common(20)],
        "por_autor": ranking,
        "itens": itens,
    }
    saida = enriquecer_vereadores(saida)
    escrever("camara_proposicoes.json", saida)


PARTIDOS_BR = {
    "AGIR", "AVANTE", "CIDADANIA", "DC", "DEM", "MDB", "NOVO", "PATRIOTA", "PCDOB", "PCO", "PDT",
    "PL", "PMB", "PMN", "PODEMOS", "PODE", "PP", "PPS", "PRD", "PRTB", "PSB", "PSC", "PSD", "PSDB",
    "PSL", "PSOL", "PSTU", "PT", "PTB", "PTC", "PV", "REDE", "REPUBLICANOS", "SOLIDARIEDADE",
    "SD", "UNIÃO", "UNIAO", "UB",
}


def norm_chave(s):
    """Normaliza nomes para comparar (sem acento, sem pontuação, maiúsculo)."""
    s = _html.unescape(re.sub(r"<[^>]+>", " ", s or ""))
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 ]", " ", s.upper())).strip()


def partido_da_biografia(texto):
    """Extrai a sigla do partido quando a biografia oficial cita, por exemplo, 'Nome (PSDB)'."""
    t = _html.unescape(re.sub(r"<[^>]+>", " ", texto or ""))
    for m in re.finditer(r"\(([A-Za-zÀ-ÿ]{2,12})\)", t):
        sig = m.group(1).strip()
        if sig.upper() in PARTIDOS_BR:
            return sig.upper() if sig.isupper() else sig
    return ""


def enriquecer_vereadores(saida):
    """Acrescenta foto, e-mail, presenças e partido (quando a biografia oficial cita) dos vereadores autores."""
    log("Camara vereadores (fotos, e-mail, partido)")
    try:
        lista = []
        pg = 1
        while True:
            d = nexlegis("vereadores", show_all="true", per_page=100, page=pg)
            lista.extend(d.get("data") or [])
            if pg >= (d.get("last_page") or 1):
                break
            pg += 1
        por_nome = {}
        for v in lista:
            for k in (v.get("nome_exibicao"), v.get("nome_politico"), v.get("nome")):
                if k:
                    por_nome[k.strip().upper()] = v
        ranking = {x["parlamentar"]: x for x in saida.get("por_autor", [])}
        vereadores = []
        for nome in ranking:
            v = por_nome.get(nome.strip().upper())
            if not v:
                continue
            det = {}
            try:
                det = nexlegis(f"vereadores/{v['id']}")
            except Exception as e:  # noqa: BLE001
                log("aviso vereador", v.get("id"), e)
            r = ranking.get(nome, {})
            vereadores.append({
                "id": v.get("id"), "nome": v.get("nome_exibicao") or nome,
                "nome_completo": v.get("nome") or "",
                "partido": partido_da_biografia(v.get("biografia") or det.get("biografia") or ""),
                "foto": limpar_texto(det.get("avatar") or (det.get("foto") or {}).get("url") or ""),
                "email": limpar_texto(det.get("email_publico") or v.get("email_publico") or ""),
                "presencas": det.get("presencas") or [],
                "total": r.get("total", 0), "por_grupo": r.get("por_grupo", {}),
                "por_ano": r.get("por_ano", {}),
                "link": f"https://palmas.nexlegis.com.br/vereadores/{v.get('id')}",
            })
            time.sleep(0.1)
        vereadores.sort(key=lambda x: (-x["total"], x["nome"]))
        saida["vereadores"] = vereadores
        saida["aviso_partido"] = ("O sistema da Câmara (Nexlegis) não informa o partido no cadastro. "
                                  "Quando a biografia oficial cita a sigla, o site mostra; quando não cita, fica em branco.")
        log("vereadores enriquecidos:", len(vereadores))
    except Exception as e:  # noqa: BLE001
        log("aviso: não foi possível enriquecer vereadores", e)
    return saida


# ---------------------------------------------------------------------------
# 4. Assembleia Legislativa do Tocantins (ALETO): SAPL + página de deputados
# ---------------------------------------------------------------------------

SAPL_ALETO = "https://sapl.al.to.leg.br/api"
ALETO_PERFIL = "https://al.to.leg.br/perfil"


def sapl_aleto(caminho, **params):
    params.setdefault("format", "json")
    url = f"{SAPL_ALETO}{caminho}?{urllib.parse.urlencode(params)}"
    return baixar_json(url, timeout=90)


def sapl_aleto_todos(caminho, page_size=100, **params):
    out, page = [], 1
    while True:
        d = sapl_aleto(caminho, page_size=page_size, page=page, **params)
        out.extend(d.get("results", []))
        pag = d.get("pagination", {})
        if not pag.get("next_page"):
            break
        page = pag["next_page"]
    return out


def grupo_materia_aleto(tipo):
    t = (tipo or "").strip()
    if (t.startswith("Projeto de Lei") or t.startswith("Proposta de Emenda")
            or t in ("Projeto de Decreto Legislativo", "Projeto de Resolução", "Medida Provisória",
                     "Anteprojeto de Lei do TCE", "Emenda Modificativa")):
        return "Proposta de lei"
    if t.startswith("Requerimento"):
        return "Requerimento (pedido ou cobrança)"
    if t in ("Votos de Aplausos", "Moção"):
        return "Homenagem"
    return "Outros"


def coletar_aleto():
    """Deputados estaduais (nome, partido, foto) e proposições de 2025 e 2026 no SAPL da ALETO."""
    log("ALETO deputados (página oficial)")
    deputados = []
    try:
        h = baixar(ALETO_PERFIL, timeout=90).decode("utf-8", "ignore")
        for b in h.split('class="quadro-deputado-container"')[1:]:
            def _txt(pat, _b=b):
                m = re.search(pat, _b, re.S)
                return _html.unescape(re.sub(r"<[^>]+>", "", m.group(1)).strip()) if m else ""
            nome = _txt(r"<h3>(.*?)</h3>")
            if not nome:
                continue
            m = re.search(r'<img src="([^"]+)"', b)
            foto = m.group(1) if m else ""
            m = re.search(r'href="(/perfil/parlamentar/[^"]+)"', b)
            h6 = [_html.unescape(re.sub(r"<[^>]+>", "", x).strip()) for x in re.findall(r"<h6>(.*?)</h6>", b, re.S)]
            deputados.append({
                "nome": nome, "partido": _txt(r"<h5>(.*?)</h5>"), "foto": foto,
                "telefone": h6[0] if len(h6) > 0 else "",
                "email": h6[1] if len(h6) > 1 else "",
                "link": "https://al.to.leg.br" + m.group(1) if m else ALETO_PERFIL,
            })
    except Exception as e:  # noqa: BLE001
        log("aviso: página de deputados da ALETO falhou", e)

    log("ALETO proposições 2025-2026 (SAPL)")
    nomes_parl = {p["id"]: p["nome_parlamentar"] for p in sapl_aleto_todos("/parlamentares/parlamentar/")}
    mapa_autor = {a["id"]: a.get("object_id") for a in sapl_aleto_todos("/base/autor/parlamentar/")}
    tipos = {t["id"]: t["descricao"] for t in sapl_aleto_todos("/materia/tipomaterialegislativa/")}
    itens = []
    for ano in (2026, 2025):
        pg = 1
        while True:
            d = sapl_aleto("/materia/materialegislativa/", page_size=100, page=pg, ano=ano)
            for m in d.get("results", []):
                tipo = tipos.get(m.get("tipo"), str(m.get("tipo")))
                aut = []
                for aid in (m.get("autores") or []):
                    pid = mapa_autor.get(aid)
                    if pid and pid in nomes_parl:
                        n = nomes_parl[pid]
                        if n not in aut:
                            aut.append(n)
                situacao = (m.get("resultado") or "").strip()
                itens.append({
                    "id": m.get("id"), "ano": m.get("ano") or ano,
                    "numero": str(m.get("numero") or ""), "tipo": tipo,
                    "grupo": grupo_materia_aleto(tipo),
                    "data": m.get("data_apresentacao") or "",
                    "situacao": situacao,
                    "ementa": re.sub(r"\s+", " ", (m.get("ementa") or "")).strip()[:500],
                    "autores": aut,
                    "link": f"https://sapl.al.to.leg.br/materia/{m.get('id')}",
                })
            pag = d.get("pagination", {})
            log("aleto", ano, pg, len(itens))
            if not pag.get("next_page") or pg >= 80:
                break
            pg = pag["next_page"]
            time.sleep(0.1)

    vistos = set()
    unicos = []
    for x in itens:
        if x["id"] in vistos:
            continue
        vistos.add(x["id"])
        unicos.append(x)
    itens = unicos
    itens.sort(key=lambda x: (x["data"] or "", x["id"] or 0), reverse=True)

    por_ano, por_grupo, por_tipo, por_situacao = Counter(), Counter(), Counter(), Counter()
    por_autor = defaultdict(lambda: {"total": 0, "grupos": Counter(), "anos": Counter()})
    for x in itens:
        por_ano[str(x["ano"])] += 1
        por_grupo[x["grupo"]] += 1
        por_tipo[x["tipo"]] += 1
        por_situacao[x["situacao"] or "Sem informação"] += 1
        for nome in x["autores"]:
            a = por_autor[nome]
            a["total"] += 1
            a["grupos"][x["grupo"]] += 1
            a["anos"][str(x["ano"])] += 1
    ranking = [{"parlamentar": k, "total": v["total"], "por_grupo": dict(v["grupos"]),
                "por_ano": dict(v["anos"])}
               for k, v in sorted(por_autor.items(), key=lambda kv: (-kv[1]["total"], kv[0]))]
    datas = [x["data"] for x in itens if x["data"]]
    def _sem_cargo(s):
        return re.sub(r"^(DEPUTAD[OA]|DR|DRA|PROFESSOR|PROFESSORA)\s+", "", norm_chave(s))

    totais_por_nome = {norm_chave(r["parlamentar"]): r for r in ranking}
    for dep in deputados:
        r = totais_por_nome.get(norm_chave(dep["nome"])) or totais_por_nome.get(_sem_cargo(dep["nome"]))
        if not r:
            for k, v in totais_por_nome.items():
                if _sem_cargo(k) == _sem_cargo(dep["nome"]):
                    r = v
                    break
        dep["total"] = r["total"] if r else 0
        dep["por_grupo"] = r["por_grupo"] if r else {}
    escrever("aleto.json", {
        "fonte": {"nome": "Assembleia Legislativa do Tocantins (ALETO) — SAPL e página de deputados",
                  "url": "https://sapl.al.to.leg.br/"},
        "deputados": deputados,
        "totais": {
            "qtd": len(itens), "deputados": len(deputados),
            "por_ano": [{"ano": a, "qtd": q} for a, q in sorted(por_ano.items(), reverse=True)],
            "periodo": [min(datas, default=""), max(datas, default="")],
        },
        "por_grupo": [{"grupo": g, "qtd": q} for g, q in por_grupo.most_common()],
        "por_tipo": [{"tipo": t, "qtd": q} for t, q in por_tipo.most_common()],
        "por_situacao": [{"situacao": s, "qtd": q} for s, q in por_situacao.most_common(20)],
        "por_autor": ranking,
        "itens": itens,
    })


# ---------------------------------------------------------------------------
# 5. Folha de pagamento da Câmara de Palmas (portal NucleoGov da Câmara)
# ---------------------------------------------------------------------------

def ng_camara(acao, timeout=90, tentativas=2, **params):
    """Chama uma ação da API do portal da Câmara de Palmas (NucleoGov).

    A API recebe POST /api com multi_request=true e params em JSON. Ex.:
    {"0": {"acao": "sgservidores/listar", "ano": "2026", "mes": "11", "limit": "0, 2000"}}.
    """
    p = dict(params)
    p["acao"] = acao
    dados = {"multi_request": "true", "params": json.dumps({"0": p})}
    headers = {
        "X-Requested-With": "XMLHttpRequest",
        "Referer": PORTAL_CAMARA_FOLHA,
        "Origin": PORTAL_CAMARA,
    }
    r = baixar_json(PORTAL_CAMARA + "/api", dados=dados, headers=headers, timeout=timeout, tentativas=tentativas)
    if isinstance(r, list):
        return r[0] if r else []
    if isinstance(r, dict):
        return r.get("0", r)
    return r


def coletar_camara_folha():
    """Folha de pagamento da Câmara Municipal de Palmas (fonte oficial NucleoGov)."""
    log("Camara folha (portal NucleoGov)")
    hoje = datetime.now(timezone(timedelta(hours=-3)))
    achado = None
    for ano in (hoje.year, hoje.year - 1):
        inicio = hoje.month if ano == hoje.year else 12
        for mes in range(inicio, 0, -1):
            resta = prazo_restante()
            if resta is not None and resta <= 60:
                raise RuntimeError("prazo da coleta esgotado ao procurar a folha da Camara")
            try:
                # uma tentativa só: se o portal não responde, não adianta repetir para os 12 meses
                r = ng_camara("sgservidores/listar", timeout=60, tentativas=1, ano=str(ano), mes=str(mes), order={}, limit="0, 1")
            except Exception as e:  # noqa: BLE001
                raise RuntimeError(f"portal da Camara sem resposta (mes {mes:02d}/{ano}): {e}")
            total = int(r.get("total") or 0) if isinstance(r, dict) else 0
            if total:
                achado = (ano, mes, total)
                break
        if achado:
            break
    if not achado:
        raise RuntimeError("folha da Camara sem dados nos ultimos meses")
    ano, mes, total = achado
    log("folha", f"{mes:02d}/{ano}", "linhas", total)
    dados = []
    off = 0
    while len(dados) < total:
        r = ng_camara("sgservidores/listar", ano=str(ano), mes=str(mes), order={}, limit=f"{off}, 2000")
        lote = r.get("dados", []) if isinstance(r, dict) else []
        if not lote:
            break
        dados.extend(lote)
        off += len(lote)
        if len(lote) < 2000:
            break

    # "Folha Normal" é o pagamento do mês. "Adiantamento de 13º Salário" e "Rescisão" são contados à parte.
    normal = [x for x in dados if (x.get("tipo") or "") == "Folha Normal"]
    adiant = [x for x in dados if "13" in (x.get("tipo") or "")]
    ver = [x for x in normal if (x.get("cargo") or "").strip().upper() in ("VEREADOR", "VEREADORA")]
    base = max((num(x.get("salario_base")) for x in ver), default=0.0)
    vereadores = sorted([{
        "nome": (x.get("nome") or "").strip(),
        "bruto": money(x.get("proventos")),
        "liquido": money(x.get("liquido")),
        "vinculo": (x.get("vinculo") or "").strip(),
        "situacao": (x.get("situacao_servidor") or "").strip(),
    } for x in ver], key=lambda v: v["nome"])

    gab = defaultdict(lambda: {"pessoas": 0, "bruto": 0.0, "liquido": 0.0, "cargos": Counter()})
    for x in normal:
        loc = (x.get("lotacao") or x.get("local_trabalho") or "").strip()
        up = loc.upper()
        if up.startswith("GAB") or "GABINETE" in up:
            g = gab[loc]
            g["pessoas"] += 1
            g["bruto"] += num(x.get("proventos"))
            g["liquido"] += num(x.get("liquido"))
            g["cargos"][(x.get("cargo") or "").strip()] += 1
    gabinetes = sorted([{
        "gabinete": k,
        "pessoas": v["pessoas"],
        "bruto": round(v["bruto"], 2),
        "liquido": round(v["liquido"], 2),
        "cargo_maior": (top(v["cargos"], 1)[0]["nome"] if v["cargos"] else ""),
    } for k, v in gab.items()], key=lambda g: -g["bruto"])

    itens = [{
        "nome": (x.get("nome") or "").strip(),
        "cargo": (x.get("cargo") or "").strip(),
        "lotacao": (x.get("lotacao") or "").strip(),
        "vinculo": (x.get("vinculo") or "").strip(),
        "situacao": (x.get("situacao_servidor") or "").strip(),
        "bruto": money(x.get("proventos")),
        "liquido": money(x.get("liquido")),
    } for x in normal]
    itens.sort(key=lambda x: -x["bruto"])

    por_cargo = defaultdict(float)
    for x in normal:
        por_cargo[(x.get("cargo") or "").strip()] += num(x.get("proventos"))

    escrever("camara_folha.json", {
        "fonte": PORTAL_CAMARA_FOLHA,
        "periodo": {"ano": ano, "mes": mes, "rotulo": f"{MESES[mes]} de {ano}"},
        "observacao": ("Folha de pagamento da Câmara Municipal de Palmas, como o portal oficial publica (NucleoGov). "
                       "Bruto é o total antes dos descontos; líquido é o que a pessoa recebe. "
                       "A folha do mês também traz o adiantamento de 13º salário (metade do valor), mostrado à parte para não somar duas vezes. "
                       "Gabinete aqui é a soma dos salários brutos das pessoas lotadas no gabinete naquele mês; não é verba paga ao vereador. "
                       "Cada pessoa aparece pelo nome completo, como no portal; o site não junta nomes."),
        "totais": {
            "linhas": len(dados),
            "pessoas": len({x.get("matricula") for x in normal}),
            "folha_normal_bruto": round(sum(num(x.get("proventos")) for x in normal), 2),
            "folha_normal_liquido": round(sum(num(x.get("liquido")) for x in normal), 2),
            "adiantamento_13": round(sum(num(x.get("proventos")) for x in adiant), 2),
            "vereador_base": round(base, 2),
            "vereador_bruto": round(sum(v["bruto"] for v in vereadores), 2),
            "vereador_liquido": round(sum(v["liquido"] for v in vereadores), 2),
            "vereadores": len(vereadores),
            "gabinetes": len(gabinetes),
            "gabinetes_pessoas": sum(g["pessoas"] for g in gabinetes),
            "gabinetes_bruto": round(sum(g["bruto"] for g in gabinetes), 2),
            "gabinetes_liquido": round(sum(g["liquido"] for g in gabinetes), 2),
        },
        "vereadores": vereadores,
        "gabinetes": gabinetes,
        "por_cargo": top(por_cargo, 15),
        "itens": itens,
    })


def escrever_salarios():
    """Valores fixados em lei/decreto (com link da fonte) para cada cargo."""
    folha = None
    try:
        with open(os.path.join(SAIDA, "camara_folha.json"), encoding="utf-8") as f:
            folha = json.load(f)
    except Exception:  # noqa: BLE001
        folha = None
    tf = (folha or {}).get("totais", {})
    rot = (folha or {}).get("periodo", {}).get("rotulo", "")
    ver_subs = tf.get("vereador_base") or None
    if ver_subs:
        ver_base = (f"Folha de pagamento da Câmara de Palmas (portal oficial NucleoGov), cargo VEREADOR: "
                    f"salário base de R$ {ver_subs:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".") + ".")
        ver_desde = f"folha de {rot}"
        ver_gab = ("Gabinete com até 11 cargos em comissão (Lei municipal nº 3.178/2025) e verba de gabinete limitada a 50% da verba de deputado estadual (Lei nº 2.492/2019). "
                   f"Na folha de {rot}, os {tf.get('gabinetes', 0)} gabinetes custaram R$ {tf.get('gabinetes_bruto', 0):,.2f} brutos para pagar {tf.get('gabinetes_pessoas', 0)} pessoas (lista completa na aba Salários). ".replace(",", "X").replace(".", ",").replace("X", ".") +
                   "A Cota para o Exercício da Atividade Parlamentar (Codap) equivale a 90% da cota dos deputados estaduais (Resolução nº 231/2023, alterada pela nº 245/2024) e é publicada à parte, no sistema Prodata, que bloqueou o robô.")
    else:
        ver_base = "O site não localizou o valor do subsídio dos vereadores; consulte o portal da Câmara."
        ver_desde = "—"
        ver_gab = "Gabinete com até 11 cargos em comissão (Lei municipal nº 3.178/2025) e verba de gabinete limitada a 50% da verba de deputado estadual (Lei nº 2.492/2019)."
    escrever("salarios.json", {
        "atualizado_em": datetime.now(timezone(timedelta(hours=-3))).isoformat(timespec="seconds"),
        "observacao": ("Os valores abaixo são os subsídios fixados em lei ou decreto. Não é a folha real: "
                       "a folha pode ter descontos, 13º, férias e ajudas de custo. Exceção: a folha da Câmara de Palmas "
                       "é coletada do portal oficial (aba Salários: subsídio dos vereadores, salários e equipe de cada gabinete no mês). "
                       "O site não coleta a folha nominal do Estado (portal bloqueia acesso automatizado) nem a da ALETO (exige captcha)."),
        "cargos": [
            {"cargo": "Governador do Tocantins", "nome": "Wanderlei Barbosa", "partido": "Republicanos",
             "subsidio": 32518.44, "desde": "maio/2025", "base": "Lei estadual nº 4.667/2025 (altera a Lei nº 4.367/2024)",
             "fonte": "https://sapl.al.to.leg.br/media/sapl/public/normajuridica/2025/1165/lei_4667-2025.pdf",
             "gabinete": "O site não localizou um valor único de verba de gabinete do governador. As despesas da estrutura do governador aparecem na aba Governo do Tocantins (diárias e despesas por órgão: Secretaria Executiva da Governadoria, Casa Civil, Casa Militar e Secretaria de Comunicação)."},
            {"cargo": "Vice-governador do Tocantins", "nome": "Laurez Moreira", "partido": "PSD",
             "subsidio": 20811.80, "desde": "maio/2025", "base": "Lei estadual nº 4.667/2025",
             "fonte": "https://sapl.al.to.leg.br/media/sapl/public/normajuridica/2025/1165/lei_4667-2025.pdf",
             "gabinete": "Não há verba de gabinete legislativa; o vice-governador usa a estrutura do Executivo estadual."},
            {"cargo": "Deputado(a) estadual (24 em exercício em dez/2026)", "nome": "Ver lista na aba Assembleia",
             "partido": "Ver na aba Assembleia", "subsidio": 34774.64, "desde": "fev/2025",
             "base": "Lei estadual nº 4.073/2022",
             "fonte": "https://sapl.al.to.leg.br/media/sapl/public/normajuridica/2022/509/lei_4073-2022.pdf",
             "gabinete": "Verba de gabinete de R$ 165.806,07 por mês para pagar a equipe (Ato da Mesa nº 7/2019; Manual do Parlamentar 2026). Até 65 secretários parlamentares, com salários de R$ 1.630,00 a R$ 7.250,00, mais três cargos fixos (chefe de gabinete, assessor especial e ajudante júnior). A verba não vai para o bolso do deputado: é o limite para contratar pessoal.",
             "fonte_gabinete": "https://www.al.to.leg.br/arquivos/orientacoes-p-posse_82948.PDF",
             "verba_indenizatoria": "A ALETO publica a verba indenizatória de cada deputado por mês, mas só em PDF: https://al.to.leg.br/transparencia/verbaIndenizatoria"},
            {"cargo": "Prefeito de Palmas", "nome": "Eduardo Siqueira Campos", "partido": "Podemos",
             "subsidio": 39643.08, "desde": "fev/2025 (com revisão anual em janeiro)",
             "base": "Decreto Legislativo nº 2/2024, de 29/11/2024 (Diário Oficial de Palmas de 4/12/2024)",
             "fonte": "https://diariooficial.palmas.to.gov.br/media/diario/3603-4-12-2024-21-38-0.pdf",
             "gabinete": "O site não localizou valor único de verba de gabinete do prefeito. As despesas e diárias dos órgãos da Prefeitura aparecem nas abas Prefeitura de Palmas e Governo do Tocantins."},
            {"cargo": "Vice-prefeito de Palmas", "nome": "Pastor Carlos Eduardo", "partido": "Agir",
             "subsidio": 31714.46, "desde": "fev/2025 (com revisão anual em janeiro)",
             "base": "Decreto Legislativo nº 2/2024",
             "fonte": "https://diariooficial.palmas.to.gov.br/media/diario/3603-4-12-2024-21-38-0.pdf",
             "gabinete": "Não há verba de gabinete legislativa; o vice-prefeito usa a estrutura da Prefeitura."},
            {"cargo": "Vereador(a) de Palmas (23 em exercício em 2025–2028)", "nome": "Ver lista na aba Câmara de Palmas (e a folha abaixo)",
             "partido": "Ver na aba Salários", "subsidio": ver_subs, "desde": ver_desde,
             "base": ver_base,
             "fonte": PORTAL_CAMARA_FOLHA,
             "gabinete": ver_gab,
             "fonte_gabinete": "https://legislativo.palmas.to.gov.br/media/leis/lei-ordinaria-3.178-2025-04-22-23-4-2025-14-5-49.pdf"},
        ],
    })


# ---------------------------------------------------------------------------
# 7. Quem Resolve? (fonte secundária: contatos, comissões e eleitos do TO)
#    Iniciativa cívica independente. Os dados vêm dos portais oficiais (Câmara de
#    Palmas, ALETO, Câmara dos Deputados e TSE) e o site aponta o perfil oficial
#    de cada parlamentar. Quando divergir da fonte oficial, vale a fonte oficial.
# ---------------------------------------------------------------------------

def _qr_limpar(s):
    s = re.sub(r"<!--.*?-->", "", s or "", flags=re.S)
    s = re.sub(r"<[^>]+>", " ", s)
    s = _html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def _qr_fone(t):
    t = re.sub(r"[^0-9()+\-\s]", "", t or "").strip()
    return re.sub(r"\s+", " ", t)


def _qr_comissoes_texto(com_txt):
    com_txt = _qr_limpar(com_txt)
    antes, depois = com_txt, ""
    if "Integra:" in com_txt:
        antes, depois = com_txt.split("Integra:", 1)
    res = []
    for m in re.finditer(r"Comissão\s+(?:de|da|do)\s+[^.]+?(?=\.|$)", antes):
        c = m.group(0).strip()
        if c and c not in res:
            res.append(c)
    for c in re.split(r",\s+(?=Comissão\s)", depois.strip().rstrip(".")):
        c = c.strip().rstrip(".")
        if c and c not in res:
            res.append(c)
    return res


def _qr_parlamentares(s):
    partes = re.split(r'<li id="parlamentar-', s)[1:]
    out = []
    for p in partes:
        p = re.split(r"</ul></section>|<section", p)[0]
        m = re.match(r"([a-z0-9-]+)", p)
        if not m:
            continue
        mnome = re.search(r"<h3[^>]*>(.*?)</h3>", p, re.S)
        nome = _qr_limpar(mnome.group(1)) if mnome else ""
        if not nome:
            continue
        mpart = re.search(r'<div class="min-w-0">.*?<p class="text-xs text-slate-400">(.*?)</p>', p, re.S)
        partido = _qr_limpar(mpart.group(1)) if mpart else ""
        mfoto = re.search(r'<img src="([^"]+)"', p)
        foto = _html.unescape(mfoto.group(1)) if mfoto else ""
        mcom = re.search(r'<p class="mt-2 text-xs leading-relaxed text-slate-300">(.*?)</p>', p, re.S)
        com_txt = _qr_limpar(mcom.group(1)) if mcom else ""
        emails, telefones, whats, redes, perfil = [], [], "", [], ""
        for ma in re.finditer(r'<a href="([^"]+)"[^>]*>(.*?)</a>', p, re.S):
            href = _html.unescape(ma.group(1))
            txt = _qr_limpar(ma.group(2))
            if href.startswith("mailto:"):
                e = href[7:].strip()
                if e and e not in emails:
                    emails.append(e)
            elif href.startswith("tel:"):
                f = _qr_fone(txt) or _qr_fone(href[4:].replace("%20", " "))
                if f and f not in telefones:
                    telefones.append(f)
            elif "wa.me/" in href:
                whats = href
            elif "instagram.com/" in href:
                usuario = href.split("instagram.com/")[1].split("?")[0].strip("/")
                if usuario:
                    redes.append({"tipo": "Instagram", "usuario": "@" + usuario,
                                  "url": "https://www.instagram.com/" + usuario + "/"})
            elif "Perfil no site oficial" in txt:
                perfil = href
        out.append({
            "id": m.group(1), "nome": nome, "partido": partido, "foto": foto,
            "comissoes": _qr_comissoes_texto(com_txt),
            "comissoes_texto": com_txt,
            "cargo_comissao": (re.search(r"(Presidente|Vice-presidente)\s+(?:da|do)\s+Comissão", com_txt).group(1)
                               if re.search(r"(Presidente|Vice-presidente)\s+(?:da|do)\s+Comissão", com_txt) else ""),
            "emails": emails, "telefones": telefones, "whatsapp": whats,
            "redes": redes, "perfil_oficial": perfil,
        })
    return out


def _qr_temas(s):
    out = []
    padrao = r'<li class="rounded-2xl border border-slate-800 px-4 py-3">(.*?)</li>(?=<li class="rounded-2xl border border-slate-800 px-4 py-3">|</ul>)'
    for m in re.finditer(padrao, s, re.S):
        b = m.group(1)
        mt = re.search(r'<p class="text-sm font-semibold text-white"><span aria-hidden="true">([^<]*)</span>(.*?)</p>', b, re.S)
        if not mt:
            continue
        coms = [_qr_limpar(x) for x in re.findall(r'<a href="#comissao-[^"]*"[^>]*>(.*?)</a>', b, re.S)]
        pres = re.search(r"presidida por\s*<span><a [^>]*>(.*?)</a></span>", b, re.S)
        out.append({
            "tema": _qr_limpar(mt.group(2)),
            "emoji": _html.unescape(mt.group(1)).strip(),
            "comissoes": [c for c in coms if c],
            "presidente": _qr_limpar(pres.group(1)) if pres else None,
            "disputado": "Tema disputado" in b,
        })
    return out


def _qr_eleitos(s):
    txt = _qr_limpar(s)
    out = {"renovacao": [], "governador": None, "vice": None, "senadores": [],
           "deputados_estaduais": [], "deputados_federais": []}
    for m in re.finditer(r"(\d+)\s*%\s*de renovação entre os\s*(\d+)\s*deputados (federais|estaduais)\s*\((\d+) reeleitos\)", txt):
        out["renovacao"].append({"cargo": "deputados " + m.group(3), "total": int(m.group(2)),
                                 "reeleitos": int(m.group(4)), "percentual_renovacao": int(m.group(1))})
    mdata = re.search(r"dados de (\d{2}/\d{2}/\d{4})", txt)
    out["atualizado"] = mdata.group(1) if mdata else ""

    def itens_apos(pos):
        fim = s.find("</section>", pos)
        bloco = s[pos:fim if fim > 0 else len(s)]
        itens = []
        for mi in re.finditer(r'<li class="flex items-start[^"]*">(.*?)</li>', bloco, re.S):
            b = mi.group(1)
            mn = re.search(r'<p class="text-sm font-semibold text-white">(.*?)<span class="font-normal text-slate-400">\((.*?)\)</span></p>', b, re.S)
            if not mn:
                continue
            mc = re.search(r'<a href="([^"]+)"[^>]*>Contato de hoje</a>', b)
            contato = _html.unescape(mc.group(1)) if mc else ""
            if contato.startswith("/"):
                contato = QUEMRESOLVE + contato
            ms = re.search(r'<span class="shrink-0 rounded-full[^"]*">(.*?)</span>', b, re.S)
            mv = re.search(r'Vice:\s*([^<]+)', b)
            itens.append({
                "nome": _qr_limpar(mn.group(1)), "partido": _qr_limpar(mn.group(2)),
                "situacao": _qr_limpar(ms.group(1)) if ms else "",
                "contato_hoje": contato,
                "vice": _qr_limpar(mv.group(1)) if mv else None,
            })
        return itens

    for mh in re.finditer(r"<h2[^>]*>(.*?)</h2>", s, re.S):
        titulo = _qr_limpar(mh.group(1))
        if titulo == "Governador eleito do Tocantins" or titulo.startswith("Governador eleito"):
            it = itens_apos(mh.end())
            if it:
                out["governador"] = it[0]
                out["vice"] = it[0].get("vice")
                it[0]["vice"] = None
        elif "Senadores eleitos" in titulo:
            out["senadores"] = itens_apos(mh.end())
        elif "Deputados estaduais" in titulo and "eleitos" in titulo:
            out["deputados_estaduais"] = itens_apos(mh.end())
        elif "Deputados federais" in titulo and "eleitos" in titulo:
            out["deputados_federais"] = itens_apos(mh.end())
    return out


def _qr_entenda(caminho):
    url = QUEMRESOLVE + caminho
    s = baixar(url, timeout=60).decode("utf-8", "ignore")
    mt = re.search(r"<title>(.*?)</title>", s, re.S)
    md = re.search(r'<meta name="description" content="([^"]*)"', s)
    mh = re.search(r"<h1[^>]*>(.*?)</h1>", s, re.S)
    fontes = []
    i = s.find("Fontes oficiais")
    if i >= 0:
        fim = s.find("</section>", i)
        bloco = s[i:fim if fim > 0 else len(s)]
        ul = re.search(r"<ul[^>]*>(.*?)</ul>", bloco, re.S)
        if ul:
            for li in re.findall(r"<li>(.*?)</li>", ul.group(1), re.S):
                ma = re.search(r'<a href="([^"]+)"[^>]*>(.*?)</a>', li, re.S)
                if not ma:
                    continue
                resto = _qr_limpar(li[ma.end():]).lstrip("— ").strip()
                fontes.append({"nome": _qr_limpar(ma.group(2)), "url": _html.unescape(ma.group(1)), "nota": resto})
    return {
        "url": url, "titulo": _qr_limpar(mh.group(1)) if mh else (_qr_limpar(mt.group(1)) if mt else ""),
        "descricao": _html.unescape(md.group(1)) if md else "",
        "fontes": fontes,
    }


def coletar_quemresolve():
    log("Quem Resolve? (contatos, comissoes e eleitos do TO)")
    res = {
        "fonte": {
            "nome": "Quem Resolve? — contatos, comissões e eleitos",
            "url": QUEMRESOLVE + "/",
            "nota": ("Iniciativa cívica independente e sem fins lucrativos. Os dados vêm dos portais oficiais "
                     "(Câmara de Palmas, ALETO, Câmara dos Deputados e TSE). Cada parlamentar traz o link do perfil "
                     "oficial quando o site o publica. Se algo divergir da fonte oficial, vale a fonte oficial."),
        },
        "gerado_em": datetime.now(timezone(timedelta(hours=-3))).isoformat(timespec="seconds"),
    }
    for chave, caminho in (("vereadores_palmas", "/vereadores/palmas-to"),
                           ("deputados_estaduais", "/deputados/to/estaduais"),
                           ("deputados_federais", "/deputados/to/federais")):
        url = QUEMRESOLVE + caminho
        log("QR", caminho)
        s = baixar(url, timeout=60).decode("utf-8", "ignore")
        mt = re.search(r"<title>(.*?)</title>", s, re.S)
        mcol = re.search(r"coletad[oa]s? em ([a-zç]+ de \d{4})", _qr_limpar(s))
        res[chave] = {
            "url": url,
            "titulo": _qr_limpar(mt.group(1)) if mt else "",
            "coletado": mcol.group(1) if mcol else "",
            "temas": _qr_temas(s),
            "parlamentares": _qr_parlamentares(s),
        }
        time.sleep(0.3)
    url = QUEMRESOLVE + "/eleitos-2026/to"
    log("QR", "/eleitos-2026/to")
    s = baixar(url, timeout=60).decode("utf-8", "ignore")
    mt = re.search(r"<title>(.*?)</title>", s, re.S)
    el = _qr_eleitos(s)
    el.update({"url": url, "titulo": _qr_limpar(mt.group(1)) if mt else ""})
    res["eleitos_2026"] = el
    res["entenda"] = []
    for caminho in ("/entenda", "/entenda/vereador", "/entenda/deputados", "/entenda/maquina-publica", "/entenda/direitos"):
        try:
            res["entenda"].append(_qr_entenda(caminho))
        except Exception as e:  # noqa: BLE001
            log("aviso entenda", caminho, e)
        time.sleep(0.2)
    escrever("quemresolve.json", res)


# ---------------------------------------------------------------------------
# 7. TCE-TO (Portal da Transparência do Tribunal de Contas do Estado do TO)
# ---------------------------------------------------------------------------

def _tce_filtro(pares):
    """Monta o dadosfilter do portal do TCE-TO: PHP serialize + base64."""
    corpo = ""
    for k, v in pares:
        corpo += 's:%d:"%s";' % (len(k), k)
        if isinstance(v, int):
            corpo += "i:%d;" % v
        else:
            corpo += 's:%d:"%s";' % (len(str(v)), str(v))
    return base64.b64encode(("a:%d:{%s}" % (len(pares), corpo)).encode()).decode()


def _tce_csv(caminho, pares):
    """Baixa uma tabela do TCE-TO em CSV (o portal exporta o filtro inteiro)."""
    filtro = _tce_filtro(pares)
    url = f"{TCE_TO}/{caminho}/DownloadCsv?dadosfilter={urllib.parse.quote(filtro, safe='')}"
    bruto = baixar(url, timeout=150)
    # o CSV mistura UTF-8 no conteúdo e latin-1 no cabeçalho; UTF-8 com troca lê tudo bem
    txt = bruto.decode("utf-8", "replace")
    return list(csv.reader(io.StringIO(txt)))


def _iso_br(s):
    """'31/12/2020' -> '2020-12-31'. Outro formato volta como veio."""
    s = (s or "").strip()
    m = re.match(r"^(\d{2})/(\d{2})/(\d{4})$", s)
    return f"{m.group(3)}-{m.group(2)}-{m.group(1)}" if m else s


def _tce_data_hora(s):
    """'14 12:00:00/12/2026' -> '2026-12-14'."""
    s = (s or "").strip()
    m = re.match(r"^(\d{1,2})\s+[\d:]+\s*/(\d{2})/(\d{4})", s)
    return f"{m.group(3)}-{m.group(2)}-{int(m.group(1)):02d}" if m else s


def coletar_tce():
    """Contratos, licitações, diárias e quadro de servidores do TCE-TO."""
    log("TCE-TO contratos")
    linhas = _tce_csv("contrato", [("inicio", 1), ("fim", 99999), ("boolcontrato", 1)])
    contratos, por_status, por_mod, por_fin, por_ano = [], Counter(), defaultdict(float), defaultdict(float), defaultdict(float)
    for r in linhas[1:]:
        if len(r) < 8:
            continue
        numero, ug, mod, fin, obj, vig, st, valor = [x.strip() for x in r[:8]]
        if not numero:
            continue
        v = money(valor)
        por_status[st or "Sem informação"] += 1
        por_mod[mod or "Sem informação"] += v
        por_fin[fin or "Sem informação"] += v
        m = re.search(r"/(\d{4})$", numero)
        por_ano[m.group(1) if m else "Sem ano"] += v
        contratos.append({
            "numero": numero, "unidade": ug, "modalidade": mod, "finalidade": fin,
            "objeto": obj[:300], "vigencia": _iso_br(vig), "status": st, "valor": v,
        })

    log("TCE-TO licitacoes")
    linhas = _tce_csv("licitacao", [("inicio", 1), ("fim", 99999)])
    licitacoes, lic_mod, lic_sit, lic_ano = [], Counter(), Counter(), Counter()
    for r in linhas[1:]:
        if len(r) < 7:
            continue
        # CSV do TCE-TO: Modalidade, Número, Data, Hora, Valor Estimado, Objeto, Situação
        mod, numero, data, hora, valor, obj, sit = [x.strip() for x in r[:7]]
        if not numero and not obj:
            continue
        v = money(valor)
        lic_mod[mod or "Sem informação"] += 1
        lic_sit[sit or "Sem informação"] += 1
        dt = _iso_br(data)
        m = re.search(r"/(\d{4})$", numero)
        ano = m.group(1) if m else (dt[:4] if len(dt) >= 4 else "")
        if ano:
            lic_ano[ano] += 1
        licitacoes.append({
            "numero": numero, "modalidade": mod, "situacao": sit, "data": dt,
            "objeto": obj[:300], "valor": v,
        })

    log("TCE-TO diarias")
    linhas = _tce_csv("execucaoOrcamentaria/diaria", [("inicio", 1), ("fim", 99999)])
    diarias, dia_unid, dia_ano = [], defaultdict(float), defaultdict(float)
    for r in linhas[1:]:
        if len(r) < 11:
            continue
        ben, cargo, unid, proc, qtd, port, saida, retorno, valor, destino, hist = [x.strip() for x in r[:11]]
        if not ben and not valor:
            continue
        v = money(valor)
        dia_unid[unid or "Sem informação"] += v
        sa = _tce_data_hora(saida)
        m = re.search(r"/(\d{4})$", port or "")
        ano = m.group(1) if m else sa[:4]
        if ano:
            dia_ano[ano] += v
        diarias.append({
            "beneficiario": ben, "cargo": cargo, "unidade": unid, "processo": proc,
            "quantidade": num(qtd), "portaria": port, "saida": sa, "retorno": _tce_data_hora(retorno),
            "valor": v, "destino": destino[:180], "historico": hist[:180],
        })
    diarias.sort(key=lambda x: (x["saida"], -x["valor"]), reverse=True)

    log("TCE-TO servidores")
    linhas = _tce_csv("quadroservidor", [("ativo", "true"), ("inicio", 1), ("fim", 99999)])
    servidores, srv_vinc, srv_lot, srv_cargo = [], Counter(), Counter(), Counter()
    for r in linhas[1:]:
        if len(r) < 8:
            continue
        # coluna 1 (CPF) não é usada nem publicada
        nome, _cpf, cargo, jornada, vinculo, lotacao, sit, ingresso = [x.strip() for x in r[:8]]
        if not nome:
            continue
        srv_vinc[vinculo or "Sem informação"] += 1
        srv_lot[lotacao or "Sem informação"] += 1
        srv_cargo[cargo or "Sem informação"] += 1
        servidores.append({
            "nome": nome, "cargo": cargo, "jornada": jornada, "vinculo": vinculo,
            "lotacao": lotacao, "situacao": sit, "ingresso": _iso_br((ingresso or "")[:10]),
        })
    servidores.sort(key=lambda x: x["nome"])

    escrever("tce_to.json", {
        "fonte": TCE_TO + "/",
        "fontes": {"contratos": TCE_TO + "/contrato", "licitacoes": TCE_TO + "/licitacao",
                    "diarias": TCE_TO + "/execucaoOrcamentaria/diaria", "servidores": TCE_TO + "/quadroservidor"},
        "totais": {
            "contratos_qtd": len(contratos), "contratos_valor": round(sum(x["valor"] for x in contratos), 2),
            "licitacoes_qtd": len(licitacoes), "licitacoes_estimado": round(sum(x["valor"] for x in licitacoes), 2),
            "diarias_qtd": len(diarias), "diarias_valor": round(sum(x["valor"] for x in diarias), 2),
            "servidores_qtd": len(servidores),
        },
        "contratos": {"por_status": [{"nome": k, "valor": v} for k, v in por_status.most_common()],
                      "por_modalidade": top(por_mod), "por_finalidade": top(por_fin),
                      "por_ano": [{"nome": k, "valor": round(v, 2)} for k, v in sorted(por_ano.items())],
                      "itens": contratos},
        "licitacoes": {"por_modalidade": [{"nome": k, "valor": v} for k, v in lic_mod.most_common()],
                       "por_situacao": [{"nome": k, "valor": v} for k, v in lic_sit.most_common()],
                       "por_ano": [{"nome": k, "valor": v} for k, v in sorted(lic_ano.items())],
                       "itens": licitacoes},
        "diarias": {"por_unidade": top(dia_unid),
                    "por_ano": [{"nome": k, "valor": round(v, 2)} for k, v in sorted(dia_ano.items())],
                    "itens": diarias},
        "servidores": {"por_vinculo": [{"nome": k, "valor": v} for k, v in srv_vinc.most_common()],
                       "por_lotacao": [{"nome": k, "valor": v} for k, v in srv_lot.most_common(20)],
                       "por_cargo": [{"nome": k, "valor": v} for k, v in srv_cargo.most_common(20)],
                       "itens": servidores},
    })


# ---------------------------------------------------------------------------
# 8. Portal do Cidadão da Prefeitura de Palmas (contratos, sanções e folha)
# ---------------------------------------------------------------------------

def coletar_palmas_portal():
    """Contratos, sanções administrativas e folha de servidores do Portal do Cidadão de Palmas."""
    # Contratos (inclui aditivos e distratos; o site separa os contratos)
    log("Palmas contratos")
    dados = []
    off = 0
    while True:
        d = api_palmas("sgcontratos", {"acao": "listar", "limit": f"{off}, 2000"}, timeout=120)
        lote = d.get("dados", []) if isinstance(d, dict) else []
        total = int(d.get("total") or 0) if isinstance(d, dict) else 0
        dados.extend(lote)
        if not lote or len(dados) >= total:
            break
        off += len(lote)
    itens, por_sit, por_orgao, por_ano, por_forn = [], Counter(), defaultdict(float), defaultdict(float), defaultdict(float)
    n_adit = n_dist = 0
    v_adit = 0.0
    for r in dados:
        tipo = r.get("tipo") or ""
        valor = money(r.get("valor"))
        if tipo != "Contrato":
            if tipo == "Aditivo":
                n_adit += 1
                v_adit += valor
            elif tipo == "Distrato":
                n_dist += 1
            continue
        nomes = []
        try:
            for c in json.loads(r.get("contratados") or "[]"):
                if c.get("nome"):
                    nomes.append(str(c["nome"]).strip())
        except Exception:  # noqa: BLE001
            pass
        contratado = "; ".join(nomes)
        org = (r.get("orgao") or "Sem informação").strip()
        dt = (r.get("data_publicacao") or r.get("data_firmatura") or "")[:10]
        ano = str(r.get("ano") or (dt[:4] if dt else ""))
        por_sit[r.get("situacao") or "Sem informação"] += 1
        por_orgao[org] += valor
        if ano:
            por_ano[ano] += valor
        if contratado:
            por_forn[contratado] += valor
        itens.append({
            "numero": str(r.get("numero") or ""), "ano": ano, "orgao": org,
            "objeto": (r.get("objeto") or "").strip()[:240], "valor": valor,
            "data": dt, "firmatura": (r.get("data_firmatura") or "")[:10],
            "inicio": (r.get("inicio_vigencia") or "")[:10], "fim": (r.get("fim_vigencia") or "")[:10],
            "situacao": r.get("situacao") or "", "contratado": contratado,
        })
    itens.sort(key=lambda x: (-x["valor"], x["data"]), reverse=False)
    top_contratos = sorted(itens, key=lambda x: -x["valor"])[:100]
    itens.sort(key=lambda x: (x["data"], -x["valor"]), reverse=True)
    escrever("palmas_contratos.json", {
        "fonte": PORTAL_PALMAS + "/cidadao/informacao/sgcontratos",
        "totais": {"qtd": len(itens), "valor": round(sum(x["valor"] for x in itens), 2),
                   "aditivos_qtd": n_adit, "aditivos_valor": round(v_adit, 2), "distratos_qtd": n_dist},
        "por_situacao": [{"nome": k, "valor": v} for k, v in por_sit.most_common()],
        "por_orgao": top(por_orgao, 30),
        "por_ano": [{"nome": k, "valor": round(v, 2)} for k, v in sorted(por_ano.items())],
        "top_fornecedores": top(por_forn, 40),
        "top_contratos": top_contratos,
        "itens": itens,
    })

    # Sanções administrativas
    log("Palmas sancoes")
    cats = {str(x.get("id")): x.get("valor") for x in api_palmas("sancoes_administrativas", {"acao": "listarCategorias"})}
    if not cats:
        cats = {"1": "Advertência", "2": "Multa", "3": "Impedimento de licitar e contratar",
                "4": "Declaração de inidoneidade para licitar ou contratar", "5": "Suspensão"}
    d = api_palmas("sancoes_administrativas", {"acao": "buscaAvancada", "limit": "0, 1000"}, timeout=120)
    sancoes, por_cat, declaracoes = [], Counter(), 0
    for r in (d.get("dados", []) if isinstance(d, dict) else []):
        ids = [x.strip() for x in str(r.get("categoria_id") or "").split(",") if x.strip()]
        nomes_cat = [cats.get(i, i) for i in ids]
        if not nomes_cat:
            # registro de "declaração de inexistência de sanções", sem empresa punida
            declaracoes += 1
            continue
        for c in nomes_cat:
            por_cat[c] += 1
        desc = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", r.get("descricao") or "")).strip()
        sancoes.append({
            "nome": (r.get("nome") or "").strip(), "cnpj": r.get("cpf_cnpj") or "",
            "inicio": (r.get("inicio") or "")[:10], "termino": (r.get("termino") or "")[:10],
            "sancao": ", ".join(nomes_cat), "descricao": desc[:900],
            "link": r.get("link") or "",
        })
    sancoes.sort(key=lambda x: x["inicio"], reverse=True)
    escrever("palmas_sancoes.json", {
        "fonte": PORTAL_PALMAS + "/cidadao/informacao/sancoes_administrativas",
        "totais": {"qtd": len(sancoes), "declaracoes": declaracoes},
        "categorias": [{"nome": k, "valor": v} for k, v in por_cat.most_common()],
        "itens": sancoes,
    })

    # Folha de pagamento dos servidores da Prefeitura (mês mais recente)
    log("Palmas folha")
    dados = []
    off = 0
    d = api_palmas("sgservidores/listar", {"acao": "listar", "limit": "0, 1"}, timeout=120)
    total = int(d.get("total") or 0) if isinstance(d, dict) else 0
    ult = d.get("ultimoMes") or {} if isinstance(d, dict) else {}
    ano, mes = str(ult.get("ano") or ""), str(ult.get("mes") or "")
    while off < total:
        d = api_palmas("sgservidores/listar", {"acao": "listar", "ano": ano, "mes": mes, "limit": f"{off}, 2000"}, timeout=150)
        lote = d.get("dados", []) if isinstance(d, dict) else []
        if not lote:
            break
        dados.extend(lote)
        off += len(lote)
        log(f"folha {len(dados)}/{total}")
    normal = [x for x in dados if (x.get("tipo") or "") == "Folha Normal"]
    por_tipo = defaultdict(lambda: {"qtd": 0, "bruto": 0.0})
    por_orgao = defaultdict(float)
    por_cargo = defaultdict(float)
    por_vinc = defaultdict(float)
    for x in dados:
        t = (x.get("tipo") or "Sem informação").strip()
        por_tipo[t]["qtd"] += 1
        por_tipo[t]["bruto"] += num(x.get("proventos"))
        if (x.get("tipo") or "") == "Folha Normal":
            b = num(x.get("proventos"))
            por_orgao[(x.get("orgao") or "Sem informação").strip()] += b
            por_cargo[(x.get("cargo") or "Sem informação").strip()] += b
            por_vinc[(x.get("vinculo") or "Sem informação").strip()] += b
    pessoas = sorted([{
        "nome": (x.get("nome") or "").strip(), "orgao": (x.get("orgao") or "").strip(),
        "cargo": (x.get("cargo") or "").strip(), "lotacao": (x.get("lotacao") or "").strip(),
        "vinculo": (x.get("vinculo") or "").strip(), "bruto": money(x.get("proventos")),
        "liquido": money(x.get("liquido")),
    } for x in normal], key=lambda p: -p["bruto"])
    escrever("palmas_folha.json", {
        "fonte": PORTAL_PALMAS + "/cidadao/transparencia/folhas",
        "periodo": {"ano": ano, "mes": mes,
                    "rotulo": (MESES[int(mes)] if mes.isdigit() and 1 <= int(mes) <= 12 else mes) + " de " + ano},
        "observacao": ("Folha de pagamento dos servidores da Prefeitura de Palmas, como o Portal do Cidadão publica (NucleoGov). "
                       "Bruto é o total antes dos descontos; líquido é o que a pessoa recebe. A folha do mês também traz adiantamento de 13º salário, "
                       "complementares e outros tipos, mostrados à parte para não somar duas vezes. O site não junta nomes."),
        "totais": {"linhas": len(dados), "pessoas": len({x.get("matricula") for x in normal}),
                   "folha_normal_bruto": round(sum(num(x.get("proventos")) for x in normal), 2),
                   "folha_normal_liquido": round(sum(num(x.get("liquido")) for x in normal), 2)},
        "por_tipo": [{"nome": k, "qtd": v["qtd"], "bruto": round(v["bruto"], 2)}
                     for k, v in sorted(por_tipo.items(), key=lambda kv: -kv[1]["bruto"])],
        "por_orgao": top(por_orgao, 30),
        "por_cargo": top(por_cargo, 20),
        "por_vinculo": top(por_vinc),
        "top_pessoas": pessoas[:150],
    })


# ---------------------------------------------------------------------------
# 9. Portais NucleoGov do interior do TO (prefeituras e câmaras do catálogo)
#    Mesma API pública do Portal do Cidadão de Palmas: POST /api/<módulo>
#    com acao=listar e paginação por limit="inicio, quantidade".
# ---------------------------------------------------------------------------

CATS_NUCLEOGOV = (
    "Prefeituras — Portal do Cidadão / acesso à informação (NucleoGov)",
    "Câmaras — acesso à informação (NucleoGov)",
)
MESES_ABREV = ["", "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]


def ng_portais():
    """Lista os portais NucleoGov confirmados no catálogo de fontes (site/dados/fontes.json)."""
    with open(os.path.join(SAIDA, "fontes.json"), encoding="utf-8") as f:
        cat = json.load(f)
    portais = []
    for c in cat.get("categorias", []):
        if c.get("nome") not in CATS_NUCLEOGOV:
            continue
        tipo = "prefeitura" if c["nome"].startswith("Prefeituras") else "camara"
        for it in c.get("itens", []):
            nome = re.sub(r"^(Prefeitura|Câmara)\s+de\s+", "", it["nome"]).split(" — ")[0].strip()
            base = it["url"].strip().rstrip("/")
            portais.append({
                "id": re.sub(r"[^a-z0-9]+", "-", norm_chave(nome).lower()).strip("-") + "-" + tipo,
                "tipo": tipo, "nome": nome, "portal": base + "/",
            })
    return portais


def ng_post(base, caminho, params, timeout=60):
    headers = {
        "X-NucleoGov-Services": "true",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": base + "/",
        "Origin": base,
    }
    return baixar_json(base + "/api/" + caminho, dados=params, headers=headers, timeout=timeout, tentativas=2)


def ng_listar(base, caminho, params=None, pagina=2000, timeout=60, teto=250000):
    """Baixa todas as páginas de um módulo. Devolve (linhas, total informado, meta da 1ª resposta)."""
    p0 = dict(params or {})
    p0.setdefault("acao", "listar")
    linhas, meta = [], {}
    off = 0
    while True:
        p = dict(p0)
        p["limit"] = f"{off}, {pagina}"
        d = ng_post(base, caminho, p, timeout=timeout)
        if isinstance(d, list):
            lote, total = d, len(d)
        elif isinstance(d, dict):
            lote = d.get("dados") or d.get("data") or []
            try:
                total = int(d.get("total") or 0)
            except (TypeError, ValueError):
                total = 0
        else:
            lote, total = [], 0
        if not meta and isinstance(d, dict):
            meta = d
        linhas.extend(lote)
        if not lote or len(linhas) >= total or len(linhas) >= teto:
            break
        off += len(lote)
        if len(lote) < pagina:
            break
    return linhas, total, meta


def _iso_data(s):
    s = str(s or "").strip()
    m = re.match(r"^(\d{2})/(\d{2})/(\d{4})", s)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", s)
    return m.group(0) if m else s[:10]


def _limpo(s, n=300):
    s = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", _html.unescape(str(s or "")))).strip()
    return s[:n]


def _ng_despesas(resumo, linhas, nomes_orgao, portal):
    if not linhas:
        return None
    por_mov = defaultdict(float)
    por_orgao = defaultdict(float)
    por_mes = defaultdict(float)
    maiores = []
    datas = []
    for r in linhas:
        if (r.get("tabela") or "") == "declaracoes":
            continue
        mov = str(r.get("movimento") or "").strip().title() or "Sem informação"
        campo = {"Empenho": "valor_empenho", "Liquidado": "valor_liquidacao", "Liquidação": "valor_liquidacao",
                 "Pagamento": "valor_pagamento", "Pago": "valor_pagamento"}.get(mov)
        # o campo "valor" traz o valor do movimento; os campos específicos podem vir zerados
        v = money(r.get("valor")) or money(r.get("valor_mov")) or (money(r.get(campo)) if campo else 0.0)
        por_mov[mov] += v
        d = _iso_data(r.get("data"))
        if d:
            datas.append(d)
        if mov not in ("Empenho", "Empenhado"):
            continue
        cod = str(r.get("orgao") or "")
        org = nomes_orgao.get(cod) or nomes_orgao.get(str(r.get("orgao_id") or "")) or ("Órgão " + cod if cod else "Sem informação")
        por_orgao[org] += v
        por_mes[d[:7]] += v
        maiores.append({
            "data": d, "orgao": org, "fornecedor": str(r.get("fornecedor") or "").strip(),
            "empenho": str(r.get("numero") or r.get("empenho") or ""),
            "valor": v, "descricao": _limpo(r.get("descricao"), 200), "fonte": portal,
        })
    maiores.sort(key=lambda x: -x["valor"])
    return {
        "qtd": len(linhas),
        "empenhado": round(por_mov.get("Empenho", 0) + por_mov.get("Empenhado", 0), 2),
        "liquidado": round(por_mov.get("Liquidado", 0) + por_mov.get("Liquidação", 0) + por_mov.get("Liquidacao", 0), 2),
        "pago": round(por_mov.get("Pagamento", 0) + por_mov.get("Pago", 0), 2),
        "periodo": [min(datas, default=""), max(datas, default="")],
        "por_orgao": [{"orgao": k, "valor": round(v, 2)} for k, v in sorted(por_orgao.items(), key=lambda kv: -kv[1])[:12]],
        "por_mes": [{"mes": k, "valor": round(v, 2)} for k, v in sorted(por_mes.items())],
        "maiores": maiores[:15],
    }


def _ng_diarias(linhas, portal):
    linhas = [r for r in linhas if (r.get("tabela") or "") != "declaracoes" and r.get("valor") not in (None, "")]
    if not linhas:
        return None
    por_orgao = defaultdict(float)
    maiores, datas = [], []
    for r in linhas:
        v = money(r.get("valor"))
        org = str(r.get("orgao_nome") or r.get("orgao") or "Sem informação").strip() or "Sem informação"
        por_orgao[org] += v
        ini = _iso_data(r.get("data_inicio"))
        if ini:
            datas.append(ini)
        maiores.append({
            "orgao": org, "favorecido": str(r.get("favorecido") or "").strip(),
            "cargo": str(r.get("cargo") or "").strip(), "inicio": ini, "fim": _iso_data(r.get("data_fim")),
            "destino": str(r.get("destino") or r.get("cidade") or "Sem informação").strip(),
            "qtd": num(r.get("quantidade")), "valor": v,
            "descricao": _limpo(r.get("descricao"), 180), "fonte": portal,
        })
    maiores.sort(key=lambda x: -x["valor"])
    return {
        "qtd": len(linhas), "valor": round(sum(x["valor"] for x in maiores), 2),
        "periodo": [min(datas, default=""), max(datas, default="")],
        "por_orgao": [{"orgao": k, "valor": round(v, 2)} for k, v in sorted(por_orgao.items(), key=lambda kv: -kv[1])[:12]],
        "maiores": maiores[:15],
    }


def _ng_licitacoes(linhas, portal):
    linhas = [r for r in linhas if (r.get("tabela") or "") != "declaracoes" and not isinstance(r.get("situacao"), list)]
    if not linhas:
        return None
    por_mod, por_sit = Counter(), Counter()
    itens = []
    for r in linhas:
        mod = str(r.get("modalidade") or "Sem informação").strip() or "Sem informação"
        sit = str(r.get("situacao") or "Sem informação").strip() or "Sem informação"
        por_mod[mod] += 1
        por_sit[sit] += 1
        itens.append({
            "numero": re.sub(r"<[^>]+>", "", str(r.get("label") or r.get("numero") or "")).strip(),
            "modalidade": mod, "situacao": sit, "orgao": str(r.get("orgao") or "").strip(),
            "data": _iso_data(r.get("data_publicacao") or r.get("data_abertura")),
            "objeto": _limpo(r.get("descricao") or r.get("objeto"), 240),
            "estimado": money(r.get("valor_estimado")), "homologado": money(r.get("valor_homologado")),
        })
    itens.sort(key=lambda x: (x["data"] or ""), reverse=True)
    return {
        "qtd": len(linhas),
        "estimado": round(sum(x["estimado"] for x in itens), 2),
        "homologado": round(sum(x["homologado"] for x in itens), 2),
        "por_modalidade": [{"nome": k, "valor": v} for k, v in por_mod.most_common(12)],
        "por_situacao": [{"nome": k, "valor": v} for k, v in por_sit.most_common(12)],
        "itens": itens[:15],
    }


def _ng_contratos(linhas, portal):
    linhas = [r for r in linhas if (r.get("tabela") or "") != "declaracoes" and str(r.get("tipo") or "") != "Declaração"
              and not isinstance(r.get("situacao"), list)]
    if not linhas:
        return None
    tipos = {(r.get("tipo") or "Contrato").strip() or "Contrato" for r in linhas}
    if not any("Contrato" in t for t in tipos):
        for r in linhas:
            r["tipo"] = "Contrato"
    por_sit, por_forn, por_ano = Counter(), defaultdict(float), defaultdict(float)
    itens, n_adit, n_dist = [], 0, 0
    v_adit, v_total = 0.0, 0.0
    datas = []
    for r in linhas:
        tipo = (r.get("tipo") or "Contrato").strip()
        valor = money(r.get("valor"))
        if tipo != "Contrato":
            if "Aditivo" in tipo:
                n_adit += 1
                v_adit += valor
            elif "Distrato" in tipo:
                n_dist += 1
            continue
        nomes = []
        try:
            for c in json.loads(r.get("contratados") or "[]"):
                if c.get("nome"):
                    nomes.append(str(c["nome"]).strip())
        except Exception:  # noqa: BLE001
            pass
        contratado = "; ".join(nomes)
        org = str(r.get("orgao") or "Sem informação").strip() or "Sem informação"
        dt = _iso_data(r.get("data_publicacao") or r.get("data_firmatura"))
        ano = str(r.get("ano") or (dt[:4] if dt else ""))
        por_sit[str(r.get("situacao") or "Sem informação")] += 1
        if contratado:
            por_forn[contratado] += valor
        if ano:
            por_ano[ano] += valor
        if dt:
            datas.append(dt)
        v_total += valor
        itens.append({
            "numero": str(r.get("numero") or ""), "ano": ano, "orgao": org,
            "objeto": _limpo(r.get("objeto"), 240), "valor": valor, "data": dt,
            "inicio": _iso_data(r.get("inicio_vigencia")), "fim": _iso_data(r.get("fim_vigencia")),
            "situacao": str(r.get("situacao") or "").strip(), "contratado": contratado,
        })
    itens.sort(key=lambda x: -x["valor"])
    return {
        "qtd": len(itens), "valor": round(v_total, 2), "aditivos_qtd": n_adit,
        "aditivos_valor": round(v_adit, 2), "distratos_qtd": n_dist,
        "periodo": [min(datas, default=""), max(datas, default="")],
        "por_situacao": [{"nome": k, "valor": v} for k, v in por_sit.most_common(10)],
        "por_ano": [{"nome": k, "valor": round(v, 2)} for k, v in sorted(por_ano.items())],
        "top_fornecedores": top(por_forn, 10),
        "itens": itens[:20],
    }


def _ng_sancoes(base, portal):
    d = ng_post(base, "sancoes_administrativas", {"acao": "buscaAvancada", "limit": "0, 1000"})
    linhas = (d.get("dados") or []) if isinstance(d, dict) else (d if isinstance(d, list) else [])
    if not linhas:
        return None
    cats = {"1": "Advertência", "2": "Multa", "3": "Impedimento de licitar e contratar",
            "4": "Declaração de inidoneidade para licitar ou contratar", "5": "Suspensão"}
    try:
        cl = ng_post(base, "sancoes_administrativas", {"acao": "listarCategorias"})
        if isinstance(cl, list) and cl:
            cats = {str(x.get("id")): x.get("valor") for x in cl}
    except Exception:  # noqa: BLE001
        pass
    sancoes, por_cat, declaracoes = [], Counter(), 0
    for r in linhas:
        ids = [x.strip() for x in str(r.get("categoria_id") or "").split(",") if x.strip()]
        if not ids:
            declaracoes += 1
            continue
        nomes_cat = [cats.get(i, i) for i in ids]
        for c in nomes_cat:
            por_cat[c] += 1
        sancoes.append({
            "nome": str(r.get("nome") or "").strip(), "cnpj": str(r.get("cpf_cnpj") or ""),
            "inicio": _iso_data(r.get("inicio")), "termino": _iso_data(r.get("termino")),
            "sancao": ", ".join(nomes_cat), "descricao": _limpo(r.get("descricao"), 500),
            "link": r.get("link") or "",
        })
    sancoes.sort(key=lambda x: x["inicio"], reverse=True)
    return {
        "qtd": len(sancoes), "declaracoes": declaracoes,
        "categorias": [{"nome": k, "valor": v} for k, v in por_cat.most_common()],
        "itens": sancoes[:30],
    }


def _ng_emendas(base, portal):
    status = {}
    try:
        st = ng_post(base, "emendas_parlamentares", {"acao": "listarStatusExecucao"})
        if isinstance(st, list):
            status = {str(x.get("id")): str(x.get("valor") or "") for x in st}
    except Exception:  # noqa: BLE001
        pass
    itens, declaracoes = [], 0
    for esfera, nome_esf in (("1", "Federal"), ("2", "Estadual"), ("3", "Municipal")):
        try:
            d = ng_post(base, "emendas_parlamentares", {"acao": "buscaAvancada", "esfera": esfera, "limit": "0, 1000"})
        except Exception:  # noqa: BLE001
            continue
        for r in ((d.get("dados") or []) if isinstance(d, dict) else []):
            if (r.get("tabela") or "") == "declaracoes" or not (r.get("autoria") or r.get("autor_nome") or r.get("numero")):
                if r.get("objeto"):
                    declaracoes += 1
                continue
            itens.append({
                "esfera": nome_esf, "numero": str(r.get("numero") or ""), "ano": str(r.get("ano") or ""),
                "autoria": str(r.get("autoria") or r.get("autor_nome") or "Sem informação").strip() or "Sem informação",
                "partido": str(r.get("partido") or "").strip(), "tipo": _limpo(r.get("tipo") or r.get("tipo_autoria_descricao"), 60),
                "funcao": str(r.get("funcao_governo") or "Sem informação").strip() or "Sem informação",
                "objeto": _limpo(r.get("objeto"), 300),
                "localidade": str(r.get("localidade_beneficiada") or "").strip(),
                "responsavel": str(r.get("responsavel_execucao") or "").strip(),
                "previsto": money(r.get("valor_previsto")), "realizado": money(r.get("valor_realizado")),
                "status": status.get(str(r.get("status_execucao")), str(r.get("status_execucao") or "")),
                "link": r.get("link") or "",
            })
    if not itens and not declaracoes:
        return None
    por_ano = defaultdict(lambda: {"qtd": 0, "previsto": 0.0, "realizado": 0.0})
    por_autor = defaultdict(lambda: {"qtd": 0, "previsto": 0.0, "realizado": 0.0, "esfera": set()})
    por_funcao = defaultdict(float)
    for x in itens:
        a = por_ano[x["ano"] or "Sem ano"]
        a["qtd"] += 1
        a["previsto"] += x["previsto"]
        a["realizado"] += x["realizado"]
        au = por_autor[x["autoria"]]
        au["qtd"] += 1
        au["previsto"] += x["previsto"]
        au["realizado"] += x["realizado"]
        au["esfera"].add(x["esfera"])
        por_funcao[x["funcao"]] += x["previsto"]
    itens.sort(key=lambda x: (-int(x["ano"] or 0), -x["previsto"]))
    return {
        "qtd": len(itens), "declaracoes": declaracoes,
        "previsto": round(sum(x["previsto"] for x in itens), 2),
        "realizado": round(sum(x["realizado"] for x in itens), 2),
        "por_ano": [{"ano": k, "qtd": v["qtd"], "previsto": round(v["previsto"], 2), "realizado": round(v["realizado"], 2)}
                    for k, v in sorted(por_ano.items(), reverse=True)],
        "por_autor": [{"autor": k, "qtd": v["qtd"], "previsto": round(v["previsto"], 2), "realizado": round(v["realizado"], 2),
                       "esfera": ", ".join(sorted(v["esfera"]))}
                      for k, v in sorted(por_autor.items(), key=lambda kv: -kv[1]["previsto"])[:10]],
        "por_funcao": top(por_funcao, 10),
        "itens": itens[:25],
    }


def _ng_folha_de_linhas(linhas, meta, portal):
    if not linhas:
        return None
    tipos = Counter(str(r.get("tipo") or "Sem informação").strip() or "Sem informação" for r in linhas)
    normal = [r for r in linhas if str(r.get("tipo") or "").strip().lower() in ("folha normal", "mensal", "folha mensal")]
    if not normal:
        normal = linhas
    por_orgao, por_cargo = defaultdict(float), defaultdict(float)
    pessoas = set()
    for r in normal:
        if r.get("matricula"):
            pessoas.add(str(r.get("matricula")))
        por_orgao[str(r.get("orgao") or "Sem informação").strip() or "Sem informação"] += num(r.get("proventos"))
        por_cargo[str(r.get("cargo") or "Sem informação").strip() or "Sem informação"] += num(r.get("proventos"))
    top_pessoas = sorted([{
        "nome": str(r.get("nome") or "").strip(), "orgao": str(r.get("orgao") or "").strip(),
        "cargo": str(r.get("cargo") or "").strip(), "lotacao": str(r.get("lotacao") or r.get("local_trabalho") or "").strip(),
        "vinculo": str(r.get("vinculo") or "").strip(), "bruto": money(r.get("proventos")), "liquido": money(r.get("liquido")),
    } for r in normal], key=lambda p: -p["bruto"])
    um = meta.get("ultimoMes") if isinstance(meta, dict) else None
    ano, mes = "", ""
    if isinstance(um, dict) and um.get("mes") and um.get("ano"):
        ano, mes = str(um.get("ano")), int(um.get("mes"))
    if not mes:
        r0 = max(normal, key=lambda r: (str(r.get("ano") or ""), str(r.get("mes") or "").zfill(2)))
        ano, mes = str(r0.get("ano") or ""), int(r0.get("mes") or 0) if str(r0.get("mes") or "").isdigit() else 0
    rotulo = (f"{MESES_ABREV[mes]}/{ano}" if 1 <= mes <= 12 else (ano or ""))
    bruto = round(sum(num(r.get("proventos")) for r in normal), 2)
    return {
        "linhas": len(linhas), "pessoas": len(pessoas),
        "bruto": bruto,
        "liquido": round(sum(num(r.get("liquido")) for r in normal), 2),
        "valores_informados": bruto > 0,
        "periodo": rotulo,
        "por_tipo": [{"nome": k, "valor": v} for k, v in tipos.most_common(8)],
        "por_orgao": top(por_orgao, 10), "por_cargo": top(por_cargo, 10),
        "top_pessoas": top_pessoas[:15],
    }


def _ng_folha_palmas(pid):
    """Aproveita a folha já coletada nas abas de Palmas (arquivos palmas_folha.json e camara_folha.json)."""
    try:
        if pid == "palmas-prefeitura":
            with open(os.path.join(SAIDA, "palmas_folha.json"), encoding="utf-8") as f:
                d = json.load(f)
            t, per = d.get("totais", {}), d.get("periodo", {})
            return {
                "linhas": t.get("linhas", 0), "pessoas": t.get("pessoas", 0),
                "bruto": t.get("folha_normal_bruto", 0), "liquido": t.get("folha_normal_liquido", 0),
                "periodo": per.get("rotulo", ""),
                "por_tipo": [{"nome": x["nome"], "valor": x["qtd"]} for x in d.get("por_tipo", [])[:8]],
                "por_orgao": d.get("por_orgao", [])[:10],
                "por_cargo": [{"nome": x["nome"], "valor": x["valor"]} for x in d.get("por_cargo", [])[:10]],
                "top_pessoas": d.get("top_pessoas", [])[:15],
            }
        if pid == "palmas-camara":
            with open(os.path.join(SAIDA, "camara_folha.json"), encoding="utf-8") as f:
                d = json.load(f)
            t, per = d.get("totais", {}), d.get("periodo", {})
            return {
                "linhas": t.get("linhas", 0), "pessoas": t.get("pessoas", 0),
                "bruto": t.get("folha_normal_bruto", 0), "liquido": t.get("folha_normal_liquido", 0),
                "periodo": per.get("rotulo", ""),
                "por_tipo": [],
                "por_orgao": [{"orgao": g["gabinete"], "valor": g["bruto"]} for g in d.get("gabinetes", [])[:10]],
                "por_cargo": d.get("por_cargo", [])[:10],
                "top_pessoas": [{"nome": x["nome"], "cargo": x["cargo"], "lotacao": x["lotacao"], "vinculo": x["vinculo"], "bruto": x["bruto"], "liquido": x["liquido"]}
                                for x in d.get("itens", [])[:15]],
            }
    except Exception as e:  # noqa: BLE001
        log("aviso folha Palmas", pid, e)
    return None


def coletar_portal_ng(p):
    base, portal, pid = p["portal"].rstrip("/"), p["portal"], p["id"]
    out = dict(p)
    out["erros"] = []
    log("NucleoGov", p["tipo"], p["nome"])

    def tentar(nome, fn):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            log("aviso NucleoGov", p["nome"], nome, repr(e)[:160])
            out["erros"].append(nome)
            return None

    linhas_diarias, nomes_orgao = [], {}
    try:
        linhas_diarias, _, _ = ng_listar(base, "sgdiarias/listar")
        for r in linhas_diarias:
            if r.get("orgao_id") and r.get("orgao_nome"):
                nomes_orgao[str(r["orgao_id"])] = str(r["orgao_nome"]).strip()
    except Exception as e:  # noqa: BLE001
        log("aviso diarias", p["nome"], repr(e)[:120])
        out["erros"].append("diarias")
    out["diarias"] = _ng_diarias(linhas_diarias, portal)

    linhas_desp = tentar("despesas", lambda: ng_listar(base, "sgdespesas/listar")[0])
    out["despesas"] = _ng_despesas(out, linhas_desp or [], nomes_orgao, portal) if linhas_desp is not None else None

    linhas_lic = tentar("licitacoes", lambda: ng_listar(base, "sglicitacoes/listar")[0])
    out["licitacoes"] = _ng_licitacoes(linhas_lic or [], portal)

    linhas_contr = tentar("contratos", lambda: ng_listar(base, "sgcontratos")[0])
    out["contratos"] = _ng_contratos(linhas_contr or [], portal)

    out["sancoes"] = tentar("sancoes", lambda: _ng_sancoes(base, portal))
    out["emendas"] = tentar("emendas", lambda: _ng_emendas(base, portal))

    if pid in ("palmas-prefeitura", "palmas-camara"):
        out["folha"] = _ng_folha_palmas(pid)
    else:
        def _folha():
            lf, _, mf = ng_listar(base, "sgservidores/listar")
            return _ng_folha_de_linhas(lf, mf, portal)
        out["folha"] = tentar("folha", _folha)

    out["tem_dados"] = bool(
        out.get("despesas") or out.get("diarias") or out.get("licitacoes") or out.get("contratos") or out.get("folha")
        or (out.get("emendas") or {}).get("qtd")
        or (out.get("sancoes") or {}).get("qtd")
    )
    return out


def coletar_nucleogov():
    """Portais NucleoGov do interior (prefeituras e câmaras) confirmados no catálogo de fontes."""
    from concurrent.futures import ThreadPoolExecutor
    portais = ng_portais()
    log("NucleoGov: portais no catálogo", len(portais))
    with ThreadPoolExecutor(max_workers=6) as ex:
        res = list(ex.map(coletar_portal_ng, portais))
    res.sort(key=lambda x: (0 if x["tipo"] == "prefeitura" else 1, norm_chave(x["nome"])))
    com = [x for x in res if x["tem_dados"]]

    def somar(chave, campo):
        return round(sum((x.get(chave) or {}).get(campo, 0) or 0 for x in res), 2)
    escrever("nucleogov.json", {
        "fonte": {"nome": "Portais NucleoGov — prefeituras e câmaras do Tocantins",
                  "url": "https://acessoainformacao.palmas.to.gov.br/"},
        "atualizado_em": datetime.now(timezone(timedelta(hours=-3))).isoformat(timespec="seconds"),
        "observacao": ("Dados que cada prefeitura e câmara do interior do TO publica na API pública do portal próprio (sistema NucleoGov, o mesmo do Portal do Cidadão de Palmas). "
                       "O robô lê a API de cada portal; onde o portal não publica nada na API, aparece 'sem dados'. "
                       "Os valores são os informados pelo portal, sem ajuste; cada portal oficial está linkado. Palmas já tem abas próprias com mais detalhe."),
        "totais": {
            "portais": len(res), "com_dados": len(com),
            "prefeituras": sum(1 for x in res if x["tipo"] == "prefeitura"),
            "camaras": sum(1 for x in res if x["tipo"] == "camara"),
            "prefeituras_com_dados": sum(1 for x in res if x["tipo"] == "prefeitura" and x["tem_dados"]),
            "camaras_com_dados": sum(1 for x in res if x["tipo"] == "camara" and x["tem_dados"]),
            "despesas_empenhado": somar("despesas", "empenhado"),
            "diarias_valor": somar("diarias", "valor"),
            "contratos_valor": somar("contratos", "valor"),
            "emendas_previsto": somar("emendas", "previsto"),
        },
        "portais": res,
    })


# ---------------------------------------------------------------------------
def main():
    global PRAZO_FIM
    PRAZO_FIM = time.time() + PRAZO_MIN * 60
    os.makedirs(SAIDA, exist_ok=True)
    agora = datetime.now(timezone(timedelta(hours=-3))).isoformat(timespec="seconds")
    erros = []
    pedidos = [a for a in sys.argv[1:] if not a.startswith("-")]
    blocos = [("to", coletar_to), ("palmas", coletar_palmas), ("palmas_portal", coletar_palmas_portal),
              ("camara", coletar_camara), ("camara_folha", coletar_camara_folha), ("aleto", coletar_aleto),
              ("tce", coletar_tce), ("quemresolve", coletar_quemresolve), ("nucleogov", coletar_nucleogov)]
    if pedidos:
        blocos = [(n, f) for n, f in blocos if n in pedidos]
    for nome, fn in blocos:
        resta = prazo_restante()
        if resta is not None and resta <= 5:
            log("prazo da coleta esgotado; bloco nao rodou:", nome)
            erros.append({"bloco": nome, "erro": "prazo da coleta esgotado"})
            continue
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            log("ERRO na coleta", nome, repr(e))
            erros.append({"bloco": nome, "erro": str(e)})
    repo = os.environ.get("RADAR_REPO") or ""
    if not repo and os.environ.get("GITHUB_REPOSITORY"):
        servidor = os.environ.get("GITHUB_SERVER_URL", "https://github.com")
        repo = servidor + "/" + os.environ["GITHUB_REPOSITORY"]
    try:
        escrever_salarios()
    except Exception as e:  # noqa: BLE001
        log("ERRO ao gravar salarios.json", repr(e))
        erros.append({"bloco": "salarios", "erro": str(e)})
    arquivos = {}
    for nome in sorted(os.listdir(SAIDA)):
        if nome.endswith(".json") and nome != "meta.json":
            try:
                arquivos[nome] = datetime.fromtimestamp(
                    os.path.getmtime(os.path.join(SAIDA, nome)), timezone(timedelta(hours=-3))
                ).isoformat(timespec="seconds")
            except OSError:
                pass
    escrever("meta.json", {
        "gerado_em": agora,
        "parcial": bool(pedidos),
        "arquivos": arquivos,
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
             "descricao": "Parlamentares e proposições da Câmara de Palmas até 2024."},
            {"nome": "Sistema Legislativo (Nexlegis) – Câmara Municipal de Palmas",
             "url": "https://palmas.nexlegis.com.br/materias",
             "descricao": "Proposições, vereadores, fotos e presenças de 2025 e 2026 da Câmara de Palmas (API pública do sistema novo)."},
            {"nome": "SAPL e página de deputados – Assembleia Legislativa do TO (ALETO)",
             "url": "https://sapl.al.to.leg.br/",
             "descricao": "Deputados estaduais em exercício (nome e partido) e proposições de 2025 e 2026."},
            {"nome": "Portal da Câmara Municipal de Palmas (NucleoGov)",
             "url": PORTAL_CAMARA + "/",
             "descricao": "Folha de pagamento da Câmara: subsídio dos vereadores, salários, cargos e lotação da equipe de cada gabinete; a página também publica despesas, duodécimo e padrão remuneratório."},
            {"nome": "Site da Câmara Municipal de Palmas",
             "url": "https://palmas.to.leg.br/",
             "descricao": "Página oficial da Câmara: ficha de cada vereador, transparência, leis e notícias."},
            {"nome": "TCE-TO — Portal da Transparência do Tribunal de Contas do Estado do Tocantins",
             "url": TCE_TO + "/",
             "descricao": "Contratos, licitações, diárias e quadro de servidores ativos do Tribunal de Contas do Estado do TO (CSV público do portal)."},
            {"nome": "Portal do Cidadão da Prefeitura de Palmas (NucleoGov)",
             "url": PORTAL_PALMAS + "/cidadao/informacao/sgcontratos",
             "descricao": "Contratos, sanções administrativas e folha de pagamento dos servidores da Prefeitura de Palmas (API pública do portal)."},
            {"nome": "Portais NucleoGov — prefeituras e câmaras do interior do Tocantins",
             "url": "https://acessoainformacao.palmas.to.gov.br/",
             "descricao": "Despesas, diárias, licitações, contratos, sanções, emendas e folha que cada prefeitura e câmara publica na API pública do próprio portal (mesmo sistema do Portal do Cidadão de Palmas). A lista de portais lidos está na aba Fontes e método."},
            {"nome": "Quem Resolve? — contatos, comissões e eleitos do Tocantins",
             "url": QUEMRESOLVE + "/",
             "descricao": "Iniciativa cívica independente que reúne dados dos portais oficiais: contatos, partido, comissões e temas dos 24 vereadores de Palmas, dos 24 deputados estaduais e dos 8 deputados federais do TO, eleitos de 2026 no TO e textos 'Entenda'. O robô lê as páginas públicas do Tocantins; quando divergir da fonte oficial, vale a fonte oficial."},
        ],
        "erros": erros,
    })
    if erros:
        log("coleta terminou com erro em", [e["bloco"] for e in erros])
        sys.exit(2)
    log("ok")


if __name__ == "__main__":
    main()
