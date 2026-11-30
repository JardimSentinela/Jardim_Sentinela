import { NIVEL_MAXIMO_JARDIM_CM } from '../types/jardim'
import type { Leitura } from '../types/jardim'

/**
 * Domínio do eixo Y do histórico: nunca menor que a capacidade do jardim
 * (50 cm), mas acompanha leituras acima dela para não cortar barras.
 */
export function calcularDominioEixoY(nivelMaximoCm: number): number {
  const maximo = Number.isFinite(nivelMaximoCm) ? Math.max(0, nivelMaximoCm) : 0
  return Math.max(NIVEL_MAXIMO_JARDIM_CM, Math.ceil(maximo))
}

/**
 * Instante exibido no eixo do gráfico, na mesma chave cronológica da API
 * (`docs/contrato-telemetria.md` §3.4): quando `horaSincronizada === false`, a
 * hora estimada do dispositivo não é confiável e vale o `recebidoEm`.
 */
export function dataHoraDaLeitura(
  leitura: Pick<
    Leitura,
    'timestampDispositivo' | 'recebidoEm' | 'horaSincronizada'
  >,
): string {
  if (leitura.horaSincronizada === false) {
    return leitura.recebidoEm
  }
  return leitura.timestampDispositivo ?? leitura.recebidoEm
}
