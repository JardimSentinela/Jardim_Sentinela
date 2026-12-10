# Demonstração da rede com dashboard original

A apresentação usa **o frontend original, sem alterações de código ou layout**.
A equipe opera os cenários em outra aba (`/controle`); somente a dashboard é
compartilhada com a audiência. Esta entrega é um ambiente local de desenvolvimento,
não uma publicação na internet.

## Executar

Pré-requisitos: JDK compatível com a API e Node compatível com o frontend.
Na raiz do projeto, prepare as dependências e o jar:

```bash
cd api-jardim-sentinela
./mvnw package -DskipTests
cd ../frontend
npm ci
cd ..
node scripts/preview-rede-demo.mjs
```

Em Windows sem Bash, utilize `mvnw.cmd`. O endereço padrão é:

- Dashboard original: `http://127.0.0.1:4173/`
- Controle da equipe: `http://127.0.0.1:4173/controle`

O inicializador sobe a API dedicada na porta 18080, o Vite na 5173 e o gateway
local na 4173. Para alterar a porta de apresentação, use `--port 4180`.
Não deixe outra aplicação ocupando essas portas. Ctrl+C encerra os processos.

Não é necessário domínio para apresentar localmente. Hospedar dashboard, API e
controle interno é uma etapa futura; este script escuta somente em loopback e
não deve ser tratado como um servidor público ou painel autenticado.

## Arquitetura

O processo do frontend recebe `VITE_API_BASE_URL=/` somente na inicialização,
sem escrever arquivos `.env` nem mudar código, componentes, CSS ou configuração
do frontend. O gateway encaminha as consultas existentes `/api/jardins/...` para
`/api/demo/jardins/...` da API dedicada. A dashboard continua usando os mesmos
contratos de detalhe e histórico.

Os controles ficam em `scripts/demo-control.html`, fora do frontend público.
Eles usam os endpoints `/api/demo/*` e não são inseridos na dashboard.
O perfil Spring `demonstracao` habilita esses endpoints apenas na instância
específica de apresentação; sem esse perfil, as rotas não existem.

O DemonstracaoService guarda listas em memória, sem Repository. As leituras
reais não são alteradas. O gateway não retorna aos dados reais quando a sessão
termina: a apresentação fica sem leituras até iniciar outro cenário. Não há
fallback silencioso entre fontes. A API dedicada também usa banco em memória
separado do ambiente de sensores.

## Apresentação

1. Abra a aba de controle e escolha **Comparar os quatro estados**.
2. Compartilhe a aba da dashboard e anuncie que os dados são simulados.
3. Alguém da equipe aperta **Iniciar simulação** na outra aba. Após o polling
   normal da dashboard (até cerca de 5 s), os cartões são preenchidos:
   J01 seco (~12 cm), J02 enchendo (~32 cm), J03 transbordando (~50 cm),
   J04 alagado (~70 cm).
4. Selecione cada jardim na dashboard para acompanhar detalhe e histórico.
5. **Pausar** congela leituras, roteiro e referência de tempo da tendência;
   **Continuar** retoma. **Reiniciar do começo** limpa somente a sessão sintética.
6. **Encerrar** elimina as amostras da apresentação; a dashboard fica vazia.
7. Escolha **Evolução da chuva** e inicie. São 180 segundos de roteiro:
   0–30 s situação inicial; 30–90 s subida; 90–120 s pico; 120–180 s drenagem.
   Ao concluir, o resultado permanece disponível para explicar a recuperação.

A tendência é calculada pela CalculadoraTendencia existente. São necessárias
cinco leituras para o cálculo inicial. O estado usa limites 22/45/60 cm e a
histerese de 2 cm do firmware. As curvas são determinísticas, com uma amostra
por jardim a cada 5 s e horários atuais. O histórico é limitado a 240 amostras
por jardim. O contador do cartão corresponde às amostras mantidas.

Não há ESP32, potenciômetros ou modelo hidráulico nesta demonstração: ela
exercita o software com leituras sintéticas. Os tempos são de apresentação,
não previsões de chuva ou drenagem. O hardware requer validação separada.

A sessão é compartilhada pelos visitantes da mesma instância. Não há sessões
por usuário. Reiniciar o backend limpa os dados sintéticos.

## Como a equipe confere na própria máquina

Depois de compilar, execute os testes do novo serviço:

```bash
cd api-jardim-sentinela
./mvnw test -Dtest=DemonstracaoServiceTests
cd ..
python scripts/test-demo-isolamento.py
```

O teste HTTP sobe instâncias temporárias nas portas 18080 e 18081. Encerre o
preview antes de executá-lo para liberar as portas. Python 3 é necessário apenas
para esse teste automatizado; a apresentação roda com Java e Node.

Critérios de aceite manual (aguarde até 5 s pelo polling da dashboard):

| Passo na aba de controle | O que conferir na dashboard |
| --- | --- |
| Iniciar Comparar estados | J01 Seco, J02 Enchendo, J03 Transbordando, J04 Alagado |
| Selecionar J04 na dashboard | Detalhe Alagado, nível próximo de 70 cm e histórico próprio |
| Aguardar pelo menos 25 s | Histórico cresce; tendência passa de Poucos dados para Estável |
| Pausar e aguardar 10 s | Níveis e quantidade de amostras param; a referência de tendência fica congelada |
| Continuar | Histórico volta a crescer sem reiniciar o roteiro |
| Reiniciar do começo | Relógio volta a 0 e histórico sintético recomeça com os níveis iniciais |
| Encerrar | Os dados sintéticos são removidos; a dashboard deixa de receber leituras |
| Iniciar Evolução da chuva | Subida após 30 s, pico aos 90 s, drenagem após 120 s e conclusão aos 180 s |

Durante a drenagem, o estado pode permanecer na faixa anterior até ultrapassar
sua margem inferior: é a histerese de 2 cm, não uma divergência do roteiro.

Ao reportar falha à equipe, registre sistema operacional, versões de Java e Node,
roteiro, tempo do cenário, jardim selecionado e mensagens dos terminais. Não
misture o teste com a instância conectada ao hardware.

## API de controle

| Ação | Endpoint |
| --- | --- |
| Status | `GET /api/demo/status` |
| Iniciar | `POST /api/demo/iniciar`, JSON `{"roteiro":"COMPARAR_ESTADOS"}` ou `EVOLUCAO_CHUVA` |
| Pausar / continuar | `POST /api/demo/pausar`, `POST /api/demo/continuar` |
| Reiniciar / encerrar | `POST /api/demo/reiniciar`, `POST /api/demo/encerrar` |
| Rede / detalhe | `GET /api/demo/jardins`, `GET /api/demo/jardins/J01` |
| Histórico | `GET /api/demo/jardins/J01/leituras?limite=100` |

O gerador CLI SimulaRedeJardins permanece disponível para testes de ingestão,
mas não é iniciado por esta apresentação. Esse CLI grava no endpoint normal;
se for usado, a API de destino deve ter banco separado do hardware.

## Validação

- DemonstracaoServiceTests: estados, pausa, retomada, reset, fim do roteiro,
  horários, limite de memória e histerese.
- `python scripts/test-demo-isolamento.py`: valida os controles via HTTP,
  preservação das leituras reais e ausência de rotas demo sem o perfil.
- `git diff --exit-code -- frontend` e `git status --short -- frontend`:
  verificam que o frontend original permanece intacto.
- No navegador: iniciar pela aba de controle e acompanhar a dashboard original.

Não executar commit, push ou abertura de PR sem autorização.
