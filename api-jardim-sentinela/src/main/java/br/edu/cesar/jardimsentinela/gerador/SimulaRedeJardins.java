package br.edu.cesar.jardimsentinela.gerador;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/** Quatro estados simultâneos para demonstrar o dashboard com a API real.
 * Não altera os cenários controlados nem a classificação da API.
 * Uso: SimulaRedeJardins [urlApi] [duracaoSegundos] [fixo|ciclo]
 */
public final class SimulaRedeJardins {
    private static final double[] BASES = {12, 32, 50, 70};
    private static final String[] ESTADOS = {"NORMAL", "ENCHENDO", "TRANSBORDANDO", "ALAGADO"};
    private static final int INTERVALO_SEGUNDOS = 5;

    private SimulaRedeJardins() {}

    static double nivel(int jardim, long passo, boolean ciclo) {
        int faixa = Math.floorMod(jardim + (ciclo ? (int) ((passo / 12) % 4) : 0), 4);
        // Oscilação suave dentro da faixa; os quatro estados continuam distintos.
        return Math.round((BASES[faixa] + 0.5 * Math.sin(passo * Math.PI / 6 + jardim)) * 10) / 10.0;
    }

    /** Mesmos limites e histerese de esp32/src/modulos/estado_fisico.{h,cpp}. */
    public static int classificar(double nivel, int anterior) {
        double[] limites = {0, 22, 45, 60};
        int atual = anterior;
        while (atual < 3 && nivel >= limites[atual + 1]) atual++;
        while (atual > 0 && nivel < limites[atual] - 2) atual--;
        return atual;
    }

    static String payload(int jardim, long passo, double nivel, int estado, String bootId) {
        return String.format(Locale.ROOT,
                "{\"idJardim\":\"J%02d\",\"idSensor\":\"S%02d\",\"nivelAgua\":%.1f,"
                + "\"bateria\":95,\"timestamp\":\"%s\",\"estado\":\"%s\","
                + "\"versaoRegra\":\"v1-provisoria-2026-11\",\"tipo\":\"snapshot\","
                + "\"bootId\":\"%s\",\"seq\":%d,\"horaSincronizada\":true}",
                jardim + 1, jardim + 1, nivel, Instant.now(), ESTADOS[estado], bootId, passo);
    }

    public static void main(String[] args) throws InterruptedException {
        String url = args.length > 0 ? args[0] : "http://localhost:8080/api/leituras";
        long duracao = args.length > 1 ? Long.parseLong(args[1]) : 1800;
        String modo = args.length > 2 ? args[2] : "fixo";
        if (duracao <= 0 || !(modo.equals("fixo") || modo.equals("ciclo"))) {
            throw new IllegalArgumentException("Use [urlApi] [duracaoSegundos > 0] [fixo|ciclo]");
        }
        boolean ciclo = modo.equals("ciclo");
        HttpClient cliente = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        var executor = Executors.newScheduledThreadPool(4);
        AtomicInteger enviados = new AtomicInteger();
        AtomicInteger falhas = new AtomicInteger();
        System.out.printf("SIMULACAO: 4 jardins; modo=%s; intervalo=%ds; duracao=%ds; destino=%s%n",
                modo, INTERVALO_SEGUNDOS, duracao, url);
        Runtime.getRuntime().addShutdownHook(new Thread(executor::shutdownNow));
        for (int j = 0; j < 4; j++) {
            final int jardim = j;
            String boot = String.format("%08x", ThreadLocalRandom.current().nextInt());
            executor.scheduleAtFixedRate(new Runnable() {
                private long passo;
                private int anterior;
                @Override public void run() {
                    double nivel = nivel(jardim, passo, ciclo);
                    anterior = classificar(nivel, anterior);
                    String json = payload(jardim, passo++, nivel, anterior, boot);
                    try {
                        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                                .timeout(Duration.ofSeconds(4))
                                .header("Content-Type", "application/json")
                                .POST(HttpRequest.BodyPublishers.ofString(json)).build();
                        var resposta = cliente.send(req, HttpResponse.BodyHandlers.ofString());
                        if (resposta.statusCode() < 200 || resposta.statusCode() >= 300) {
                            throw new IllegalStateException("HTTP " + resposta.statusCode() + ": " + resposta.body());
                        }
                        enviados.incrementAndGet();
                        System.out.printf(Locale.ROOT, "%s J%02d %.1f cm %-14s HTTP %d%n",
                                Instant.now(), jardim + 1, nivel, ESTADOS[anterior], resposta.statusCode());
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    } catch (Exception e) {
                        falhas.incrementAndGet();
                        System.err.printf("J%02d FALHA: %s%n", jardim + 1, e.getMessage());
                    }
                }
            }, 0, INTERVALO_SEGUNDOS, TimeUnit.SECONDS);
        }
        try {
            Thread.sleep(Math.multiplyExact(duracao, 1000));
        } finally {
            executor.shutdown();
            if (!executor.awaitTermination(6, TimeUnit.SECONDS)) executor.shutdownNow();
        }
        System.out.printf("Encerrada: %d envios aceitos, %d falhas.%n", enviados.get(), falhas.get());
        if (falhas.get() > 0 || enviados.get() == 0) System.exit(1);
    }
}
