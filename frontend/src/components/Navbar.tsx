import { useEffect, useRef, useState } from 'react'
import IconeMaterial from './IconeMaterial'
import logo1 from '../../assets/logo1.svg'

export type TipoPainel = 'jardim' | 'cop'

export interface AbaPainel {
  id: string
  tipo: TipoPainel
  rotulo: string
  inicial: boolean
}

interface NavbarProps {
  temaEscuro: boolean
  onDefinirTema: (escuro: boolean) => void
  abas: AbaPainel[]
  abaAtivaId: string
  onMudarAba: (id: string) => void
  onAdicionarPainel: (tipo: TipoPainel) => void
  onRemoverPainel: (id: string) => void
}

const OPCOES_PAINEL: Array<{ tipo: TipoPainel; rotulo: string }> = [
  { tipo: 'jardim', rotulo: 'Painel Jardim Sentinela' },
  { tipo: 'cop', rotulo: 'Painel COP' },
]

function doisDigitos(valor: number): string {
  return String(valor).padStart(2, '0')
}

function formatarData(data: Date): string {
  return `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}/${String(
    data.getFullYear(),
  ).slice(-2)}`
}

function formatarHora(data: Date): string {
  return `${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`
}

function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date())

  useEffect(() => {
    const temporizador = globalThis.setInterval(() => setAgora(new Date()), 1000)
    return () => globalThis.clearInterval(temporizador)
  }, [])

  return agora
}

