#!/usr/bin/env python3
"""Agenda do robô do Radar Tocantins.

Regra pedida:
- A coleta roda 1 ou 2 vezes por dia, em horas sorteadas.
- Mínimo de 4 horas entre uma coleta e a seguinte.
- Se a coleta falhar, o robô tenta de novo depois de 3 a 5 horas.

O GitHub Actions dispara o fluxo a cada hora (cron). Este script decide se é hora
de coletar. O estado fica em .github/agenda.json, no próprio repositório.

Uso:
  python3 coleta/agenda.py decidir            # imprime rodar=true|false
  python3 coleta/agenda.py concluir ok
  python3 coleta/agenda.py concluir falha
"""
import json
import os
import random
import sys
from datetime import datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo("America/Araguaina")
except Exception:  # noqa: BLE001
    TZ = timezone(timedelta(hours=-3))

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
ARQ = os.environ.get("RADAR_AGENDA_ARQUIVO") or os.path.join(RAIZ, ".github", "agenda.json")

MIN_GAP_H = 4            # horas mínimas entre duas coletas
JANELA_H = 2             # tolerância se o GitHub atrasar o disparo
RETRY_MIN_H, RETRY_MAX_H = 3, 5
CHANCE_DOIS = 0.55       # chance de 2 coletas no dia; o resto fica com 1


def agora():
    for i, a in enumerate(sys.argv):
        if a == "--agora" and i + 1 < len(sys.argv):
            dt = datetime.fromisoformat(sys.argv[i + 1])
            return dt.replace(tzinfo=TZ) if dt.tzinfo is None else dt.astimezone(TZ)
    return datetime.now(TZ)


def log(*a):
    print("[agenda]", *a, file=sys.stderr, flush=True)


def ler():
    try:
        with open(ARQ, encoding="utf-8") as f:
            return json.load(f)
    except Exception:  # noqa: BLE001
        return {}


def gravar(e):
    os.makedirs(os.path.dirname(ARQ), exist_ok=True)
    with open(ARQ, "w", encoding="utf-8") as f:
        json.dump(e, f, ensure_ascii=False, indent=1)
        f.write("\n")


def novo_plano(hoje):
    """Sorteia 1 ou 2 horas (relógio de 0 a 23) para hoje, com pelo menos 4h de intervalo."""
    rnd = random.SystemRandom()
    if rnd.random() < CHANCE_DOIS:
        h1 = rnd.randint(0, 23 - MIN_GAP_H)
        h2 = rnd.randint(h1 + MIN_GAP_H, 23)
        horas = [h1, h2]
    else:
        horas = [rnd.randint(0, 23)]
    return [f"{hoje}T{h:02d}:00" for h in horas]


def decidir():
    # Execução manual (workflow_dispatch): sempre roda e não mexe no sorteio.
    if os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch":
        log("execução manual: rodar=true")
        print("rodar=true")
        return

    ag = agora()
    local = ag.replace(tzinfo=None)
    hoje = local.date().isoformat()
    e = ler()
    if e.get("data") != hoje:
        # Ao virar o dia, o plano é sorteado de novo, mas uma nova tentativa ainda pendente
        # (ou uma coleta em curso) passa para o dia seguinte; senão uma falha perto da meia-noite
        # ficaria sem nova tentativa.
        anterior = e
        e = {
            "data": hoje,
            "plano": novo_plano(hoje),
            "feitas": [],
            "proximo": anterior.get("proximo"),
            "em_curso": anterior.get("em_curso"),
            "ultima": anterior.get("ultima"),
            "ultima_tentativa": anterior.get("ultima_tentativa"),
            "resultado": anterior.get("resultado"),
            "falhas": anterior.get("falhas", 0),
        }

    if e.get("em_curso"):
        try:
            inicio = datetime.fromisoformat(e["em_curso"])
        except Exception:  # noqa: BLE001
            inicio = None
        # Uma coleta travada (execução cancelada ou sem registro de fim) não pode bloquear o robô para sempre.
        if inicio and (local - inicio) < timedelta(minutes=90):
            log("já existe coleta em curso desde", e["em_curso"])
            print("rodar=false")
            return
        log("coleta em curso desde", e["em_curso"], "parece travada; seguindo")

    candidatos = []
    feitas = e.get("feitas", [])
    for p in e.get("plano", []):
        if p in feitas:
            continue
        alvo = datetime.fromisoformat(p) + timedelta(minutes=17)
        if alvo <= local <= alvo + timedelta(hours=JANELA_H):
            candidatos.append(p)
        elif local > alvo + timedelta(hours=JANELA_H):
            feitas.append(p)  # janela perdida (ex.: GitHub esteve fora)
    if e.get("proximo"):
        try:
            alvo = datetime.fromisoformat(e["proximo"])
        except Exception:  # noqa: BLE001
            alvo = None
        if alvo and local >= alvo:
            candidatos.append("retry")

    # Respeita o intervalo mínimo de 4 horas desde a última tentativa.
    if candidatos:
        ult = e.get("ultima_tentativa")
        if ult and (local - datetime.fromisoformat(ult)) < timedelta(hours=MIN_GAP_H - 0.25):
            candidatos = []

    rodar = bool(candidatos)
    if rodar:
        for p in candidatos:
            if p != "retry":
                feitas.append(p)
        e["feitas"] = feitas
        e["proximo"] = None
        e["em_curso"] = local.isoformat(timespec="minutes")
        e["ultima_tentativa"] = local.isoformat(timespec="minutes")
    else:
        e["feitas"] = feitas
    gravar(e)
    log("dia", hoje, "| plano", e.get("plano"), "| feitas", e.get("feitas"),
        "| retry", e.get("proximo"), "| rodar", rodar)
    print("rodar=" + ("true" if rodar else "false"))


def concluir(resultado):
    ag = agora().replace(tzinfo=None)
    e = ler()
    e["em_curso"] = None
    e["ultima"] = ag.isoformat(timespec="minutes")
    e["resultado"] = resultado
    if resultado == "ok":
        e["proximo"] = None
        e["falhas"] = 0
    else:
        atraso = random.SystemRandom().randint(RETRY_MIN_H * 60, RETRY_MAX_H * 60)
        e["proximo"] = (ag + timedelta(minutes=atraso)).isoformat(timespec="minutes")
        e["falhas"] = int(e.get("falhas") or 0) + 1
    gravar(e)
    log("resultado", resultado, "| próxima tentativa:", e.get("proximo"))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "decidir"
    if cmd == "decidir":
        decidir()
    elif cmd == "concluir":
        concluir(sys.argv[2] if len(sys.argv) > 2 else "falha")
    else:
        sys.exit("uso: agenda.py decidir | concluir ok|falha")
