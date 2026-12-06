package br.edu.cesar.jardimsentinela.exception;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import jakarta.servlet.ServletException;

// Padroniza as respostas de erro da API.
// Formato definido em docs/contrato-telemetria.md (SCRUM-22).
// [SCRUM-44][SW-10] Trazido de main para develop: esta classe já existia na
// PR#11 (ArthurVFT), mergeada direto em main sem passar por develop. Conteúdo
// idêntico ao de main; só a origem no changelog muda.
@RestControllerAdvice
public class TratadorDeErros {

    private static final Logger LOG = LoggerFactory.getLogger(TratadorDeErros.class);

    public record CampoInvalido(String campo, String mensagem) {
    }

    public record ErroResposta(
            int status,
            String erro,
            String mensagem,
            List<CampoInvalido> campos,
            Instant momento) {
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ErroResposta> payloadInvalido(MethodArgumentNotValidException ex) {
        List<CampoInvalido> campos = ex.getBindingResult().getFieldErrors().stream()
                .sorted(Comparator.comparing(FieldError::getField))
                .map(erro -> new CampoInvalido(erro.getField(), erro.getDefaultMessage()))
                .toList();
        return ResponseEntity.badRequest().body(new ErroResposta(
                HttpStatus.BAD_REQUEST.value(),
                "PAYLOAD_INVALIDO",
                "Um ou mais campos não passaram na validação.",
                campos,
                Instant.now()));
    }

    @ExceptionHandler(JardimNaoEncontradoException.class)
    public ResponseEntity<ErroResposta> jardimNaoEncontrado(JardimNaoEncontradoException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(new ErroResposta(
                HttpStatus.NOT_FOUND.value(),
                "JARDIM_NAO_ENCONTRADO",
                ex.getMessage(),
                List.of(),
                Instant.now()));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErroResposta> corpoIlegivel(HttpMessageNotReadableException ex) {
        return ResponseEntity.badRequest().body(new ErroResposta(
                HttpStatus.BAD_REQUEST.value(),
                "CORPO_ILEGIVEL",
                "O corpo da requisição não é um JSON válido ou tem campo com tipo incorreto.",
                List.of(),
                Instant.now()));
    }

    // [SCRUM-46][IN-02] Os handlers abaixo mantêm o MESMO formato de erro nos casos que antes
    // saíam no formato padrão do Spring (sem `erro`/`mensagem`): quem consome a API (firmware,
    // dashboard) lê sempre os mesmos campos.

    private static ResponseEntity<ErroResposta> erro(HttpStatus status, String codigo, String mensagem) {
        return ResponseEntity.status(status).body(new ErroResposta(
                status.value(), codigo, mensagem, List.of(), Instant.now()));
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ErroResposta> mediaTypeNaoSuportado(HttpMediaTypeNotSupportedException ex) {
        return erro(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "MEDIA_TYPE_NAO_SUPORTADO",
                "A API só aceita o corpo em application/json.");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErroResposta> metodoNaoSuportado(HttpRequestMethodNotSupportedException ex) {
        return erro(HttpStatus.METHOD_NOT_ALLOWED, "METODO_NAO_SUPORTADO",
                "O método " + ex.getMethod() + " não é permitido neste endereço.");
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErroResposta> parametroInvalido(MethodArgumentTypeMismatchException ex) {
        return erro(HttpStatus.BAD_REQUEST, "PARAMETRO_INVALIDO",
                "O parâmetro '" + ex.getName() + "' tem um valor inválido.");
    }

    /**
     * Falha inesperada (banco indisponível, bug): 500 no formato padrão, sem vazar a mensagem
     * interna. O firmware trata 5xx como transitório (backoff e nova tentativa; o registro
     * continua na fila). As exceções do próprio Spring MVC (404 de rota, 406, parâmetro
     * ausente...) já têm o status correto: são repassadas para o tratamento padrão, para não
     * virarem 500.
     */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErroResposta> erroInesperado(Exception ex) throws Exception {
        if (ex instanceof ServletException || ex instanceof ErrorResponse
                || ex instanceof TypeMismatchException) {
            throw ex;
        }
        LOG.error("Erro inesperado ao processar a requisição", ex);
        return erro(HttpStatus.INTERNAL_SERVER_ERROR, "ERRO_INTERNO",
                "Erro interno ao processar a requisição. Tente novamente.");
    }
}
