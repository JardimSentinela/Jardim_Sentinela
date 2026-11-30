# Congelamento da release candidata — `v0.1.0-rc.20261127`

> **O que é este documento:** o registro do que entra na candidata de homologação
> `v0.1.0-rc.20261127` (27/11/2026), do que fica de fora e das limitações conhecidas.
> Ele existe porque o [`README.md`](../README.md#versão-congelada) aponta para cá.
>
> **O que este documento não é:** não é uma tag, um artefato publicado ou uma promessa de
> produção. O repositório **não tem tag** (`git tag -l` vazio); o identificador da candidata
> está no arquivo [`VERSION`](../VERSION). O congelamento é uma **regra de trabalho**, não um
> pacote assinado.

## 1. Identificação

| Item | Valor |
|---|---|
| Candidata | `v0.1.0-rc.20261127` (arquivo `VERSION`) |
| Data do congelamento | 27/11/2026 |
| Base versionada | `develop` em `4f77f8b` (merge do PR #40, 28/11/2026 20:56 -03:00) |
| Tag no git | **não existe** |
| Banco da demonstração | H2 em memória (descartável) |
| Perfil da API | `simulacao` (idade máxima da tendência = 15 s) |

O SHA `4f77f8b` é a última `develop` versionada no momento em que este documento foi
escrito. A release candidata **não** inclui alterações locais não commitadas; elas estão
listadas na seção 5.

## 2. O que entra na candidata

### 2.1 Firmware ESP32 (PlatformIO)

- Leitura de nível por sonda (potenciômetro no Wokwi), bateria e estado físico.
- Classificação local de estado e tendência (`NORMAL`, `ENCHENDO`, `TRANSBORDANDO`,
  `ALAGADO`, `DRENANDO`, `DRENAGEM_LENTA`, `INSUFICIENTE` etc.), com `versaoRegra`.
- Fila local em NDJSON, retransmissão e idempotência por `bootId` + `seq`.
- Envio HTTP para `POST /api/leituras` (`esp32/src/secrets.h`).
- Simulação de hardware no Wokwi (`esp32/diagram.json`), incluindo `pot4` (HW-02).
- Testes de host (`esp32/test/host/run_tests.py`) e do receptor
  (`esp32/test/receiver/test_receber.py`).

### 2.2 API (Spring Boot)

- `POST /api/leituras` — ingestão do contrato de telemetria
  ([`docs/contrato-telemetria.md`](contrato-telemetria.md)), com validação e idempotência.
- `GET /api/jardins` — resumo por jardim (2 queries fixas).
- `GET /api/jardins/{id}` — estado atual, bateria, total e tendência.
- `GET /api/jardins/{id}/leituras` — histórico, com `incluirBoot=false`.
- `GET /api/jardins/{id}/tendencia` — `SUBINDO`/`ESTAVEL`/`DESCENDO`/
  `DESATUALIZADO`/`INSUFICIENTE`, com janela de 5 leituras e tolerância de 1,5 cm.
- Regra de drenagem lenta no backend (sem endpoint; verificada por testes).
- Ordenação cronológica `COALESCE(timestampDispositivo, recebidoEm)`, com
  `horaSincronizada=false` usando `recebidoEm` (F1) e boot fora da leitura atual (F2).
- H2 (arquivo por padrão; memória na demonstração) e CORS para `localhost:5173`/`4173`.
- Suíte de testes de API (**208 testes** na base `4f77f8b`).

### 2.3 Dashboard (React + Vite)

- Rede fixa J01–J04 com nível, estado, tendência e última atualização.
- Detalhe do jardim, gráfico de histórico, janela de 20 leituras, exportação CSV.
- Polling a cada 5 s, sem recarregar a página.
- Estados de erro, de API fora do ar e de jardim sem leitura.
- Testes Vitest (**50 testes em 7 arquivos** na base `4f77f8b`), lint e build.

### 2.4 Simulador e ferramentas

- `GeradorDadosJardim` — telemetria contínua para J01–J04.
- `ExecutaCenario` — cenários determinísticos `CHUVA_MODERADA`, `CHUVA_INTENSA`,
  `SATURACAO`, `DRENAGEM_LENTA` ([`docs/cenarios-controlados.md`](cenarios-controlados.md)).
- `scripts/smoke-test-integracao.sh` — smoke test contra uma API real.
- CI (`.github/workflows/ci.yml`) com os jobs de API, frontend e firmware.

## 3. O que fica de fora

| Item | Situação |
|---|---|
| Hardware físico | **Fora.** Só Wokwi; hardware real nunca foi usado. |
| LoRa real | **Fora.** A resiliência de conectividade é emulada no firmware. |
| Autenticação, usuários e papéis | **Fora.** A API é aberta na rede local. |
| Banco de produção | **Fora.** Só H2 (arquivo ou memória). |
| Deploy público / hospedagem | **Fora.** Demonstração local em `localhost`. |
| Alertas oficiais (Defesa Civil, APAC, CEMADEN) | **Fora.** O projeto não substitui esses órgãos. |
| Endpoint de drenagem lenta | **Fora.** A regra existe no backend e nos testes, sem rota pública. |
| Aplicativo móvel | **Fora.** |
| Múltiplas comunidades / multi-tenant | **Fora.** A rede é fixa em J01–J04. |
| Retenção e arquivamento de histórico | **Fora.** O H2 cresce sem política de expurgo. |

## 4. Limitações conhecidas

1. **Fila do Wokwi.** Se o firmware acumulou leituras com a API fora do ar, ele pode
   retransmitir uma fila antiga por muito tempo (timestamp do dispositivo antigo). Para uma
   demonstração ao vivo, pressione `L` no Wokwi (limpa a fila) e reinicie o ESP32 (EN/RST).
   O script de demonstração distingue telemetria **recente** de fila antiga e, no modo
   automático, cai para o simulador quando só há fila antiga.
2. **Timestamps no futuro no simulador.** `DRENAGEM_LENTA` publica ~60 min de leituras a
   partir de "agora"; sem `--inicio` no passado, a última leitura fica no futuro. A tendência
   não é afetada (a idade usa o horário de recepção), mas o dashboard mostra a data futura.
3. **Idade da tendência no perfil `simulacao`.** 15 s (3 × 5 s). Depois disso a tendência vira
   `DESATUALIZADO`; publique e olhe logo em seguida.
4. **`GET /api/jardins` não traz `tendencia`.** Só o detalhe (`GET /api/jardins/{id}`) traz.
5. **CORS restrito.** Abra o dashboard em `http://localhost:5173`, não em `127.0.0.1`.
6. **Sem tag/artefato.** A candidata é identificada por `VERSION` + SHA; não há release
   publicada no GitHub.
7. **Divergência de limiares (F3).** O firmware usa 22/45/60 cm; o dashboard usa
   22/45/60 cm desde a correção `64b80a9`. O simulador não envia `estado`, então o dashboard
   calcula localmente.
8. **Sem medição objetiva de buzzer.** O alerta sonoro é validado só no Wokwi.

## 5. Alterações desta branch após o congelamento

Estas mudanças fazem parte da branch `feat/demo-final-2026-11-30`, **não** do SHA `4f77f8b`
(a base congelada). Elas corrigem uma lacuna residual da F1 e adicionam a ferramenta de
demonstração; não ampliam o escopo do produto. A release candidata continua sendo a base
`4f77f8b`; esta branch é a entrega de demonstração e evidências.

| Arquivo | Mudança | Motivo |
|---|---|---|
| `api-jardim-sentinela/.../entity/Leitura.java` | `chaveCronologica()` e exposição de `horaSincronizada` | `ultimaLeituraEm` usava o timestamp do dispositivo mesmo com `horaSincronizada=false`, mostrando hora antiga/futura no dashboard |
| `.../dto/JardimResponse.java`, `JardimResumoResponse.java` | usam `chaveCronologica()` | mesma regra da ordenação (F1) |
| `frontend/src/components/historicoChartUtils.ts` e `HistoricoChart.tsx` | `dataHoraDaLeitura()` usa `recebidoEm` quando `horaSincronizada === false` | o gráfico exibe a mesma chave da API |
| `frontend/src/types/jardim.ts` | campo opcional `horaSincronizada` | contrato aditivo |
| `.../DivergenciasF1F2Tests.java`, `HistoricoChart.test.tsx` | testes da regra | regressão coberta |
| `docs/api-dashboard.md`, `docs/contrato-telemetria.md` | documentam `horaSincronizada` na saída | contrato |
| `scripts/demo-final.sh`, `scripts/verifica-demo-final.sh` | demonstração e verificação | ferramenta, não produto |

Resultado após essas mudanças: **209 testes de API** e **51 testes de frontend**, todos
passando; lint e build OK. Ver [`docs/evidencias-demo-final-2026-11-30.md`](evidencias-demo-final-2026-11-30.md).

## 6. Regras do congelamento

A partir de 27/11/2026, na candidata:

- **Não entra feature nova.** Só correção de bloqueador, com teste de regressão.
- Toda mudança precisa passar no portão automatizado do
  [`docs/roteiro-teste-integrado-sw19.md`](roteiro-teste-integrado-sw19.md) (A1–A7).
- Mudança de contrato só se for **aditiva** e documentada em `docs/`.
- O `README.md`, o `VERSION` e este documento andam juntos: se a candidata mudar, os três
  mudam no mesmo commit.
- A demonstração final é feita por `scripts/demo-final.sh`; o roteiro está em
  [`docs/roteiro-demonstracao-final.md`](roteiro-demonstracao-final.md).

## 7. Como reproduzir a base congelada

```bash
git checkout 4f77f8b

cd api-jardim-sentinela && ./mvnw -B -ntp test
cd ../frontend && npm ci && npm run lint && npm test && npm run build
cd ../esp32 && python3 test/host/run_tests.py --verbose
python3 test/receiver/test_receber.py
```

Esperado na base: API **208/208**, frontend **50/50**, firmware **14/14 grupos**, receptor
**OK**, lint e build sem erro. O CI da `develop` em `4f77f8b` tem os 3 jobs verdes.
