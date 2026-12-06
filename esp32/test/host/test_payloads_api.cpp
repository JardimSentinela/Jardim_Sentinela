// [SCRUM-46] Payloads REAIS que o firmware envia a POST /api/leituras.
//
// Cada registro passa pelo caminho do envio: montarLinha (linha gravada no arquivo),
// montarQuadroDaLinha + codec (quadro binario) e montarJsonGateway (corpo do POST).
// O resultado e comparado com a fixture versionada
//   esp32/test/fixtures/payloads-gateway.ndjson
// que o teste da API (PayloadsDoFirmwareTests) tambem le: se o firmware mudar o que
// envia, ESTE teste falha ate a fixture ser regenerada, e o teste da API passa a
// validar o formato novo. Para regenerar de proposito:
//   ATUALIZAR_FIXTURE=1 python3 test/host/run_tests.py
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

#include "evento.h"
#include "config.h"
#include "estado_fisico.cpp"
#include "tendencia_local.cpp"

static char g_bootId[9] = "A1B2C3D4";

#include "iso.inc"
#include "anexar.inc"
#include "linha.inc"
#include "gateway.inc"

static int falhas = 0;

static void checar(bool cond, const std::string& nome) {
  std::printf("%s %s\n", cond ? "OK  " : "FALHOU", nome.c_str());
  if (!cond) falhas++;
}

static const uint8_t SEM = codec::SEM_CLASSIFICACAO;

struct Item {
  const char* boot;
  TipoRegistro tipo;
  uint8_t sensor;
  float nivel;
  uint32_t delta;
  uint32_t seq;
  bool relogio;
  uint8_t estado;      // 0 NORMAL, 1 ENCHENDO, 2 TRANSBORDANDO, 3 ALAGADO, SEM
  uint8_t tendencia;   // 0 SUBINDO, 1 ESTAVEL, 2 DESCENDO, 3 INSUFICIENTE, 4 INDETERMINADO, 5 DESATUALIZADO, SEM
};

// Cobre os 3 tipos, os 4 sensores, os 4 estados, as 6 tendencias, com e sem
// classificacao, relogio valido e estimado, nivel decimal, nivel 0 e no teto
// (255,0), seq grande e o maior seq possivel, e dois boots.
static const Item ITENS[] = {
    {"A1B2C3D4", REG_BOOT, 0, 0.0f, 0, 0, false, SEM, SEM},
    {"A1B2C3D4", REG_EVENTO, 0, 5.0f, 0, 1, false, SEM, SEM},
    {"A1B2C3D4", REG_EVENTO, 1, 10.0f, 3200, 2, false, SEM, SEM},
    {"A1B2C3D4", REG_EVENTO, 2, 15.0f, 100, 3, false, SEM, SEM},
    {"A1B2C3D4", REG_EVENTO, 3, 42.5f, 0, 4, true, 1, 0},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 0.0f, 0, 5, true, 0, 3},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 21.9f, 0, 6, true, 0, 1},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 45.0f, 0, 7, true, 2, 0},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 60.0f, 0, 8, true, 3, 2},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 100.0f, 0, 9, true, 3, 4},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 10.0f, 0, 10, true, 0, 5},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 255.0f, 0, 11, false, SEM, SEM},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 30.0f, 0, 100000, true, 1, 1},
    {"A1B2C3D4", REG_SNAPSHOT, 0, 12.3f, 0, 4294967295u, true, SEM, SEM},
    {"0F0E0D0C", REG_BOOT, 0, 0.0f, 0, 0, true, SEM, SEM},
    {"0F0E0D0C", REG_SNAPSHOT, 0, 12.5f, 0, 1, true, 0, 3},
    {"0F0E0D0C", REG_EVENTO, 3, 13.5f, 0, 2, true, 0, 0},
    {"0F0E0D0C", REG_SNAPSHOT, 0, 13.5f, 0, 3, true, 0, 0},
};

