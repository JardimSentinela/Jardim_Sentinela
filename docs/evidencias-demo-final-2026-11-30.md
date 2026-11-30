# Evidências da demonstração final — 30/11/2026

> Execução local sobre a `develop` em `4f77f8b` **mais** as correções da branch
> `feat/demo-final-2026-11-30` (ver [`docs/congelamento-2026-11-27.md`](congelamento-2026-11-27.md) §5).
> Banco H2 em memória, perfil `simulacao`, Chromium headless. As execuções em si não fizeram
> commit nem `git push`; os artefatos foram preservados e commitados nesta branch para o PR.

## 1. Ambiente

| Item | Valor |
|---|---|
| SO | Linux |
| JDK | 17 |
| Node.js | 22 |
| Python | 3.12 |
| API | Spring Boot, `http://localhost:8080` (e `:8081` na execução isolada) |
| Dashboard | Vite preview, `http://localhost:5173` |
| Banco | `jdbc:h2:mem:*;DB_CLOSE_DELAY=-1` |
| Perfil | `simulacao` (idade máxima da tendência = 15 s) |
| Wokwi | firmware ativo, enviando para `host.wokwi.internal:8080` |

## 2. Portão automatizado (antes da demonstração)

| Verificação | Resultado |
|---|---|
| `api-jardim-sentinela/./mvnw -B -ntp test` | **209 testes, 0 falhas, 0 erros** |
| `frontend/npm test` | **51 testes em 7 arquivos, todos passando** |
| `frontend/npm run lint` | exit 0 |
| `frontend/npm run build` | exit 0 |
| `esp32/python3 test/host/run_tests.py` | **14/14 grupos OK** |
| `esp32/python3 test/receiver/test_receber.py` | **OK** |

Na base congelada `4f77f8b` os números eram 208 (API) e 50 (frontend); os dois testes novos
cobrem a correção local da F1 (`ultimaLeituraEm` e exibição com `horaSincronizada=false`).

## 3. Execução 1 — simulador (determinística)

Comando:

```bash
bash scripts/demo-final.sh --modo=simulador --manter \
  --evidencias=/tmp/jardim-demo-final-2026-11-30
```

Resultado: **13 passou, 0 falhou, 0 aviso(s)**, exit 0.

| Jardim | Nível | Leituras | Tendência |
|---|---|---|---|
| J01 | 29,9 cm | 21 (+ leituras do Wokwi) | SUBINDO |
| J02 | 29,9 cm | 21 | SUBINDO |
| J03 | 50,0 cm | 11 | ESTAVEL |
| J04 | 30,3 cm | 11 | SUBINDO |

Arquivos: [`resumo-simulador.txt`](evidencias-demo-final-2026-11-30/resumo-simulador.txt),
[`verificacao-simulador.log`](evidencias-demo-final-2026-11-30/verificacao-simulador.log).

## 4. Execução 2 — Wokwi explícito

Comando:

```bash
bash scripts/demo-final.sh --modo=wokwi --espera-wokwi=90 \
  --evidencias=/tmp/jardim-demo-wokwi-real
```

Resultado: **14 passou, 0 falhou, 0 aviso(s)**, exit 0. A verificação encontrou **7 registros**
com `sensorId` `jardim`/`sensor-*` (firmware → API).

| Jardim | Nível | Leituras | Origem |
|---|---|---|---|
| J01 | 0,0 cm | 7 | firmware (fila antiga; `pot4` em 0) |
| J02 | 29,9 cm | 21 | simulador |
| J03 | 50,0 cm | 11 | simulador |
| J04 | 30,3 cm | 11 | simulador |

O J01 veio do firmware, mas a fila estava antiga: no momento da detecção havia **1 leitura,
0 recente** (janela de 90 s). O firmware retransmitia leituras de ~15 min antes a ~1 envio/40 s,
não snapshots ao vivo. Por isso o nível 0,0 e a tendência `DESCENDO` são o estado real da fila,
não uma falha da API.

Arquivos: [`resumo-wokwi.txt`](evidencias-demo-final-2026-11-30/resumo-wokwi.txt),
[`verificacao-wokwi.log`](evidencias-demo-final-2026-11-30/verificacao-wokwi.log).

