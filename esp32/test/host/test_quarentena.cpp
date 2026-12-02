// [SCRUM-46] Quarentena de registro rejeitado pela API (400/422) ou invalido
// localmente. As funcoes reais de drenagem.cpp (selecao, cursor, classificacao da
// falha e fechamento da rodada) rodam contra um servidor simulado: o que e
// simulado e so a resposta de cada POST.
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <set>
#include <string>
#include <vector>

namespace codec { enum : uint8_t { EVENTO = 0, SNAPSHOT = 1, BOOT = 2 }; }

constexpr size_t TAMANHO_LINHA = 320;
static const uint8_t DIZIMACAO_SNAPSHOTS = 10;
static const uint8_t TENTATIVAS_ANTES_DA_QUARENTENA = 3;  // = config.h
static const uint8_t MAX_SUSPEITOS = 3;                   // = config.h
static const char* ARQ_FILA = "/fila.ndjson";
static const char* CAMPO_TIPO = "tipo";
static const char* TIPO_EVENTO = "evento";
static const char* TIPO_SNAPSHOT = "snapshot";
static const char* TIPO_BOOT = "boot";

// Destinos de classificarFalhaDoRegistro (= drenagem.cpp).
static const uint8_t FALHA_COMUM = 0;
static const uint8_t FALHA_TENTAR_DE_NOVO = 1;
static const uint8_t FALHA_QUARENTENA_PENDENTE = 2;
static const uint8_t FALHA_SISTEMICA = 3;

static std::string g_conteudo;

struct File {
  bool aberto = false;
  size_t pos = 0;
  explicit operator bool() const { return aberto; }
  int available() { return aberto ? (int)(g_conteudo.size() - pos) : 0; }
  int read() {
    if (!aberto || pos >= g_conteudo.size()) return -1;
    return (unsigned char)g_conteudo[pos++];
  }
  void close() { aberto = false; }
};

struct LittleFSFake {
  File open(const char*, const char*) {
    File f;
    f.aberto = true;
    f.pos = 0;
    return f;
  }
} LittleFS;

static uint32_t g_agoraMs = 100000;
static uint32_t millis() { return g_agoraMs; }

struct SerialFake {
  void printf(const char*, ...) {}
  void println(const char*) {}
} Serial;

static char g_bootId[9] = "AAAA0001";
static char g_ackBootId[9] = {0};
static uint32_t g_ackSeq = 0;
static bool g_ackValido = false;
static uint32_t g_reancoragens = 0;

struct ChaveResolvida { char boot[9]; uint32_t seq; };
static ChaveResolvida g_resolvidos[32];
static uint8_t g_resolvidosN = 0;
static bool g_ancoraEnviada = false;
static bool g_ancoraSelecionada = false;

struct Suspeito { char boot[9]; uint32_t seq; };
static Suspeito g_suspeitos[3];
static uint8_t g_suspeitosN = 0;
static char g_rejBoot[9] = {0};
static uint32_t g_rejSeq = 0;
static uint8_t g_rejTentativas = 0;

static struct {
  uint32_t tentativas, confirmados, falhas, dizimados, quarentenados;
} g_envio = {0, 0, 0, 0, 0};

static uint32_t g_falhasConsecutivas = 0;
static uint32_t g_retryAfterSeg = 0;
static uint32_t g_proximaTentativaMs = 0;
static char g_ultimoErro[40] = "nenhum";

struct LoteLinhas {
  char linha[6][TAMANHO_LINHA + 16];
  char boot[6][9];
  uint32_t seq[6];
  int n;
};

static bool campoTxt(const char* linha, const char* chave, char* out, size_t tam) {
  char padrao[40];
  std::snprintf(padrao, sizeof(padrao), "\"%s\":\"", chave);
  const char* p = std::strstr(linha, padrao);
  if (!p) return false;
  p += std::strlen(padrao);
  const char* fim = std::strchr(p, '"');
  if (!fim || (size_t)(fim - p) >= tam) return false;
  std::memcpy(out, p, (size_t)(fim - p));
  out[fim - p] = '\0';
  return true;
}

static void persistirCursor() {}

#include "drenagem.inc"
#include "backoff.inc"
#include "quarentena.inc"

static int falhas = 0;

static void checar(bool cond, const std::string& nome) {
  std::printf("%s %s\n", cond ? "OK  " : "FALHOU", nome.c_str());
  if (!cond) falhas++;
}

