import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  MdArrowUpward,
  MdCheck,
  MdDownload,
  MdRefresh,
  MdTune,
} from 'react-icons/md'
import RotuloBarra from './RotuloBarra'
import { calcularDominioEixoY } from './historicoChartUtils'
import { NIVEL_MAXIMO_JARDIM_CM, formatarDataHora } from '../types/jardim'
import type { Leitura } from '../types/jardim'

interface HistoricoChartProps {
  jardimId: string
  /** Leituras reais da API, da mais recente para a mais antiga. */
  historico: Leitura[]
  loading?: boolean
  className?: string
  /** Cor da leitura mais recente. Padrão: verde oficial do Figma (#05B911). */
  corDestaque?: string
  /** Erro retornado pela API ao buscar os dados do jardim ou histórico. */
  error?: Error | null
  /** Ação acionada para tentar novamente em caso de falha. */
  onTentarNovamente?: () => void
}

interface PontoHistorico {
  id: number
  rotulo: string
  dataHora: string
  nivelCm: number
}

const JANELAS = [
  { id: '10', rotulo: 'Últimas 10 leituras', limite: 10 },
  { id: '20', rotulo: 'Últimas 20 leituras', limite: 20 },
  {
    id: 'todas',
    rotulo: 'Todas as leituras carregadas',
    limite: Number.POSITIVE_INFINITY,
  },
] as const

type JanelaId = (typeof JANELAS)[number]['id']

const TICKS_Y = [0, 10, 20, 30, 40, 50]

function escaparCelulaCsv(valor: string | number): string {
  return `"${String(valor).replace(/"/g, '""')}"`
}

