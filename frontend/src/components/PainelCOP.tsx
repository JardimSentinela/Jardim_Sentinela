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
  MdHome,
  MdSchedule,
  MdThunderstorm,
  MdTraffic,
} from 'react-icons/md'
import type { IconType } from 'react-icons'
import RotuloBarra from './RotuloBarra'
import type { DadosCOP, NivelAlerta } from '../types/jardim'

interface PainelCOPProps {
  cop: DadosCOP
  className?: string
}

interface EstagioCOP {
  id: string
  rotulo: string
  cor: string
  corTexto: string
}

/** Estágios oficiais da sinalização COP, com as cores exatas do Figma. */
const ESTAGIOS_COP: readonly EstagioCOP[] = [
  { id: 'normalidade', rotulo: 'Normalidade', cor: '#279611', corTexto: '#FFFFFF' },
  { id: 'mobilizacao', rotulo: 'Mobilização', cor: '#68FF4A', corTexto: '#333333' },
  { id: 'atencao', rotulo: 'Atenção', cor: '#FFED4A', corTexto: '#000000' },
  { id: 'alerta', rotulo: 'Alerta', cor: '#FFAB51', corTexto: '#000000' },
  { id: 'alerta-maximo', rotulo: 'Alerta Máximo', cor: '#CF0000', corTexto: '#FFFFFF' },
]

/**
 * Relação entre o estado do jardim (quatro níveis) e os cinco estágios do COP.
 * O estágio "Alerta" permanece no totem entre Atenção e Alerta Máximo.
 */
const INDICE_ESTAGIO_POR_NIVEL: Record<NivelAlerta, number> = {
  SECO: 0,
  ENCHENDO: 1,
  TRANSBORDANDO: 2,
  ALAGADO: 4,
}

const CORES_BARRA_CHUVA = {
  anterior: '#B2B1B1',
  destaque: '#05B911',
} as const

const DADOS_CHUVA = [
  { mes: 'Janeiro', chuvaMm: 22.4 },
  { mes: 'Fevereiro', chuvaMm: 41.8 },
  { mes: 'Março', chuvaMm: 63.2 },
  { mes: 'Abril', chuvaMm: 112.4 },
  { mes: 'Maio', chuvaMm: 74.6 },
  { mes: 'Junho', chuvaMm: 95.2 },
  { mes: 'Julho', chuvaMm: 78.6 },
]

