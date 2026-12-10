package br.edu.cesar.jardimsentinela.demo;

import static org.junit.jupiter.api.Assertions.*;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import br.edu.cesar.jardimsentinela.config.TendenciaProperties;
import br.edu.cesar.jardimsentinela.exception.JardimNaoEncontradoException;
import br.edu.cesar.jardimsentinela.gerador.SimulaRedeJardins;
import static br.edu.cesar.jardimsentinela.demo.DemonstracaoService.*;

class DemonstracaoServiceTests {
    static class Relogio extends Clock {
        Instant agora = Instant.parse("2026-12-07T12:00:00Z");
        void passar(int segundos) { agora = agora.plusSeconds(segundos); }
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return this; }
        public Instant instant() { return agora; }
    }
    final Relogio clock = new Relogio();
    final DemonstracaoService demo = new DemonstracaoService(clock,
            new TendenciaProperties(1.5, Duration.ofSeconds(15), 50));
    @Test void iniciaComQuatroEstadosEDadosVaziosAntesDeIniciar() {
        assertTrue(demo.jardins().isEmpty());
        demo.iniciar(Roteiro.COMPARAR_ESTADOS);
        assertEquals(List.of("NORMAL", "ENCHENDO", "TRANSBORDANDO", "ALAGADO"),
                demo.jardins().stream().map(j -> j.estado()).toList());
        assertThrows(ResponseStatusException.class, () -> demo.iniciar(Roteiro.EVOLUCAO_CHUVA));
    }
    @Test void pausaCongelaLeiturasETendenciaMesmoDepoisDeMinutos() {
        demo.iniciar(Roteiro.COMPARAR_ESTADOS);
        for (int i = 0; i < 5; i++) { clock.passar(5); demo.avancar(); }
        demo.pausar();
        var antes = demo.jardim("J01");
        clock.passar(600); demo.avancar();
        assertEquals(antes, demo.jardim("J01"));
        assertEquals(25, demo.status().tempoSegundos());
        demo.continuar(); clock.passar(5); demo.avancar();
        assertEquals(30, demo.status().tempoSegundos());
    }
    @Test void reiniciarDescartaSomenteHistoricoDemoEReproduzInicio() {
        demo.iniciar(Roteiro.COMPARAR_ESTADOS);
        var niveis = demo.jardins().stream().map(j -> j.nivelCm()).toList();
        clock.passar(5); demo.avancar();
        demo.reiniciar();
        assertEquals(1, demo.historico("J01", 100).size());
        assertEquals(niveis, demo.jardins().stream().map(j -> j.nivelCm()).toList());
        demo.encerrar(); clock.passar(5); demo.avancar();
        assertTrue(demo.jardins().isEmpty());
        assertEquals(Situacao.PARADO, demo.status().situacao());
    }
    @Test void roteiroSobeDrenaEConcluiSemTimestampsFuturos() {
        demo.iniciar(Roteiro.EVOLUCAO_CHUVA);
        for (int i = 0; i < 18; i++) { clock.passar(5); demo.avancar(); }
        assertEquals(68, demo.jardim("J01").nivelCm());
        assertEquals("ALAGADO", demo.jardim("J01").estado());
        for (int i = 0; i < 18; i++) { clock.passar(5); demo.avancar(); }
        assertEquals(Situacao.CONCLUIDO, demo.status().situacao());
        assertEquals(10, demo.jardim("J01").nivelCm());
        assertEquals("NORMAL", demo.jardim("J01").estado());
        assertTrue(demo.historico("J01", 240).stream().noneMatch(a -> a.timestampDispositivo().isAfter(clock.instant())));
        var fim = demo.jardim("J01"); clock.passar(60); demo.avancar();
        assertEquals(fim, demo.jardim("J01"));
    }
    @Test void respeitaCadenciaELimitesDoHistorico() {
        demo.iniciar(Roteiro.COMPARAR_ESTADOS);
        demo.avancar(); assertEquals(1, demo.historico("J01", 100).size());
        for (int i = 0; i < 260; i++) { clock.passar(5); demo.avancar(); }
        assertEquals(240, demo.historico("J01", 1000).size());
        assertEquals(3, demo.historico("J01", 3).size());
        assertThrows(JardimNaoEncontradoException.class, () -> demo.jardim("J99"));
        assertThrows(JardimNaoEncontradoException.class, () -> demo.historico("J99", 100));
    }
    @Test void semSessaoAtivaResponde404DeJardimSemLeiturasEmDetalheEHistorico() {
        assertThrows(JardimNaoEncontradoException.class, () -> demo.jardim("J01"));
        assertThrows(JardimNaoEncontradoException.class, () -> demo.historico("J01", 100));
        demo.iniciar(Roteiro.COMPARAR_ESTADOS);
        demo.encerrar();
        assertThrows(JardimNaoEncontradoException.class, () -> demo.jardim("J01"));
        assertThrows(JardimNaoEncontradoException.class, () -> demo.historico("J01", 100));
    }
    @Test void classificadorPreservaHistereseDoFirmware() {
        assertEquals(1, SimulaRedeJardins.classificar(22, 0));
        assertEquals(2, SimulaRedeJardins.classificar(45, 0));
        assertEquals(3, SimulaRedeJardins.classificar(60, 0));
        assertEquals(3, SimulaRedeJardins.classificar(58, 3));
        assertEquals(2, SimulaRedeJardins.classificar(57.9, 3));
        assertEquals(0, SimulaRedeJardins.classificar(19.9, 1));
    }
}
