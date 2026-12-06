import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DadosJardimCard from './DadosJardimCard'
import type { JardimResponse } from '../types/jardim'

function jardimComNivel(nivelCm: number): JardimResponse {
  return {
    jardimId: 'J01',
    sensorId: 'S01',
    nivelCm,
    bateria: 90,
    ultimaLeituraEm: '2026-11-19T10:00:00Z',
    totalLeituras: 10,
    estado: 'NORMAL',
    tendencia: 'ESTAVEL',
  }
}

describe('DadosJardimCard: escala da barra de nível', () => {
  it('mostra barra parcial e sem aviso abaixo do fim da escala', () => {
    render(<DadosJardimCard jardim={jardimComNivel(30)} />)

    const barra = screen.getByRole('progressbar', { name: 'Nível de água' })
    expect(barra).toHaveAttribute('aria-valuenow', '60')
    expect(screen.getByText(/50 cm \(fim da escala\)/)).toBeInTheDocument()
    expect(screen.queryByText(/acima da escala/)).not.toBeInTheDocument()
  })

  it('no fim da escala (50 cm) a barra fica cheia, sem aviso', () => {
    render(<DadosJardimCard jardim={jardimComNivel(50)} />)

    const barra = screen.getByRole('progressbar', { name: 'Nível de água' })
    expect(barra).toHaveAttribute('aria-valuenow', '100')
    expect(screen.queryByText(/acima da escala/)).not.toBeInTheDocument()
  })

  it('acima de 50 cm (pot4 em 100 cm) a barra trava em 100% e avisa, sem falar em limite', () => {
    render(<DadosJardimCard jardim={jardimComNivel(100)} />)

    const barra = screen.getByRole('progressbar', { name: 'Nível de água' })
    expect(barra).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByText(/1,00 m\/100 cm/)).toBeInTheDocument()
    expect(screen.getByText(/acima da escala/)).toBeInTheDocument()
    expect(screen.queryByText(/\(limite\)/)).not.toBeInTheDocument()
  })
})
