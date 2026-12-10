package br.edu.cesar.jardimsentinela.demo;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import br.edu.cesar.jardimsentinela.config.TendenciaProperties;
import br.edu.cesar.jardimsentinela.dto.JardimResponse;
import br.edu.cesar.jardimsentinela.exception.JardimNaoEncontradoException;
import br.edu.cesar.jardimsentinela.gerador.SimulaRedeJardins;
import br.edu.cesar.jardimsentinela.tendencia.CalculadoraTendencia;
import br.edu.cesar.jardimsentinela.tendencia.LeituraNivel;

/** Dados sintéticos em memória, sem acesso a Repository ou ao banco de sensores reais.
 * Uma sessão compartilhada por instância de apresentação, habilitada explicitamente por perfil.
 */
@Service
@Profile("demonstracao")
public class DemonstracaoService {
    public enum Roteiro { COMPARAR_ESTADOS, EVOLUCAO_CHUVA }
    public enum Situacao { PARADO, RODANDO, PAUSADO, CONCLUIDO }
    public record Status(Situacao situacao, Roteiro roteiro, int tempoSegundos,
                         int duracaoSegundos, String etapa, long geracao) {}
    public record Amostra(long id, String jardimId, String sensorId, double nivelCm, int bateria,
                          Instant recebidoEm, Instant timestampDispositivo, String estado,
                          String versaoRegra) {}
    private static final String[] ESTADOS = {"NORMAL", "ENCHENDO", "TRANSBORDANDO", "ALAGADO"};
    private static final double[] BASE = {12, 32, 50, 70};
    private static final double[] PICO = {68, 75, 62, 72};
    private static final double[] FINAL = {10, 20, 32, 44};
    private final Clock relogio;
    private final TendenciaProperties propriedades;
    private final List<List<Amostra>> historicos = new ArrayList<>();
    private final int[] anteriores = new int[4];
    private Situacao situacao = Situacao.PARADO;
    private Roteiro roteiro = Roteiro.COMPARAR_ESTADOS;
    private int tempo;
    private long geracao;
    private long proximoId;
    private Instant ultimaEmissao;
    private Instant congelado;

