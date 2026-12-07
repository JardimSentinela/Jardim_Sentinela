import { MdCalendarToday, MdSchedule } from 'react-icons/md'
import IndicadorTendencia from './IndicadorTendencia'
import {
  CORES_ESTADO,
  ESTADOS_TOTEM_JARDIM,
  formatarDataHora,
} from '../types/jardim'
import type { InformacoesAlerta, JardimResponse } from '../types/jardim'

interface StatusCardProps {
  jardimId: string
  jardim: JardimResponse | null
  alerta: InformacoesAlerta | null
  loading?: boolean
  className?: string
  /** Falha ao carregar o estado atual; com dados anteriores, vira aviso de defasagem. */
  erro?: Error | null
  /** 404 do detalhe e do histórico: jardim cadastrado, mas ainda sem leitura. */
  semLeituras?: boolean
  onTentarNovamente?: () => void
}

function StatusSkeleton() {
  return (
    <div className="flex min-h-[320px] flex-col gap-6" aria-hidden="true">
      <div className="flex items-center justify-between gap-4">
        <div className="h-7 w-28 animate-pulse rounded-lg bg-[var(--cor-superficie-forte)]" />
        <div className="h-4 w-52 animate-pulse rounded-full bg-[var(--cor-superficie-forte)]" />
      </div>
      <div className="flex gap-6">
        <div className="h-40 w-14 animate-pulse rounded-lg bg-[var(--cor-superficie-forte)]" />
        <div className="flex-1 space-y-4 pt-2">
          <div className="h-9 w-3/4 animate-pulse rounded-lg bg-[var(--cor-superficie-forte)]" />
          <div className="h-5 w-1/2 animate-pulse rounded-full bg-[var(--cor-superficie-forte)]" />
          <div className="h-16 w-full animate-pulse rounded-lg bg-[var(--cor-superficie-forte)]" />
        </div>
      </div>
    </div>
  )
}

