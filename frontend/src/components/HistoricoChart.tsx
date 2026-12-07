import { useMemo, useState } from 'react'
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
import { MdArrowUpward, MdDownload, MdRefresh } from 'react-icons/md'
import RotuloBarra from './RotuloBarra'
import { calcularDominioEixoY } from './historicoChartUtils'
import { NIVEL_MAXIMO_JARDIM_CM } from '../types/jardim'
import type { Leitura } from '../types/jardim'

interface HistoricoChartProps {
  jardimId: string
  /** Leituras reais da API, da mais recente para a mais antiga. */
  historico: Leitura[]
  loading?: boolean
  className?: string
  corDestaque?: string
  error?: Error | null
  onTentarNovamente?: () => void
}

interface PontoHistorico {
  id: number
  mesNumero: number
  rotulo: string
  dataHora: string
  nivelCm: number
  leituras: number
}

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
const MESES_CURTOS = [
  'Jan.',
  'Fev.',
  'Mar.',
  'Abr.',
  'Mai.',
  'Jun.',
  'Jul.',
  'Ago.',
  'Set.',
  'Out.',
  'Nov.',
  'Dez.',
]
const TICKS_Y = [0, 10, 20, 30, 40, 50]
type SemestreId = '1' | '2'

function escaparCelulaCsv(valor: string | number): string {
  return `"${String(valor).replace(/"/g, '""')}"`
}

function formatarDecimal(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  })
}

function semestreDaData(data: Date): SemestreId {
  return data.getMonth() < 6 ? '1' : '2'
}

