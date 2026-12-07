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
import {
  MdCalendarToday,
  MdDownload,
  MdHome,
  MdSchedule,
  MdThunderstorm,
  MdTraffic,
} from 'react-icons/md'
import type { IconType } from 'react-icons'
import RotuloBarra from './RotuloBarra'
import {
  formatarDataHora,
} from '../types/jardim'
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
  descricao: string
}

interface DadoChuva {
  mesNumero: number
  mes: string
  chuvaMm: number
}

const ESTAGIOS_COP: readonly EstagioCOP[] = [
  {
    id: 'normalidade',
    rotulo: 'Normalidade',
    cor: '#279611',
    corTexto: '#FFFFFF',
    descricao:
      'Não há ocorrências nem probabilidade de mudança meteorológica significativa. Situação de baixo risco para a população.',
  },
  {
    id: 'mobilizacao',
    rotulo: 'Mobilização',
    cor: '#68FF4A',
    corTexto: '#333333',
    descricao: 'Equipes mobilizadas para acompanhar as condições e atender possíveis ocorrências.',
  },
  {
    id: 'atencao',
    rotulo: 'Atenção',
    cor: '#FFED4A',
    corTexto: '#333333',
    descricao: 'As condições exigem acompanhamento frequente e avaliação dos riscos.',
  },
  {
    id: 'alerta',
    rotulo: 'Alerta',
    cor: '#FFAB51',
    corTexto: '#000000',
    descricao: 'O risco está elevado. Acompanhe os avisos e siga as orientações oficiais.',
  },
  {
    id: 'alerta-maximo',
    rotulo: 'Alerta Máximo',
    cor: '#CF0000',
    corTexto: '#ffffff',
    descricao: 'Situação de risco crítico. Siga as orientações oficiais e evite áreas afetadas.',
  },
]

const INDICE_ESTAGIO_POR_NIVEL: Record<NivelAlerta, number> = {
  SECO: 0,
  ENCHENDO: 1,
  TRANSBORDANDO: 2,
  ALAGADO: 4,
}

const DADOS_CHUVA: readonly DadoChuva[] = [
  { mesNumero: 0, mes: 'Janeiro', chuvaMm: 22.4 },
  { mesNumero: 1, mes: 'Fevereiro', chuvaMm: 41.8 },
  { mesNumero: 2, mes: 'Março', chuvaMm: 63.2 },
  { mesNumero: 3, mes: 'Abril', chuvaMm: 112.4 },
  { mesNumero: 4, mes: 'Maio', chuvaMm: 74.6 },
  { mesNumero: 5, mes: 'Junho', chuvaMm: 95.2 },
  { mesNumero: 6, mes: 'Julho', chuvaMm: 78.6 },
]
const MESES_CURTOS = ['Jan.', 'Fev.', 'Mar.', 'Abr.', 'Mai.', 'Jun.', 'Jul.']

function formatarDecimal(valor: number): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

function escaparCelulaCsv(valor: string | number): string {
  return `"${String(valor).replace(/"/g, '""')}"`
}

function MetricaRapida({
  icone: Icone,
  rotulo,
  valor,
  unidade,
  atualizacao,
  corFundo,
}: {
  icone: IconType
  rotulo: string
  valor: string
  unidade?: string
  atualizacao: string
  corFundo: string
}) {
  return (
    <article
      className="flex min-h-full flex-col justify-between rounded-2xl p-4 text-white shadow-[0px_4px_4px_0px_rgba(51,51,51,0.1)] sm:p-5"
      style={{ backgroundColor: corFundo }}
    >
      <div className="flex items-start gap-4">
        <Icone className="h-10 w-10 shrink-0 text-white" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-white">{rotulo}</p>
          <p className="mt-3 flex flex-wrap items-baseline gap-2 text-white">
            <span className="font-bold tabular-nums text-[32px]">{valor}</span>
            {unidade && <span className="font-semibold">{unidade}</span>}
          </p>
        </div>
      </div>
      <p className="mt-4 border-t border-white/30 pt-3 text-sm text-white">
        Última atualização: {atualizacao}
      </p>
    </article>
  )
}

