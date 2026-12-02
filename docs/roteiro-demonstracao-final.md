# Roteiro da demonstração final — Jardim Sentinela

> **Objetivo:** provar, em uma única execução e sem intervenção manual entre módulos, o
> caminho completo do critério de aceite do MVP:
>
> **telemetria gerada → recebida pela API → processada → armazenada → exibida no dashboard.**
>
> A telemetria pode vir do **firmware no Wokwi** ou do **simulador Java**. O script detecta
> sozinho e cai para o simulador quando não há Wokwi recente. Nada é commitado nem enviado.

## 1. Pré-requisitos

| Item | Versão usada | Como conferir |
|---|---|---|
| JDK | 17 | `java -version` |
| Node.js | 22 | `node -v` |
| npm | 12 | `npm -v` |
| Python | 3.12 | `python3 --version` |
| curl | qualquer | `curl --version` |
| Wokwi (opcional) | extensão VS Code + gateway privado | porta 4000 aberta; firmware apontando para `host.wokwi.internal:8080` |

Portas **8080** (API) e **5173** (dashboard) precisam estar livres. O script **não mata**
processos de terceiros: se a porta estiver ocupada, ele para e pede para você encerrar.

## 2. Execução em um comando

Na raiz do repositório:

```bash
bash scripts/demo-final.sh
```

O que acontece, em ordem:

1. compila o dashboard (`npm run build`) e a API (`./mvnw compile`);
2. sobe a API com **H2 em memória** e perfil `simulacao`;
3. sobe o dashboard em `http://localhost:5173` (preview do build);
4. procura telemetria **recente** do Wokwi por até 30 s;
5. se não houver, publica os cenários no simulador para J01–J04;
6. roda `scripts/verifica-demo-final.sh` e grava tudo em `/tmp/jardim-demo-final`;
7. derruba o que subiu.

Saída esperada no modo simulador:

```text
PASSOU  API responde GET /teste = 200
PASSOU  dashboard responde GET / = 200
PASSOU  CORS libera a origem http://localhost:5173
PASSOU  J01 em GET /api/jardins (nivelCm=29.9, totalLeituras=21, ...)
PASSOU  J02 em GET /api/jardins (nivelCm=29.9, totalLeituras=21, ...)
PASSOU  J03 em GET /api/jardins (nivelCm=50.0, totalLeituras=11, ...)
PASSOU  J04 em GET /api/jardins (nivelCm=30.3, totalLeituras=11, ...)
PASSOU  histórico do J02 tem 20 leitura(s) e nenhuma em 0 cm (sem boot)
PASSOU  tendência do J02 calculada com 5 leituras válidas (tendencia=SUBINDO)

Resumo: 13 passou, 0 falhou, 0 aviso(s).
DEMONSTRAÇÃO FINAL: OK
```

## 3. Modos

### 3.1 Automático (padrão)

```bash
bash scripts/demo-final.sh
```

- Se o Wokwi estiver enviando **pelo menos 3 leituras recentes** (timestamp do dispositivo
  dentro de 90 s, ou sem hora sincronizada), o J01 vem do firmware e o simulador preenche
  J02–J04. A verificação roda com `--wokwi` e exige registro do firmware.
- Se só houver **fila antiga** do firmware, o script avisa, **não** mistura os dados velhos
  com a demonstração e usa o simulador para os quatro jardins. A fila antiga continua no
  banco como evidência, mas não é a leitura atual.

### 3.2 Wokwi explícito

```bash
bash scripts/demo-final.sh --modo=wokwi --espera-wokwi=90
```

Aceita **qualquer** leitura do firmware (mesmo de fila antiga) para provar o caminho
Wokwi → API. Use quando quiser evidência do firmware, mesmo sem dados frescos.

Antes de rodar, prepare o Wokwi:

1. pressione **`L`** no monitor serial (limpa a fila local);
2. reinicie o ESP32 com **EN/RST**;
3. ajuste **`pot4`** para o nível desejado (ex.: 42,5 % → 42,5 cm);
4. confirme que o firmware aponta para `http://host.wokwi.internal:8080/api/leituras`.

O J01 deve atualizar a cada ~5 s. Com 5 snapshots, `GET /api/jardins/J01/tendencia` calcula
`SUBINDO`/`ESTAVEL`/`DESCENDO`.

O dashboard consulta o jardim selecionado a cada 2 s e a rede completa a cada 5 s; ao
voltar para a aba, ele consulta novamente imediatamente. Se a API seguir acessível mas o
firmware parar de enviar, o painel identifica o sensor como desatualizado. No Wokwi, uma
queda de Wi-Fi é tentada novamente a cada 5 s.

### 3.3 Simulador forçado

```bash
bash scripts/demo-final.sh --modo=simulador
```

Não espera o Wokwi. É o modo mais determinístico para apresentação e para o CI local.

## 4. Opções

| Opção | Efeito |
|---|---|
| `--modo=auto\|wokwi\|simulador` | escolhe a origem da telemetria |
| `--espera-wokwi=N` | segundos de espera pelo Wokwi (padrão 30) |
| `--janela-frescor=N` | idade máxima, em segundos, para uma leitura do firmware contar como recente (padrão 90) |
| `--evidencias=DIR` | pasta dos logs e do resumo (padrão `/tmp/jardim-demo-final`) |
| `--manter` | não derruba API e dashboard ao terminar |
| `--sem-build` | reaproveita `frontend/dist` já compilado |
| `--ajuda` | mostra o cabeçalho do script |

