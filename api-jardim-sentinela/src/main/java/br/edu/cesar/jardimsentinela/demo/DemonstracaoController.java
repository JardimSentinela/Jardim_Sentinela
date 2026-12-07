package br.edu.cesar.jardimsentinela.demo;

import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.bind.annotation.*;
import br.edu.cesar.jardimsentinela.dto.JardimResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

@RestController
@RequestMapping("/api/demo")
@Profile("demonstracao")
public class DemonstracaoController {
    private final DemonstracaoService demo;
    public record Inicio(@NotNull DemonstracaoService.Roteiro roteiro) {}
    public DemonstracaoController(DemonstracaoService demo) { this.demo = demo; }
    @GetMapping("/status") public DemonstracaoService.Status status() { return demo.status(); }
    @PostMapping("/iniciar") public DemonstracaoService.Status iniciar(@Valid @RequestBody Inicio inicio) { return demo.iniciar(inicio.roteiro()); }
    @PostMapping("/pausar") public DemonstracaoService.Status pausar() { return demo.pausar(); }
    @PostMapping("/continuar") public DemonstracaoService.Status continuar() { return demo.continuar(); }
    @PostMapping("/reiniciar") public DemonstracaoService.Status reiniciar() { return demo.reiniciar(); }
    @PostMapping("/encerrar") public DemonstracaoService.Status encerrar() { return demo.encerrar(); }
    @GetMapping("/jardins") public List<JardimResponse> jardins() { return demo.jardins(); }
    @GetMapping("/jardins/{id}") public JardimResponse jardim(@PathVariable String id) { return demo.jardim(id); }
    @GetMapping("/jardins/{id}/leituras") public List<DemonstracaoService.Amostra> historico(
            @PathVariable String id, @RequestParam(defaultValue="100") int limite) { return demo.historico(id, limite); }
}

@Configuration
@Profile("demonstracao")
@EnableScheduling
class AgendaDemonstracao {}
