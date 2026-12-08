import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import IconeMaterial from './components/IconeMaterial'
import Navbar from './components/Navbar'
import type { AbaPainel, TipoPainel } from './components/Navbar'
import StatusCard from './components/StatusCard'
import DadosJardimCard from './components/DadosJardimCard'
import HistoricoChart from './components/HistoricoChart'
import PainelCOP from './components/PainelCOP'
import RedeJardins from './components/RedeJardins'
import { useJardimData } from './hooks/useJardimData'
import {
  JARDINS_MONITORADOS,
  useJardinsRede,
  type JardimMonitoradoId,
} from './hooks/useJardinsRede'

const JARDINS_DISPONIVEIS = JARDINS_MONITORADOS
const CHAVE_TEMA = 'jardim-sentinela-tema'
const ABAS_INICIAIS: AbaPainel[] = [
  { id: 'jardim', tipo: 'jardim', rotulo: 'Painel Jardim Sentinela', inicial: true },
  { id: 'cop', tipo: 'cop', rotulo: 'Painel COP', inicial: true },
]

type JardimId = JardimMonitoradoId

function lerTemaInicial(): boolean {
  if (typeof window === 'undefined') {
    return false
  }

  const salvo = window.localStorage.getItem(CHAVE_TEMA)
  if (salvo === 'escuro') {
    return true
  }
  if (salvo === 'claro') {
    return false
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function StatusConexao({
  conectado,
  verificando,
}: {
  conectado: boolean
  verificando: boolean
}) {
  const rotulo = verificando
    ? 'Verificando conexão…'
    : conectado
      ? 'Conectado à API Java'
      : 'API indisponível'

  const cor = verificando
    ? 'text-[var(--cor-texto-suave)] dark:text-white/80'
    : conectado
      ? 'text-[#006083] dark:text-white'
      : 'text-[#9a3412] dark:text-[#ffd0c2]'

  return (
    <span
      className={`inline-flex items-center gap-2 text-xs font-medium ${cor}`}
      title={
        conectado
          ? 'Os dados exibidos vêm da API Java do Jardim Sentinela.'
          : 'A API não respondeu; os dados de jardins não puderam ser atualizados.'
      }
    >
      <span className="h-2 w-2 rounded-full bg-current" aria-hidden="true" />
      {rotulo}
    </span>
  )
}

function App() {
  const [temaEscuro, setTemaEscuro] = useState<boolean>(lerTemaInicial)
  const [abas, setAbas] = useState<AbaPainel[]>(ABAS_INICIAIS)
  const [abaAtivaId, setAbaAtivaId] = useState('jardim')
  const [jardinsPorAba, setJardinsPorAba] = useState<Record<string, JardimId>>({
    jardim: 'J01',
  })
  const [busca, setBusca] = useState('')
  const [buscaAberta, setBuscaAberta] = useState(false)
  const areaBuscaRef = useRef<HTMLDivElement>(null)
  const contadorPainelRef = useRef(0)
  const jardimSelecionado = jardinsPorAba[abaAtivaId] ?? 'J01'

  const {
    jardim,
    historico,
    alerta,
    cop,
    loading,
    erroJardim,
    erroHistorico,
    semLeituras,
    refetch,
  } = useJardimData(jardimSelecionado, {
    intervaloPollingMs: 5000,
    limiteHistorico: 1000,
  })

  const {
    itens: itensRede,
    loading: loadingRede,
    error: errorRede,
    refetch: refetchRede,
  } = useJardinsRede(JARDINS_MONITORADOS, {
    intervaloPollingMs: 5000,
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', temaEscuro)
    window.localStorage.setItem(CHAVE_TEMA, temaEscuro ? 'escuro' : 'claro')
  }, [temaEscuro])

  useEffect(() => {
    function aoClicarFora(evento: MouseEvent) {
      if (!areaBuscaRef.current?.contains(evento.target as Node)) {
        setBuscaAberta(false)
      }
    }

    document.addEventListener('mousedown', aoClicarFora)
    return () => document.removeEventListener('mousedown', aoClicarFora)
  }, [])

  const jardinsFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    if (!termo) {
      return [...JARDINS_DISPONIVEIS]
    }
    return JARDINS_DISPONIVEIS.filter((id) => id.toLowerCase().includes(termo))
  }, [busca])

  const verificandoConexao = !jardim && (loading || loadingRede)
  const conectado = !erroJardim && !errorRede && !verificandoConexao

  function selecionarJardim(id: JardimId) {
    setJardinsPorAba((atuais) => ({ ...atuais, [abaAtivaId]: id }))
    setBusca('')
    setBuscaAberta(false)
  }

  function aoTeclarNaBusca(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Escape') {
      setBuscaAberta(false)
      return
    }

    if (evento.key === 'Enter') {
      evento.preventDefault()
      const primeiro = jardinsFiltrados[0]
      if (primeiro) {
        selecionarJardim(primeiro)
      }
    }
  }

  function trocarAba(id: string) {
    const aba = abas.find((item) => item.id === id)
    if (aba?.tipo === 'jardim') {
      setJardinsPorAba((atuais) =>
        atuais[id] ? atuais : { ...atuais, [id]: jardimSelecionado },
      )
    }
    setAbaAtivaId(id)
    setBuscaAberta(false)
  }

  function adicionarPainel(tipo: TipoPainel) {
    contadorPainelRef.current += 1
    const rotuloBase = tipo === 'jardim' ? 'Painel Jardim Sentinela' : 'Painel COP'
    const rotulosExistentes = new Set(
      abas.filter((aba) => aba.tipo === tipo).map((aba) => aba.rotulo),
    )
    let rotulo = rotuloBase
    if (rotulosExistentes.has(rotuloBase)) {
      let sufixo = 2
      while (rotulosExistentes.has(`${rotuloBase} ${sufixo}`)) {
        sufixo += 1
      }
      rotulo = `${rotuloBase} ${sufixo}`
    }
    const novaAba: AbaPainel = {
      id: `${tipo}-extra-${contadorPainelRef.current}`,
      tipo,
      rotulo,
      inicial: false,
    }
    setAbas((atuais) => [...atuais, novaAba])
    if (tipo === 'jardim') {
      setJardinsPorAba((atuais) => ({
        ...atuais,
        [novaAba.id]: jardimSelecionado,
      }))
    }
    setAbaAtivaId(novaAba.id)
  }

  function removerPainel(id: string) {
    const removidas = abas.filter((aba) => aba.id !== id)
    setAbas(removidas)
    setJardinsPorAba((atuais) => {
      const proximas = { ...atuais }
      delete proximas[id]
      return proximas
    })
    if (abaAtivaId === id) {
      setAbaAtivaId(removidas[removidas.length - 1]?.id ?? 'jardim')
    }
  }

  const painelAtivo = abas.find((aba) => aba.id === abaAtivaId) ?? ABAS_INICIAIS[0]

  return (
    <div className="min-h-screen bg-[var(--cor-fundo)]">
      <Navbar
        temaEscuro={temaEscuro}
        onDefinirTema={setTemaEscuro}
        abas={abas}
        abaAtivaId={abaAtivaId}
        onMudarAba={trocarAba}
        onAdicionarPainel={adicionarPainel}
        onRemoverPainel={removerPainel}
      />

      <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {painelAtivo.tipo === 'jardim' ? (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-4">
              <h1 className="titulo-secao text-2xl font-bold tracking-tight sm:text-3xl">
                Monitoramento Jardim Sentinela
              </h1>

              <label className="inline-flex items-center gap-2 rounded-full bg-[var(--cor-pill-fundo)] py-2 pl-2 pr-4 text-[var(--cor-pill-texto)]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--cor-pill-circulo)] text-[var(--cor-pill-circulo-icone)]">
                  <IconeMaterial nome="tune" tamanho={16} />
                </span>
                <span className="text-sm">Selecione o Jardim</span>
                <span className="relative inline-flex items-center">
                  <select
                    value={jardimSelecionado}
                    onChange={(evento) =>
                      selecionarJardim(evento.target.value as JardimId)
                    }
                    className="cursor-pointer appearance-none bg-transparent pr-5 text-sm font-semibold text-[var(--cor-pill-texto)] focus:outline-none"
                  >
                    {JARDINS_DISPONIVEIS.map((id) => (
                      <option key={id} value={id}>
                        {id}
                      </option>
                    ))}
                  </select>
                  <IconeMaterial
                    nome="keyboard_arrow_down"
                    tamanho={20}
                    className="pointer-events-none absolute right-0"
                  />
                </span>
              </label>

              <div className="sm:ml-auto">
                <StatusConexao conectado={conectado} verificando={verificandoConexao} />
              </div>
            </div>

            <section
              className="card mb-6 p-4 sm:p-6"
              aria-label="Sinalização do Jardim Sentinela"
            >
              <div className="relative w-full max-w-xl" ref={areaBuscaRef}>
                <IconeMaterial
                  nome="search"
                  tamanho={16}
                  className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--cor-texto-suave)]"
                />
                <input
                  type="text"
                  role="combobox"
                  aria-label="Busca Rápida por Jardins"
                  aria-expanded={buscaAberta}
                  aria-controls="lista-sugestoes-jardins"
                  aria-autocomplete="list"
                  autoComplete="off"
                  placeholder="Busca Rápida por Jardins"
                  value={busca}
                  onChange={(evento) => {
                    setBusca(evento.target.value)
                    setBuscaAberta(true)
                  }}
                  onFocus={() => setBuscaAberta(true)}
                  onKeyDown={aoTeclarNaBusca}
                  className="h-11 w-full rounded-full border border-[var(--cor-borda-busca)] bg-[var(--cor-superficie)] pl-10 pr-10 text-sm text-[var(--cor-texto)] placeholder:text-[var(--cor-texto-suave)] focus:border-[var(--cor-foco)]"
                />
                {busca && (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={() => {
                      setBusca('')
                      setBuscaAberta(false)
                    }}
                    className="absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[var(--cor-texto-suave)] hover:bg-[var(--cor-superficie-suave)] hover:text-[var(--cor-texto)]"
                  >
                    <IconeMaterial nome="close" tamanho={16} />
                  </button>
                )}

                {buscaAberta && (
                  <ul
                    id="lista-sugestoes-jardins"
                    role="listbox"
                    aria-label="Jardins disponíveis"
                    className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-xl border border-[var(--cor-borda)] bg-[var(--cor-superficie)] p-1 shadow-lg"
                  >
                    {jardinsFiltrados.length > 0 ? (
                      jardinsFiltrados.map((id) => {
                        const ativo = id === jardimSelecionado
                        return (
                          <li
                            key={id}
                            role="option"
                            aria-selected={ativo}
                            tabIndex={-1}
                            onMouseDown={(evento) => {
                              evento.preventDefault()
                              selecionarJardim(id)
                            }}
                            className={`cursor-pointer rounded-lg px-3 py-2 text-sm transition-colors ${
                              ativo
                                ? 'bg-[var(--cor-superficie-suave)] font-semibold text-[var(--cor-texto-forte)]'
                                : 'text-[var(--cor-texto)] hover:bg-[var(--cor-superficie-suave)]'
                            }`}
                          >
                            Jardim {id}
                          </li>
                        )
                      })
                    ) : (
                      <li className="px-3 py-2 text-sm text-[var(--cor-texto-suave)]">
                        Nenhum jardim encontrado.
                      </li>
                    )}
                  </ul>
                )}
              </div>

              <div className="mt-5 border-t border-[var(--cor-borda)] pt-5">
                <StatusCard
                  jardimId={jardimSelecionado}
                  jardim={jardim}
                  alerta={alerta}
                  loading={loading && !jardim}
                  erro={erroJardim}
                  semLeituras={semLeituras}
                  onTentarNovamente={() => void refetch()}
                />
              </div>
            </section>

            <DadosJardimCard
              jardim={jardim}
              loading={loading && !jardim}
              className="mb-6"
            />

            <RedeJardins
              itens={itensRede}
              loading={loadingRede}
              error={errorRede}
              jardimSelecionado={jardimSelecionado}
              onSelecionar={selecionarJardim}
              onTentarNovamente={() => {
                void refetchRede()
                void refetch()
              }}
              className="mb-6"
            />

            <HistoricoChart
              key={jardimSelecionado}
              jardimId={jardimSelecionado}
              historico={historico}
              loading={loading && historico.length === 0}
              error={erroHistorico}
              onTentarNovamente={() => void refetch()}
              className="mb-6"
            />

          </>
        ) : (
          <PainelCOP cop={cop} />
        )}
      </main>
    </div>
  )
}

export default App
