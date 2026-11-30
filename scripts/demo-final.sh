#!/usr/bin/env bash
# Demonstração final do Jardim Sentinela: um comando sobe tudo, injeta a
# telemetria e prova o caminho completo
#
#   Wokwi (firmware) ou simulador -> API -> banco -> dashboard
#
# O que ele faz:
#   1. confere pré-requisitos e se as portas 8080/5173 estão livres;
#   2. compila o dashboard e sobe a API com H2 DESCARTÁVEL (memória) no perfil
#      `simulacao`;
#   3. espera a telemetria do Wokwi por até --espera-wokwi segundos;
#      se ela chegar, o J01 vem do firmware e o simulador preenche J02–J04;
#      se não chegar, o simulador preenche J01–J04;
#   4. roda scripts/verifica-demo-final.sh (API, banco, histórico, tendência,
#      CORS e dashboard) e grava a saída em --evidencias;
#   5. derruba o que subiu (use --manter para deixar no ar).
#
# Uso:
#   bash scripts/demo-final.sh                 # automático (Wokwi se houver)
#   bash scripts/demo-final.sh --modo=simulador
#   bash scripts/demo-final.sh --modo=wokwi --espera-wokwi=60
#   bash scripts/demo-final.sh --manter --evidencias=/tmp/demo
#
# Nada é commitado nem enviado. A API usa H2 em memória: ao terminar, os dados
# somem. O Wokwi precisa estar apontando para http://host.wokwi.internal:8080
# (esp32/src/secrets.h) e o gateway privado do VS Code no ar.

set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
API_DIR="$RAIZ/api-jardim-sentinela"
FRONT_DIR="$RAIZ/frontend"
VERIFICADOR="$RAIZ/scripts/verifica-demo-final.sh"

API_URL="http://localhost:8080"
WEB_URL="http://localhost:5173"
MODO="auto"          # auto | wokwi | simulador
ESPERA_WOKWI=30
JANELA_FRESCOR=90
MANTER=0
PULAR_BUILD=0
EVIDENCIAS="${TMPDIR:-/tmp}/jardim-demo-final"

uso() {
  sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'
}

for arg in "$@"; do
  case "$arg" in
    --modo=*) MODO="${arg#*=}" ;;
    --espera-wokwi=*) ESPERA_WOKWI="${arg#*=}" ;;
    --janela-frescor=*) JANELA_FRESCOR="${arg#*=}" ;;
    --evidencias=*) EVIDENCIAS="${arg#*=}" ;;
    --manter) MANTER=1 ;;
    --sem-build) PULAR_BUILD=1 ;;
    --ajuda|--help|-h) uso; exit 0 ;;
    *)
      echo "Opção desconhecida: $arg" >&2
      uso >&2
      exit 2
      ;;
  esac
done

case "$MODO" in
  auto|wokwi|simulador) ;;
  *) echo "--modo deve ser auto, wokwi ou simulador (recebido: $MODO)" >&2; exit 2 ;;
esac

# ---------- utilidades ----------

falhar() {
  printf '\nERRO: %s\n' "$1" >&2
  exit 1
}

precisa() {
  command -v "$1" >/dev/null 2>&1 || falhar "comando obrigatório não encontrado: $1"
}

porta_em_uso() {
  local porta="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -ltn 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${porta}$"
  else
    (exec 3<>"/dev/tcp/127.0.0.1/${porta}") >/dev/null 2>&1
  fi
}

http_code() {
  curl -s -o /dev/null -w '%{http_code}' --connect-timeout 2 --max-time 5 "$1" || true
}

esperar_http() {
  local url="$1" limite="$2" rotulo="$3" log="${4:-$LOG_API}" i
  for ((i = 1; i <= limite; i++)); do
    [ "$(http_code "$url")" = "200" ] && return 0
    sleep 2
  done
  echo "Tempo esgotado esperando $rotulo ($url). Últimas linhas do log:" >&2
  tail -20 "$log" 2>/dev/null >&2 || true
  return 1
}

