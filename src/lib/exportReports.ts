import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'
import { formatCurrency, formatDate } from '@/lib/formatters'
import type { ReportFilters, ReportSummary } from '@/services/reportsService'
import {
  CAMPAIGN_STATUS_LABELS,
  EXPENSE_CATEGORY_LABELS,
  PARTNERSHIP_LABELS,
  PAYMENT_STATUS_LABELS,
} from '@/types/database'

export function exportReportToPDF(params: {
  summary: ReportSummary
  filters: ReportFilters
  brandNameLabel: string
  creatorName: string
}) {
  const { summary, filters, brandNameLabel, creatorName } = params
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

  // Cabeçalho elegante CREORA
  doc.setFillColor(128, 99, 168) // #8063A8
  doc.rect(0, 0, 210, 28, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text('creora.', 14, 15)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text('Relatório Gerencial UGC', 14, 22)
  doc.text(`Criadora: ${creatorName}`, 196, 14, { align: 'right' })
  doc.text(
    `Período: ${formatDate(filters.startDate)} a ${formatDate(filters.endDate)}`,
    196,
    20,
    { align: 'right' }
  )

  doc.setTextColor(48, 43, 53)
  doc.setFontSize(9)
  doc.text(
    `Filtros: Marca = ${brandNameLabel}  |  Parceria = ${
      filters.partnershipType === 'all'
        ? 'Todas'
        : PARTNERSHIP_LABELS[filters.partnershipType]
    }`,
    14,
    36
  )

  // Tabela de Indicadores Gerais
  autoTable(doc, {
    startY: 42,
    head: [['Indicador', 'Valor']],
    body: [
      ['Faturamento recebido no período', formatCurrency(summary.totalRevenueReceived)],
      ['Despesas no período', formatCurrency(summary.totalExpenses)],
      ['Resultado operacional', formatCurrency(summary.operatingResult)],
      ['Permutas estimadas (separado do caixa)', formatCurrency(summary.totalBarterEstimated)],
      ['Campanhas concluídas', String(summary.completedCampaignsCount)],
      ['Vídeos produzidos', String(summary.videosProducedCount)],
      [
        'Entregas dentro do prazo',
        summary.onTimeRatePercent !== null
          ? `${summary.onTimeRatePercent}% (${summary.deliveriesOnTimeCount}/${summary.deliveriesEvaluatedCount})`
          : 'Sem entregas avaliadas',
      ],
      ['Ticket médio por campanha', formatCurrency(summary.averageTicketPerCampaign)],
    ],
    headStyles: { fillColor: [128, 99, 168], textColor: 255 },
    alternateRowStyles: { fillColor: [250, 248, 245] },
    styles: { fontSize: 9, cellPadding: 3 },
  })

  // Faturamento por marca
  const lastY1 = (doc as unknown as { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY ?? 110

  if (summary.revenueByBrand.length > 0) {
    autoTable(doc, {
      startY: lastY1 + 8,
      head: [['Faturamento por Marca', 'Total Recebido']],
      body: summary.revenueByBrand.map((b) => [b.name, formatCurrency(b.total)]),
      headStyles: { fillColor: [185, 164, 214], textColor: [48, 43, 53] },
      styles: { fontSize: 9, cellPadding: 2.8 },
    })
  }

  // Campanhas do período
  const lastY2 = (doc as unknown as { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY ?? lastY1 + 30

  if (summary.filteredCampaigns.length > 0) {
    autoTable(doc, {
      startY: lastY2 + 8,
      head: [['Campanha', 'Marca', 'Parceria', 'Status', 'Cachê', 'Permuta']],
      body: summary.filteredCampaigns.map((c) => [
        c.name,
        c.brands?.name ?? '—',
        PARTNERSHIP_LABELS[c.partnership_type],
        CAMPAIGN_STATUS_LABELS[c.status],
        formatCurrency(c.agreed_amount),
        formatCurrency(c.barter_value),
      ]),
      headStyles: { fillColor: [128, 99, 168], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 2.5 },
    })
  }

  doc.save(`creora-relatorio-${filters.startDate}-a-${filters.endDate}.pdf`)
}

export function exportReportToExcel(params: {
  summary: ReportSummary
  filters: ReportFilters
}) {
  const { summary, filters } = params
  const workbook = XLSX.utils.book_new()

  // Aba 1: Resumo
  const resumoRows = [
    ['Indicador', 'Valor'],
    ['Período Início', formatDate(filters.startDate)],
    ['Período Fim', formatDate(filters.endDate)],
    ['Faturamento Recebido (R$)', summary.totalRevenueReceived],
    ['Despesas (R$)', summary.totalExpenses],
    ['Resultado Operacional (R$)', summary.operatingResult],
    ['Permutas Estimadas Separadas (R$)', summary.totalBarterEstimated],
    ['Campanhas Concluídas', summary.completedCampaignsCount],
    ['Vídeos Produzidos', summary.videosProducedCount],
    [
      'Entregas no Prazo (%)',
      summary.onTimeRatePercent !== null ? summary.onTimeRatePercent : 'N/A',
    ],
    ['Ticket Médio por Campanha (R$)', Number(summary.averageTicketPerCampaign.toFixed(2))],
  ]
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(resumoRows),
    'Resumo'
  )

  // Aba 2: Faturamento Mensal e por Marca
  const marcaRows = [
    ['Marca', 'Total Recebido (R$)'],
    ...summary.revenueByBrand.map((b) => [b.name, b.total]),
    [],
    ['Mês', 'Recebido (R$)'],
    ...summary.revenueByMonth.map((m) => [m.monthLabel, m.total]),
    [],
    ['Tipo de Parceria', 'Recebido (R$)'],
    ...summary.revenueByPartnership.map((p) => [p.name, p.total]),
  ]
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(marcaRows),
    'Receita Consolidada'
  )

  // Aba 3: Campanhas
  const campRows = [
    ['Campanha', 'Marca', 'Parceria', 'Status', 'Início', 'Prazo', 'Valor (R$)', 'Permuta (R$)'],
    ...summary.filteredCampaigns.map((c) => [
      c.name,
      c.brands?.name ?? '',
      PARTNERSHIP_LABELS[c.partnership_type],
      CAMPAIGN_STATUS_LABELS[c.status],
      c.start_date ?? '',
      c.due_date ?? '',
      Number(c.agreed_amount),
      Number(c.barter_value),
    ]),
  ]
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(campRows),
    'Campanhas'
  )

  // Aba 4: Receitas e Despesas
  const finRows = [
    ['Tipo', 'Descrição', 'Marca / Categoria', 'Data', 'Status', 'Valor (R$)', 'Recebido (R$)'],
    ...summary.filteredPayments.map((p) => [
      'Receita',
      p.description,
      p.brands?.name ?? 'Sem marca',
      p.received_date ?? p.expected_date,
      PAYMENT_STATUS_LABELS[p.status],
      Number(p.amount),
      Number(p.amount_received),
    ]),
    ...summary.filteredExpenses.map((e) => [
      'Despesa',
      e.description,
      EXPENSE_CATEGORY_LABELS[e.category],
      e.expense_date,
      'Pago',
      Number(e.amount),
      0,
    ]),
  ]
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet(finRows),
    'Financeiro'
  )

  XLSX.writeFile(
    workbook,
    `creora-relatorio-${filters.startDate}-a-${filters.endDate}.xlsx`
  )
}
