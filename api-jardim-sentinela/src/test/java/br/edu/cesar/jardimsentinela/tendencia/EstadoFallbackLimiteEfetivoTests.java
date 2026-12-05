package br.edu.cesar.jardimsentinela.tendencia;

import static br.edu.cesar.jardimsentinela.tendencia.LeiturasDeTeste.T0;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import br.edu.cesar.jardimsentinela.entity.Leitura;
import br.edu.cesar.jardimsentinela.repository.LeituraRepository;

/**
 * D12 (limite adaptativo): o estado de reserva do detalhe e da lista vale pelo MESMO limite
 * efetivo da tendência. Com um envio a cada 100 s o limite é 300 s (não os 180 s configurados),
 * então o estado de reserva ainda vale 250 s depois e expira após 300 s, tanto em
 * {@code /api/jardins/J01} quanto em {@code /api/jardins}.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(RelogioDeTesteConfig.class)
class EstadoFallbackLimiteEfetivoTests {

    @Autowired
    MockMvc mvc;

    @Autowired
    LeituraRepository repository;

    @Autowired
    RelogioControlado relogio;

    @BeforeEach
    void preparar() {
        repository.deleteAll();
        // 5 snapshots com estado, um a cada 100 s (T0..T0+400), e um evento sem estado em T0+500.
        for (int i = 0; i < 5; i++) {
            repository.save(new Leitura("J01", "jardim", 30.0, 100, T0.plusSeconds(i * 100L),
                    T0.plusSeconds(i * 100L), "ENCHENDO", null, null, "snapshot", "AAAA0001", (long) i));
        }
        repository.save(new Leitura("J01", "sensor-01", 5.0, 100, T0.plusSeconds(500), T0.plusSeconds(500),
                null, null, null, "evento", "AAAA0001", 5L));
    }

    @Test
    void ritmoLentoMantemOEstadoDeReservaAlemDoLimiteConfigurado() throws Exception {
        relogio.definir(T0.plusSeconds(400 + 250));   // 250 s > 180 s configurado, < 300 s efetivo
        mvc.perform(get("/api/jardins/J01")).andExpect(jsonPath("$.estado").value("ENCHENDO"));
        mvc.perform(get("/api/jardins")).andExpect(jsonPath("$[0].estado").value("ENCHENDO"));
    }

    @Test
    void estadoDeReservaExpiraNoLimiteEfetivo() throws Exception {
        relogio.definir(T0.plusSeconds(400 + 301));
        mvc.perform(get("/api/jardins/J01")).andExpect(jsonPath("$.estado").value(nullValue()));
        mvc.perform(get("/api/jardins")).andExpect(jsonPath("$[0].estado").value(nullValue()));
    }
}