export default function StatusCard({
  jardimId,
  jardim,
  alerta,
  loading = false,
  className = '',
  erro = null,
  semLeituras = false,
  onTentarNovamente,
}: StatusCardProps) {
  if (loading) {
    return <StatusSkeleton />
  }

  if (!jardim || !alerta) {
    if (erro && !semLeituras) {
      return (
        <section
          role="region"
          aria-label="Jardim indisponível"
          className={`flex min-h-[280px] flex-col rounded-2xl p-4 text-white sm:p-6 ${className}`}
          style={{ backgroundColor: '#504E4E' }}
        >
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/30 pb-4">
            <h2 className="text-xl font-bold text-white">Jardim {jardimId}</h2>
            <p className="text-sm font-medium text-white/90">
              Conexão com o totem indisponível
            </p>
          </header>

          <div className="mt-6 flex flex-1 items-start gap-4 sm:mt-8 sm:gap-5">
            <div
              className="flex h-fit shrink-0 flex-col items-center gap-4 rounded-lg border border-[#B2B1B1] bg-white px-3 py-4 sm:px-4"
              role="img"
              aria-label="Semáforo do totem sem comunicação, com todas as luzes apagadas."
            >
              {[0, 1, 2, 3].map((luz) => (
                <span
                  key={luz}
                  className="h-8 w-8 rounded-full border border-[#808080] bg-[#D9D9D9] sm:h-10 sm:w-10"
                />
              ))}
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="text-xl font-bold leading-tight text-white sm:text-2xl">
                Estado Atual: Equipamento sem Comunicação
              </h3>
              <p className="mt-3 text-base font-semibold text-white/95">
                Não foi possível estabelecer conexão com o totem do jardim selecionado.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-white/85">
                Sensor do totem físico do Jardim Sentinela incapaz de detectar níveis de água no momento.
              </p>
              {onTentarNovamente && (
                <button
                  type="button"
                  onClick={onTentarNovamente}
                  className="mt-5 rounded-full border border-white/70 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10"
                >
                  Tentar novamente
                </button>
              )}
            </div>
          </div>
        </section>
      )
    }

    const titulo = semLeituras ? 'Sem leituras recebidas' : 'Jardim indisponível'
    const descricao = semLeituras
      ? 'Este jardim ainda não enviou leituras para a API.'
      : 'Não foi possível carregar o estado atual deste jardim.'

    return (
      <section
        aria-labelledby="titulo-status-jardim"
        className={`flex min-h-[280px] flex-col items-center justify-center gap-4 p-4 text-center sm:p-6 ${className}`}
      >
        <h2 id="titulo-status-jardim" className="text-xl font-bold">
          {titulo}
        </h2>
        <p className="max-w-xs text-sm text-[var(--cor-texto-suave)]">
          {descricao}
        </p>
        {onTentarNovamente && (
          <button
            type="button"
            onClick={onTentarNovamente}
            className="rounded-full border border-[var(--cor-borda)] px-4 py-2 text-sm font-medium hover:bg-[var(--cor-superficie-suave)]"
          >
            Tentar novamente
          </button>
        )}
      </section>
    )
  }

  const { data, hora } = formatarDataHora(jardim.ultimaLeituraEm ?? '')

  return (
    <section
      className={`flex h-full flex-col rounded-2xl p-4 sm:p-6 ${className}`}
      style={{ backgroundColor: alerta.cor, color: alerta.corTexto }}
      aria-labelledby="titulo-status-jardim"
    >
      <p className="text-sm font-semibold uppercase tracking-[0.08em] opacity-80">
        Sinalização do Jardim · Totem
      </p>

      <header className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="flex flex-wrap items-center gap-3">
          <h2
            id="titulo-status-jardim"
            className="shrink-0 whitespace-nowrap text-2xl font-bold leading-tight"
            style={{ color: alerta.corTexto }}
          >
            Jardim {jardim.jardimId}
          </h2>
          <span
            className="rounded-full border border-[var(--cor-borda)] px-3 py-1 text-sm font-bold"
            style={{ backgroundColor: alerta.cor, color: alerta.corTexto }}
          >
            {alerta.titulo}
          </span>
        </div>
        <p className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 text-sm opacity-90 lg:justify-end lg:text-right">
          <span>Informação atualizada em:</span>
          <span className="inline-flex items-center gap-2">
            <MdCalendarToday className="h-4 w-4" aria-hidden="true" />
            Data {data}
          </span>
          <span className="inline-flex items-center gap-2">
            <MdSchedule className="h-4 w-4" aria-hidden="true" />
            Hora {hora}
          </span>
        </p>
      </header>

      <div className="mt-6 flex flex-1 items-start gap-4 sm:mt-8 sm:gap-8">
        <div
          className="flex h-fit w-fit shrink-0 flex-col items-center gap-4 rounded-lg border bg-white px-4 py-4"
          style={{ borderColor: 'var(--cor-borda-forte)' }}
          role="img"
          aria-label={`Estado do jardim: ${alerta.titulo}. Totem com as luzes de cima para baixo: Alagado, Transbordando, Enchendo e Normal.`}
        >
          {ESTADOS_TOTEM_JARDIM.map((nivel) => {
            const ativo = nivel === alerta.nivel
            return (
              <span
                key={nivel}
                className="h-5 w-5 rounded-full"
                style={{
                  backgroundColor: ativo ? CORES_ESTADO[nivel] : '#D9D9D9',
                }}
              />
            )
          })}
        </div>

        <div className="min-w-0 flex-1 sm:pt-1">
          <h3
            className="text-2xl font-bold leading-tight sm:text-[32px]"
            style={{ color: alerta.corTexto }}
          >
            Estado Atual: {alerta.titulo}
          </h3>
          <p className="mt-2 text-base font-semibold opacity-90">
            Estado de alerta — {alerta.subtitulo}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-medium">
            <span className="opacity-80">Tendência:</span>
            <IndicadorTendencia tendencia={jardim.tendencia} />
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed opacity-90">
            {alerta.descricao}
          </p>
        </div>
      </div>

      {erro && (
        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-medium opacity-90">
          <span>Última atualização falhou; exibindo o dado anterior.</span>
          {onTentarNovamente && (
            <button
              type="button"
              onClick={onTentarNovamente}
              className="rounded-full border border-current px-3 py-1 font-semibold hover:bg-black/5"
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}
    </section>
  )
}