export default function HistoricoChart({
  jardimId,
  historico,
  loading = false,
  className = '',
  corDestaque = '#05B911',
  error = null,
  onTentarNovamente,
}: HistoricoChartProps) {
  const [janela, setJanela] = useState<JanelaId>('20')
  const [menuAberto, setMenuAberto] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const janelaAtual = JANELAS.find((opcao) => opcao.id === janela) ?? JANELAS[1]

  const pontos = useMemo<PontoHistorico[]>(() => {
    const limite = Number.isFinite(janelaAtual.limite)
      ? janelaAtual.limite
      : historico.length
    // A API devolve da mais recente para a mais antiga; o gráfico é cronológico.
    return historico
      .slice(0, limite)
      .reverse()
      .map((leitura, indice) => {
        const { data, hora } = formatarDataHora(
          leitura.timestampDispositivo ?? leitura.recebidoEm,
        )
        return {
          id: leitura.id ?? indice,
          rotulo: hora !== '--' ? hora : `#${indice + 1}`,
          dataHora: data !== '--' ? `${data} · ${hora}` : 'Data indisponível',
          nivelCm: Number.isFinite(leitura.nivelCm)
            ? Math.max(0, leitura.nivelCm)
            : 0,
        }
      })
  }, [historico, janelaAtual.limite])

  const maximoPonto = useMemo(
    () => (pontos.length > 0 ? Math.max(0, ...pontos.map((p) => p.nivelCm)) : 0),
    [pontos],
  )
  const dominioMax = calcularDominioEixoY(maximoPonto)

  const larguraMinima = Math.max(620, pontos.length * 64)

  const totalCarregado = historico.length
  let textoResumo: string
  if (error && pontos.length === 0) {
    textoResumo = 'Não foi possível carregar as leituras deste jardim.'
  } else if (error && pontos.length > 0) {
    textoResumo = `${pontos.length} leitura(s) em exibição. Última atualização falhou.`
  } else if (pontos.length === 0) {
    textoResumo = 'Ainda não há leituras recebidas da API para este jardim.'
  } else if (pontos.length === totalCarregado) {
    textoResumo = `${pontos.length} leitura(s) recebida(s) da API, da mais antiga para a mais recente.`
  } else {
    textoResumo = `${pontos.length} de ${totalCarregado} leitura(s) carregada(s), da mais antiga para a mais recente.`
  }

  useEffect(() => {
    function aoClicarFora(evento: MouseEvent) {
      if (!menuRef.current?.contains(evento.target as Node)) {
        setMenuAberto(false)
      }
    }

    document.addEventListener('mousedown', aoClicarFora)
    return () => document.removeEventListener('mousedown', aoClicarFora)
  }, [])

  function baixarHistorico() {
    if (pontos.length === 0) {
      return
    }

    const cabecalho = ['data_hora', 'nivel_cm']
    const linhas = pontos.map((ponto) =>
      [ponto.dataHora, ponto.nivelCm].map(escaparCelulaCsv).join(';'),
    )
    const csv = `\uFEFF${[cabecalho.map(escaparCelulaCsv).join(';'), ...linhas].join('\r\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `historico-${jardimId}-${janela}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <section className={className}>
        <div className="card p-4 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="h-6 w-80 max-w-full animate-pulse rounded-lg bg-[var(--cor-superficie-forte)]" />
            <div className="h-9 w-44 animate-pulse rounded-full bg-[var(--cor-superficie-forte)]" />
          </div>
          <div className="mt-6 h-[320px] animate-pulse rounded-xl bg-[var(--cor-superficie-forte)]/60" />
        </div>
      </section>
    )
  }

  return (
    <section
      className={className}
      aria-labelledby="titulo-historico"
    >
      <div>
        <h2 id="titulo-historico" className="titulo-secao text-xl font-bold">
          Histórico de Variação do Nível da Água
        </h2>
        <p className="titulo-secao mt-1 text-sm opacity-80">
          {textoResumo}
        </p>
      </div>

      <div className="card mt-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-end gap-2">
          {error && pontos.length > 0 && onTentarNovamente && (
            <button
              type="button"
              onClick={onTentarNovamente}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-3 py-1.5 text-xs font-medium text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]"
            >
              <MdRefresh className="h-4 w-4" aria-hidden="true" />
              Tentar novamente
            </button>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuAberto((aberto) => !aberto)}
              aria-haspopup="listbox"
              aria-expanded={menuAberto}
              className="inline-flex items-center gap-2 rounded-full bg-[#747272] py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white transition-colors hover:bg-[#666464]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#333333]">
                <MdTune className="h-4 w-4" aria-hidden="true" />
              </span>
              {janelaAtual.rotulo}
            </button>

            {menuAberto && (
              <ul
                role="listbox"
                aria-label="Selecionar janela de leituras"
                className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-[var(--cor-borda)] bg-[var(--cor-superficie)] p-1 shadow-lg"
              >
                {JANELAS.map((opcao) => {
                  const selecionado = opcao.id === janela
                  return (
                    <li key={opcao.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selecionado}
                        onClick={() => {
                          setJanela(opcao.id)
                          setMenuAberto(false)
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                          selecionado
                            ? 'bg-[var(--cor-superficie-suave)] font-semibold text-[var(--cor-texto-forte)]'
                            : 'text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]'
                        }`}
                      >
                        {opcao.rotulo}
                        {selecionado && (
                          <MdCheck className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={baixarHistorico}
            disabled={pontos.length === 0}
            className="inline-flex items-center gap-2 rounded-full bg-[#E3E3E3] py-1.5 pl-1.5 pr-4 text-sm font-semibold text-[#333333] transition-colors hover:bg-[#d6d6d6] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#333333]">
              <MdDownload className="h-4 w-4" aria-hidden="true" />
            </span>
            Baixar Histórico
          </button>
        </div>

        <div className="mt-4">
        {error && pontos.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[#f0b7a1] bg-[#fff4ef]/40 p-4 text-center">
            <p className="text-sm font-semibold text-[#9a3412]">
              Não foi possível carregar o histórico
            </p>
            <p className="max-w-md text-xs text-[var(--cor-texto-suave)]">
              {error.message}
            </p>
            {onTentarNovamente && (
              <button
                type="button"
                onClick={onTentarNovamente}
                className="mt-1 rounded-full border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-4 py-1.5 text-xs font-medium text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]"
              >
                Tentar novamente
              </button>
            )}
          </div>
        ) : pontos.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--cor-borda)] text-center">
            <p className="text-sm font-medium text-[var(--cor-texto)]">
              Sem leituras para exibir
            </p>
            <p className="max-w-sm text-xs text-[var(--cor-texto-suave)]">
              O histórico aparece aqui assim que a API registrar leituras deste
              jardim.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="relative" style={{ minWidth: `${larguraMinima}px` }}>
              <MdArrowUpward
                className="pointer-events-none absolute left-[64px] top-3 h-3.5 w-3.5 -translate-x-1/2 text-[var(--cor-texto-suave)]"
                aria-hidden="true"
              />
              <div className="h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={pontos}
                    margin={{ top: 28, right: 8, left: 0, bottom: 0 }}
                    barCategoryGap="28%"
                  >
                    <CartesianGrid
                      strokeDasharray="3 6"
                      vertical={false}
                      stroke="var(--cor-borda)"
                    />
                    <XAxis
                      dataKey="rotulo"
                      tickLine={false}
                      axisLine={{ stroke: 'var(--cor-borda)' }}
                      tick={{ fill: 'var(--cor-texto-suave)', fontSize: 11 }}
                      interval={0}
                    />
                    <YAxis
                      width={64}
                      domain={[0, dominioMax]}
                      ticks={dominioMax === NIVEL_MAXIMO_JARDIM_CM ? TICKS_Y : undefined}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--cor-borda)' }}
                      tick={{ fill: 'var(--cor-texto-suave)', fontSize: 11 }}
                      tickFormatter={(valor) => `${valor} cm`}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(80, 78, 78, 0.4)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) {
                          return null
                        }
                        const ponto = payload[0]?.payload as PontoHistorico | undefined
                        if (!ponto) {
                          return null
                        }
                        return (
                          <div className="rounded-lg border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-3 py-2 shadow-lg">
                            <p className="text-xs font-medium text-[var(--cor-texto-suave)]">
                              {ponto.dataHora}
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-[var(--cor-texto-forte)]">
                              {ponto.nivelCm.toLocaleString('pt-BR', {
                                maximumFractionDigits: 1,
                              })}{' '}
                              cm
                            </p>
                          </div>
                        )
                      }}
                    />
                    <Bar
                      dataKey="nivelCm"
                      name="Nível da água"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={56}
                      activeBar={{ fill: corDestaque }}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="nivelCm"
                        content={<RotuloBarra sufixo="cm" />}
                      />
                      {pontos.map((ponto, indice) => (
                        <Cell
                          key={ponto.id}
                          fill={
                            indice === pontos.length - 1
                              ? corDestaque
                              : 'var(--cor-barra-neutra)'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </section>
  )
}