    public DemonstracaoService(Clock relogio, TendenciaProperties propriedades) {
        this.relogio = relogio;
        this.propriedades = propriedades;
        for (int i = 0; i < 4; i++) historicos.add(new ArrayList<>());
    }
    public synchronized Status iniciar(Roteiro escolhido) {
        if (situacao != Situacao.PARADO) throw conflito("Encerre ou reinicie a demonstração atual.");
        roteiro = escolhido;
        return reiniciar();
    }
    public synchronized Status reiniciar() {
        historicos.forEach(List::clear);
        Arrays.fill(anteriores, 0);
        tempo = 0;
        proximoId = 0;
        geracao++;
        situacao = Situacao.RODANDO;
        emitir();
        return status();
    }
    public synchronized Status pausar() {
        if (situacao != Situacao.RODANDO) throw conflito("A demonstração não está rodando.");
        congelado = relogio.instant();
        situacao = Situacao.PAUSADO;
        return status();
    }
    public synchronized Status continuar() {
        if (situacao != Situacao.PAUSADO) throw conflito("A demonstração não está pausada.");
        situacao = Situacao.RODANDO;
        emitir();
        return status();
    }
    public synchronized Status encerrar() {
        situacao = Situacao.PARADO;
        tempo = 0;
        historicos.forEach(List::clear);
        geracao++;
        return status();
    }
    public synchronized Status status() {
        return new Status(situacao, roteiro, tempo, roteiro == Roteiro.EVOLUCAO_CHUVA ? 180 : 0,
                etapa(), geracao);
    }
    @Scheduled(fixedRate = 1000)
    public synchronized void avancar() {
        if (situacao != Situacao.RODANDO || relogio.instant().isBefore(ultimaEmissao.plusSeconds(5))) return;
        tempo += 5;
        emitir();
        if (roteiro == Roteiro.EVOLUCAO_CHUVA && tempo >= 180) {
            situacao = Situacao.CONCLUIDO;
            congelado = relogio.instant();
        }
    }
    private void emitir() {
        Instant agora = relogio.instant();
        ultimaEmissao = agora;
        for (int j = 0; j < 4; j++) {
            double nivel = nivel(j, tempo, roteiro);
            anteriores[j] = SimulaRedeJardins.classificar(nivel, anteriores[j]);
            var lista = historicos.get(j);
            lista.add(new Amostra(++proximoId, "J0" + (j + 1), "S0" + (j + 1), nivel, 95,
                    agora, agora, ESTADOS[anteriores[j]], "v1-provisoria-2026-11"));
            if (lista.size() > 240) lista.remove(0);
        }
    }
    static double nivel(int j, int segundos, Roteiro roteiro) {
        double valor;
        if (roteiro == Roteiro.COMPARAR_ESTADOS) {
            valor = BASE[j] + 0.5 * Math.sin(segundos * Math.PI / 30 + j);
        } else if (segundos <= 30) valor = BASE[j];
        else if (segundos <= 90) valor = BASE[j] + (PICO[j] - BASE[j]) * (segundos - 30) / 60;
        else if (segundos <= 120) valor = PICO[j];
        else valor = PICO[j] + (FINAL[j] - PICO[j]) * Math.min(60, segundos - 120) / 60;
        return Math.round(valor * 10) / 10.0;
    }
    private String etapa() {
        if (situacao == Situacao.PARADO) return "Pronta para apresentar";
        if (roteiro == Roteiro.COMPARAR_ESTADOS) return "Quatro estados simultâneos";
        if (tempo <= 30) return "Situação inicial";
        if (tempo <= 90) return "Chuva e elevação do nível";
        if (tempo <= 120) return "Pico da chuva";
        if (tempo < 180) return "Drenagem e recuperação";
        return "Roteiro concluído";
    }
    public synchronized JardimResponse jardim(String id) {
        var lista = historicos.get(indice(id));
        if (lista.isEmpty()) throw new JardimNaoEncontradoException(id);
        var ultima = lista.get(lista.size() - 1);
        List<LeituraNivel> niveis = lista.stream().map(a -> new LeituraNivel(
                a.nivelCm(), a.timestampDispositivo(), a.recebidoEm(), a.sensorId(), true)).toList();
        Instant agora = situacao == Situacao.PAUSADO || situacao == Situacao.CONCLUIDO ? congelado : relogio.instant();
        var tendencia = CalculadoraTendencia.calcular(niveis, propriedades.toleranciaCm(),
                propriedades.idadeMaxima(), agora);
        return new JardimResponse(id, ultima.sensorId(), ultima.nivelCm(), ultima.bateria(),
                ultima.timestampDispositivo(), lista.size(), ultima.estado(), tendencia.tendencia().name());
    }
    public synchronized List<JardimResponse> jardins() {
        if (historicos.get(0).isEmpty()) return List.of();
        return List.of(jardim("J01"), jardim("J02"), jardim("J03"), jardim("J04"));
    }
    public synchronized List<Amostra> historico(String id, int limite) {
        var lista = historicos.get(indice(id));
        if (lista.isEmpty()) throw new JardimNaoEncontradoException(id);
        int quantidade = Math.min(lista.size(), Math.max(1, Math.min(240, limite)));
        var resultado = new ArrayList<Amostra>();
        for (int i = lista.size() - 1; i >= lista.size() - quantidade; i--) resultado.add(lista.get(i));
        return List.copyOf(resultado);
    }
    private int indice(String id) {
        if (id == null || !id.matches("J0[1-4]")) throw new JardimNaoEncontradoException(id);
        return id.charAt(2) - '1';
    }
    private ResponseStatusException conflito(String mensagem) {
        return new ResponseStatusException(HttpStatus.CONFLICT, mensagem);
    }
}
