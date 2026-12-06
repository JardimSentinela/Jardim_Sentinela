package br.edu.cesar.jardimsentinela;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import br.edu.cesar.jardimsentinela.entity.Leitura;
import br.edu.cesar.jardimsentinela.repository.LeituraRepository;

/**
 * [SCRUM-46][IN-02] Falha interna da API (banco indisponível). O firmware trata 5xx como
 * falha transitória (backoff e nova tentativa, sem perder o registro); por isso a API
 * precisa responder 500 no formato padrão, sem vazar a mensagem interna.
 */
@SpringBootTest
@AutoConfigureMockMvc
class ErrosInesperadosTests {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    LeituraRepository repository;

    @Test
    void falhaDoBancoRetorna500NoFormatoPadraoSemVazarDetalhes() throws Exception {
        when(repository.saveAndFlush(any(Leitura.class)))
                .thenThrow(new DataAccessResourceFailureException("banco fora do ar: jdbc:h2:file:segredo"));

        mvc.perform(post("/api/leituras")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"idJardim":"J01","idSensor":"S01","nivelAgua":10.0,"bateria":90,
                         "timestamp":"2026-11-28T12:00:00Z"}
                        """))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.status").value(500))
                .andExpect(jsonPath("$.erro").value("ERRO_INTERNO"))
                .andExpect(jsonPath("$.mensagem").isNotEmpty())
                .andExpect(jsonPath("$.momento").isNotEmpty())
                .andExpect(content().string(not(containsString("jdbc"))))
                .andExpect(content().string(not(containsString("banco fora"))));
    }
}