function formatarDecimal(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

function MetricaRapida({
  icone: Icone,
  rotulo,
  valor,
  unidade,
  corFundo,
}: {
  icone: IconType
  rotulo: string
  valor: string
  unidade?: string
  corFundo: string
}) {
  return (
    <article
      className="rounded-2xl p-4 shadow-[0px_4px_4px_0px_rgba(51,51,51,0.1)]"
      style={{ backgroundColor: corFundo, color: '#FFFFFF' }}
    >
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium text-white">{rotulo}</p>
        <Icone className="h-5 w-5 text-white" aria-hidden="true" />
      </div>
      <p className="mt-4 flex items-baseline gap-2 text-white">
        <span className="font-brand text-3xl font-bold tabular-nums">{valor}</span>
        {unidade && <span className="text-sm font-medium text-white">{unidade}</span>}
      </p>
    </article>
  )
}

export default function PainelCOP({ cop, className = '' }: PainelCOPProps) {
  const indiceAtual = INDICE_ESTAGIO_POR_NIVEL[cop.estagio] ?? 0
  const estagioAtual = ESTAGIOS_COP[indiceAtual]
  const estagiosTotem = [...ESTAGIOS_COP].reverse()
  const corDemais = cop.estagio === 'SECO' ? '#279611' : '#8A5412'

  return (
    <div className={`space-y-8 ${className}`}>
      <section aria-labelledby="titulo-monitoramento-cop">
        <h2
          id="titulo-monitoramento-cop"
          className="titulo-secao text-xl font-bold"
        >
          Monitoramento COP
        </h2>

        <div className="card mt-4 p-4 sm:p-6">
          <h3 id="titulo-estagio-cop" className="text-xl font-bold">
            Estágio Operacional Registrado
          </h3>

          <div
            className="mt-4 rounded-2xl p-4 sm:p-6"
            style={{
              backgroundColor: estagioAtual.cor,
              color: estagioAtual.corTexto,
            }}
            role="group"
            aria-labelledby="titulo-estagio-cop"
          >
            <div className="flex items-start gap-4 sm:items-center sm:gap-6">
              <div
                className="flex h-fit w-fit shrink-0 flex-col items-center gap-3 rounded-lg border bg-white px-3 py-4"
                style={{ borderColor: 'rgba(80, 78, 78, 0.4)' }}
                role="img"
                aria-label={`Estágio COP: ${estagioAtual.rotulo}. Totem com os estágios de cima para baixo: Alerta Máximo, Alerta, Atenção, Mobilização e Normalidade.`}
              >
                {estagiosTotem.map((estagio) => {
                  const ativo = estagio.id === estagioAtual.id
                  return (
                    <span
                      key={estagio.id}
                      className="h-5 w-5 rounded-full"
                      style={{
                        backgroundColor: ativo ? estagio.cor : '#D9D9D9',
                      }}
                    />
                  )
                })}
              </div>

              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-80">
                  Sinalização COP
                </p>
                <p
                  className="mt-3 font-display text-3xl font-bold sm:text-4xl"
                  style={{ color: estagioAtual.corTexto }}
                >
                  {estagioAtual.rotulo}
                </p>
                <p className="mt-2 text-sm opacity-80">
                  Estado do jardim: {cop.estagioTexto}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="titulo-painel-cop">
        <h2 id="titulo-painel-cop" className="titulo-secao text-xl font-bold">
          Painel COP
        </h2>

        <div className="card mt-4 p-4 sm:p-6">
          <h3 id="titulo-dados-atuais" className="text-xl font-bold">
            Dados Atuais
          </h3>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricaRapida
              icone={MdSchedule}
              rotulo="Chuva Últimas 24h"
              valor={formatarDecimal(cop.chuva24hMm)}
              unidade="mm"
              corFundo="#504E4E"
            />
            <MetricaRapida
              icone={MdThunderstorm}
              rotulo="Chuva Máx. Últimas 24h"
              valor={formatarDecimal(cop.chuvaMax24hMm)}
              unidade="mm"
              corFundo={corDemais}
            />
            <MetricaRapida
              icone={MdTraffic}
              rotulo="Trânsito na Cidade"
              valor={cop.transitoNaCidade}
              corFundo={corDemais}
            />
            <MetricaRapida
              icone={MdHome}
              rotulo="Abrigos"
              valor={String(cop.abrigosAtivos)}
              unidade="Ativos"
              corFundo={corDemais}
            />
          </div>
        </div>
      </section>

      <section className="card p-4 sm:p-6" aria-labelledby="titulo-chuvas">
        <h2 id="titulo-chuvas" className="text-xl font-bold">
          Variação de Chuvas
        </h2>

        <div className="mt-6 overflow-x-auto pb-1">
          <div className="relative min-w-[620px]">
            <MdArrowUpward
              className="pointer-events-none absolute left-[64px] top-3 h-3.5 w-3.5 -translate-x-1/2 text-[var(--cor-texto-suave)]"
              aria-hidden="true"
            />
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={DADOS_CHUVA}
                  margin={{ top: 28, right: 8, left: 0, bottom: 0 }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid
                    strokeDasharray="3 6"
                    vertical={false}
                    stroke="var(--cor-borda)"
                  />
                  <XAxis
                    dataKey="mes"
                    tickLine={false}
                    axisLine={{ stroke: 'var(--cor-borda)' }}
                    tick={{ fill: 'var(--cor-texto-suave)', fontSize: 11 }}
                    interval={0}
                  />
                  <YAxis
                    width={64}
                    domain={[0, 125]}
                    ticks={[0, 25, 50, 75, 100, 125]}
                    tickLine={false}
                    axisLine={{ stroke: 'var(--cor-borda)' }}
                    tick={{ fill: 'var(--cor-texto-suave)', fontSize: 11 }}
                    tickFormatter={(valor) => `${valor} mm`}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(80, 78, 78, 0.4)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) {
                        return null
                      }
                      const ponto = payload[0]?.payload as
                        | { mes: string; chuvaMm: number }
                        | undefined
                      if (!ponto) {
                        return null
                      }
                      return (
                        <div className="rounded-lg border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-3 py-2 shadow-lg">
                          <p className="text-xs font-medium text-[var(--cor-texto-suave)]">
                            {ponto.mes}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-[var(--cor-texto-forte)]">
                            {formatarDecimal(ponto.chuvaMm)} mm
                          </p>
                        </div>
                      )
                    }}
                  />
                  <Bar
                    dataKey="chuvaMm"
                    name="Chuva"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={56}
                    activeBar={{ fill: CORES_BARRA_CHUVA.destaque }}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="chuvaMm"
                      content={<RotuloBarra sufixo="mm" casasDecimais={1} />}
                    />
                    {DADOS_CHUVA.map((ponto, indice) => (
                      <Cell
                        key={ponto.mes}
                        fill={
                          indice === DADOS_CHUVA.length - 1
                            ? CORES_BARRA_CHUVA.destaque
                            : CORES_BARRA_CHUVA.anterior
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