## 5. Execução 3 — isolada para a captura do dashboard

Para a captura não ser contaminada pelo Wokwi (que também escreve em J01), a API foi subida em
**8081** com banco novo, o dashboard foi compilado apontando para 8081 e os quatro cenários
foram publicados uma única vez. Resultado da verificação: **13 passou, 0 falhou**.

| Jardim | Nível | Tendência | Leituras |
|---|---|---|---|
| J01 | 29,9 cm | SUBINDO | 21 |
| J02 | 29,9 cm | SUBINDO | 21 |
| J03 | 50,0 cm | ESTAVEL | 11 |
| J04 | 30,3 cm | SUBINDO | 11 |

![Dashboard com J02 selecionado](evidencias-demo-final-2026-11-30/dashboard-j02.png)

Respostas da API no mesmo instante (arquivos):

- [`api-jardins.json`](evidencias-demo-final-2026-11-30/api-jardins.json)
- [`j02-detalhe.json`](evidencias-demo-final-2026-11-30/j02-detalhe.json)
- [`j02-tendencia.json`](evidencias-demo-final-2026-11-30/j02-tendencia.json) — `SUBINDO`,
  5 leituras válidas
- [`j02-historico.json`](evidencias-demo-final-2026-11-30/j02-historico.json) — 5 leituras,
  nenhuma de boot

O dashboard mostrou "Conectado à API Java", J01–J04 com os mesmos níveis da API, J02
"Enchendo / Subindo", 29,9 cm, bateria 96 % e o gráfico das últimas 20 leituras. Console do
navegador: **0 erros**.

## 6. Observações e limites encontrados

1. **Fila antiga do Wokwi.** O firmware estava retransmitindo uma fila antiga. O modo
   automático exige **3 leituras recentes** (timestamp do dispositivo dentro de 90 s) e, sem
   elas, cai para o simulador. Para usar o Wokwi ao vivo: pressionar `L` no Wokwi e reiniciar
   o ESP32 (EN/RST).
2. **Duas fontes no mesmo jardim.** Com o Wokwi e o simulador escrevendo em J01 ao mesmo tempo,
   o `estado` de reserva do firmware (ALAGADO a 100 cm, recente) pode rotular a leitura do
   simulador (29,9 cm) como "Alagado". É artefato de duas origens no mesmo jardim, não da
   regra de tendência. Para uma demonstração limpa, use **uma origem por jardim** ou pare o
   Wokwi no modo simulador. A captura da seção 5 foi feita isolada por isso.
3. **Janela de 15 s.** No perfil `simulacao`, a tendência vira `DESATUALIZADO` após 15 s sem
   leitura nova. A verificação consulta imediatamente e viu `SUBINDO`; uma captura de tela
   feita depois mostra "Sem dados recentes". Para apresentação, publique e olhe em seguida.
4. **Sem tag.** A candidata é identificada por `VERSION` + SHA; não há tag nem release
   publicada.

## 7. Como reproduzir

```bash
# demonstração automática (Wokwi se houver telemetria recente; senão simulador)
bash scripts/demo-final.sh

# simulador determinístico
bash scripts/demo-final.sh --modo=simulador

# Wokwi explícito (aceita fila antiga)
bash scripts/demo-final.sh --modo=wokwi --espera-wokwi=90
```

O roteiro completo, incluindo preparação do Wokwi e solução de problemas, está em
[`docs/roteiro-demonstracao-final.md`](roteiro-demonstracao-final.md).

## 8. Conclusão

O caminho **telemetria → API → processamento → banco → dashboard** foi executado de ponta a
ponta nas três variantes (simulador, firmware/Wokwi e isolada). Todas as verificações
passaram. As execuções não fizeram commit nem `git push`; os artefatos foram preservados e
commitados na branch `feat/demo-final-2026-11-30` para o PR. O que impede uma demonstração
visual perfeita com o Wokwi ao vivo é a fila antiga do firmware, que se resolve com `L` +
EN/RST e `pot4` em um nível intermediário.
