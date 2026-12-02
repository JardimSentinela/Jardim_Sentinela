package br.edu.cesar.jardimsentinela;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import br.edu.cesar.jardimsentinela.repository.LeituraRepository;

/**
 * [SCRUM-46][IN-02] Entradas inválidas em {@code POST /api/leituras} e erros fora do
 * contrato de validação. O firmware trata 400/422 como "registro ruim" (quarentena) e os
 * demais códigos como falha sistêmica: por isso cada rejeição precisa ser previsível e o
 * corpo do erro sempre no mesmo formato ({@code status}, {@code erro}, {@code mensagem},
 * {@code campos}, {@code momento}).
 */
@SpringBootTest
@AutoConfigureMockMvc
class LeituraEntradasInvalidasTests {

    @Autowired
    MockMvc mvc;

    @Autowired
    LeituraRepository repository;

    @BeforeEach
    void limpar() {
        repository.deleteAll();
    }

    private ResultActions postar(String json) throws Exception {
        return mvc.perform(post("/api/leituras").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private static String leitura(String jardim, String sensor, String nivel, String bateria) {
        return """
                {"idJardim":"%s","idSensor":"%s","nivelAgua":%s,"bateria":%s,
                 "timestamp":"2026-11-28T12:00:00Z"}
                """.formatted(jardim, sensor, nivel, bateria);
    }

    // ---------- faixas numéricas ----------

    @Test
    void bateriaAcimaDe100Retorna400() throws Exception {
        postar(leitura("J01", "S01", "10.0", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("PAYLOAD_INVALIDO"))
                .andExpect(jsonPath("$.campos[0].campo").value("bateria"));
    }

    @Test
    void bateriaNegativaRetorna400() throws Exception {
        postar(leitura("J01", "S01", "10.0", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos[0].campo").value("bateria"));
    }

    @Test
    void bateriaNosLimitesDe0e100EhAceita() throws Exception {
        postar(leitura("J01", "S01", "10.0", "0")).andExpect(status().isCreated());
        postar(leitura("J01", "S02", "10.0", "100")).andExpect(status().isCreated());
    }

    @Test
    void nivelAcimaDe255cmRetorna400() throws Exception {
        // Decisão SCRUM-46 (Q7): o teto é o mesmo do codec do firmware (255,0 cm).
        postar(leitura("J01", "S01", "255.1", "90"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("PAYLOAD_INVALIDO"))
                .andExpect(jsonPath("$.campos[0].campo").value("nivelCm"));
    }

    @Test
    void nivelNoTetoDe255cmEhAceito() throws Exception {
        postar(leitura("J01", "S01", "255.0", "90")).andExpect(status().isCreated());
    }

    @Test
    void nivelAusenteOuNuloRetorna400() throws Exception {
        postar("""
                {"idJardim":"J01","idSensor":"S01","bateria":90}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos[0].campo").value("nivelCm"));
        postar("""
                {"idJardim":"J01","idSensor":"S01","nivelAgua":null,"bateria":90}
                """).andExpect(status().isBadRequest());
    }

    @Test
    void seqAcimaDe32BitsRetorna400() throws Exception {
        postar("""
                {"idJardim":"J01","idSensor":"jardim","nivelAgua":1.0,"bateria":90,
                 "tipo":"snapshot","bootId":"AAAA0001","seq":4294967296}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos[0].campo").value("seq"));
    }

    // ---------- tamanho dos ids (decisão SCRUM-46, Q6) ----------

    @Test
    void jardimIdComMaisDe64CaracteresRetorna400() throws Exception {
        postar(leitura("J".repeat(65), "S01", "10.0", "90"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos[0].campo").value("jardimId"));
    }

    @Test
    void sensorIdComMaisDe64CaracteresRetorna400() throws Exception {
        postar(leitura("J01", "S".repeat(65), "10.0", "90"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos[0].campo").value("sensorId"));
    }

    @Test
    void idsComExatamente64CaracteresSaoAceitos() throws Exception {
        postar(leitura("J".repeat(64), "S".repeat(64), "10.0", "90")).andExpect(status().isCreated());
    }

    @Test
    void idsLegadosDoFirmwareContinuamAceitos() throws Exception {
        // Decisão SCRUM-46 (Q6): o formato J01/S01 NÃO é validado; o firmware ainda
        // envia sensor-01..sensor-04 e rejeitá-lo faria a fila inteira esperar.
        postar(leitura("J01", "sensor-04", "10.0", "90")).andExpect(status().isCreated());
        postar(leitura("jardim-centro-01", "jardim", "10.0", "90")).andExpect(status().isCreated());
    }

    // ---------- corpo e cabeçalhos ----------

    @Test
    void corpoVazioRetornaCorpoIlegivel() throws Exception {
        mvc.perform(post("/api/leituras").contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("CORPO_ILEGIVEL"));
    }

    @Test
    void corpoComTipoErradoRetornaCorpoIlegivel() throws Exception {
        postar("""
                {"idJardim":"J01","idSensor":"S01","nivelAgua":"alto","bateria":90}
                """).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.erro").value("CORPO_ILEGIVEL"));
    }

    @Test
    void contentTypeQueNaoEJsonRetorna415NoFormatoPadrao() throws Exception {
        mvc.perform(post("/api/leituras").contentType(MediaType.TEXT_PLAIN).content("texto"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.status").value(415))
                .andExpect(jsonPath("$.erro").value("MEDIA_TYPE_NAO_SUPORTADO"))
                .andExpect(jsonPath("$.mensagem").isNotEmpty())
                .andExpect(jsonPath("$.momento").isNotEmpty());
    }

    @Test
    void metodoNaoPermitidoRetorna405NoFormatoPadrao() throws Exception {
        mvc.perform(put("/api/leituras").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.status").value(405))
                .andExpect(jsonPath("$.erro").value("METODO_NAO_SUPORTADO"));
    }

    @Test
    void parametroDeConsultaComTipoErradoRetorna400NoFormatoPadrao() throws Exception {
        mvc.perform(get("/api/jardins/J01/leituras").param("limite", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.erro").value("PARAMETRO_INVALIDO"));
    }

    @Test
    void rotaInexistenteContinuaRetornando404() throws Exception {
        mvc.perform(get("/api/nao-existe")).andExpect(status().isNotFound());
    }
}