// ----- arquivo e estado -------------------------------------------------------

static void linha(const char* tipo, uint32_t seq) {
  char b[300];
  std::snprintf(b, sizeof(b),
                "{\"tipo\":\"%s\",\"bootId\":\"%s\",\"seq\":%lu,"
                "\"timestamp\":\"2026-10-22T12:00:00Z\",\"origem\":\"simulacao\"}\n",
                tipo, g_bootId, (unsigned long)seq);
  g_conteudo += b;
}

// boot (seq 0) + eventos seq 1..ultimo: tudo e enviado em FIFO, sem dizimacao.
static void montarArquivo(uint32_t ultimo) {
  g_conteudo.clear();
  linha(TIPO_BOOT, 0);
  for (uint32_t s = 1; s <= ultimo; s++) linha(TIPO_EVENTO, s);
}

static void resetar(uint32_t ultimo) {
  montarArquivo(ultimo);
  g_ackBootId[0] = '\0';
  g_ackSeq = 0;
  g_ackValido = false;
  g_reancoragens = 0;
  g_resolvidosN = 0;
  g_ancoraEnviada = false;
  g_ancoraSelecionada = false;
  g_suspeitosN = 0;
  g_rejBoot[0] = '\0';
  g_rejSeq = 0;
  g_rejTentativas = 0;
  g_envio = {0, 0, 0, 0, 0};
  g_falhasConsecutivas = 0;
  g_retryAfterSeg = 0;
  g_proximaTentativaMs = 0;
  g_agoraMs = 100000;
  std::strcpy(g_ultimoErro, "nenhum");
}

// ----- servidor simulado ------------------------------------------------------

struct Servidor {
  std::set<uint32_t> recusa400;      // seqs que a API recusa com 400
  std::set<uint32_t> invalidaLocal;  // seqs que o gateway local nao consegue converter
  bool tudo400 = false;              // a API recusa qualquer registro (falha sistemica)
  int codigoGlobal = 0;              // != 0: todo POST devolve isto (ex.: -1 = rede fora)
};

static int responder(const Servidor& s, uint32_t seq) {
  if (s.codigoGlobal != 0) return s.codigoGlobal;
  if (s.tudo400 || s.recusa400.count(seq)) return 400;
  return 201;
}

struct Saida {
  std::set<uint32_t> enviados;       // chaves que receberam 2xx
  std::vector<uint32_t> esperas;     // espera pedida ao fim de cada rodada (ms)
  int rodadas = 0;
  bool vazio = false;                // a selecao nao achou mais nada
};

// Uma rodada = o que tentarEnviarLote faz: seleciona o lote, descarta o que o
// gateway local nao converte, faz um POST por registro ate o primeiro erro e
// fecha a rodada com as funcoes reais.
static void umaRodada(const Servidor& s, Saida& out) {
  LoteLinhas lote;
  int achadas = selecionarLote(&lote, 6);
  if (achadas == 0) { out.vazio = true; return; }

  int n = 0;  // prefixo que o gateway local consegue converter
  while (n < achadas && !s.invalidaLocal.count(lote.seq[n])) n++;

  if (n == 0) {
    g_ancoraSelecionada = false;
    g_envio.falhas++;
    falharPrimeiraLinha(lote);
  } else {
    int confirmados = 0;
    int codigo = 0;
    for (int i = 0; i < n; i++) {
      g_envio.tentativas++;
      codigo = responder(s, lote.seq[i]);
      if (codigo >= 200 && codigo < 300) {
        out.enviados.insert(lote.seq[i]);
        confirmados++;
        continue;
      }
      g_envio.falhas++;
      break;
    }
    concluirRodada(lote, n, confirmados, codigo);
  }
  out.rodadas++;

  int32_t falta = (int32_t)(g_proximaTentativaMs - g_agoraMs);
  out.esperas.push_back(falta > 0 ? (uint32_t)falta : 0);
  if (falta > 0) g_agoraMs = g_proximaTentativaMs;  // o relogio avanca ate a proxima tentativa
}

static void rodarAteVazio(const Servidor& s, Saida& out, int maximo = 60) {
  while (!out.vazio && out.rodadas < maximo) umaRodada(s, out);
}

static void rodarN(const Servidor& s, Saida& out, int n) {
  for (int i = 0; i < n && !out.vazio; i++) umaRodada(s, out);
}