## 5. O que cada verificação prova

| Verificação | Módulo provado |
|---|---|
| `GET /teste` = 200 | API no ar |
| `GET /` = 200 e HTML com "Jardim Sentinela" | dashboard servido |
| `Access-Control-Allow-Origin: http://localhost:5173` | CORS do dashboard |
| J01–J04 em `GET /api/jardins` com nível, total e última atualização | ingestão + armazenamento + consulta |
| `GET /api/jardins/J01` e `/J02` com `tendencia` | processamento (tendência) |
| histórico de J02 sem boot e sem nível 0 | filtro `incluirBoot=false` |
| tendência de J02 com ≥ 5 leituras e `SUBINDO` | janela de 5 leituras no cenário de chuva |
| registro com `sensorId` `jardim`/`sensor-*` (modo Wokwi) | caminho do firmware |

## 6. Execução manual (sem o script)

Se precisar demonstrar passo a passo, em três terminais:

```bash
# terminal 1 — API com banco descartável
cd api-jardim-sentinela
SPRING_DATASOURCE_URL='jdbc:h2:mem:demo;DB_CLOSE_DELAY=-1' \
SPRING_H2_CONSOLE_ENABLED=false SPRING_PROFILES_ACTIVE=simulacao \
./mvnw -B -ntp spring-boot:run

# terminal 2 — dashboard
cd frontend
npm ci
VITE_API_BASE_URL=http://localhost:8080 npm run dev

# terminal 3 — telemetria (simulador)
cd api-jardim-sentinela
./mvnw -B -q compile
java -cp target/classes br.edu.cesar.jardimsentinela.gerador.ExecutaCenario \
  --cenario=CHUVA_MODERADA --jardim=J01 --passos=20
java -cp target/classes br.edu.cesar.jardimsentinela.gerador.ExecutaCenario \
  --cenario=CHUVA_MODERADA --jardim=J02 --passos=20
java -cp target/classes br.edu.cesar.jardimsentinela.gerador.ExecutaCenario \
  --cenario=SATURACAO --jardim=J03 --passos=10
java -cp target/classes br.edu.cesar.jardimsentinela.gerador.ExecutaCenario \
  --cenario=CHUVA_INTENSA --jardim=J04 --passos=10
```

Abra **`http://localhost:5173`** (não `127.0.0.1`). Confira com `curl` ao lado:

```bash
curl -s http://localhost:8080/api/jardins | python3 -m json.tool
curl -s http://localhost:8080/api/jardins/J02 | python3 -m json.tool
curl -s http://localhost:8080/api/jardins/J02/tendencia | python3 -m json.tool
curl -s 'http://localhost:8080/api/jardins/J02/leituras?limite=5&incluirBoot=false' | python3 -m json.tool
```

## 7. Evidências

O script grava, em `--evidencias`:

| Arquivo | Conteúdo |
|---|---|
| `resumo-<carimbo>.txt` | modo, contagem do Wokwi, SHA, exit da verificação |
| `verificacao-<carimbo>.log` | uma linha PASSOU/FALHOU por verificação |
| `api-<carimbo>.log` | log da API |
| `dashboard-<carimbo>.log` | build + preview |
| `simulador-<carimbo>.log` | envios do simulador |

Para uma evidência versionável, copie `resumo-*.txt` e `verificacao-*.log` para
`docs/evidencias-demo-final-<data>/` e registre no relatório. Exemplo:
[`docs/evidencias-demo-final-2026-11-30.md`](evidencias-demo-final-2026-11-30.md).

## 8. Limpeza

Sem `--manter`, o script encerra API e dashboard e as portas voltam a ficar livres. Se algo
ficar para trás:

```bash
ss -ltnp | grep -E ':(8080|5173)'
```

Encerre **apenas** os PIDs que você reconhece como seus (a porta 4000 pertence ao gateway do
VS Code/Wokwi e **não** deve ser derrubada).

## 9. Problemas comuns

| Sintoma | Causa | Ação |
|---|---|---|
| "a porta 8080 já está em uso" | API antiga | encerre o processo e rode de novo |
| dashboard abre em branco/erro de CORS | aberto em `127.0.0.1` | abra `http://localhost:5173` |
| J01 com nível 0 ou 100 e data antiga | fila antiga do firmware | `L` + EN/RST no Wokwi, ajuste `pot4` |
| `tendencia=DESATUALIZADO` | passaram 15 s no perfil `simulacao` | publique de novo e consulte em seguida |
| `tendencia=INSUFICIENTE` | menos de 5 leituras válidas | aguarde mais snapshots ou use o simulador |
| Wokwi não chega | gateway/firmware | confira a porta 4000 e `esp32/src/secrets.h`; use `--modo=simulador` |
| `npm run build` falha | dependências | rode `npm ci` em `frontend/` |

## 10. Critério de sucesso

A demonstração está **OK** quando:

- `scripts/demo-final.sh` termina com `DEMONSTRAÇÃO FINAL: OK`;
- o resumo tem `0 falhou`;
- o dashboard em `http://localhost:5173` mostra J01–J04 com os mesmos valores de
  `GET /api/jardins`;
- no modo Wokwi, a verificação encontra ao menos um registro com `sensorId`
  `jardim`/`sensor-*`.