export default function Navbar({
  temaEscuro,
  onDefinirTema,
  abas,
  abaAtivaId,
  onMudarAba,
  onAdicionarPainel,
  onRemoverPainel,
}: NavbarProps) {
  const agora = useAgora()
  const [menuAdicionarAberto, setMenuAdicionarAberto] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function aoClicarFora(evento: MouseEvent) {
      if (!menuRef.current?.contains(evento.target as Node)) {
        setMenuAdicionarAberto(false)
      }
    }
    document.addEventListener('mousedown', aoClicarFora)
    return () => document.removeEventListener('mousedown', aoClicarFora)
  }, [])

  function adicionar(tipo: TipoPainel) {
    onAdicionarPainel(tipo)
    setMenuAdicionarAberto(false)
  }

  return (
    <header className="border-b border-[var(--cor-borda)] bg-[var(--cor-superficie)] shadow-[0px_4px_4px_0px_rgba(51,51,51,0.1)]">
      <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2 sm:gap-x-6 sm:gap-y-4 sm:py-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <img src={logo1} alt="Logo Jardim Sentinela" className="h-8 w-8 shrink-0 sm:h-10 sm:w-10" />
            <div>
              <div className="font-display text-base font-bold leading-tight text-[var(--cor-texto-forte)] sm:text-lg">
                Jardim Sentinela
              </div>
              <p className="text-sm text-[var(--cor-texto-suave)]">
                Rede de Jardins Monitorados
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-center gap-2 sm:gap-4">
            <button
              type="button"
              aria-label="Ativar modo claro"
              onClick={() => onDefinirTema(false)}
              aria-pressed={!temaEscuro}
              className={`hidden rounded p-1 text-xs transition-colors sm:inline-flex sm:p-0 sm:text-sm ${
                temaEscuro
                  ? 'text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto-forte)]'
                  : 'font-semibold text-[var(--cor-texto-forte)]'
              }`}
            >
              <span className="hidden sm:inline">Modo Claro</span>
            </button>
            <IconeMaterial
              nome="light_mode"
              tamanho={20}
              className="hidden text-[var(--cor-texto-forte)] sm:block"
            />
            <button
              type="button"
              role="switch"
              aria-checked={temaEscuro}
              aria-label="Alternar entre modo claro e escuro"
              onClick={() => onDefinirTema(!temaEscuro)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                temaEscuro
                  ? 'border-2 border-[#333333] bg-[#4F4A62]'
                  : 'border-2 border-[#333333] bg-[#F8F8F8]'
              }`}
            >
              <span
                className={`absolute left-1 top-1 h-4 w-4 rounded-full shadow-sm transition-transform ${
                  temaEscuro ? 'bg-white' : 'bg-[#333333]'
                } ${
                  temaEscuro ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
            <IconeMaterial
              nome="dark_mode"
              tamanho={20}
              className="hidden text-[var(--cor-texto-forte)] sm:block"
            />
            <button
              type="button"
              aria-label="Ativar modo escuro"
              onClick={() => onDefinirTema(true)}
              aria-pressed={temaEscuro}
              className={`hidden rounded p-1 text-xs transition-colors sm:inline-flex sm:p-0 sm:text-sm ${
                temaEscuro
                  ? 'font-semibold text-[var(--cor-texto-forte)]'
                  : 'text-[var(--cor-texto-suave)] hover:text-[var(--cor-texto-forte)]'
              }`}
            >
              <span className="hidden sm:inline">Modo Escuro</span>
            </button>
          </div>

          <div className="flex w-full flex-wrap items-center justify-start gap-x-4 gap-y-1 text-xs text-[var(--cor-texto)] sm:w-auto sm:justify-end sm:gap-4 sm:text-sm lg:justify-self-end">
            <span className="inline-flex items-center gap-1.5 sm:gap-2">
              <IconeMaterial
                nome="calendar_today"
                tamanho={20}
                className="text-[var(--cor-texto-suave)]"
              />
              Data <strong className="font-semibold">{formatarData(agora)}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 sm:gap-2">
              <IconeMaterial
                nome="schedule"
                tamanho={20}
                className="text-[var(--cor-texto-suave)]"
              />
              Hora <strong className="font-semibold tabular-nums">{formatarHora(agora)}</strong>
            </span>
          </div>
        </div>

        <nav aria-label="Painéis" className="flex flex-wrap items-center gap-1 pt-1 sm:gap-2 sm:pt-2">
          <div role="tablist" aria-label="Painéis disponíveis" className="flex flex-wrap items-center gap-2">
            {abas.map((aba) => {
              const ativa = abaAtivaId === aba.id
              return (
                <div key={aba.id} className="inline-flex items-center">
                  <button
                    id={`aba-${aba.id}`}
                    type="button"
                    role="tab"
                    aria-selected={ativa}
                    onClick={() => onMudarAba(aba.id)}
                    className={`relative border-b-4 px-3 py-2 text-xs font-semibold transition-colors sm:px-4 sm:py-3 sm:text-sm ${
                      ativa
                        ? 'border-[var(--cor-foco)] text-[var(--cor-texto-forte)]'
                        : 'border-transparent text-[var(--cor-texto-suave)] hover:border-[var(--cor-borda-forte)] hover:text-[var(--cor-texto-forte)]'
                    }`}
                  >
                    {aba.rotulo}
                  </button>
                  {!aba.inicial && (
                    <button
                      type="button"
                      aria-label={`Remover ${aba.rotulo}`}
                      onClick={() => onRemoverPainel(aba.id)}
                      className="rounded-full p-2 text-[var(--cor-texto-suave)] hover:bg-[var(--cor-superficie-suave)] hover:text-[var(--cor-texto-forte)]"
                    >
                      <IconeMaterial nome="close" tamanho={20} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-label="Adicionar painel"
              aria-haspopup="menu"
              aria-expanded={menuAdicionarAberto}
              onClick={() => setMenuAdicionarAberto((aberto) => !aberto)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--cor-borda)] text-[var(--cor-texto-forte)] hover:bg-[var(--cor-superficie-suave)] sm:h-12 sm:w-12"
            >
              <IconeMaterial nome="add" tamanho={28} />
            </button>
            {menuAdicionarAberto && (
              <div
                role="menu"
                aria-label="Tipo de painel para adicionar"
                className="absolute left-0 top-full z-30 mt-2 min-w-72 rounded-xl border border-[var(--cor-borda)] bg-[var(--cor-superficie)] p-2 shadow-lg"
              >
                {OPCOES_PAINEL.map((opcao) => (
                  <button
                    key={opcao.tipo}
                    type="button"
                    role="menuitem"
                    onClick={() => adicionar(opcao.tipo)}
                    className="flex w-full items-center rounded-lg px-4 py-3 text-left text-sm text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]"
                  >
                    {opcao.rotulo}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  )
}
