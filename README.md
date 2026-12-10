# Jardim Sentinela

O **Jardim Sentinela** é um projeto acadêmico voltado à adaptação climática urbana, com foco inicial em comunidades vulneráveis do Recife.

A proposta combina **jardins de chuva**, **sensoriamento local** e **comunicação territorial** para observar o comportamento da água durante eventos de chuva, apoiar o monitoramento dos jardins e, futuramente, complementar sistemas de informação e alerta já existentes.

> **Reduzir, observar e comunicar.**

---

## Sobre o projeto

O Jardim Sentinela parte de três frentes principais:

### 🌧️ Reduzir

Os jardins de chuva ajudam a reter temporariamente parte da água do escoamento superficial, favorecendo infiltração e liberação gradual.

O objetivo não é eliminar alagamentos, mas contribuir para reduzir ou atrasar o acúmulo de água em pontos vulneráveis.

### 📡 Observar

Sensores associados aos jardins podem gerar informações como:

- nível da água;
- comportamento de enchimento;
- comportamento de drenagem;
- possível saturação;
- indícios de obstrução ou necessidade de manutenção.

### 🚨 Comunicar

Os dados produzidos pelo sistema poderão futuramente complementar dashboards, totens comunitários e outros mecanismos de comunicação territorial.

O Jardim Sentinela **não substitui alertas oficiais nem órgãos como Defesa Civil, APAC ou CEMADEN**.

O estado físico de um jardim também não deve ser confundido com o estado de emergência de uma comunidade.

---

# Arquitetura conceitual

A arquitetura geral estudada para o projeto é:

```text
Sensor
   ↓
Microcontrolador / unidade de campo
   ↓
LoRa / Wi-Fi / rede móvel
   ↓
Gateway
   ↓
API REST
   ↓
Processamento
   ↓
Armazenamento
   ↓
Dashboard / análise de dados
```

**Como executar:** veja [docs/COMO-EXECUTAR.md](docs/COMO-EXECUTAR.md).

**Apresentação com dados simulados:** [modo demonstração da rede](docs/simulacao-rede-dashboard.md).

## Versão congelada

A candidata de homologação é a **`v0.1.0-rc.2`**. A tag é criada na `main`, depois da integração da `develop`. As limitações conhecidas estão em [`docs/validacao-falhas-recuperacao.md`](docs/validacao-falhas-recuperacao.md) (seção 6) e em [`docs/tendencia-nivel.md`](docs/tendencia-nivel.md).

## Testes e integração contínua

O workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) roda em todo `push` e `pull request` para `main` e `develop`, e também manualmente na aba **Actions**. Os mesmos comandos, no computador, estão na seção [7 do guia de contribuição](CONTRIBUTING.md#7-como-reproduzir-o-ci-localmente).