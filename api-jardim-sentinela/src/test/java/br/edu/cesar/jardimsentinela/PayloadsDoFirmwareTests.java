package br.edu.cesar.jardimsentinela;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import br.edu.cesar.jardimsentinela.repository.LeituraRepository;

/**
 * [SCRUM-46][IN-02] Os payloads REAIS do firmware passam pela validação da API, e o
 * reenvio não duplica.
 *
 * A fixture {@code esp32/test/fixtures/payloads-gateway.ndjson} é gerada pelo código C++
 * do firmware (linha gravada → quadro binário → JSON do POST) pelo teste de host
 * {@code test_payloads_api.cpp}, que falha se o firmware passar a enviar algo diferente.
 * Um payload que a API recusasse (400) viraria registro "ruim" no firmware e iria para a
 * quarentena; aqui se garante que nada do que o firmware gera hoje cai nesse caso.
 *
 * Substitui a verificação manual não versionada do SW-12 (relatorio-integracao-sw12 §3, #11).
 */
@SpringBootTest
@AutoConfigureMockMvc
class PayloadsDoFirmwareTests {

    private static final Path FIXTURE = Path.of(System.getProperty("user.dir"))
            .resolve("../esp32/test/fixtures/payloads-gateway.ndjson").normalize();

    @Autowired
    MockMvc mvc;

    @Autowired
    LeituraRepository repository;

    private List<String> payloads;

    @BeforeEach
    void preparar() throws IOException {
        repository.deleteAll();
        assertThat(FIXTURE)
                .as("fixture gerada pelo teste de host do firmware (esp32/test/host/test_payloads_api.cpp)")
                .exists();
        payloads = Files.readAllLines(FIXTURE, StandardCharsets.UTF_8).stream()
                .filter(linha -> !linha.isBlank())
                .toList();
    }

    private int postar(String json) throws Exception {
        return mvc.perform(post("/api/leituras").contentType(MediaType.APPLICATION_JSON).content(json))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void fixtureCobreOsCasosImportantes() {
        String tudo = String.join("\n", payloads);
        assertThat(payloads.size()).isGreaterThanOrEqualTo(15);
        assertThat(tudo).contains("\"tipo\":\"boot\"", "\"tipo\":\"evento\"", "\"tipo\":\"snapshot\"");
        assertThat(tudo).contains("\"estado\":\"NORMAL\"", "\"estado\":\"ENCHENDO\"",
                "\"estado\":\"TRANSBORDANDO\"", "\"estado\":\"ALAGADO\"");
        assertThat(tudo).contains("\"tendenciaDispositivo\":\"SUBINDO\"", "\"tendenciaDispositivo\":\"ESTAVEL\"",
                "\"tendenciaDispositivo\":\"DESCENDO\"", "\"tendenciaDispositivo\":\"INSUFICIENTE\"",
                "\"tendenciaDispositivo\":\"INDETERMINADO\"", "\"tendenciaDispositivo\":\"DESATUALIZADO\"");
        assertThat(tudo).contains("\"horaSincronizada\":true", "\"horaSincronizada\":false");
        assertThat(tudo).contains("\"bootId\":\"A1B2C3D4\"", "\"bootId\":\"0F0E0D0C\"");
        assertThat(tudo).contains("\"seq\":4294967295", "\"nivelAgua\":255.0", "\"nivelAgua\":42.5");
    }

    @Test
    void todaLinhaQueOFirmwareEnviaEAceita() throws Exception {
        for (String json : payloads) {
            assertThat(postar(json)).as("POST de %s", json).isEqualTo(201);
        }
        assertThat(repository.count()).isEqualTo(payloads.size());
    }

    @Test
    void reenvioCompletoDevolve200ENaoDuplica() throws Exception {
        for (String json : payloads) {
            assertThat(postar(json)).isEqualTo(201);
        }
        for (String json : payloads) {
            assertThat(postar(json)).as("reenvio de %s", json).isEqualTo(200);
        }
        assertThat(repository.count()).isEqualTo(payloads.size());
    }

    @Test
    void drenagemForaDeOrdemComRepeticoesGravaCadaRegistroUmaSoVez() throws Exception {
        // O firmware drena a âncora (snapshot mais recente) primeiro e depois o resto, e pode
        // reenviar registros se o cursor se perder: a ordem não pode mudar o resultado.
        List<String> invertida = new ArrayList<>(payloads);
        Collections.reverse(invertida);
        for (String json : invertida) {
            assertThat(postar(json)).isEqualTo(201);
        }

        List<String> embaralhada = new ArrayList<>(payloads);
        Collections.shuffle(embaralhada, new Random(46));
        for (String json : embaralhada) {
            assertThat(postar(json)).isEqualTo(200);
        }
        // Lotes sobrepostos, como numa retransmissão parcial.
        int meio = payloads.size() / 2;
        for (String json : payloads.subList(0, meio + 3)) {
            assertThat(postar(json)).isEqualTo(200);
        }
        for (String json : payloads.subList(meio - 3, payloads.size())) {
            assertThat(postar(json)).isEqualTo(200);
        }
        assertThat(repository.count()).isEqualTo(payloads.size());
    }

    @Test
    void osValoresDoFirmwareChegamIntactos() throws Exception {
        for (String json : payloads) {
            assertThat(postar(json)).isEqualTo(201);
        }
        mvc.perform(get("/api/jardins/J01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.jardimId").value("J01"))
                .andExpect(jsonPath("$.totalLeituras").value(payloads.size()));
        // O nível decimal da sonda (42,5 cm) e o teto (255,0 cm) não são arredondados.
        mvc.perform(get("/api/jardins/J01/leituras").param("limite", "1000"))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"nivelCm\":42.5")))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"nivelCm\":255.0")));
    }
}