export default function HistoricoChart({
  jardimId,
  historico,
  loading = false,
  className = '',
  corDestaque = 'var(--cor-barra-destaque)',
  error = null,
  onTentarNovamente,
}: HistoricoChartProps) {
  const [semestreManual, setSemestreManual] = useState<SemestreId | null>(null)
  const dataMaisRecente = useMemo(() => {
    for (const leitura of historico) {
      const data = new Date(leitura.timestampDispositivo ?? leitura.recebidoEm)
      if (Number.isFinite(data.getTime())) {
        return data
      }
    }
    return null
  }, [historico])
  const anoBase = dataMaisRecente?.getFullYear() ?? new Date().getFullYear()
  const semestrePadrao = semestreDaData(dataMaisRecente ?? new Date())
  const semestre = semestreManual ?? semestrePadrao

  const pontos = useMemo<PontoHistorico[]>(() => {
    const inicioMes = semestre === '1' ? 0 : 6
    const fimMes = inicioMes + 6
    const acumulados = new Map<number, { soma: number; quantidade: number }>()

    for (const leitura of historico) {
      const data = new Date(leitura.timestampDispositivo ?? leitura.recebidoEm)
      if (
        !Number.isFinite(data.getTime()) ||
        data.getFullYear() !== anoBase ||
        data.getMonth() < inicioMes ||
        data.getMonth() >= fimMes ||
        !Number.isFinite(leitura.nivelCm)
      ) {
        continue
      }

      const mes = data.getMonth()
      const acumulado = acumulados.get(mes) ?? { soma: 0, quantidade: 0 }
      acumulado.soma += Math.max(0, leitura.nivelCm)
      acumulado.quantidade += 1
      acumulados.set(mes, acumulado)
    }

    return [...acumulados.entries()]
      .sort(([mesA], [mesB]) => mesA - mesB)
      .map(([mes, acumulado]) => ({
        id: mes,
        mesNumero: mes,
        rotulo: MESES_CURTOS[mes],
        dataHora: `${MESES[mes]} de ${anoBase} · média de ${acumulado.quantidade} leitura(s)`,
        nivelCm: acumulado.soma / acumulado.quantidade,
        leituras: acumulado.quantidade,
      }))
  }, [anoBase, historico, semestre])

  const maximoPonto = useMemo(
    () => (pontos.length > 0 ? Math.max(...pontos.map((ponto) => ponto.nivelCm)) : 0),
    [pontos],
  )
  const dominioMax = calcularDominioEixoY(maximoPonto)
  const larguraMinima = Math.max(768, pontos.length * 104)

  const textoResumo = error && pontos.length === 0
    ? 'Não foi possível carregar as leituras deste jardim.'
    : error
      ? `Média mensal de ${pontos.length} mês(es) com leitura. A última atualização falhou.`
      : pontos.length === 0
        ? `Sem leituras no ${semestre}º semestre de ${anoBase}.`
        : `Média mensal do nível em ${pontos.length} mês(es) com leitura, no ${semestre}º semestre de ${anoBase}.`

  function baixarHistorico() {
    if (pontos.length === 0) return

    const cabecalho = ['mes', 'ano', 'media_nivel_cm', 'quantidade_leituras']
    const linhas = pontos.map((ponto) =>
      [
        MESES[ponto.mesNumero],
        anoBase,
        formatarDecimal(ponto.nivelCm),
        ponto.leituras,
      ].map(escaparCelulaCsv).join(';'),
    )
    const csv = `\uFEFF${[cabecalho.map(escaparCelulaCsv).join(';'), ...linhas].join('\r\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `historico-${jardimId}-${anoBase}-semestre-${semestre}.csv`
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
          <div className="mt-6 h-[320px] animate-pulse rounded-xl bg-[var(--cor-superficie-suave)]" />
        </div>
      </section>
    )
  }

  return (
    <section className={className} aria-labelledby="titulo-historico">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="titulo-historico" className="titulo-secao text-xl font-bold">
          Histórico de Variação do Nível da Água
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {(['1', '2'] as const).map((opcao) => (
            <button
              key={opcao}
              type="button"
              aria-pressed={semestre === opcao}
              onClick={() => setSemestreManual(opcao)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                semestre === opcao
                  ? 'border-[var(--cor-foco)] bg-[var(--cor-foco)] text-[var(--cor-texto-forte)]'
                  : 'border-[var(--cor-borda)] bg-[var(--cor-superficie)] text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]'
              }`}
            >
              {opcao}º Semestre
            </button>
          ))}
          <button
            type="button"
            onClick={baixarHistorico}
            disabled={pontos.length === 0}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-4 py-2 text-sm font-semibold text-[var(--cor-texto)] transition-colors hover:bg-[var(--cor-superficie-suave)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MdDownload className="h-5 w-5" aria-hidden="true" />
            Baixar Histórico
          </button>
        </div>
      </div>
      <p className="titulo-secao mt-2 text-sm opacity-80">{textoResumo}</p>

      <div className="card mt-4 p-4 sm:p-6">
        {error && historico.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[var(--cor-borda)] bg-[var(--cor-superficie-suave)] p-4 text-center">
            <p className="text-sm font-semibold text-[var(--cor-texto-forte)]">
              Não foi possível carregar o histórico
            </p>
            <p className="max-w-md text-xs text-[var(--cor-texto-suave)]">
              {error.message}
            </p>
            {onTentarNovamente && (
              <button
                type="button"
                onClick={onTentarNovamente}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-4 py-2 text-sm font-medium text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]"
              >
                <MdRefresh className="h-5 w-5" aria-hidden="true" />
                Tentar novamente
              </button>
            )}
          </div>
        ) : pontos.length === 0 ? (
          <div className="flex h-[320px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-[var(--cor-borda)] text-center">
            <p className="text-sm font-medium text-[var(--cor-texto)]">
              Sem leituras para exibir neste semestre
            </p>
            <p className="max-w-sm text-xs text-[var(--cor-texto-suave)]">
              Os meses sem dados ficam fora do gráfico.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div className="relative" style={{ minWidth: `${larguraMinima}px` }}>
              <MdArrowUpward
                className="pointer-events-none absolute left-[64px] top-3 h-5 w-5 -translate-x-1/2 text-[var(--cor-texto-suave)]"
                aria-hidden="true"
              />
              <div className="h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={pontos}
                    margin={{ top: 36, right: 16, left: 0, bottom: 0 }}
                    barCategoryGap="20%"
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
                      tick={{ fill: 'var(--cor-texto-suave)', fontSize: 20 }}
                      interval={0}
                    />
                    <YAxis
                      width={88}
                      domain={[0, dominioMax]}
                      ticks={dominioMax === NIVEL_MAXIMO_JARDIM_CM ? TICKS_Y : undefined}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--cor-borda)' }}
                      tick={{ fill: 'var(--cor-texto-suave)', fontSize: 20 }}
                      tickFormatter={(valor) => `${valor} cm`}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--cor-superficie-suave)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const ponto = payload[0]?.payload as PontoHistorico | undefined
                        if (!ponto) return null
                        return (
                          <div className="rounded-lg border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-4 py-3 shadow-lg">
                            <p className="text-sm font-medium text-[var(--cor-texto-suave)]">
                              {ponto.dataHora}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[var(--cor-texto-forte)]">
                              Média: {formatarDecimal(ponto.nivelCm)} cm
                            </p>
                          </div>
                        )
                      }}
                    />
                    <Bar
                      dataKey="nivelCm"
                      name="Média mensal do nível da água"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={88}
                      activeBar={{ fill: corDestaque }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey="nivelCm" content={<RotuloBarra sufixo="cm" />} />
                      {pontos.map((ponto, indice) => (
                        <Cell
                          key={ponto.id}
                          fill={indice === pontos.length - 1 ? corDestaque : 'var(--cor-barra-neutra)'}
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
    </section>
  )
}