# Conta leituras do firmware/Wokwi. Imprime "total fresco":
#   total  = sensorId "jardim" ou "sensor-*"
#   fresco = quantas têm timestamp do dispositivo dentro da janela, ou não têm
#            hora sincronizada (nesse caso vale o recebidoEm, que é agora).
# Fila antiga retransmitida conta como total, mas não como fresco.
contar_wokwi() {
  local janela="$1"
  curl -fsS --connect-timeout 2 --max-time 5 "$API_URL/api/leituras" 2>/dev/null | python3 -c '
import datetime, json, sys

janela = float(sys.argv[1])
try:
    dados = json.load(sys.stdin)
except Exception:
    print(0, 0); raise SystemExit

agora = datetime.datetime.now(datetime.timezone.utc)
total = fresco = 0
for x in dados:
    sid = str(x.get("sensorId", ""))
    if sid != "jardim" and not sid.startswith("sensor-"):
        continue
    total += 1
    ts = x.get("timestampDispositivo")
    if x.get("horaSincronizada") is True and ts:
        try:
            dt = datetime.datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            if abs((agora - dt).total_seconds()) <= janela:
                fresco += 1
        except Exception:
            pass
    else:
        fresco += 1
print(total, fresco)
' "$janela" 2>/dev/null || echo "0 0"
}

# Publica um cenário no simulador Java (usa as classes já compiladas).
publicar_cenario() {
  local cenario="$1" jardim="$2" passos="$3"
  ( cd "$API_DIR" && java -cp target/classes \
      br.edu.cesar.jardimsentinela.gerador.ExecutaCenario \
      "--cenario=$cenario" "--jardim=$jardim" "--passos=$passos" \
      "--url=$API_URL/api/leituras" ) >> "$LOG_SIM" 2>&1
}

# ---------- pré-requisitos ----------

precisa java
precisa node
precisa npm
precisa curl
precisa python3
[ -x "$API_DIR/mvnw" ] || falhar "não encontrei $API_DIR/mvnw"
[ -f "$VERIFICADOR" ] || falhar "não encontrei $VERIFICADOR"

porta_em_uso 8080 && falhar "a porta 8080 já está em uso. Pare o processo (ex.: API antiga) e rode de novo."
porta_em_uso 5173 && falhar "a porta 5173 já está em uso. Pare o processo (ex.: dashboard antigo) e rode de novo."

mkdir -p "$EVIDENCIAS" || falhar "não consegui criar $EVIDENCIAS"
CARIMBO="$(date -u +%Y%m%dT%H%M%SZ)"
LOG_API="$EVIDENCIAS/api-$CARIMBO.log"
LOG_WEB="$EVIDENCIAS/dashboard-$CARIMBO.log"
LOG_SIM="$EVIDENCIAS/simulador-$CARIMBO.log"
LOG_VERIF="$EVIDENCIAS/verificacao-$CARIMBO.log"
: > "$LOG_API"; : > "$LOG_WEB"; : > "$LOG_SIM"; : > "$LOG_VERIF"

API_PID=""
WEB_PID=""

limpar() {
  local codigo=$?
  if [ "$MANTER" = "1" ]; then
    printf '\n--manter: API (pid %s) e dashboard (pid %s) continuam no ar.\n' "${API_PID:--}" "${WEB_PID:--}"
    printf 'API: %s   Dashboard: %s\n' "$API_URL" "$WEB_URL"
    printf 'Evidências: %s\n' "$EVIDENCIAS"
    return $codigo
  fi
  printf '\nEncerrando processos iniciados por este script...\n'
  for pid in "$WEB_PID" "$API_PID"; do
    [ -n "$pid" ] || continue
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    { [ -z "$API_PID" ] || ! kill -0 "$API_PID" 2>/dev/null; } \
      && { [ -z "$WEB_PID" ] || ! kill -0 "$WEB_PID" 2>/dev/null; } && break
    sleep 1
  done
  for pid in "$WEB_PID" "$API_PID"; do
    [ -n "$pid" ] || continue
    kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
  done
  printf 'Evidências em: %s\n' "$EVIDENCIAS"
  return $codigo
}
trap limpar EXIT
trap 'exit 130' INT TERM

