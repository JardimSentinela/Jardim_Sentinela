# Como executar o Jardim Sentinela (Windows e Linux)

Guia único para **Windows** e **Linux**. Tempo estimado: 20 min na primeira vez (a compilação do firmware é a parte longa).

## Sumário

- [1. O que vai rodar](#1-o-que-vai-rodar)
- [2. Mapa das pastas](#2-mapa-das-pastas)
- [3. Baixar o projeto](#3-baixar-o-projeto)
- [4. Instalar dependências](#4-instalar-dependências)
  - [4.1 Windows (PowerShell)](#41-windows-powershell)
  - [4.2 Linux](#42-linux)
  - [4.3 VS Code (Windows e Linux)](#43-vs-code-windows-e-linux)
  - [4.4 Licença do Wokwi](#44-licença-do-wokwi)
- [5. Regras para não se perder](#5-regras-para-não-se-perder)
- [6. API](#6-api)
  - [6.1 Windows (PowerShell)](#61-windows-powershell)
  - [6.2 Linux](#62-linux)
- [7. Dashboard](#7-dashboard)
  - [7.1 Windows (PowerShell)](#71-windows-powershell)
  - [7.2 Linux](#72-linux)
- [8. Firmware e Wokwi](#8-firmware-e-wokwi)
  - [8.1 Criar secrets.h](#81-criar-secretsh)
  - [8.2 Compilar](#82-compilar)
  - [8.3 Iniciar o simulador](#83-iniciar-o-simulador)
- [9. Como saber que deu certo](#9-como-saber-que-deu-certo)
- [10. Testar falha e recuperação](#10-testar-falha-e-recuperação)
- [11. Problemas comuns](#11-problemas-comuns)
- [12. Limitações](#12-limitações)

---

## 1. O que vai rodar

O projeto tem três partes. Cada uma roda em uma janela diferente:

| Parte | Onde roda | Pasta | Precisa de |
|---|---|---|---|
| API | Terminal 1 (PowerShell ou shell Linux) | `api-jardim-sentinela` | JDK 17 |
| Dashboard | Terminal 2 (PowerShell ou shell Linux) | `frontend` | Node.js 22+ |
| Firmware + Wokwi | VS Code (uma terceira janela) | `esp32` | PlatformIO + extensão Wokwi |

> A API precisa estar no ar antes de ligar o simulador. O firmware envia as leituras para ela.

## 2. Mapa das pastas

Depois do clone, a raiz do projeto é a pasta **`jardim_sentinela`**. É a partir dela que os caminhos deste guia começam:

```text
jardim_sentinela/          ← raiz do projeto
├── api-jardim-sentinela/  ← terminal 1 (API)
├── frontend/              ← terminal 2 (dashboard)
├── esp32/                 ← VS Code / PlatformIO + Wokwi
└── docs/                  ← este guia
```

**Cada comando deve ser executado na pasta indicada pela seção.** Para conferir onde você está:

```powershell
Get-Location        # Windows (PowerShell)
```

```bash
pwd                 # Linux
```

Para navegar:

- `cd api-jardim-sentinela` entra na pasta da API;
- `cd frontend` entra na pasta do dashboard;
- `cd esp32` entra na pasta do firmware;
- `cd ..` volta um nível (por exemplo, de `api-jardim-sentinela` para a raiz).

Os comandos de `cd` são iguais nos dois sistemas; só a barra dos caminhos muda (`\` no Windows, `/` no Linux).

> **Erro clássico:** rodar `npm ci` fora de `frontend`, ou `./mvnw` fora de `api-jardim-sentinela`. Se aparecer “comando não encontrado” ou “arquivo não encontrado”, confira a pasta com `pwd` / `Get-Location`.

## 3. Baixar o projeto

```bash
git clone https://github.com/jardimsentinela/jardim_sentinela.git
cd jardim_sentinela
```

Se o projeto já foi baixado, apenas entre na pasta:

### Windows
```powershell
cd caminho\para\jardim_sentinela
```

### Linux
```bash
cd caminho/para/jardim_sentinela
```

## 4. Instalar dependências

Escolha a seção do seu sistema. Depois, siga as duas partes comuns: VS Code e licença do Wokwi.

### 4.1 Windows (PowerShell)

Instale **Git**, **JDK 17**, **Node.js 22 ou superior** e **VS Code**. Se tiver o `winget`, os comandos abaixo resolvem:

```powershell
winget install --id Git.Git -e
winget install --id EclipseAdoptium.Temurin.17.JDK -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Microsoft.VisualStudioCode -e
```

Se não tiver `winget`, baixe pelos sites oficiais:

- Git: <https://git-scm.com/download/win>
- JDK 17: <https://adoptium.net/temurin/releases/?version=17>
- Node.js: <https://nodejs.org/> (LTS, 22 ou superior)
- VS Code: <https://code.visualstudio.com/>

Feche e abra o PowerShell de novo depois das instalações e confira:

```powershell
git --version
java -version
node -v
npm -v
```

Esperado: Java **17**, Node **22 ou superior**.

> No Windows, o **PlatformIO IDE** já inclui o comando `pio`; não é preciso instalar o PlatformIO separadamente. Use o terminal do PlatformIO dentro do VS Code.

### 4.2 Linux

Atualize o sistema e instale Git, JDK 17 e utilitários:

```bash
sudo apt update
sudo apt install -y git openjdk-17-jdk curl python3 python3-venv
```

Instale o **Node.js 22** pelo repositório oficial do NodeSource (o pacote padrão do Ubuntu pode ser antigo):

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
```

Confira as versões:

```bash
git --version
java -version
node -v
npm -v
```

Esperado: Java **17**, Node **22 ou superior**.

Instale o **PlatformIO** (fornece o comando `pio`):

```bash
curl -fsSL https://raw.githubusercontent.com/platformio/platformio-core-installer/master/get-platformio.py -o /tmp/get-platformio.py
python3 /tmp/get-platformio.py
```

Adicione o PlatformIO ao `PATH` e recarregue o shell:

```bash
echo 'export PATH="$HOME/.platformio/penv/bin:$PATH"' >> ~/.bashrc
source ~/.bashrc
pio --version
```

> Se você usa **zsh**, troque `~/.bashrc` por `~/.zshrc`. Se o projeto já foi clonado, também é possível rodar o instalador que está na raiz: `python3 get-platformio.py`.

### 4.3 VS Code (Windows e Linux)

Instale as extensões **PlatformIO IDE** e **Wokwi Simulator**. Pela interface: aba **Extensions** (`Ctrl+Shift+X`) → buscar e instalar.

Ou pelo terminal, se o comando `code` estiver disponível:

```bash
code --install-extension platformio.platformio-ide
code --install-extension wokwi.wokwi-vscode
```

### 4.4 Licença do Wokwi

A extensão **Wokwi Simulator** exige uma licença ativada. Sem ela, o simulador não inicia.

1. No VS Code, pressione `F1`.
2. Escolha **`Wokwi: Request a new License`** (em versões antigas aparece como *Wokwi: Request a Free License*).
3. Confirme a abertura do navegador.
4. Entre na sua conta Wokwi ou crie uma gratuitamente.
5. Clique em **GET YOUR LICENSE** e confirme no navegador e no VS Code (pode pedir duas confirmações).
6. Aparecerá a mensagem **“License activated for [seu nome]”**.

Observações:

- A licença é vinculada à **sua conta Wokwi**, não a um arquivo do repositório. Não é preciso (nem se deve) commitar licença.
- O Wokwi precisa de **internet** para rodar. O modo offline é exclusivo do plano Pro.
- Este projeto é open source (MIT). Na página de licença, procure a opção **Community**, destinada a projetos open source; se aparecerem planos pagos, siga as instruções da própria página para escolher a licença adequada ao seu caso.
- Se você trocar de máquina ou reinstalar o VS Code, pode ser necessário solicitar a licença novamente.

## 5. Regras para não se perder

- Use **uma janela para a API** e **outra para o dashboard**. Deixe as duas abertas.
- Use o **VS Code apenas para o firmware** (pasta `esp32`).
- **Não use File → Open Folder** nas janelas onde API/dashboard rodam: os terminais fecham.
- O banco da demonstração é **em memória**: some ao parar a API. É proposital.
- Se um comando falhar, confira primeiro **em qual pasta você está** (seção 2) e **se a API está no ar**.

## 6. API

Execute em um terminal, **a partir da raiz do projeto** (`jardim_sentinela`). O primeiro comando entra na pasta da API.

### 6.1 Windows (PowerShell)

```powershell
cd api-jardim-sentinela
$env:SPRING_DATASOURCE_URL='jdbc:h2:mem:demo;DB_CLOSE_DELAY=-1'
$env:SPRING_H2_CONSOLE_ENABLED='false'
$env:SPRING_PROFILES_ACTIVE='simulacao'
.\mvnw.cmd spring-boot:run
```

### 6.2 Linux

```bash
cd api-jardim-sentinela
export SPRING_DATASOURCE_URL='jdbc:h2:mem:demo;DB_CLOSE_DELAY=-1'
export SPRING_H2_CONSOLE_ENABLED=false
export SPRING_PROFILES_ACTIVE=simulacao
./mvnw spring-boot:run
```

> Se aparecer `Permission denied` no Linux, rode `chmod +x mvnw` e tente de novo.

A API está pronta quando aparecer `Started ApiJardimSentinelaApplication`. Deixe este terminal aberto. Em outro terminal, confira:

```bash
curl http://localhost:8080/api/jardins
```

Esperado: `[]`. A raiz (`http://localhost:8080/`) dá 404: é normal.

## 7. Dashboard

Abra **outra janela de terminal** (não pare a API) e execute **a partir da raiz do projeto**. O primeiro comando entra na pasta do dashboard.

### 7.1 Windows (PowerShell)

```powershell
cd frontend
npm ci
$env:VITE_API_BASE_URL='http://localhost:8080'
npm run dev
```

### 7.2 Linux

```bash
cd frontend
npm ci
export VITE_API_BASE_URL='http://localhost:8080'
npm run dev
```

Abra `http://localhost:5173` (não `127.0.0.1`). O painel fica vazio até chegar telemetria.

## 8. Firmware e Wokwi

Esta parte roda no **VS Code**, em uma janela separada, com a pasta **`esp32`** aberta. A API do passo 6 deve estar no ar.

### 8.1 Criar secrets.h

O arquivo `esp32/src/secrets.h` não é versionado e só precisa ser criado uma vez. Execute **na raiz do projeto** (`jardim_sentinela`).

Windows (PowerShell):

```powershell
@'
#pragma once
#define WIFI_SSID    "Wokwi-GUEST"
#define WIFI_SENHA   ""
#define URL_RECEPTOR "http://host.wokwi.internal:8080/api/leituras"
'@ | Set-Content esp32\src\secrets.h
```

Linux:

```bash
cat > esp32/src/secrets.h <<'EOF'
#pragma once
#define WIFI_SSID    "Wokwi-GUEST"
#define WIFI_SENHA   ""
#define URL_RECEPTOR "http://host.wokwi.internal:8080/api/leituras"
EOF
```

### 8.2 Compilar

Abra a pasta `esp32` no VS Code. Pela raiz do projeto:

```bash
code esp32
```

No terminal do PlatformIO (dentro da janela do `esp32`), compile:

```bash
pio run -e esp32dev
```

Também é possível usar o botão **✓ (Build)** da barra do PlatformIO. Esperado: `SUCCESS` e o arquivo `firmware.merged.bin` gerado.

> A pasta aberta no VS Code precisa ser `esp32`, não a raiz do projeto. Se o botão ✓ estiver cinza, é sinal de que a pasta errada foi aberta.

### 8.3 Iniciar o simulador

1. No VS Code, pressione `F1` → **Wokwi: Start Simulator**.
2. Arraste o **pot4** (o potenciômetro de baixo): o jardim **J01** aparece e o nível acompanha.
3. Mantenha a aba do Wokwi visível: o simulador pausa quando a aba fica escondida.
4. Depois de recompilar o firmware, **pare e inicie a simulação de novo**.

A serial do Wokwi deve mostrar linhas `ENVIO` e `HTTP: codigo 201`.

> O endereço `host.wokwi.internal` é o caminho do simulador até a API na sua máquina. Se a serial indicar falha de HTTP, confirme que a API está rodando e veja a seção 11.

## 9. Como saber que deu certo

| Passo | Esperado |
|---|---|
| Serial do Wokwi | Linhas `ENVIO` / `HTTP: codigo 201` |
| `http://localhost:8080/api/jardins` | `J01` com `totalLeituras` crescendo |
| Dashboard | Card J01 com o nível do pot4 |

## 10. Testar falha e recuperação

Pare a API (`Ctrl+C`): o dashboard mostra “API indisponível” e mantém o último dado. Suba a API de novo (passo 6): o firmware reenvia o que guardou.

## 11. Problemas comuns

| Sintoma | Causa | Solução |
|---|---|---|
| Página “Whitelabel Error” | Abriu a API (porta 8080) | Use `http://localhost:5173` |
| Dashboard “API indisponível” | API parada | Suba a API (passo 6) |
| Serial `HTTP: falha -1` | API parada ou gateway | Confirme o passo 6 e a internet do Wokwi |
| Aviso “sem dados recentes” | Simulador parado, ou muito lento (mais de ~100 s entre envios) | Veja se a serial do Wokwi ainda mostra `ENVIO`. O limite se ajusta ao ritmo dos envios (até 5 min) |
| Card em “Poucos dados” por alguns minutos | O painel precisa de 5 leituras e o Wokwi recém-iniciado envia devagar (~3 min observados) | Aguarde; ligue o simulador alguns minutos antes de mostrar |
| Build não encontra `secrets.h` | Passo 8.1 não feito | Crie o arquivo na raiz do projeto |
| Botão ✓ do PlatformIO cinza | Pasta aberta não é `esp32` | `code esp32` |
| `pio: command not found` (Linux) | PlatformIO fora do `PATH` | Rode o `export PATH="$HOME/.platformio/penv/bin:$PATH"` da seção 4.2 e reabra o terminal |
| `./mvnw: Permission denied` (Linux) | Permissão de execução | `chmod +x mvnw` dentro de `api-jardim-sentinela` |
| `java -version` mostra outra versão | JDK 17 não é o padrão | Instale o JDK 17 e selecione com `sudo update-alternatives --config java` |
| `node -v` mostra versão menor que 22 | Node antigo | Instale o Node 22 (seção 4.2 no Linux; site oficial no Windows) |
| `npm.ps1 cannot be loaded` (Windows) | Política de execução do PowerShell | `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` e rode de novo |
| Wokwi não inicia ou pede licença | Licença não ativada | Siga a seção 4.4 |
| `npm ci` ou `./mvnw` “não encontrado” | Pasta errada | Confira com `pwd` / `Get-Location` e entre na pasta da seção 2 |
| Porta 8080 já em uso | Outra API aberta | Feche a outra instância; no Linux, veja com `lsof -i :8080` |

## 12. Limitações

- O Wokwi roda a **20–60% da velocidade**; o hardware real não foi usado.
- O banco da demonstração é **em memória**.
- A “Última atualização” do card vem do relógio do dispositivo, que no Wokwi lento fica atrás do relógio real.
- A barra de nível do card termina em **50 cm**: com o pot4 acima disso ela fica cheia e o card mostra “acima da escala” (o número ao lado continua certo).
- O Wokwi exige **licença ativada e internet**; o modo offline é exclusivo do plano Pro.
