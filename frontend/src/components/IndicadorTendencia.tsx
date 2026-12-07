import {
  MdHelpOutline,
  MdRemove,
  MdSchedule,
  MdTrendingDown,
  MdTrendingUp,
} from 'react-icons/md'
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

  const Icone =
    normalizada === 'SUBINDO'
      ? MdTrendingUp
      : normalizada === 'DESCENDO'
        ? MdTrendingDown
        : normalizada === 'ESTAVEL'
          ? MdRemove
          : normalizada === 'DESATUALIZADO'
            ? MdSchedule
            : MdHelpOutline

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-[var(--cor-borda)] px-3 py-1 text-sm font-semibold ${className}`}
      style={{ backgroundColor: info.cor, color: info.corTexto }}
      title={info.descricao}
    >
      <Icone className="h-4 w-4" aria-hidden="true" />
      {info.titulo}
    </span>
  )
}