static bool houveEspera(const Saida& out, uint32_t ms) {
  for (uint32_t e : out.esperas) if (e == ms) return true;
  return false;
}

static uint32_t maiorEspera(const Saida& out) {
  uint32_t m = 0;
  for (uint32_t e : out.esperas) if (e > m) m = e;
  return m;
}

static bool foram(const Saida& out, std::initializer_list<uint32_t> seqs) {
  if (out.enviados.size() != seqs.size()) return false;
  for (uint32_t s : seqs) if (!out.enviados.count(s)) return false;
  return true;
}

int main() {
  std::printf("== 1. um registro recusado (400) nao bloqueia os outros ==\n");
  {
    resetar(6);
    Servidor s;
    s.recusa400 = {3};
    Saida out;
    rodarAteVazio(s, out);
    checar(foram(out, {0, 1, 2, 4, 5, 6}), "todos entregues, menos o recusado (seq 3)");
    checar(g_envio.quarentenados == 1, "quarentenados = 1");
    checar(g_ackValido && g_ackSeq == 6, "cursor passou do registro ruim (ate o seq 6)");
    checar(g_suspeitosN == 0 && g_resolvidosN == 0, "sem suspeitos nem confirmados soltos no fim");
    checar(maiorEspera(out) <= 4000, "so esperas curtas (2 s e 4 s), nunca 5 min");
    checar(out.rodadas == 4, "4 rodadas: 3 recusas e o lote que prova a API saudavel");
  }

  std::printf("== 2. API recusa TUDO (falha sistemica): nada e descartado ==\n");
  {
    resetar(6);
    Servidor s;
    s.tudo400 = true;
    Saida out;
    while (!out.vazio && !houveEspera(out, 300000) && out.rodadas < 60) umaRodada(s, out);
    checar(houveEspera(out, 300000), "caiu na espera longa de 5 min (como antes)");
    checar(g_envio.quarentenados == 0, "nenhum registro em quarentena");
    checar(out.enviados.empty(), "nenhum registro entregue");
    checar(g_suspeitosN == 0 && g_resolvidosN == 0, "suspeitos devolvidos a fila; nada marcado como resolvido");
    checar(!g_ackValido, "cursor nao avancou");
    checar(out.rodadas == 12, "12 rodadas ate declarar falha sistemica (3 tentativas x 4 registros)");

    s.tudo400 = false;  // a API volta a aceitar
    out.vazio = false;
    out.esperas.clear();
    g_agoraMs += 300000;
    rodarAteVazio(s, out);
    checar(foram(out, {0, 1, 2, 3, 4, 5, 6}), "com a API corrigida, os 7 registros chegam (nenhum perdido)");
    checar(g_envio.quarentenados == 0, "continua sem nenhum em quarentena");
    checar(g_ackValido && g_ackSeq == 6, "cursor chegou ao fim");
  }

  std::printf("== 3. falha de rede durante a suspeita nao decide nada ==\n");
  {
    resetar(6);
    Servidor s;
    s.recusa400 = {3};
    Saida out;
    rodarN(s, out, 3);  // 1 lote com 0,1,2 + recusas do seq 3 ate virar suspeito
    checar(g_suspeitosN == 1, "seq 3 virou suspeito");
    checar(g_envio.quarentenados == 0, "ainda sem quarentena (falta a prova)");

    s.codigoGlobal = -1;  // rede fora
    rodarN(s, out, 3);
    checar(g_suspeitosN == 1 && g_envio.quarentenados == 0, "rede fora: suspeito continua pendente");
    checar(!out.enviados.count(3) && !out.enviados.count(4), "nada novo entregue sem rede");

    s.codigoGlobal = 0;  // rede volta
    rodarAteVazio(s, out);
    checar(g_envio.quarentenados == 1, "rede volta e a prova chega: quarentenados = 1");
    checar(foram(out, {0, 1, 2, 4, 5, 6}), "todos os bons foram entregues");
  }

  std::printf("== 4. linha local invalida (gateway nao converte) ==\n");
  {
    resetar(6);
    Servidor s;
    s.invalidaLocal = {2};
    Saida out;
    rodarAteVazio(s, out);
    checar(foram(out, {0, 1, 3, 4, 5, 6}), "so a linha invalida ficou de fora");
    checar(g_envio.quarentenados == 1, "quarentenados = 1");
    checar(g_ackValido && g_ackSeq == 6, "cursor passou da linha invalida");
    checar(maiorEspera(out) <= 4000, "sem esperas longas (antes: 60 s para sempre)");
  }

  std::printf("== 5. dois registros ruins vizinhos (seq 3 e 4) ==\n");
  {
    resetar(6);
    Servidor s;
    s.recusa400 = {3, 4};
    Saida out;
    rodarAteVazio(s, out);
    checar(foram(out, {0, 1, 2, 5, 6}), "os bons chegam");
    checar(g_envio.quarentenados == 2, "quarentenados = 2");
    checar(g_ackValido && g_ackSeq == 6, "cursor passou dos dois");
  }

  std::printf("== 6. limite: mais de 3 ruins consecutivos viram falha sistemica ==\n");
  {
    resetar(8);
    Servidor s;
    s.recusa400 = {3, 4, 5, 6};
    Saida out;
    while (!out.vazio && !houveEspera(out, 300000) && out.rodadas < 60) umaRodada(s, out);
    checar(houveEspera(out, 300000), "declarou falha sistemica (espera de 5 min)");
    checar(g_envio.quarentenados == 0, "nada foi para a quarentena");
    checar(g_ackValido && g_ackSeq == 2, "cursor parou antes do primeiro ruim");
    checar(foram(out, {0, 1, 2}), "nada alem do que ja tinha sido aceito foi marcado como entregue");
  }

  std::printf("== 7. 422 vale como 400; os demais codigos seguem o caminho de antes ==\n");
  {
    resetar(6);
    checar(classificarFalhaDoRegistro(422, "AAAA0001", 3) == FALHA_TENTAR_DE_NOVO, "422 conta como registro recusado");
    resetar(6);
    const int comuns[] = {401, 403, 404, 405, 408, 413, 415, 429, 500, 503, -1, -2, -5};
    bool todos = true;
    for (int c : comuns) {
      if (classificarFalhaDoRegistro(c, "AAAA0001", 3) != FALHA_COMUM) todos = false;
      if (g_rejTentativas != 0 || g_suspeitosN != 0) todos = false;
    }
    checar(todos, "401/403/404/405/408/413/415/429/5xx/rede/URL/versao: backoff normal, sem contar recusa");
    resetar(6);
    agendarNovaTentativa(401);
    checar(g_proximaTentativaMs == g_agoraMs + 300000, "401 continua parando a fila por 5 min");
  }

  std::printf("== 8. registro que passa a ser aceito zera a contagem ==\n");
  {
    resetar(6);
    Servidor s;
    s.recusa400 = {3};
    Saida out;
    rodarN(s, out, 2);  // lote com 0,1,2 + 1a recusa do seq 3; 2a recusa
    checar(g_rejTentativas == 2, "duas recusas contadas");
    s.recusa400.clear();  // a API passa a aceitar o registro
    rodarAteVazio(s, out);
    checar(foram(out, {0, 1, 2, 3, 4, 5, 6}), "o registro foi entregue normalmente");
    checar(g_rejTentativas == 0 && g_envio.quarentenados == 0, "contagem zerada, sem quarentena");
  }

  std::printf("== 9. ancora movel: snapshot novo a cada 5 s nao zera a contagem da recusa ==\n");
  {
    resetar(0);
    linha(TIPO_SNAPSHOT, 10);  // ha um snapshot pendente: a ancora e ele
    Servidor s;
    s.tudo400 = true;
    Saida out;
    uint32_t proximoSnap = 5000;
    uint32_t seqSnap = 20;
    bool viroSuspeito = false;
    while (!out.vazio && !houveEspera(out, 300000) && out.rodadas < 40) {
      while (g_agoraMs - 100000 >= proximoSnap) {
        linha(TIPO_SNAPSHOT, seqSnap);
        seqSnap += 10;
        proximoSnap += 5000;
      }
      umaRodada(s, out);
      if (g_suspeitosN > 0) viroSuspeito = true;
    }
    checar(viroSuspeito || houveEspera(out, 300000),
           "o registro recusado chega a 3 tentativas e vira suspeito (ou falha sistemica)");
    checar(maiorEspera(out) <= 300000, "esperas dentro do limite");
  }

  std::printf("\n%s\n", falhas == 0 ? "TODOS OS CENARIOS OK" : "HOUVE FALHAS");
  return falhas == 0 ? 0 : 1;
}
