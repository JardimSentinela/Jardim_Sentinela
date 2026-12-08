import IconeMaterial from './IconeMaterial'
import type { NomeIconeMaterial } from './IconeMaterial'
import { informacoesTendencia, normalizarTendencia } from '../types/jardim'

interface IndicadorTendenciaProps {
  tendencia?: string | null
  className?: string
}

/**
 * Pílula de tendência. Valores ausentes ou desconhecidos viram "Indisponível"
 * — a interface nunca calcula tendência localmente para substituir a API.
 */
export default function IndicadorTendencia({
  tendencia,
  className = '',
}: IndicadorTendenciaProps) {
  const info = informacoesTendencia(tendencia)
  const normalizada = normalizarTendencia(tendencia)

  const icone: NomeIconeMaterial =
    normalizada === 'SUBINDO'
      ? 'trending_up'
      : normalizada === 'DESCENDO'
        ? 'trending_down'
        : normalizada === 'ESTAVEL'
          ? 'remove'
          : normalizada === 'DESATUALIZADO'
            ? 'schedule'
            : 'help'

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-[var(--cor-borda)] px-3 py-1 text-sm font-semibold ${className}`}
      style={{ backgroundColor: info.cor, color: info.corTexto }}
      title={info.descricao}
    >
      <IconeMaterial nome={icone} tamanho={16} />
      {info.titulo}
    </span>
  )
}
