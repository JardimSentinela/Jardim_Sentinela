# Testes de host — sonda, envio e store-and-forward

Testes automatizados, sem placa, Wi-Fi ou receptor HTTPS. Eles compilam
**funções reais extraídas de `src/modulos/*.cpp`** e o
**`src/modulos/hw02_sonda.cpp` inteiro** contra stubs de Arduino, LittleFS e
`time()`, e rodam em segundos.

## Como rodar

```bash
cd esp32
python3 test/host/run_tests.py
python3 test/host/run_tests.py --verbose
```

Requisitos: `g++` com C++17 e Python 3.9+. O runner gera os trechos em
`test/host/.build/` (ignorado pelo Git), compila cada binário e executa.

## O que é testado

| Arquivo | Cobertura |
|---|---|
| `test_codec.cpp` | Round-trip do codec v2 (nível em décimos de cm, faixa validada) para evento, snapshot e boot, gap de `seq`, timestamp absoluto, coordenadas e quadros inválidos. |
| `test_compactacao.cpp` | Compactação forçada e normal (64 KB), cursor, `perdidosNaoConfirmados`, `'x'` (linha truncada), `'f'`, arquivo com 2 linhas e limite de 3/4. [SCRUM-46] Disco cheio no temporário (a fila original continua íntegra) e arquivo só com linha parcial. |
| `test_quarentena.cpp` | [SCRUM-46] Registro recusado pela API (400/422) ou inválido localmente: 3 tentativas curtas, suspeito, quarentena quando outro registro recebe 2xx, falha sistêmica (a API recusa tudo: nada é descartado), rede fora durante a suspeita, dois ruins vizinhos, limite de 3 suspeitos, os demais códigos seguem o backoff de antes. Usa a seleção, o cursor e o fechamento de rodada reais contra um servidor simulado. |
| `test_latencia.cpp` | p50/p95 por posto mais próximo, anel de 128, filtros `horaSincronizada`/boot corrente, relógio inválido e timestamp futuro. |
| `test_drenagem_20min.cpp` | Seca de 20 min (241 registros) com a política real do 7B: âncora, boot, eventos, backfill dizimado, contabilidade e cursor. Também simula falha total no primeiro lote (500/timeout) e confirma que o mesmo conjunto é retentado sem perda; por fim, perde o cursor após drenar e mostra 25 duplicatas identificáveis por `(bootId, seq)`. |
| `test_payloads_api.cpp` | [SCRUM-46] Payloads **reais** que o firmware envia ao `POST /api/leituras` (linha gravada, quadro binário e JSON do gateway; 3 tipos, 4 sensores, 4 estados, 6 tendências, `seq` máximo, nível 0 e 255,0, dois boots). Compara com a fixture `esp32/test/fixtures/payloads-gateway.ndjson`, que o teste da API (`PayloadsDoFirmwareTests`) também lê: se o firmware mudar o que envia, o teste falha até a fixture ser regenerada (`ATUALIZAR_FIXTURE=1 python3 test/host/run_tests.py`). |
| `test_url.cpp` | Comando `'u'`: alternância da URL inválida e reset do backoff. |
| `test_backoff.cpp` | Backoff 2/4/8/16/32/60 s, 429 30/60/120/240/300 s, Retry-After, 4xx (5 min), URL vazia, codec inválido e timeout. |
| `test_sonda.cpp` | Sonda HW-02: janela de 500 ms, média de 10 leituras, conversão ADC → cm, `pronta` separado de `mudou` (variação ≥ 1 cm), taxa assinada e regressão de 10 min parado + 2 cm. Também registra a limitação atual de saturação (calibração nominal). |
| `test_estado_fisico.cpp` | Estado físico (faixas 22 / 45 / 60 cm, histerese de 2 cm, entrada inválida), lendo `test/vetores/estado.csv`. |
| `test_tendencia_local.cpp` | Tendência local (janela de 5 válidas, tolerância 1,5 cm, boot atual, `seq` de 32 bits, histórico), lendo `test/vetores/tendencia.csv`. |
| `test_gateway.cpp` | Nível acima de 255,0 cm recusado no codec. Linha NDJSON antiga continua enviada sem os campos novos, round-trip de linhas novas, nome desconhecido, maior linha em `TAMANHO_LINHA`, contador de rejeição por versão. |
| `test_linha.cpp` | `montarLinha` com `J01` e os campos novos na ordem do gateway; round-trip linha → quadro v2 → JSON; **nível decimal preservado** (42,5 não vira 43,0); `nivelAgua` inválido (`nan`, `inf`, negativo, > 255,0) recusado. |
| `test_classificador_sonda.cpp` | Estado da sonda com histerese (`0xFF` sem leitura) e tendência só dos snapshots. |
| `test_sinalizacao.cpp` | LEDs e buzzer (política do som, piscar, padrão de 3 pulsos), conversão dos bytes publicados. |
| `run_tests.py` (estático) | O id legado `jardim-centro-01` não aparece no código (`JARDIM_ID` único). Nenhuma chamada `delay(` em `src/main_alt.cpp` nem em `src/modulos/*.cpp`; o `loop()` não chama `atualizarTotem()` (o totem roda em tarefa própria, pois o `loop()` bloqueia em `http.POST()`); `secrets.h` ignorado e não versionado; `secrets.example.h` versionado. |

## Limitações

- É um teste **de lógica**, não de rede: não substitui o ensaio de 20 min no
  hardware nem prova DNS/TLS do ESP32. A seca de 20 min roda em milissegundos.
- As funções são extraídas por nome; se alguma for renomeada, atualize
  `GROUPS` em `run_tests.py`.
- `test_sonda.cpp` inclui o `hw02_sonda.cpp` real e usa o stub
  `stubs/Arduino.h`; ele acessa o estado `static` do módulo para resetar os
  cenários.
- Os stubs reproduzem apenas as APIs usadas pelo firmware (LittleFS, HTTP não
  entra nos testes de host). O build do firmware continua sendo
  `pio run`.
