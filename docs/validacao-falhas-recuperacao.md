# Validação de falhas e recuperação — [SCRUM-46][IN-02]

> **Card:** [IN-02] Validar falhas e recuperação (Sprint 4 — Fechamento).
> **Critério de aceite:** "Falha de rede, buffer/reenvio e entradas inválidas possuem
> comportamento testado e documentado."
> **Data:** 28/11/2026. **Dependências:** HW-03 (SCRUM-34, mergeado), SW-10 (SCRUM-44,
> mergeado) e IN-01 (SCRUM-45, em andamento).
>
> Este documento diz **o que está provado, por qual teste, e o que ainda depende de execução no
> Wokwi** (seção 5). Não afirma nada que não tenha teste ou evidência registrada. As decisões que
> definem o comportamento estão em `docs/decisoes-tecnicas.md` (Anexo A.4 a A.8) e o contrato, em
> `docs/contrato-telemetria.md` (seção 1.7).

---

## 1. Resumo

| Item | Situação |
|---|---|
| Testes automatizados | firmware (host) **16 grupos**, API **251 testes**, frontend **56 testes**, receptor local **4 testes** |
| Roteiro no Wokwi (seção 5) | **executado em parte** (registro na seção 5): R1 a R4 e R6 em 29/11 (commit `7e2fd76`) e R5 e R5b em 01/12 (build `6ca4316`). Nenhum passou sem ressalva no critério literal; R5, R5b e R6 precisam ser reexecutados depois da correção da âncora móvel |
| Build do firmware para o ESP32 (`pio run`) | **compila:** o job Firmware do CI faz a compilação, e o build foi usado nas execuções do Wokwi acima. Placa física não foi usada |
| Hardware físico | **não se aplica:** a apresentação roda no Wokwi/simulador (`decisoes-tecnicas.md`, A.8) |

**O que mudou no comportamento** (todos com teste que falhava antes):

1. Um 400/422 de **um** registro não bloqueia mais a fila: quarentena (A.4).
2. Uma linha local que o gateway não converte também não bloqueia mais a fila (A.4).
3. A compactação com a flash cheia não troca mais a fila por uma cópia truncada (A.8).
4. Arquivo só com uma linha parcial é reparado (A.8).
5. 408 tem backoff curto, como 5xx.
6. A API limita o tamanho dos ids (64) e o nível (255,0) e responde 415, 405, parâmetro inválido e
   500 no formato padrão, sem vazar detalhe interno (A.5, A.7).
7. Fila de RAM de 64 eventos e timeout de 10 s para o gateway local (A.8).

---

## 2. Matriz de cenários

"Teste" é automatizado e roda no CI. "Wokwi" é execução real do roteiro da seção 5.