# ---------- dashboard ----------

if [ "$PULAR_BUILD" = "0" ]; then
  if [ ! -d "$FRONT_DIR/node_modules" ]; then
    echo "== Instalando dependências do dashboard (npm ci) =="
    ( cd "$FRONT_DIR" && npm ci ) >> "$LOG_WEB" 2>&1 \
      || { tail -20 "$LOG_WEB" >&2; falhar "npm ci falhou (log: $LOG_WEB)"; }
  fi
  echo "== Compilando dashboard (npm run build) =="
  ( cd "$FRONT_DIR" && VITE_API_BASE_URL="$API_URL" npm run build ) >> "$LOG_WEB" 2>&1 \
    || { tail -30 "$LOG_WEB" >&2; falhar "npm run build falhou (log: $LOG_WEB)"; }
fi
[ -f "$FRONT_DIR/dist/index.html" ] || falhar "não há $FRONT_DIR/dist/index.html (rode sem --sem-build)"

# ---------- API ----------

echo "== Compilando a API (classes do simulador) =="
( cd "$API_DIR" && ./mvnw -B -ntp -q compile ) >> "$LOG_API" 2>&1 \
  || { tail -30 "$LOG_API" >&2; falhar "compilação da API falhou (log: $LOG_API)"; }

echo "== Subindo API (H2 em memória, perfil simulacao) =="
setsid bash -c "cd '$API_DIR' && exec env \
  SPRING_DATASOURCE_URL='jdbc:h2:mem:demofinal;DB_CLOSE_DELAY=-1' \
  SPRING_H2_CONSOLE_ENABLED=false \
  SPRING_PROFILES_ACTIVE=simulacao \
  ./mvnw -B -ntp spring-boot:run" >> "$LOG_API" 2>&1 &
API_PID=$!

esperar_http "$API_URL/teste" 90 "a API" "$LOG_API" || falhar "a API não subiu (log: $LOG_API)"
echo "   API pronta: $API_URL"

# ---------- dashboard ----------

echo "== Subindo dashboard (preview) =="
setsid bash -c "cd '$FRONT_DIR' && exec env VITE_API_BASE_URL='$API_URL' \
  npm run preview -- --host 127.0.0.1 --port 5173 --strictPort" >> "$LOG_WEB" 2>&1 &
WEB_PID=$!

esperar_http "$WEB_URL/" 30 "o dashboard" "$LOG_WEB" || falhar "o dashboard não subiu (log: $LOG_WEB)"
echo "   Dashboard pronto: $WEB_URL"

# ---------- telemetria ----------

MODO_EFETIVO="simulador"
WOKWI_TOTAL=0
WOKWI_FRESCO=0
if [ "$MODO" = "auto" ] || [ "$MODO" = "wokwi" ]; then
  echo "== Procurando telemetria do Wokwi (até ${ESPERA_WOKWI}s) =="
  fim=$((SECONDS + ESPERA_WOKWI))
  while [ "$SECONDS" -lt "$fim" ]; do
    read -r WOKWI_TOTAL WOKWI_FRESCO <<< "$(contar_wokwi "$JANELA_FRESCOR")"
    WOKWI_TOTAL="${WOKWI_TOTAL:-0}"; WOKWI_FRESCO="${WOKWI_FRESCO:-0}"
    if [ "$MODO" = "wokwi" ]; then
      # Modo explícito: qualquer leitura do firmware serve para provar o caminho.
      if [ "$WOKWI_TOTAL" -gt 0 ]; then
        MODO_EFETIVO="wokwi"
        echo "   Wokwi detectado: $WOKWI_TOTAL leitura(s) do firmware"
        break
      fi
    else
      # Automático: só conta como Wokwi ao vivo se a telemetria for recente.
      if [ "$WOKWI_FRESCO" -ge 3 ]; then
        MODO_EFETIVO="wokwi"
        echo "   Wokwi ao vivo: $WOKWI_FRESCO leitura(s) recente(s) do firmware"
        break
      fi
    fi
    sleep 2
  done
  if [ "$MODO_EFETIVO" != "wokwi" ]; then
    if [ "$MODO" = "wokwi" ]; then
      falhar "modo wokwi exigido, mas nenhuma telemetria do firmware chegou em ${ESPERA_WOKWI}s"
    fi
    if [ "${WOKWI_TOTAL:-0}" -gt 0 ]; then
      echo "   O Wokwi respondeu com $WOKWI_TOTAL leitura(s), mas antigas (fila do firmware)."
      echo "   Para usar o Wokwi ao vivo: pressione L no Wokwi e reinicie o ESP32 (EN/RST)."
      echo "   Seguindo com o simulador Java."
    else
      echo "   Nenhuma telemetria do Wokwi; usando o simulador Java."
    fi
  fi