// Linha gravada -> quadro binario -> JSON do POST, como no envio.
static bool viaGateway(const std::string& entrada, std::string* saida) {
  codec::Quadro q{};
  bool horaSinc = false;
  if (!montarQuadroDaLinha(entrada.c_str(), &q, &horaSinc)) return false;
  uint8_t bytes[codec::MAX_COM_EXTRAS];
  size_t n = codec::codificar(q, bytes, sizeof(bytes));
  codec::Quadro d{};
  if (n == 0 || !codec::decodificar(bytes, n, &d)) return false;
  char json[TAMANHO_LINHA];
  if (!montarJsonGateway(d, 0, horaSinc, json, sizeof(json))) return false;
  *saida = json;
  return true;
}

static bool gerar(const Item& it, uint32_t baseTs, std::string* json) {
  std::snprintf(g_bootId, sizeof(g_bootId), "%s", it.boot);
  Evento e;
  e.tipo = it.tipo;
  e.sensor = it.sensor;
  e.nivelAgua = it.nivel;
  e.deltaTMs = it.delta;
  e.tMs = 0;
  e.seq = it.seq;
  e.relogioValido = it.relogio;
  e.estado = it.estado;
  e.tendencia = it.tendencia;

  char ts[25];
  formatarIso(baseTs + (it.seq % 100000u), ts, sizeof(ts));
  char idSensor[16];
  formatarIdSensor(e, idSensor, sizeof(idSensor));
  char linhaGravada[TAMANHO_LINHA];
  montarLinha(e, ts, idSensor, linhaGravada, sizeof(linhaGravada));
  return viaGateway(linhaGravada, json);
}

static std::string caminhoDaFixture() {
  std::string aqui = __FILE__;  // .../esp32/test/host/test_payloads_api.cpp
  size_t barra = aqui.find_last_of('/');
  std::string pasta = (barra == std::string::npos) ? "." : aqui.substr(0, barra);
  return pasta + "/../fixtures/payloads-gateway.ndjson";
}

int main() {
  uint32_t base = 0;
  parsearIso("2026-11-28T12:00:00Z", &base);

  std::string gerado;
  bool todasGeradas = true;
  for (const Item& it : ITENS) {
    std::string json;
    if (!gerar(it, base, &json)) {
      todasGeradas = false;
      std::printf("FALHOU nao gerou o payload de %s seq %lu\n", it.boot, (unsigned long)it.seq);
      falhas++;
      continue;
    }
    gerado += json;
    gerado += '\n';
  }
  checar(todasGeradas, "todos os registros passam pelo gateway e viram JSON");

  const std::string caminho = caminhoDaFixture();
  if (std::getenv("ATUALIZAR_FIXTURE") != nullptr) {
    std::ofstream saida(caminho, std::ios::binary | std::ios::trunc);
    saida << gerado;
    saida.close();
    checar(saida.good(), "fixture regenerada em " + caminho);
  } else {
    std::ifstream entrada(caminho, std::ios::binary);
    checar(entrada.good(), "fixture existe: " + caminho);
    std::stringstream lido;
    lido << entrada.rdbuf();
    const bool igual = (lido.str() == gerado);
    checar(igual, "o que o firmware gera e IGUAL a fixture versionada");
    if (!igual) {
      std::printf("  O firmware passou a enviar algo diferente. Se for proposital, regenere a fixture:\n"
                  "    ATUALIZAR_FIXTURE=1 python3 test/host/run_tests.py\n"
                  "  e rode os testes da API (PayloadsDoFirmwareTests).\n");
    }
  }

  checar(gerado.find("\"tipo\":\"boot\"") != std::string::npos &&
             gerado.find("\"tipo\":\"evento\"") != std::string::npos &&
             gerado.find("\"tipo\":\"snapshot\"") != std::string::npos,
         "a fixture cobre os 3 tipos de registro");
  checar(gerado.find("\"seq\":4294967295") != std::string::npos, "a fixture cobre o maior seq (32 bits)");
  checar(gerado.find("\"nivelAgua\":255.0") != std::string::npos, "a fixture cobre o nivel no teto (255,0)");

  std::printf("\n%s\n", falhas == 0 ? "TODOS OS CENARIOS OK" : "HOUVE FALHAS");
  return falhas == 0 ? 0 : 1;
}