export default function PainelCOP({ cop, className = '' }: PainelCOPProps) {
  const [semestre, setSemestre] = useState<'1' | '2'>(
    new Date().getMonth() < 6 ? '1' : '2',
  )
  const indiceAtual = INDICE_ESTAGIO_POR_NIVEL[cop.estagio] ?? 0
  const estagioAtual = ESTAGIOS_COP[indiceAtual]
  const estagiosTotem = [...ESTAGIOS_COP].reverse()
  const corDemaisCards = cop.estagio === 'SECO' ? '#279611' : '#8A5412'
  const dadosSemestre = useMemo(() => {
    const inicio = semestre === '1' ? 0 : 6
    return DADOS_CHUVA.filter(
      (ponto) => ponto.mesNumero >= inicio && ponto.mesNumero < inicio + 6,
    )
  }, [semestre])
  const { data, hora } = formatarDataHora(cop.ultimaAtualizacao)
  const dominioChuva = Math.max(
    25,
    Math.ceil(Math.max(0, ...dadosSemestre.map((ponto) => ponto.chuvaMm)) / 25) * 25,
  )

  function baixarHistorico() {
    if (dadosSemestre.length === 0) return
    const cabecalho = ['mes', 'chuva_mm']
    const linhas = dadosSemestre.map((ponto) =>
      [ponto.mes, formatarDecimal(ponto.chuvaMm)]
        .map(escaparCelulaCsv)
        .join(';'),
    )
    const csv = `\uFEFF${[cabecalho.map(escaparCelulaCsv).join(';'), ...linhas].join('\r\n')}`
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `historico-cop-semestre-${semestre}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className={`space-y-8 ${className}`}>
      <section aria-labelledby="titulo-monitoramento-cop">
        <h2 id="titulo-monitoramento-cop" className="titulo-secao text-xl font-bold">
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
            <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
              <div
                className="flex h-fit w-fit shrink-0 flex-col items-center gap-3 rounded-lg border bg-white px-4 py-4"
                style={{ borderColor: 'var(--cor-borda-forte)' }}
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
                <p className="text-sm font-semibold uppercase tracking-[0.08em] opacity-90">
                  Sinalização COP
                </p>
                <p
                  className="mt-4 font-display text-3xl font-bold sm:text-4xl"
                  style={{ color: estagioAtual.corTexto }}
                >
                  {estagioAtual.rotulo}
                </p>
                <p className="mt-2 text-sm font-semibold">
                  Estado do jardim:{' '}
                  {cop.estagio === 'SECO' || cop.estagioTexto.toLowerCase() === 'seco'
                    ? 'Normal'
                    : cop.estagioTexto}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium">
                  <span>Última atualização do estágio:</span>
                  <span className="inline-flex items-center gap-2">
                    <MdCalendarToday className="h-4 w-4" aria-hidden="true" />
                    Data {data}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <MdSchedule className="h-4 w-4" aria-hidden="true" />
                    Hora {hora}
                  </span>
                </div>
                <p className="mt-4 max-w-4xl text-sm leading-relaxed">
                  {estagioAtual.descricao}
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
              atualizacao={data === '--' ? '--' : `${data} · ${hora}`}
              corFundo="#504E4E"
            />
            <MetricaRapida
              icone={MdThunderstorm}
              rotulo="Chuva Máx. Últimas 24h"
              valor={formatarDecimal(cop.chuvaMax24hMm)}
              unidade="mm"
              atualizacao={data === '--' ? '--' : `${data} · ${hora}`}
              corFundo={corDemaisCards}
            />
            <MetricaRapida
              icone={MdTraffic}
              rotulo="Trânsito na Cidade"
              valor={cop.transitoNaCidade}
              atualizacao={data === '--' ? '--' : `${data} · ${hora}`}
              corFundo={corDemaisCards}
            />
            <MetricaRapida
              icone={MdHome}
              rotulo="Abrigos"
              valor={String(cop.abrigosAtivos)}
              unidade="Ativos"
              atualizacao={data === '--' ? '--' : `${data} · ${hora}`}
              corFundo={corDemaisCards}
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="titulo-chuvas">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="titulo-chuvas" className="titulo-secao text-xl font-bold">
            Histórico de Variação do Nível de Chuvas
          </h2>
          <div className="ml-auto flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
            {(['1', '2'] as const).map((opcao) => (
              <button
                key={opcao}
                type="button"
                aria-pressed={semestre === opcao}
                onClick={() => setSemestre(opcao)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  semestre === opcao
                    ? 'border-[#747272] bg-[#747272] text-white'
                    : 'border-[var(--cor-borda)] bg-[var(--cor-superficie)] text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]'
                }`}
              >
                {opcao}º Semestre
              </button>
            ))}
            <button
              type="button"
              onClick={baixarHistorico}
              disabled={dadosSemestre.length === 0}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-4 py-2 text-sm font-semibold text-[var(--cor-texto)] transition-colors hover:bg-[var(--cor-superficie-suave)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MdDownload className="h-5 w-5" aria-hidden="true" />
              Baixar Histórico
            </button>
          </div>
        </div>
        <p className="mt-2 text-sm text-[var(--cor-texto-suave)]">
          {dadosSemestre.length > 0
            ? `Dados disponíveis no ${semestre}º semestre. O histórico COP ainda não possui endpoint na API; os valores exibidos são mockados.`
            : `Sem dados disponíveis no ${semestre}º semestre.`}
        </p>

        <div className="card mt-4 p-4 sm:p-6">
        <div className="w-full min-w-0 pb-1">
          {dadosSemestre.length === 0 ? (
            <div className="flex h-[280px] items-center justify-center rounded-xl border border-dashed border-[var(--cor-borda)] text-center sm:h-[320px]">
              <p className="px-4 text-sm text-[var(--cor-texto-suave)]">
                Não há leituras COP disponíveis neste semestre.
              </p>
            </div>
          ) : (
            <div className="relative w-full min-w-0">
              <div className="h-[280px] sm:h-[360px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dadosSemestre}
                    margin={{ top: 36, right: 16, left: 0, bottom: 0 }}
                    barCategoryGap="20%"
                  >
                    <CartesianGrid
                      strokeDasharray="3 6"
                      vertical={false}
                      stroke="var(--cor-borda)"
                    />
                    <XAxis
                      dataKey="mes"
                      tickFormatter={(mes, indice) =>
                        MESES_CURTOS[dadosSemestre[indice]?.mesNumero ?? -1] ?? mes
                      }
                      tickLine={false}
                      axisLine={{ stroke: 'var(--cor-borda)' }}
                      tick={{ fill: 'var(--cor-texto-suave)', fontSize: 12 }}
                      interval={0}
                    />
                    <YAxis
                      width={60}
                      domain={[0, dominioChuva]}
                      ticks={Array.from(
                        { length: dominioChuva / 25 + 1 },
                        (_, indice) => indice * 25,
                      )}
                      tickLine={false}
                      axisLine={{ stroke: 'var(--cor-borda)' }}
                      tick={{ fill: 'var(--cor-texto-suave)', fontSize: 12 }}
                      tickFormatter={(valor) => `${valor} mm`}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--cor-superficie-suave)' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null
                        const ponto = payload[0]?.payload as DadoChuva | undefined
                        if (!ponto) return null
                        return (
                          <div className="rounded-lg border border-[var(--cor-borda)] bg-[var(--cor-superficie)] px-4 py-3 shadow-lg">
                            <p className="text-sm font-medium text-[var(--cor-texto-suave)]">
                              {ponto.mes}
                            </p>
                            <p className="mt-1 text-sm font-semibold text-[var(--cor-texto-forte)]">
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
                      maxBarSize={88}
                      activeBar={{ fill: 'var(--cor-barra-destaque)' }}
                      isAnimationActive={false}
                    >
                      <LabelList
                        dataKey="chuvaMm"
                        content={<RotuloBarra sufixo="mm" casasDecimais={1} />}
                      />
                      {dadosSemestre.map((ponto, indice) => (
                        <Cell
                          key={ponto.mes}
                          fill={indice === dadosSemestre.length - 1
                            ? 'var(--cor-barra-destaque)'
                            : 'var(--cor-barra-neutra)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
        </div>
      </section>
    </div>
  )
}