fi

if [ "$MODO_EFETIVO" = "wokwi" ]; then
  # J01 pertence ao firmware; o simulador preenche os outros jardins.
  echo "== Simulador: J02 (chuva), J03 (saturação), J04 (chuva intensa) =="
  publicar_cenario CHUVA_MODERADA J02 20
  publicar_cenario SATURACAO J03 10
  publicar_cenario CHUVA_INTENSA J04 10
else
  echo "== Simulador: J01/J02 (chuva), J03 (saturação), J04 (chuva intensa) =="
  publicar_cenario CHUVA_MODERADA J01 20
  publicar_cenario CHUVA_MODERADA J02 20
  publicar_cenario SATURACAO J03 10
  publicar_cenario CHUVA_INTENSA J04 10
fi

# Dá à API e ao dashboard um instante para refletir a última leitura.
sleep 2

# ---------- verificação ----------

echo
ARGS_VERIF=("$API_URL" "$WEB_URL")
[ "$MODO_EFETIVO" = "wokwi" ] && ARGS_VERIF+=(--wokwi)
bash "$VERIFICADOR" "${ARGS_VERIF[@]}" 2>&1 | tee "$LOG_VERIF"
CODIGO_VERIF="${PIPESTATUS[0]}"

# ---------- resumo das evidências ----------

# Recontagem final: o firmware pode ter enviado mais durante a verificação.
if [ "$MODO" != "simulador" ]; then
  read -r WOKWI_TOTAL WOKWI_FRESCO <<< "$(contar_wokwi "$JANELA_FRESCOR")"
  WOKWI_TOTAL="${WOKWI_TOTAL:-0}"; WOKWI_FRESCO="${WOKWI_FRESCO:-0}"
fi
ALTERACOES="$(cd "$RAIZ" && git status --porcelain 2>/dev/null | wc -l | tr -d ' ')"

{
  echo "Demonstração final — $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "Modo de telemetria: $MODO_EFETIVO"
  echo "Leituras do firmware/Wokwi: total=$WOKWI_TOTAL recentes=$WOKWI_FRESCO (janela ${JANELA_FRESCOR}s)"
  echo "API: $API_URL"
  echo "Dashboard: $WEB_URL"
  echo "Banco: H2 em memória (descartável)"
  echo "SHA: $(cd "$RAIZ" && git rev-parse --short HEAD 2>/dev/null || echo 'sem git')"
  echo "Arquivos modificados/novos no working tree: ${ALTERACOES:-0}"
  echo "Verificação: exit $CODIGO_VERIF"
  echo "Logs: $LOG_API | $LOG_WEB | $LOG_SIM | $LOG_VERIF"
} > "$EVIDENCIAS/resumo-$CARIMBO.txt"

if [ "$CODIGO_VERIF" -eq 0 ]; then
  printf '\nDEMONSTRAÇÃO FINAL: OK\n'
else
  printf '\nDEMONSTRAÇÃO FINAL: FALHOU (exit %s). Veja %s\n' "$CODIGO_VERIF" "$LOG_VERIF" >&2
fi

exit "$CODIGO_VERIF"
