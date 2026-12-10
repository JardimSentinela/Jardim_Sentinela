# Como executar o Jardim Sentinela

Tempo estimado: 20 min na primeira vez (a compilação do firmware é a parte longa).

## 0. O que instalar
- Git, **JDK 17**, **Node.js 22 ou superior**, **VS Code**.
- No VS Code: extensões **PlatformIO IDE** e **Wokwi Simulator**.
- Wokwi: `F1` → *Wokwi: Request a Free License* e siga o navegador (gratuita).

## 1. Baixar o projeto
```powershell
git clone https://github.com/jardimsentinela/jardim_sentinela.git
cd jardim_sentinela
```

## 2. Regras para não se perder
- Use **uma janela do PowerShell para a API** e **outra para o dashboard**. Deixe as duas abertas.
- **Não use File → Open Folder** nas janelas onde API/dashboard rodam: os terminais fecham.
- O banco da demonstração é **em memória**: some ao parar a API. É proposital.

## 3. API (PowerShell 1)
```powershell
cd api-jardim-sentinela
$env:SPRING_DATASOURCE_URL='jdbc:h2:mem:demo;DB_CLOSE_DELAY=-1'; $env:SPRING_H2_CONSOLE_ENABLED='false'; $env:SPRING_PROFILES_ACTIVE='simulacao'
.\mvnw.cmd spring-boot:run
```
Pronto quando aparecer `Started ApiJardimSentinelaApplication`.
`http://localhost:8080/api/jardins` deve mostrar `[]`. A raiz (`/`) dá 404: é normal.

## 4. Dashboard (PowerShell 2)
```powershell
cd frontend
npm ci
$env:VITE_API_BASE_URL='http://localhost:8080'
npm run dev
```
Abra `http://localhost:5173` (não `127.0.0.1`). Vazio até chegar telemetria.

## 5. Firmware e Wokwi (VS Code, janela separada)
1. Crie `esp32\src\secrets.h` (não é versionado). **Rode este comando na raiz do projeto** (a pasta `jardim_sentinela`), e não dentro de `api-jardim-sentinela` ou `frontend`; abra um terceiro PowerShell e entre na raiz com `cd` se precisar:
```powershell
@'
#pragma once
#define WIFI_SSID    "Wokwi-GUEST"
#define WIFI_SENHA   ""
#define URL_RECEPTOR "http://host.wokwi.internal:8080/api/leituras"
'@ | Set-Content esp32\src\secrets.h
```
2. `code esp32` (abre janela nova). Compile: `pio run -e esp32dev` no terminal do PlatformIO. Esperado: `SUCCESS`.
3. `F1` → *Wokwi: Start Simulator*. Depois de recompilar, pare e inicie de novo.
4. Arraste o **pot4** (o de baixo): o jardim **J01** aparece e o nível acompanha.

## 6. Como saber que deu certo
| Passo | Esperado |
|---|---|
| Serial do Wokwi | Linhas `ENVIO` / `HTTP: codigo 201` |
| `http://localhost:8080/api/jardins` | `J01` com `totalLeituras` crescendo |
| Dashboard | Card J01 com o nível do pot4 |

## 7. Testar falha e recuperação
Pare a API (`Ctrl+C`): o dashboard mostra "API indisponível" e mantém o último dado. Suba de novo: o firmware reenvia o que guardou.

## 8. Problemas comuns
| Sintoma | Causa | Solução |
|---|---|---|
| Página "Whitelabel Error" | Abriu a API (8080) | Use `localhost:5173` |
| Dashboard "API indisponível" | API parada | Suba o passo 3 |
| Serial `HTTP: falha -1` | API parada ou gateway | Confirme o passo 3 |
| Aviso "sem dados recentes" | Simulador parado, ou muito lento (mais de ~100 s entre envios) | Veja se a serial do Wokwi ainda mostra `ENVIO`. O limite se ajusta ao ritmo dos envios (até 5 min) |
| Card em "Poucos dados" por alguns minutos | O painel precisa de 5 leituras e o Wokwi recém-iniciado envia devagar (~3 min observados) | Aguarde; ligue o simulador alguns minutos antes de mostrar |
| Build não encontra `secrets.h` | Passo 5.1 não feito | Crie o arquivo |
| Botão ✓ do PlatformIO cinza | Pasta aberta não é `esp32` | `code esp32` |

## 9. Limitações
Wokwi roda a 20–60% da velocidade; hardware real não foi usado; banco em memória na demo. A "Última atualização" do card vem do relógio do dispositivo, que no Wokwi lento fica atrás do relógio real. A barra de nível do card termina em 50 cm: com o pot4 acima disso ela fica cheia e o card mostra "acima da escala" (o número ao lado continua certo).

## 10. Executar no Linux (Bash)

Instale Git, **JDK 17**, **Node.js 22 ou superior** e **VS Code**. No VS Code,
instale as extensões **PlatformIO IDE** e **Wokwi Simulator**. Os comandos abaixo
pressupõem que você está na raiz do projeto e usa dois terminais: um para a API
e outro para o dashboard. O banco da demonstração é em memória e fica vazio
quando a API é reiniciada.

### Baixar o projeto
```bash
git clone https://github.com/jardimsentinela/jardim_sentinela.git
cd jardim_sentinela
```

### API (terminal 1)
```bash
cd api-jardim-sentinela
export SPRING_DATASOURCE_URL='jdbc:h2:mem:demo;DB_CLOSE_DELAY=-1'
export SPRING_H2_CONSOLE_ENABLED=false
export SPRING_PROFILES_ACTIVE=simulacao
./mvnw spring-boot:run
```

Pronto quando aparecer `Started ApiJardimSentinelaApplication`.
`http://localhost:8080/api/jardins` deve mostrar `[]` até chegar telemetria.
A raiz (`http://localhost:8080/`) retornar 404 é normal.

### Dashboard (terminal 2)
Abra outro terminal na raiz do projeto:
```bash
cd frontend
npm ci
export VITE_API_BASE_URL='http://localhost:8080'
npm run dev
```

Abra `http://localhost:5173` (não `127.0.0.1`). A variável `VITE_API_BASE_URL`
deve estar definida antes de iniciar o Vite; se alterá-la depois, pare e inicie
o servidor novamente.

### Firmware e Wokwi
Na raiz do projeto, crie `esp32/src/secrets.h` (esse arquivo não é versionado):
```bash
cat > esp32/src/secrets.h <<'EOF'
#pragma once
#define WIFI_SSID    "Wokwi-GUEST"
#define WIFI_SENHA   ""
#define URL_RECEPTOR "http://host.wokwi.internal:8080/api/leituras"
EOF
```

Abra o firmware no VS Code com `code esp32`. No terminal do PlatformIO, compile:
```bash
pio run -e esp32dev
```

O resultado esperado é `SUCCESS`. Depois, use `F1` → *Wokwi: Start Simulator*.
Se recompilar o firmware, pare e inicie o simulador novamente. Arraste o **pot4**
(o de baixo): o jardim **J01** deve aparecer e o nível acompanhar o sensor.

### Conferir a execução
- A serial do Wokwi mostra `ENVIO` e `HTTP: codigo 201`.
- `http://localhost:8080/api/jardins` mostra `J01` com `totalLeituras` crescente.
- O dashboard mostra o nível de J01.

Para testar falha e recuperação, pare a API com `Ctrl+C` e inicie-a novamente
usando os comandos acima. O banco em memória será zerado; o firmware deve
reenviar os dados que guardou. Consulte as seções **8. Problemas comuns** e
**9. Limitações** para outros sintomas conhecidos.
