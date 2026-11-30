#!/usr/bin/env bash
# Verificação somente-leitura da demonstração final (Wokwi/simulador -> API ->
# banco -> dashboard). Não sobe nem derruba processo: rode com a stack no ar.
#
# Uso:
#   bash scripts/verifica-demo-final.sh [URL_API] [URL_DASHBOARD] [--wokwi]
#
# Saída: uma linha PASSOU/FALHOU por verificação e um resumo. Exit 0 só se
# todas passarem. É o mesmo verificador chamado por scripts/demo-final.sh.

set -uo pipefail

API_URL=""
WEB_URL=""
EXIGIR_WOKWI=0
for arg in "$@"; do
  case "$arg" in
    --wokwi) EXIGIR_WOKWI=1 ;;
    --ajuda|--help)
      sed -n '1,12p' "$0"
      exit 0
      ;;
    -*)
      echo "Opção desconhecida: $arg" >&2
      exit 2
      ;;
    *)
      if [ -z "$API_URL" ]; then
        API_URL="$arg"
      elif [ -z "$WEB_URL" ]; then
        WEB_URL="$arg"
      else
        echo "Argumento extra: $arg" >&2
        exit 2
      fi
      ;;
  esac
done
API_URL="${API_URL:-http://localhost:8080}"
WEB_URL="${WEB_URL:-http://localhost:5173}"
API_URL="${API_URL%/}"
WEB_URL="${WEB_URL%/}"

PASSOS=0
FALHAS=0
AVISOS=0

passou() { PASSOS=$((PASSOS + 1)); printf 'PASSOU  %s\n' "$1"; }
falhou() { FALHAS=$((FALHAS + 1)); printf 'FALHOU  %s\n' "$1"; }
aviso()  { AVISOS=$((AVISOS + 1)); printf 'AVISO   %s\n' "$1"; }

# Lê um valor de um JSON no stdin. Ex.: json_valor '.nivelCm'
json_valor() {
  python3 -c '
import json, sys
caminho = sys.argv[1].strip().split(".")
dado = json.load(sys.stdin)
for chave in caminho:
    if chave == "":
        continue
    if isinstance(dado, list):
        dado = dado[int(chave)]
    else:
        dado = dado.get(chave)
    if dado is None:
        break
print("" if dado is None else dado)
' "$1"
}

# Código HTTP de uma URL.
http_code() {
  curl -s -o /dev/null -w '%{http_code}' --connect-timeout 2 --max-time 8 "$1" || true
}

echo "== Demonstração final: verificação =="
echo "API:       $API_URL"
echo "Dashboard: $WEB_URL"
echo

# 1. API viva.
CODIGO_API="$(http_code "$API_URL/teste")"
if [ "$CODIGO_API" = "200" ]; then
  passou "API responde GET /teste = 200"
else
  falhou "API responde GET /teste (obtido: $CODIGO_API)"
  echo
  echo "Resumo: $PASSOS passou, $FALHAS falhou, $AVISOS aviso(s)."
  exit 1
fi

# 2. Dashboard servido.
CODIGO_WEB="$(http_code "$WEB_URL/")"
if [ "$CODIGO_WEB" = "200" ]; then
  passou "dashboard responde GET / = 200"
  if curl -fsS --connect-timeout 2 --max-time 8 "$WEB_URL/" | grep -qi "Jardim Sentinela"; then
    passou "HTML do dashboard contém 'Jardim Sentinela'"
  else
    falhou "HTML do dashboard não contém 'Jardim Sentinela'"
  fi
else
  falhou "dashboard responde GET / (obtido: $CODIGO_WEB)"
fi

# 3. CORS para a origem do Vite.
CABECALHOS="$(curl -s -D - -o /dev/null --connect-timeout 2 --max-time 8 \
  -H 'Origin: http://localhost:5173' "$API_URL/api/jardins" || true)"
if printf '%s' "$CABECALHOS" | grep -qi '^Access-Control-Allow-Origin: http://localhost:5173'; then
  passou "CORS libera a origem http://localhost:5173"
else
  falhou "CORS não liberou a origem http://localhost:5173"
fi

# 4. Jardins monitorados com leitura atual.
LISTA="$(curl -fsS --connect-timeout 2 --max-time 8 "$API_URL/api/jardins" || true)"
if [ -z "$LISTA" ]; then
  falhou "GET /api/jardins devolveu vazio ou falhou"
else
  for jardim in J01 J02 J03 J04; do
    ITEM="$(printf '%s' "$LISTA" | python3 -c '
