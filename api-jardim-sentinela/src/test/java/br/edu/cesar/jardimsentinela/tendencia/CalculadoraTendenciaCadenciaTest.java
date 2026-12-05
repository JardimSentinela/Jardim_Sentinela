package br.edu.cesar.jardimsentinela.tendencia;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

/**
 * D12 (limite adaptativo): o limite configurado e um piso; o limite efetivo sobe para
 * 3 x o intervalo mediano entre recepcoes, com teto de 10 min.
 */
class CalculadoraTendenciaCadenciaTest {

    private static final Duration PISO = Duration.ofSeconds(15);
    private static final Instant T0 = Instant.parse("2026-12-01T12:00:00Z");

    private static List<LeituraNivel> recebidasEm(long... segundos) {
        List<LeituraNivel> leituras = new ArrayList<>();
        for (int i = 0; i < segundos.length; i++) {
            Instant t = T0.plusSeconds(segundos[i]);
            leituras.add(new LeituraNivel(10.0 + i, t, t, "S01"));
        }
        return leituras;
    }

    private static List<LeituraNivel> cincoACada(long passo) {
        return recebidasEm(0, passo, 2 * passo, 3 * passo, 4 * passo);
    }

    @Test
    void ritmoLentoViraLimiteDeTresIntervalos() {
        assertEquals(Duration.ofSeconds(120), CalculadoraTendencia.idadeEfetiva(cincoACada(40), PISO));
    }

    @Test
    void ritmoNoPrevistoMantemOPiso() {
        assertEquals(PISO, CalculadoraTendencia.idadeEfetiva(cincoACada(5), PISO));
    }

    @Test
    void ritmoRapidoNaoDiminuiOPiso() {
        assertEquals(PISO, CalculadoraTendencia.idadeEfetiva(cincoACada(1), PISO));
    }

    @Test
    void rajadaDeReenvioMantemOPiso() {
        List<LeituraNivel> leituras = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            Instant medida = T0.plusSeconds(i * 40L);
            Instant recebida = T0.plusSeconds(300).plusMillis(i * 10L);
            leituras.add(new LeituraNivel(10.0 + i, medida, recebida, "S01"));
        }
        assertEquals(PISO, CalculadoraTendencia.idadeEfetiva(leituras, PISO));
    }

    @Test
    void atrasoIsoladoNaoDesloca() {
        // intervalos 20, 20, 20, 900 -> mediana 20 s -> 60 s
        assertEquals(Duration.ofSeconds(60),
                CalculadoraTendencia.idadeEfetiva(recebidasEm(0, 20, 40, 60, 960), PISO));
    }

    @Test
    void ritmoDeCemSegundosAindaTemFatorTres() {
        assertEquals(Duration.ofSeconds(300), CalculadoraTendencia.idadeEfetiva(cincoACada(100), PISO));
    }

    @Test
    void acimaDeCemSegundosOTetoDeCincoMinutosCorta() {
        assertEquals(Duration.ofMinutes(5), CalculadoraTendencia.idadeEfetiva(cincoACada(150), PISO));
        assertEquals(Duration.ofMinutes(5), CalculadoraTendencia.idadeEfetiva(cincoACada(1000), PISO));
    }

    @Test
    void idadeEfetivaDeIgnoraInvalidasEUsaPisoComPoucasValidas() {
        assertEquals(PISO, CalculadoraTendencia.idadeEfetivaDe(cincoACada(40).subList(0, 4), PISO));
        assertEquals(Duration.ofSeconds(120), CalculadoraTendencia.idadeEfetivaDe(cincoACada(40), PISO));
    }

    @Test
    void pisoMaiorQueOTetoPrevalece() {
        Duration grande = Duration.ofMinutes(30);
        assertEquals(grande, CalculadoraTendencia.idadeEfetiva(cincoACada(1000), grande));
    }

    @Test
    void semCadenciaMensuravelValeOPiso() {
        assertEquals(PISO, CalculadoraTendencia.idadeEfetiva(recebidasEm(0, 40), PISO));
        assertEquals(PISO, CalculadoraTendencia.idadeEfetiva(List.of(), PISO));
    }

    @Test
    void usaSoAsUltimasCincoLeituras() {
        // a primeira (lenta) fica fora da janela; as cinco ultimas sao a cada 5 s
        assertEquals(PISO,
                CalculadoraTendencia.idadeEfetiva(recebidasEm(0, 1000, 1005, 1010, 1015, 1020), PISO));
    }
}
