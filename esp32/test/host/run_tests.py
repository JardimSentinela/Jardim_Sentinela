#!/usr/bin/env python3
"""Testes automatizados de host do firmware do ESP32.

Os testes compilam funcoes reais extraidas de src/modulos/*.cpp e o
src/modulos/hw02_sonda.cpp inteiro contra stubs de Arduino/LittleFS. Nao
precisam de placa, Wi-Fi ou receptor HTTPS.

Uso:
    python3 test/host/run_tests.py
    python3 test/host/run_tests.py --verbose
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ESP32 = HERE.parents[1]
SRC_DIR = ESP32 / "src"
MODULES_DIR = SRC_DIR / "modulos"
SRC = SRC_DIR / "main_alt.cpp"
SONDA_SRC = MODULES_DIR / "hw02_sonda.cpp"
CPP_SOURCES = sorted(MODULES_DIR.glob("*.cpp"))
# O hw02_sonda.cpp e copiado inteiro em sonda.inc; nao entra na extracao por
# funcao para nao duplicar simbolos.
FIRMWARE_SOURCES = [p for p in CPP_SOURCES if p.name != SONDA_SRC.name]
# A checagem estatica tambem olha o ponto de entrada.
CHECK_SOURCES = [SRC] + CPP_SOURCES
BUILD = HERE / ".build"

# Funcoes extraidas do firmware, por grupo de teste. O extrator usa o corpo
# real; os stubs ficam em cada arquivo de teste.
GROUPS = {
    "latencia": [
        "zerarLatencia",
        "registrarLatencia",
        "registrarLatenciaDoRegistro",
        "percentilLatencia",
    ],
    "compactacao": [
        "lerLinha",
        "extrairChave",
        "indiceResolvido",
        "contarLinhasNoPrefixo",
        "offsetDoCursor",
        "contarPerdidosNoPrefixo",
        "inicioDaLinhaSeguinte",
        "reescreverTrecho",
        "fimDaUltimaLinhaCompleta",
        "recuperarLinhaParcial",
        "compactarFila",
        "forcarCompactacao",
        "injetarLinhaTruncada",
    ],
    "drenagem": [
        "lerLinha",
        "extrairChave",
        "indiceResolvido",
        "removerResolvido",
        "marcarResolvido",
        "ehSuspeito",
        "ignorarNaSelecao",
        "pularAteCursor",
        "abrirAposCursor",
        "tipoDaLinha",
        "avancarCursorResolvido",
        "adicionarCandidato",
        "buscarAncora",
        "coletarBoot",
        "buscarEventos",
        "buscarBackfill",
        "selecionarLote",
    ],
    "iso": ["parsearIso", "formatarIso"],
    "anexar": ["anexar"],
    "linha": ["nomeTipo", "formatarIdSensor", "montarLinha"],
    "gateway": [
        "valorCampo",
        "campoTxt",
        "campoU32",
        "campoDouble",
        "lerClassificacao",
        "montarQuadroDaLinha",
        "montarJsonGateway",
    ],
    "rejeicao": ["contarRejeicaoQuadro"],
    "url": ["alternarUrlInvalida"],
    "backoff": ["backoffMs", "backoff429Ms", "agendarNovaTentativa"],
    # [SCRUM-46] Quarentena de registro rejeitado (drenagem.cpp).
    "quarentena": [
        "rejeicaoDeRegistro",
        "limparRejeicao",
        "contarRejeicao",
        "classificarFalhaDoRegistro",
        "concluirQuarentena",
        "agendarTentativaDoRegistro",
        "tratarFalha",
        "falharPrimeiraLinha",
        "concluirRodada",
    ],
}

TESTS = [
    # nome, arquivo, grupos de funcoes geradas
    ("codec", "test_codec.cpp", []),
    ("compactacao", "test_compactacao.cpp", ["compactacao"]),
    ("latencia", "test_latencia.cpp", ["latencia"]),
    ("drenagem_20min", "test_drenagem_20min.cpp", ["drenagem"]),
    ("url", "test_url.cpp", ["url"]),
    ("backoff", "test_backoff.cpp", ["backoff"]),
    ("quarentena", "test_quarentena.cpp", ["drenagem", "backoff", "quarentena"]),
    ("payloads_api", "test_payloads_api.cpp", ["iso", "anexar", "linha", "gateway"]),
    ("sonda", "test_sonda.cpp", []),
    ("estado_fisico", "test_estado_fisico.cpp", []),
    ("tendencia_local", "test_tendencia_local.cpp", []),
    ("gateway", "test_gateway.cpp", ["iso", "anexar", "gateway", "rejeicao"]),
    ("sinalizacao", "test_sinalizacao.cpp", []),
    ("classificador_sonda", "test_classificador_sonda.cpp", []),
    ("linha", "test_linha.cpp", ["iso", "anexar", "linha", "gateway"]),
]

START_RE = re.compile(
    r"^(?:static\s+)?(?:bool|void|int|uint32_t|size_t|float|File|uint8_t|"
    r"const\s+char\s*\*)\s+"
    r"([A-Za-z_][A-Za-z0-9_]*)\s*\(",
    re.MULTILINE,
)


def extract_function(text: str, name: str) -> str:
    """Extrai uma funcao pelo nome, equilibrando chaves e ignorando strings."""
    match = None
    for m in START_RE.finditer(text):
        if m.group(1) != name:
            continue
        # Ignora prototipos (declaracao termina em ';' antes de qualquer '{').
        brace = text.find("{", m.end())
        semi = text.find(";", m.end())
        if semi != -1 and (brace == -1 or semi < brace):
            continue
        match = m
        break
    if match is None:
        raise RuntimeError(f"funcao nao encontrada (com corpo): {name}")

    start = match.start()
    brace = text.find("{", match.end())
    if brace < 0:
        raise RuntimeError(f"corpo nao encontrado: {name}")

    i = brace
    depth = 0
    string: str | None = None
    escape = False
    line_comment = False
    block_comment = False
    while i < len(text):
        c = text[i]
        nxt = text[i + 1] if i + 1 < len(text) else ""
        if line_comment:
            if c == "\n":
                line_comment = False
        elif block_comment:
            if c == "*" and nxt == "/":
                block_comment = False
                i += 1
        elif string is not None:
            if escape:
                escape = False
            elif c == "\\":
                escape = True
            elif c == string:
                string = None
        else:
            if c == "/" and nxt == "/":
                line_comment = True
                i += 1
            elif c == "/" and nxt == "*":
                block_comment = True
                i += 1
            elif c in ('"', "'"):
                string = c
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    return text[start : i + 1]
        i += 1
    raise RuntimeError(f"chaves nao fecharam: {name}")


def gerar_headers(sources: list[Path]) -> None:
    BUILD.mkdir(parents=True, exist_ok=True)
    source = "\n\n".join(p.read_text(encoding="utf-8") for p in sources)
    for grupo, nomes in GROUPS.items():
        trechos = []
        for nome in nomes:
            trechos.append(extract_function(source, nome))
        destino = BUILD / f"{grupo}.inc"
        destino.write_text(
            "// Gerado por run_tests.py a partir de src/modulos/*.cpp\n\n"
            + "\n\n".join(trechos)
            + "\n",
            encoding="utf-8",
        )
        print(f"  extraido: {grupo}.inc ({len(trechos)} funcoes)")


def gerar_sonda_inc() -> None:
    """Copia o hw02_sonda.cpp inteiro: ele tem constantes e estado de modulo."""
    destino = BUILD / "sonda.inc"
    destino.write_text(
        "// Gerado por run_tests.py a partir de src/modulos/hw02_sonda.cpp\n\n"
        + SONDA_SRC.read_text(encoding="utf-8")
        + "\n",
        encoding="utf-8",
    )
    print("  extraido: sonda.inc (arquivo inteiro)")


def compilar(nome: str, arquivo: str) -> Path:
    exe = BUILD / nome
    cmd = [
        "g++",
        "-std=c++17",
        "-O2",
        "-Wall",
        "-Wextra",
        "-I",
        str(ESP32 / "src"),
        "-I",
        str(MODULES_DIR),
        "-I",
        str(BUILD),
        "-I",
        str(HERE / "stubs"),
        str(HERE / arquivo),
        "-o",
        str(exe),
    ]
    proc = subprocess.run(cmd, text=True, capture_output=True)
    if proc.returncode != 0:
        print(proc.stdout)
        print(proc.stderr)
        raise RuntimeError(f"falha ao compilar {arquivo}")
    return exe


def rodar(exe: Path, verbose: bool) -> None:
    proc = subprocess.run([str(exe)], text=True, capture_output=True)
    if proc.returncode != 0:
        print(proc.stdout)
        print(proc.stderr)
        raise RuntimeError(f"teste falhou: {exe.name}")
    if verbose:
        print(proc.stdout.rstrip())
    else:
        linhas = [l for l in proc.stdout.splitlines() if l.strip()]
        print(linhas[-1] if linhas else "OK")


def check_estatico() -> bool:
    """Checagens baratas de contrato que nao dependem de execucao."""
    ok = True

    # Criterio 12: nenhuma chamada delay( no codigo (comentarios nao contam).
    achados = []
    for arquivo in CHECK_SOURCES:
        for numero, linha in enumerate(
            arquivo.read_text(encoding="utf-8").splitlines(), 1
        ):
            codigo = linha.split("//", 1)[0]
            if re.search(r"\bdelay\s*\(", codigo):
                achados.append(f"{arquivo.name} linha {numero}: {linha.strip()}")
    if achados:
        print("FALHOU sem delay(: " + "; ".join(achados))
        ok = False
    else:
        print("OK   sem chamada delay( no firmware")

    # O loop() bloqueia em http.POST(): o totem tem de rodar em tarefa propria.
    # Falha se loop() voltar a chamar atualizarTotem() ou se a tarefa nao for criada.
    principal = (ESP32 / "src" / "main_alt.cpp").read_text(encoding="utf-8")
    codigo_principal = "\n".join(l.split("//", 1)[0] for l in principal.splitlines())
    corpo_loop = codigo_principal.split("void loop()", 1)[-1]
    if re.search(r"\batualizarTotem\s*\(", corpo_loop):
        print("FALHOU loop() chama atualizarTotem(): a sinalizacao congela durante o POST")
        ok = False
    elif not re.search(r"\biniciarTarefaTotem\s*\(", codigo_principal):
        print("FALHOU main_alt.cpp nao cria a tarefa do totem (iniciarTarefaTotem)")
        ok = False
    else:
        print("OK   totem em tarefa propria (loop() nao o atualiza)")

    # [SCRUM-46] header() do HTTPClient so devolve cabecalhos pedidos com
    # collectHeaders antes do POST; sem isso Retry-After e Date chegam vazios.
    rede = (MODULES_DIR / "rede.cpp").read_text(encoding="utf-8")
    codigo_rede = "\n".join(l.split("//", 1)[0] for l in rede.splitlines())
    if re.search(r"\.header\s*\(", codigo_rede):
        antes_do_post = codigo_rede.split(".POST(", 1)[0]
        if "collectHeaders(" not in antes_do_post:
            print("FALHOU rede.cpp le cabecalhos com header() sem collectHeaders() antes do POST")
            ok = False
        else:
            print("OK   cabecalhos lidos (Retry-After, Date) pedidos com collectHeaders antes do POST")

    # JARDIM_ID em constante unica: o id antigo nao pode reaparecer no codigo.
    legado = []
    for arquivo in CHECK_SOURCES + [MODULES_DIR / "config.h"]:
        for numero, linha in enumerate(
            arquivo.read_text(encoding="utf-8").splitlines(), 1
        ):
            if "jardim-centro-01" in linha.split("//", 1)[0]:
                legado.append(f"{arquivo.name} linha {numero}")
    if legado:
        print("FALHOU id legado jardim-centro-01 no codigo: " + "; ".join(legado))
        ok = False
    else:
        print("OK   id legado jardim-centro-01 nao aparece no codigo (JARDIM_ID unico)")

    # Criterio 11: secrets.h ignorado e nao versionado.
    repo = subprocess.run(
        ["git", "-C", str(ESP32), "rev-parse", "--show-toplevel"],
        text=True,
        capture_output=True,
    )
    if repo.returncode != 0:
        print("SKIP git nao disponivel para checar secrets.h")
        return ok

    raiz = Path(repo.stdout.strip())
    ignorado = subprocess.run(
        ["git", "-C", str(raiz), "check-ignore", "-q", "esp32/src/secrets.h"]
    )
    versionado = subprocess.run(
        ["git", "-C", str(raiz), "ls-files", "--", "esp32/src/secrets.h"],
        text=True,
        capture_output=True,
    )
    exemplo = subprocess.run(
        ["git", "-C", str(raiz), "ls-files", "--", "esp32/src/secrets.example.h"],
        text=True,
        capture_output=True,
    )
    if ignorado.returncode == 0:
        print("OK   secrets.h esta no .gitignore")
    else:
        print("FALHOU secrets.h nao esta no .gitignore")
        ok = False
    if versionado.stdout.strip():
        print("FALHOU secrets.h esta versionado")
        ok = False
    else:
        print("OK   secrets.h nao esta versionado")
    if exemplo.stdout.strip():
        print("OK   secrets.example.h esta versionado")
    else:
        print("FALHOU secrets.example.h nao esta versionado")
        ok = False
    return ok


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()

    if not SRC.exists() or not SONDA_SRC.exists() or not FIRMWARE_SOURCES:
        print(f"ERRO: arquivos de firmware nao existem ({SRC} / {MODULES_DIR})")
        return 2
    if shutil.which("g++") is None:
        print("ERRO: g++ nao encontrado")
        return 2

    print("== extraindo funcoes reais ==")
    try:
        gerar_headers(FIRMWARE_SOURCES)
        gerar_sonda_inc()
    except RuntimeError as erro:
        print(f"ERRO: {erro}")
        return 2

    print("== compilando e executando ==")
    falhas = 0
    for nome, arquivo, _grupos in TESTS:
        try:
            exe = compilar(nome, arquivo)
            print(f"[{nome}] ", end="")
            rodar(exe, args.verbose)
        except RuntimeError as erro:
            print(f"\nERRO: {erro}")
            falhas += 1

    print("== checagens estaticas ==")
    if not check_estatico():
        falhas += 1

    total = len(TESTS) + 1
    print(f"\nResumo: {total - falhas}/{total} grupos OK")
    return 0 if falhas == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
