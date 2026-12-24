import request from '@/config/axios'
import type { StrategyConfiguration } from './backtest'

export interface AssessmentWindow {
  experimentId: string
  validationStart: string
  validationEnd: string
}

export interface CandidateAssessment {
  ruleVersion: string
  evidenceHash: string
  datasetId: string
  parametersJson: string
  feeBps: number
  slippageBps: number
  stressFeeBps: number
  stressSlippageBps: number
  minTradesPerWindow: number
  validationDays: number
  autoApplied: false
  activationAllowed: false
  windows: AssessmentWindow[]
  rows: Array<{
    strategyVersionId: string
    configuration?: StrategyConfiguration
    rank: number
    classification: string
    positiveWindows: number
    windowCount: number
    worstBaseReturn: number
    worstStressReturn: number
    maxBaseDrawdown: number
    minWindowTrades: number
    totalTrades: number
    tradesPer30Days: number
    windows: Array<{
      experimentId: string
      baseReturn: number
      stressReturn: number
      baseDrawdown: number
      trades: number
      artifactHash: string
    }>
  }>
  limitations: string[]
}
export interface CandidateAssessmentIssue extends AssessmentWindow {
  strategyVersionId: string
  configuration?: StrategyConfiguration | null
  taskId?: string | null
  reasons: string[]
}

export const assessCandidates = (data: {
  experimentIds: string[]
  feeBps: number
  slippageBps: number
  stressFeeBps: number
  stressSlippageBps: number
}): Promise<CandidateAssessment | { issues: CandidateAssessmentIssue[] }> =>
  request.post({
    url: '/quant/backtest/strategy-experiment/assessment',
    params: { includeIssues: true },
    data
  })

export interface StrategyExperimentRequest {
  requestKey: string
  strategyVersionIds: string[]
  parameterSetId: string
  datasetId: string
  trainStart: string
  splitDate: string
  validationEnd: string
}
export interface StrategyExperiment {
  id: string
  datasetId: string
  parameterSetId: string
  trainStart: string
  splitDate: string
  validationEnd: string
  createdAt: number
}
export interface ExperimentRow {
  strategyVersionId: string
  batchId: string
  configuration?: StrategyConfiguration | null
  trainStatus: string
  validationStatus: string
  trainReturn?: number | null
  validationReturn?: number | null
  validationDrawdown?: number | null
  validationTrades?: number | null
  overfitGap?: number | null
  rank?: number | null
  researchDecision: string
  paperEligible: boolean
  paperSessionId?: string
  paperSessionStatus?: string
  paperExecutionId?: string
  paperExecutionStatus?: string
}
export interface StrategyExperimentResult extends StrategyExperiment {
  parametersJson: string
  terminal: boolean
  autoSelected: false
  rows: ExperimentRow[]
}
export const createStrategyExperiment = (data: StrategyExperimentRequest): Promise<string> =>
  request.post({ url: '/quant/backtest/strategy-experiment/create', data })
export const listStrategyExperiments = (): Promise<StrategyExperiment[]> =>
  request.get({ url: '/quant/backtest/strategy-experiment/list' })
export const getStrategyExperiment = (id: string): Promise<StrategyExperimentResult> =>
  request.get({ url: '/quant/backtest/strategy-experiment/get', params: { id } })

export interface PaperReviewRow {
  strategyVersionId: string
  batchId: string
  configuration?: StrategyConfiguration | null
  sessionId?: string
  sessionStatus?: string
  executionId?: string
  executionStatus?: string
  telemetryAvailable: boolean
  sampleState: string
  snapshotCount: number
  firstObservedAt?: number
  lastObservedAt?: number
  observedAt?: number
  realizedProfit?: number
  realizedReturnRatio?: number
  closedTrades?: number
  openPositions?: number
  openOrders?: number
  investedStake?: number
  unresolvedAlerts: number
  reconciliationStatus?: string
  unknownOrders?: number
  networkErrors?: number
  fatalErrors?: number
}
export interface PaperExperimentReview {
  experimentId: string
  startingBalance: number
  rows: PaperReviewRow[]
  generatedAt: number
  autoSelected: false
  basis: string
}
export const getPaperExperimentReview = (id: string): Promise<PaperExperimentReview> =>
  request.get({ url: '/quant/backtest/strategy-experiment/paper-review', params: { id } })

export interface CostSensitivityRow {
  strategyVersionId: string
  taskId: string
  status: string
  available: boolean
  reason?: string
  baseNetProfit?: number
  adjustedNetProfit?: number
  adjustedReturn?: number
  estimatedFees?: number
  estimatedSlippageCost?: number
  costImpact?: number
  realizedDrawdown?: number
  tradeCount?: number
}
export interface CostSensitivity {
  experimentId: string
  model: string
  feeBps: number
  slippageBps: number
  startingBalance: number
  evidenceHash: string
  autoApplied: false
  rows: CostSensitivityRow[]
}
export const getCostSensitivity = (
  id: string,
  feeBps: number,
  slippageBps: number
): Promise<CostSensitivity> =>
  request.get({
    url: '/quant/backtest/strategy-experiment/costs',
    params: { id, feeBps, slippageBps }
  })