import json, sys
jardim = sys.argv[1]
dados = json.load(sys.stdin)
item = next((x for x in dados if x.get("jardimId") == jardim), None)
print("" if item is None else json.dumps(item))
' "$jardim")"
    if [ -z "$ITEM" ]; then
      falhou "$jardim aparece em GET /api/jardins"
      continue
    fi
    NIVEL="$(printf '%s' "$ITEM" | json_valor '.nivelCm')"
    TOTAL="$(printf '%s' "$ITEM" | json_valor '.totalLeituras')"
    ATUALIZADO="$(printf '%s' "$ITEM" | json_valor '.ultimaLeituraEm')"
    if python3 -c 'import sys; n=float(sys.argv[1]); sys.exit(0 if n >= 0 else 1)' "$NIVEL" 2>/dev/null \
       && [ -n "$TOTAL" ] && [ "$TOTAL" -gt 0 ] && [ -n "$ATUALIZADO" ]; then
      passou "$jardim em GET /api/jardins (nivelCm=$NIVEL, totalLeituras=$TOTAL, ultimaLeituraEm=$ATUALIZADO)"
    else
      falhou "$jardim em GET /api/jardins com nível/total/última atualização válidos (obtido: $ITEM)"
    fi
  done
fi

# 5. Estado atual do J02 e do J01.
for jardim in J01 J02; do
  DETALHE="$(curl -fsS --connect-timeout 2 --max-time 8 "$API_URL/api/jardins/$jardim" || true)"
  if [ -z "$DETALHE" ]; then
    falhou "GET /api/jardins/$jardim responde 200 com corpo"
    continue
  fi
  NIVEL="$(printf '%s' "$DETALHE" | json_valor '.nivelCm')"
  TENDENCIA="$(printf '%s' "$DETALHE" | json_valor '.tendencia')"
  ULTIMA="$(printf '%s' "$DETALHE" | json_valor '.ultimaLeituraEm')"
  passou "GET /api/jardins/$jardim (nivelCm=$NIVEL, tendencia=$TENDENCIA, ultimaLeituraEm=$ULTIMA)"
done

# 6. Histórico sem boot e tendência do cenário de chuva (J02).
HISTORICO="$(curl -fsS --connect-timeout 2 --max-time 8 \
  "$API_URL/api/jardins/J02/leituras?limite=100&incluirBoot=false" || true)"
if [ -z "$HISTORICO" ]; then
  falhou "histórico do J02 sem boot responde 200 com corpo"
else
  LEITURAS="$(printf '%s' "$HISTORICO" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))' 2>/dev/null || echo 0)"
  COM_BOOT="$(printf '%s' "$HISTORICO" | python3 -c '
import json, sys
dados = json.load(sys.stdin)
print(sum(1 for x in dados if float(x.get("nivelCm") or 0) == 0.0))
' 2>/dev/null || echo 1)"
  if [ "$LEITURAS" -gt 0 ] && [ "$COM_BOOT" = "0" ]; then
    passou "histórico do J02 tem $LEITURAS leitura(s) e nenhuma em 0 cm (sem boot)"
  else
    falhou "histórico do J02 sem boot (leituras=$LEITURAS, com nível 0=$COM_BOOT)"
  fi
fi

TENDENCIA_J02="$(curl -fsS --connect-timeout 2 --max-time 8 "$API_URL/api/jardins/J02/tendencia" || true)"
if [ -z "$TENDENCIA_J02" ]; then
  falhou "GET /api/jardins/J02/tendencia responde 200 com corpo"
else
  VALIDAS="$(printf '%s' "$TENDENCIA_J02" | json_valor '.leiturasValidas')"
  CLASSE="$(printf '%s' "$TENDENCIA_J02" | json_valor '.tendencia')"
  if [ "${VALIDAS:-0}" -ge 5 ] 2>/dev/null; then
    passou "tendência do J02 calculada com $VALIDAS leituras válidas (tendencia=$CLASSE)"
  else
    falhou "tendência do J02 ainda tem menos de 5 leituras válidas (leiturasValidas=${VALIDAS:-0}, tendencia=$CLASSE)"
  fi
  if [ "$CLASSE" = "SUBINDO" ]; then
    passou "tendência do J02 é SUBINDO no cenário de chuva"
  else
    aviso "tendência do J02 é $CLASSE (esperado SUBINDO no cenário de chuva; confira se o cenário já terminou)"
  fi
fi

# 7. Prova de que a telemetria do firmware/Wokwi entrou (opcional).
if [ "$EXIGIR_WOKWI" = "1" ]; then
  TODAS="$(curl -fsS --connect-timeout 2 --max-time 8 "$API_URL/api/leituras" || true)"
  WOKWI="$(printf '%s' "$TODAS" | python3 -c '
import json, sys
dados = json.load(sys.stdin)
print(sum(1 for x in dados if str(x.get("sensorId", "")) == "jardim" or str(x.get("sensorId", "")).startswith("sensor-")))
' 2>/dev/null || echo 0)"
  if [ "${WOKWI:-0}" -gt 0 ]; then
    passou "telemetria do firmware/Wokwi encontrada ($WOKWI registro(s) com sensorId jardim/sensor-*)"
  else
    falhou "nenhuma telemetria do firmware/Wokwi encontrada (sensorId jardim/sensor-*)"
  fi
fi

echo
echo "Resumo: $PASSOS passou, $FALHAS falhou, $AVISOS aviso(s)."
[ "$FALHAS" -eq 0 ]