| # | Cenário | Como o sistema reage | Teste automatizado | Wokwi | Situação |
|---|---|---|---|---|---|
| 1 | **API offline** (conexão recusada, DNS) | backoff de 2 s até 60 s; o registro continua no arquivo; reenvia ao voltar | `test_backoff.cpp`; `test_drenagem_20min.cpp` (falha total no 1º lote, depois recupera sem perda); `test_url.cpp` | executado em 24/11 e 26/11 (`evidencias-sw12-wokwi-2026-11-24.md`; `evidencias-sw19-2026-11-26.md`, D2); **R2** repete com o build atual | parcial: lógica provada; build atual não observado |
| 2 | **API lenta ou pendurada** (aceita e não responde) | o POST estoura o timeout (10 s `http://`; 30 s `https://`); o `loop()` fica preso, a amostragem e o totem seguem; fila de RAM de 64 | nenhum (FreeRTOS e rede não rodam no host) | timeout de 30 s provado em 24/11; **R3** mede com 10 s e a fila de 64 | **lacuna de teste automatizado**; depende do R3 |
| 3 | **5xx, 429, 408** | backoff (2 s a 60 s); 429 respeita `Retry-After` (5 a 300 s); 408 como 5xx | `test_backoff.cpp`; checagem estática de `collectHeaders` em `run_tests.py` | — | lógica provada; o cabeçalho `Retry-After` só chega ao aparelho com `collectHeaders` (corrigido; **não verificado no Wokwi**) |
| 4 | **400/422 de um registro** | 3 tentativas, suspeito, quarentena quando outro registro recebe 2xx | `test_quarentena.cpp` (cenários 1, 3, 4, 5, 7, 8) | **R5** | lógica provada no host; **R5 não atende o critério literal ("os demais registros chegam") por causa da dizimação intencional de snapshots; comportamento correto no Wokwi (01/12, build `6ca4316`)** |
| 5 | **API recusa tudo** (contrato divergente) | falha sistêmica: suspeitos voltam à fila; espera de 5 min; **nada é descartado**; com a API corrigida tudo chega | `test_quarentena.cpp` (cenários 2 e 6) | **R5b** | lógica provada no host; **R5b não atende o critério literal ("sem perda") por causa da dizimação intencional de snapshots; comportamento correto no Wokwi (01/12, build `6ca4316`)**; a causa (âncora móvel) está coberta pelo cenário 9 |
| 6 | **Outros 4xx** (401, 403, 404, 405, 413, 415) | param a fila por 5 min; nada é pulado | `test_backoff.cpp`; `test_quarentena.cpp` (cenário 7) | — | provado |
| 7 | **JSON inválido** enviado à API | 400 `PAYLOAD_INVALIDO` ou `CORPO_ILEGIVEL`; nada é gravado | `LeituraIngestaoTests`; `LeituraCamposEstadoTests`; `ElegibilidadeEIdentificacaoTests`; `LeituraEntradasInvalidasTests` (17); smoke bloco E | — | provado |
| 8 | **Entrada fora dos limites** (`bateria` 101, nível 255,1, `seq` 4294967296, ids de 65 caracteres, corpo vazio, Content-Type errado) | 400 ou 415, no formato padrão | `LeituraEntradasInvalidasTests` | — | provado |
| 9 | **Falha interna da API** (banco fora) | 500 `ERRO_INTERNO`, sem vazar detalhe; o firmware trata como transitório | `ErrosInesperadosTests` | — | provado |
| 10 | **Os payloads reais do firmware passam na API** | 201 em todas as linhas; reenvio 200, sem duplicar, em qualquer ordem | `test_payloads_api.cpp` + `PayloadsDoFirmwareTests` (fixture `esp32/test/fixtures/payloads-gateway.ndjson`) | — | provado |
| 11 | **Reenvio / duplicidade** | a API identifica por `idJardim` + `bootId` + `seq` (banco único); 201, depois 200 | `PayloadsDoFirmwareTests`; `ElegibilidadeEIdentificacaoTests`; `UnicidadeLeituraTests`; `test_drenagem_20min.cpp` (cenário 3: 25 duplicatas identificáveis) | D3 do ensaio de 26/11 (preliminar) | provado |
| 12 | **Buffer cheio** (64 KB) | descarta os mais antigos em blocos de 1/4 e mantém os novos; o cursor reancora | `test_compactacao.cpp` (cenários 1 a 13) | ensaio de 20 min (**R4**) | provado no host; R4 executado em 29/11 e falhou no critério literal (ver registro, seção 5) |
| 13 | **Flash cheia durante a compactação** | a fila original **fica intacta**; o registro novo é descartado e contado | `test_compactacao.cpp` (cenário 14) | — | provado |
| 14 | **Queda de energia no meio de uma gravação** | a linha truncada é removida no boot; se era a única linha, o arquivo é removido | `test_compactacao.cpp` (cenários 9, 12 e 15) | **R1** (comando `x`) | lógica provada; R1 executado em 29/11 (ver registro, seção 5) |
| 15 | **Reinício do ESP32 com itens no buffer** | o cursor (NVS) e o arquivo (LittleFS) sobrevivem; novo `bootId`; nada se perde, no pior caso duplica | lógica do cursor em `test_drenagem_20min.cpp` e `test_compactacao.cpp` (**NVS e LittleFS reais não rodam no host**) | **R1** | executado em 29/11 e falhou no critério literal (ver registro, seção 5); o relatório do SW-12 (§9) é anterior e marca como "Não executado" |
| 16 | **Reinício da API** | os dados sobrevivem (H2 em arquivo); o firmware retoma sozinho | — (os testes usam H2 em memória; testar o banco seria testar o framework) | executado: SW-12 §3 (#10) e ensaio de 26/11 (B5) | provado manualmente |
| 17 | **Dashboard com a API fora ou voltando** | mostra o aviso, mantém o último dado, "Tentar novamente"; volta sozinho pelo polling | `api.test.ts`; `useJardimData.test.tsx` (13); `useJardinsRede.test.tsx`; `App.test.tsx`; `RedeJardins.test.tsx` | executado: SW-12 §5 | provado |
| 18 | **Totem com a API fora** | LEDs e buzzer seguem (tarefa própria); o POST estoura o timeout | `run_tests.py` (checagem estática: o `loop()` não chama o totem); `test_sinalizacao.cpp` | 24/11 (`relatorio-integracao-sw12.md` §6.4): **validado com ressalvas** | com ressalvas |
| 19 | **Relógio sem NTP** | `horaSincronizada=false`; a API ordena por `recebidoEm` | `DivergenciasF1F2Tests`; `test_latencia.cpp` | **R6** | parcial: `parsearDataHttp`, `formatarTimestamp` e `atualizarHora` não têm teste de host |
| 20 | **Wi-Fi cai e volta** | a máquina de estados reconecta a cada 30 s | — (depende da pilha Wi-Fi do ESP32) | — | **não coberto**; risco baixo (o backoff e o buffer protegem os dados) |

---

## 3. O que o firmware faz com cada resposta

Resumo; a tabela completa está em `docs/contrato-telemetria.md`, seção 1.7.

- **201/200:** confirma e avança o cursor. Qualquer 2xx confirma; o corpo não é examinado.
- **400/422:** recusa de **um** registro. Quarentena (decisões A.4).
- **Outros 4xx:** problema sistêmico; a fila espera 5 min; **nada é pulado**.
- **408, 429, 5xx, timeout, rede:** transitórios; backoff.

---

## 4. Como rodar os testes automatizados

```bash
# firmware (lógica no host; exige g++ e Python 3)
cd esp32 && python3 test/host/run_tests.py            # 16 grupos
cd esp32/test/receiver && python3 test_receber.py     # receptor local

# API
cd api-jardim-sentinela && ./mvnw -B -ntp test        # 251 testes

# frontend
cd frontend && npm ci && npm test && npm run lint
```

O CI (`.github/workflows/ci.yml`) roda os três blocos em todo PR e em todo push para `develop` e
`main`. Ele **não** roda o Wokwi nem o `pio run`.

Se o firmware passar a enviar algo diferente, o teste `payloads_api` falha até a fixture ser
regenerada: `ATUALIZAR_FIXTURE=1 python3 test/host/run_tests.py` (depois, rode os testes da API).

---

## 5. Roteiro no Wokwi (o que o teste de host não alcança)

**Pré-requisitos:** PlatformIO (`pio run`), a extensão do Wokwi para o VS Code com o Private Gateway,
`esp32/src/secrets.h` com `URL_RECEPTOR = "http://host.wokwi.internal:8080/api/leituras"` (API) ou
`"http://host.wokwi.internal:8000/api/leituras"` (receptor local). **Depois de qualquer `pio run`,
pare e inicie a simulação** (o EN/RST não recarrega o binário).

**Comandos do monitor serial:** `i` diagnóstico, `o` alterna offline, `u` alterna uma URL inválida
(**e zera a espera do backoff**), `e` força a resposta (ok, 500, 400, timeout), `x` injeta uma linha
truncada, `f` força a compactação, `L` limpa a fila, `d` despeja o arquivo.

> **Cuidado ao reiniciar:** parar e iniciar a simulação pode reinicializar a flash (LittleFS e NVS).
> Para testar o reinício com dados, use o **botão de reset dentro da sessão** (EN/RST).

### R1. Reinício do ESP32 com itens no buffer (cenários 14 e 15)

1. `L` e reset para começar limpo. Espere `HORA: fonte=...`.
2. `o` (offline). Espere ~60 s (≥ 12 registros). `i`: anote `linhas`, `pendentes`, `cursor`, `bootId`.
3. Opcional, para a linha truncada: `x` (e resete em até 5 s).
4. **Reset (EN/RST).** Esperado no boot: `BOOT: filaExiste=sim bytes=<N> bootId=<novo> ...`, e com
   o `x`: `AVISO: linha parcial removida (...)`.
5. `i`: `linhas` ≥ a anterior (+ a linha de boot nova), `pendentes` igual ou maior, `bootId` **diferente**,
   `reancoragens: 0`.
6. `o` (online). Esperado: `ENVIO: lote ...` até `pendentes: 0`.
7. Na API: `GET /api/jardins/J01` com `totalLeituras` = registros únicos; nenhuma leitura perdida.

**Critério:** nenhum registro anterior ao reset se perde; duplicata é aceitável (identificável por
`bootId`+`seq`).

### R2. API fora e de volta (cenário 1)

1. API no ar e o firmware enviando. Pare a API.
2. Esperado: `HTTP: falha -1`, `ENVIO: rede/timeout; falha 1, proxima em 2 s`, depois 4, 8, 16, 32, 60 s.
   `i`: `pendentes` cresce, `ultimoErro: rede/timeout`.
3. Suba a API (mesmo banco). Esperado: `ENVIO: recuperado apos N falhas` e `pendentes: 0`.
4. `GET /api/jardins/J01`: `totalLeituras` coerente; sem duplicata.

### R3. API pendurada: timeout e fila de RAM (cenário 2)

1. No lugar da API, um listener que aceita e não responde:

```bash
python3 - <<'PY'
import socket
s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("0.0.0.0", 8080)); s.listen(50)
conexoes = []
print("escutando em 8080: aceita e nunca responde (Ctrl+C para sair)")
while True:
    c, a = s.accept(); conexoes.append(c); print("conexao aceita de", a)
PY
```

2. Deixe rodar **≥ 3 min**, mexendo no `pot4` para gerar eventos.
3. Esperado: `HTTP: falha -1` **cerca de 10 s** depois de cada conexão aceita (era 30 s);
   `ENVIO: rede/timeout; falha N, proxima em ...`.
4. `i`: anote **`descartados`**. Esperado: `0` (a fila de RAM tem 64 eventos).

### R4. Ensaio de 20 min offline (cenário 12)

Siga o protocolo de `docs/relatorio-envio-esp32.md` ("Protocolo de 20 min offline") com o receptor
local (`esp32/test/receiver/README.md`) e preencha a tabela daquele relatório. Equação de conferência:
`gerados = retidos + pendentes + descartados + dizimados`.

### R5. Quarentena de um registro (cenário 4)

1. Receptor local recusando o registro `seq 0` (o boot):
   `python3 receber.py --port 8000 --recusar-seq 0` (URL do firmware em `:8000`).
2. `L` e reset. Esperado, nesta ordem:
   - `ENVIO: http 400 (registro 1/3); proxima em 2 s`, depois `(registro 2/3) ... 4 s`;
   - `ENVIO: registro recusado 3 vezes; testando o proximo (suspeitos: 1)`;
   - depois que outro registro recebe 2xx (mexa no `pot4` ou espere o snapshot de `seq 10`, ~50 s):
     `ENVIO: registro <bootId>/0 em quarentena (recusado pela API; os demais seguem)`.
3. `i`: `quarentenados: 1 (suspeitos aguardando prova: 0)`, `pendentes` caindo a 0.
4. `GET /stats` do receptor: os demais registros chegaram; o `seq 0` não.

### R5b. API recusa tudo: falha sistêmica (cenário 5)

1. `python3 receber.py --port 8000 --recusar-todos`. `L` e reset.
2. Esperado: 3 recusas de cada um dos primeiros 4 registros e, ao fim,
   `ENVIO: http 400 (contrato); falha N, proxima em 300 s`.
3. `i`: **`quarentenados: 0`**, `suspeitos aguardando prova: 0`, `pendentes` > 0 e **sem perda**.
4. Reinicie o receptor **sem** `--recusar-todos` e pressione `u` duas vezes (zera a espera). Esperado:
   todos os registros chegam; `quarentenados` continua `0`.

### R6. Hora: NTP, `Date` e fallback (cenário 19)

1. Boot com Wi-Fi: esperado `HORA: ntp iniciado (timeout de 10 s)` e `HORA: fonte=ntp epoch=...`
   (ou `fonte=http`). `i`: `relogio: valido`; as linhas saem com `"horaSincronizada":true`.
2. Boot sem Wi-Fi: `HORA: fonte=fallback ...` e `"horaSincronizada":false`.
3. Com o relógio estimado, `GET /api/jardins/J01` ordena por `recebidoEm` (F1).

### Registro dos resultados

| Roteiro | Executado por | Data | Resultado | Evidência (trecho do serial) |
|---|---|---|---|---|
| R1 | Rafael Carrilho (relato no PR) | 29/11/2026 | Falhou no critério literal | Fila e cursor sobreviveram ao reset; snapshots dizimados não chegaram |
| R2 | Rafael Carrilho (relato no PR) | 29/11/2026 | Falhou no critério literal | Backoff e recuperação ok; `pendentes: 0` não observado |
| R3 | Rafael Carrilho (relato no PR) | 29/11/2026 | Passou com divergência | Erro -11 (roteiro diz -1); limite de 64 eventos não foi estressado |
| R4 | Rafael Carrilho (relato no PR) | 29/11/2026 | Falhou no critério literal | Fila não zerou; 53 registros nunca enviados descartados com a fila cheia |
| R5 | Arthur Vitorino | 01/12/2026 | Não atende o critério literal (dizimação intencional); comportamento correto | Build `6ca4316`. Quarentena confirmada no serial (`ENVIO: registro BD2EBC01/0 em quarentena`). `seq 0` ausente em `/stats`. Snapshots `seq 3` e `4` ficaram de fora pela dizimação (política, não perda). |
| R5b | Arthur Vitorino | 01/12/2026 | Não atende o critério literal (dizimação intencional); comportamento correto | Build `6ca4316`. Falha sistêmica disparou com 3 suspeitos e `ENVIO: http 400 (contrato); falha 3, proxima em 300 s`. Após a volta da API, `ENVIO: recuperado apos 3 falhas` e `lote 6/6 2xx`. Boot `7D7B9419` com `seq 0` aceito, sem quarentena e sem duplicata. Lacunas pela dizimação. |
| R6 | Rafael Carrilho (relato no PR) | 29/11/2026 | Passou com desvios | Passo 3 enviado pelo PC, não pelo firmware; `fonte=http` não exercitado |

Os resultados acima são do commit `7e2fd76`. A correção da âncora móvel e o `collectHeaders` vêm depois e **precisam ser reexecutados no Wokwi** (R5, R5b e R6, no mínimo).

---

## 6. Limites conhecidos (aceitos)

- **Mais de 3 registros ruins consecutivos** (sem nenhum bom entre eles) viram falha sistêmica: a fila
  espera 5 min (A.4). Exigiria um bug do firmware gerando vários registros inválidos seguidos.
- **A quarentena não sobrevive a um reinício** (só em RAM): o registro ruim é tentado 3 vezes de novo.
- **Uma linha sem `bootId`/`seq` no meio do arquivo** (corrupção de flash) ainda trava a seleção.
  O reparo cobre a **cauda** (queda de energia), não o meio. Probabilidade muito baixa.
- **`bateria` decimal** é truncada pelo Jackson sem erro (A.6); **o formato dos ids** não é validado
  (A.5); **a chave por timestamp** tem resolução de 1 s para origens sem `bootId` (A.6).
- **Wi-Fi que cai e volta**, **NTP/`Date`** e **o build para o ESP32** não têm teste automatizado.
- **Hardware real** nunca foi usado (e não se aplica à apresentação).
- **"Última atualização" do card atrasada no Wokwi lento:** vem do relógio do dispositivo, que anda
  mais devagar que o real (A.9 de `docs/decisoes-tecnicas.md`). Os dados estão em dia; só a hora mostrada fica atrás.
- **Mensagens de validação 400** citam os nomes internos (`jardimId`, `sensorId`, `nivelCm`), mesmo
  quando o payload usou `idJardim`/`idSensor`/`nivelAgua` (A.10).
- O **ramo de rádio** (`#else` de `drenagem.cpp`) nunca é compilado.

---

## 7. Arquivos

| Arquivo | Papel |
|---|---|
| `esp32/src/modulos/drenagem.cpp` | quarentena, `concluirRodada`, backoff |
| `esp32/src/modulos/armazenamento.cpp` | compactação segura, reparo da linha parcial |
| `esp32/test/host/test_quarentena.cpp`, `test_backoff.cpp`, `test_compactacao.cpp`, `test_payloads_api.cpp` | testes de host |
| `esp32/test/fixtures/payloads-gateway.ndjson` | fixture dos payloads reais do firmware |
| `esp32/test/receiver/receber.py` | receptor local (`--recusar-seq`, `--recusar-todos`) |
| `api-jardim-sentinela/.../LeituraRequest.java`, `TratadorDeErros.java` | limites e erros |
| `api-jardim-sentinela/src/test/.../LeituraEntradasInvalidasTests`, `ErrosInesperadosTests`, `PayloadsDoFirmwareTests` | testes da API |
| `frontend/src/hooks/useJardimData.test.tsx` | recuperação do dashboard |
