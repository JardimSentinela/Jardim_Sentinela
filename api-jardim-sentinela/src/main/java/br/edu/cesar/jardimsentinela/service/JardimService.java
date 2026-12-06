package br.edu.cesar.jardimsentinela.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import br.edu.cesar.jardimsentinela.config.TendenciaProperties;
import br.edu.cesar.jardimsentinela.dto.JardimResponse;
import br.edu.cesar.jardimsentinela.dto.JardimResumoResponse;
import br.edu.cesar.jardimsentinela.entity.Leitura;
import br.edu.cesar.jardimsentinela.repository.LeituraRepository;
import br.edu.cesar.jardimsentinela.tendencia.CalculadoraTendencia;

@Service
public class JardimService {

    public static final int LIMITE_PADRAO = 100;
    public static final int LIMITE_MAXIMO = 1000;

    private final LeituraRepository leituraRepository;
    private final TendenciaService tendenciaService;
    private final TendenciaProperties propriedades;
    private final Clock relogio;

    public JardimService(LeituraRepository leituraRepository, TendenciaService tendenciaService,
            TendenciaProperties propriedades, Clock relogio) {
        this.leituraRepository = leituraRepository;
        this.tendenciaService = tendenciaService;
        this.propriedades = propriedades;
        this.relogio = relogio;
    }

    /**
     * Estado atual do jardim = sua leitura mais recente. A tendência vem do TendenciaService
     * (a mesma regra de GET /api/jardins/{id}/tendencia). O estado é o do último registro
     * elegível que o informou (como o dispositivo enviou, sem recálculo): se o registro mais
     * recente for um evento de T1592 (sem estado) ou um boot, não se perde a classificação válida.
     * Esse estado de reserva só vale dentro da idade máxima da tendência (o mesmo limite
     * EFETIVO da D12: piso configurado ou 3 x o intervalo mediano entre recepções);
     * fora dela vem {@code null}, nunca um estado antigo apresentado como atual. Se o próprio
     * registro mais recente traz estado, ele vale como sempre valeu (a defasagem aparece em
     * ultimaLeituraEm e em tendencia = DESATUALIZADO).
     * Vazio se o jardim nunca enviou dados.
     */
    public Optional<JardimResponse> buscarJardim(String jardimId) {
        return leituraRepository.findHistoricoPorChaveCronologica(jardimId, PageRequest.of(0, 1))
                .stream().findFirst()
                .or(() -> leituraRepository.findHistorico(jardimId, PageRequest.of(0, 1)).stream().findFirst())
                .map(ultima -> {
                    var calculo = tendenciaService.calcularComLimite(jardimId);
                    Duration limite = calculo.map(TendenciaService.TendenciaComLimite::idadeEfetiva)
                            .orElse(propriedades.idadeMaxima());
                    return JardimResponse.de(ultima, leituraRepository.countByJardimId(jardimId),
                            estadoValido(ultima, jardimId, limite),
                            calculo.map(c -> c.resposta().tendencia().name()).orElse(null));
                });
    }

    /**
     * Estado de reserva na lista. A query traz o último estado válido de cada jardim com o
     * corte mais largo possível (piso ou teto adaptativo); aqui se aplica o limite efetivo
     * de cada jardim, e só dos que precisam de reserva (não custa N cálculos por padrão).
     * O último estado dentro do corte largo é o mesmo que seria dentro do corte efetivo,
     * ou nenhum: se ele é mais velho que o limite efetivo, nada mais novo existe.
     */
    private String estadoDaLista(Leitura ultima, Map<String, Leitura> estados, Instant agora) {
        if (ultima.getEstado() != null && !Leitura.TIPO_BOOT.equals(ultima.getTipo())) {
            return ultima.getEstado();
        }
        Leitura reserva = estados.get(ultima.getJardimId());
        if (reserva == null) {
            return null;
        }
        Duration limite = tendenciaService.calcularComLimite(ultima.getJardimId())
                .map(TendenciaService.TendenciaComLimite::idadeEfetiva)
                .orElse(propriedades.idadeMaxima());
        return reserva.getRecebidoEm().isBefore(agora.minus(limite)) ? null : reserva.getEstado();
    }

    private String estadoValido(Leitura ultima, String jardimId, Duration limite) {
        if (ultima.getEstado() != null && !Leitura.TIPO_BOOT.equals(ultima.getTipo())) {
            return ultima.getEstado();
        }
        return leituraRepository.findComEstadoElegivel(jardimId,
                relogio.instant().minus(limite), PageRequest.of(0, 1))
                .stream().findFirst().map(Leitura::getEstado).orElse(null);
    }

    /** Resumo de cada jardim que já enviou dados, ordenado por jardimId. Jardim sem leitura não aparece. */
    public List<JardimResumoResponse> listarJardins() {
        // Queries fixas, independentes do número de jardins (antes: 1 + 2N).
        Map<String, Long> totais = leituraRepository.contarLeiturasPorJardim().stream()
                .collect(Collectors.toMap(linha -> (String) linha[0], linha -> (Long) linha[1]));
        // Terceira query fixa: último estado válido por jardim (mesma regra do detalhe).
        Instant agora = relogio.instant();
        Duration corteLargo = propriedades.idadeMaxima()
                .compareTo(CalculadoraTendencia.TETO_IDADE_ADAPTATIVA) > 0
                ? propriedades.idadeMaxima() : CalculadoraTendencia.TETO_IDADE_ADAPTATIVA;
        Map<String, Leitura> estados = leituraRepository
                .findUltimoEstadoValidoDeCadaJardim(agora.minus(corteLargo))
                .stream().collect(Collectors.toMap(Leitura::getJardimId, l -> l));
        return leituraRepository.findUltimaLeituraDeCadaJardim().stream()
                .map(ultima -> JardimResumoResponse.de(ultima, totais.getOrDefault(ultima.getJardimId(), 0L),
                        estadoDaLista(ultima, estados, agora)))
                .toList();
    }

    /**
     * Histórico do mais recente para o mais antigo. Vazio se o jardim nunca enviou dados.
     *
     * [SW-18] {@code incluirBoot=false} exclui o registro de inicialização, que traz
     * nível fictício e não é medição. O padrão {@code true} preserva o contrato
     * anterior; o dashboard pede {@code false}.
     */
    public Optional<List<Leitura>> buscarHistorico(String jardimId, int limite, boolean incluirBoot) {
        if (!leituraRepository.existsByJardimId(jardimId)) {
            return Optional.empty();
        }
        int limiteEfetivo = Math.min(Math.max(limite, 1), LIMITE_MAXIMO);
        PageRequest pagina = PageRequest.of(0, limiteEfetivo);
        return Optional.of(incluirBoot
                ? leituraRepository.findHistorico(jardimId, pagina)
                : leituraRepository.findHistoricoSemBoot(jardimId, pagina));
    }
}
