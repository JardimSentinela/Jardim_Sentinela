import type { CSSProperties } from 'react'

/**
 * Nomes de ícones do conjunto Material Symbols (Google Fonts).
 * São os mesmos nomes exibidos em https://fonts.google.com/icons.
 */
export type NomeIconeMaterial =
  | 'add'
  | 'arrow_upward'
  | 'battery_full'
  | 'calendar_today'
  | 'close'
  | 'dark_mode'
  | 'download'
  | 'help'
  | 'home'
  | 'keyboard_arrow_down'
  | 'light_mode'
  | 'refresh'
  | 'remove'
  | 'schedule'
  | 'search'
  | 'thunderstorm'
  | 'traffic'
  | 'trending_down'
  | 'trending_up'
  | 'tune'
  | 'warning'
  | 'water_drop'

interface IconeMaterialProps {
  /** Nome do ícone no Material Symbols, ex.: "water_drop". */
  nome: NomeIconeMaterial
  /** Tamanho em pixels (o Material Symbols usa font-size). */
  tamanho?: number
  /** Ativa o glifo preenchido (`FILL` 1). */
  preenchido?: boolean
  className?: string
  style?: CSSProperties
}

/**
 * Renderiza um ícone do Google Fonts (Material Symbols Outlined).
 * A fonte é carregada em `index.html`; o glifo é escolhido pela ligadura do nome.
 */
export default function IconeMaterial({
  nome,
  tamanho = 24,
  preenchido = false,
  className = '',
  style,
}: IconeMaterialProps) {
  const opticalSize = Math.min(48, Math.max(20, tamanho))

  return (
    <span
      className={`material-symbols-outlined inline-block shrink-0 select-none leading-none ${className}`}
      style={{
        fontSize: tamanho,
        fontVariationSettings: `'FILL' ${preenchido ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' ${opticalSize}`,
        ...style,
      }}
      aria-hidden="true"
    >
      {nome}
    </span>
  )
}
