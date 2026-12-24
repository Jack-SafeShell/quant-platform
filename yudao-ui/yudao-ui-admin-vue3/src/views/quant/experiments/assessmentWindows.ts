import type { AssessmentWindow, CandidateAssessment } from '@/api/quant/experiments'

type Candidate = CandidateAssessment['rows'][number]
type Detail = AssessmentWindow &
  Candidate['windows'][number] & {
    changePoints: number
    lowestBase: boolean
    lowestStress: boolean
  }

// 仅为展示关联日期和指标。原始评估保持原顺序和字段，供证据导出。
export function prepareAssessment(source: CandidateAssessment, selectedIds: string[]) {
  const { windows, rows } = source
  if (
    !source.evidenceHash ||
    !Array.isArray(windows) ||
    windows.length !== selectedIds.length ||
    new Set(windows.map((w) => w?.experimentId)).size !== selectedIds.length ||
    windows.some(
      (w) =>
        !selectedIds.includes(w?.experimentId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(w.validationStart) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(w.validationEnd) ||
        w.validationStart >= w.validationEnd
    ) ||
    !Array.isArray(rows) ||
    !rows.length ||
    new Set(rows.map((row) => row?.strategyVersionId)).size !== rows.length
  )
    return

  const periods = [...windows].sort((a, b) => a.validationStart.localeCompare(b.validationStart))
  if (periods.some((w, i) => i > 0 && w.validationStart < periods[i - 1].validationEnd)) return
  const candidates: Array<Candidate & { details: Detail[] }> = []
  for (const row of rows) {
    if (
      !row?.strategyVersionId ||
      row.windowCount !== periods.length ||
      !Array.isArray(row.windows) ||
      row.windows.length !== periods.length
    )
      return
    const byExperiment = new Map(row.windows.map((item) => [item?.experimentId, item]))
    const details: Detail[] = []
    for (const period of periods) {
      const item = byExperiment.get(period.experimentId)
      if (
        !item ||
        !Number.isFinite(item.baseReturn) ||
        !Number.isFinite(item.stressReturn) ||
        !Number.isFinite(item.baseDrawdown) ||
        item.baseDrawdown < 0 ||
        !Number.isSafeInteger(item.trades) ||
        item.trades < 0
      )
        return
      details.push({
        ...item,
        ...period,
        changePoints: (item.stressReturn - item.baseReturn) * 100,
        lowestBase: item.baseReturn === row.worstBaseReturn,
        lowestStress: item.stressReturn === row.worstStressReturn
      })
    }
    if (
      Math.min(...details.map((d) => d.baseReturn)) !== row.worstBaseReturn ||
      Math.min(...details.map((d) => d.stressReturn)) !== row.worstStressReturn ||
      Math.max(...details.map((d) => d.baseDrawdown)) !== row.maxBaseDrawdown ||
      Math.min(...details.map((d) => d.trades)) !== row.minWindowTrades ||
      details.reduce((total, d) => total + d.trades, 0) !== row.totalTrades
    )
      return
    candidates.push({ ...row, details })
  }
  return { source, rows: candidates }
}
