import request from '@/config/axios'

export interface BacktestRequest {
  requestKey: string
  strategyVersionId: string
  parameterSetId: string
  datasetId: string
  startDate: string
  endDate: string
  startingBalance: number
  stakeAmount: number
  fee: number
}

export interface BacktestTask {
  id: string
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
  datasetId: string
  datasetHash: string
  datasetSource: string
  exchangeName: string
  strategyHash: string
  strategyVersionId: string
  strategyName: string
  strategyConfiguration?: StrategyConfiguration | null
  engineImage: string
  engineVersion?: string
  artifactHash?: string
  createdAt: number
  errorMessage?: string
  parametersJson: string
  resultJson?: string
}

export const createBacktest = (data: BacktestRequest): Promise<string> =>
  request.post({ url: '/quant/backtest/create', data })
export const listBacktests = (): Promise<BacktestTask[]> =>
  request.get({ url: '/quant/backtest/list' })
export const getBacktest = (id: string): Promise<BacktestTask> =>
  request.get({ url: '/quant/backtest/get', params: { id } })
export interface HistoricalTrade {
  number: number
  openedAt: number
  closedAt: number
  amount: number
  openPrice: number
  closePrice: number
  openFee: number
  closeFee: number
  netProfit: number
  exitReason: string
}
export interface HistoricalReview {
  available: boolean
  reason?: string
  valuation?: string
  pair?: string
  timeframe?: string
  intervalMillis?: number
  candles: number[][]
  points: { time: number; equity: number; buyHold: number; drawdownRatio: number }[]
  trades: HistoricalTrade[]
  months: {
    month: string
    realizedNetProfit: number
    realizedReturnRatio: number
    trades: number
  }[]
  summary: {
    startingBalance: number
    netProfit: number
    finalEquity: number
    buyHoldNetProfit: number
    buyHoldReturnRatio: number
    excessReturnRatio: number
    hourCloseMaxDrawdownRatio: number
    fee: number
  }
}
export const getHistoricalReview = (id: string): Promise<HistoricalReview> =>
  request.get({ url: '/quant/backtest/review', params: { id } })
export const exportBacktestReport = (id: string, format: 'md' | 'json'): Promise<Blob> =>
  request.download({ url: '/quant/backtest/report', params: { id, format } })
export const getCapabilities = (): Promise<{
  enabled: boolean
  executionEnabled: boolean
  liveExecutionEnabled: boolean
  liveAutomationEnabled: boolean
  riskPolicyVersion: string
  snapshotRetentionDays: number
}> => request.get({ url: '/quant/backtest/capabilities' })
export interface EmaStrategyConfiguration {
  fastPeriod: number
  slowPeriod: number
  stopLossRatio: number
  takeProfitRatio: number
}
export interface BreakoutStrategyConfiguration {
  template: 'CHANNEL_BREAKOUT'
  entryPeriod: number
  exitPeriod: number
  stopLossRatio: number
  takeProfitRatio: number
}
export interface RsiStrategyConfiguration {
  template: 'RSI_REVERSION'
  rsiPeriod: number
  entryThreshold: number
  exitThreshold: number
  stopLossRatio: number
  takeProfitRatio: number
}
export interface BollingerRsiStrategyConfiguration {
  template: 'BOLLINGER_RSI'
  bandPeriod: number
  bandDeviation: number
  rsiPeriod: number
  rsiCeiling: number
  stopLossRatio: number
  takeProfitRatio: number
}
export interface EmaAdxStrategyConfiguration extends EmaStrategyConfiguration {
  template: 'EMA_ADX'
  adxPeriod: number
  adxThreshold: number
}
export const createEmaAdxVersion = (
  data: Omit<EmaAdxStrategyConfiguration, 'template'>
): Promise<string> => request.post({ url: '/quant/backtest/strategy-version/ema-adx', data })
export interface BreakoutAtrStrategyConfiguration extends Omit<
  BreakoutStrategyConfiguration,
  'template'
> {
  template: 'BREAKOUT_ATR'
  atrPeriod: number
  atrMultiplier: number
}
export const createBreakoutAtrVersion = (
  data: Omit<BreakoutAtrStrategyConfiguration, 'template'>
): Promise<string> => request.post({ url: '/quant/backtest/strategy-version/breakout-atr', data })
export type StrategyConfiguration =
  | BreakoutAtrStrategyConfiguration
  | EmaAdxStrategyConfiguration
  | EmaStrategyConfiguration
  | BreakoutStrategyConfiguration
  | RsiStrategyConfiguration
  | BollingerRsiStrategyConfiguration
export const createBollingerRsiVersion = (
  data: Omit<BollingerRsiStrategyConfiguration, 'template'>
): Promise<string> => request.post({ url: '/quant/backtest/strategy-version/bollinger-rsi', data })
export const createRsiVersion = (
  data: Omit<RsiStrategyConfiguration, 'template'>
): Promise<string> => request.post({ url: '/quant/backtest/strategy-version/rsi', data })
export const createBreakoutVersion = (
  data: Omit<BreakoutStrategyConfiguration, 'template'>
): Promise<string> => request.post({ url: '/quant/backtest/strategy-version/breakout', data })
export function strategyConfigurationLabel(config?: StrategyConfiguration | null): string {
  if (!config) return '配置待加载（以版本摘要为准）'
  const name =
    'atrPeriod' in config
      ? `突破${config.entryPeriod}/${config.exitPeriod} · ATR${config.atrPeriod}根/${config.atrMultiplier}倍 · 止损只收紧`
      : 'adxPeriod' in config
        ? `EMA${config.fastPeriod}/${config.slowPeriod} · ADX${config.adxPeriod}根/最低${config.adxThreshold}刻度`
        : 'bandPeriod' in config
          ? `布林${config.bandPeriod}根/${config.bandDeviation}倍 · RSI${config.rsiPeriod}回升且≤${config.rsiCeiling} · 回到中轨卖出`
          : 'rsiPeriod' in config
            ? `RSI${config.rsiPeriod} · 回升越过${config.entryThreshold}买入 / 越过${config.exitThreshold}卖出`
            : 'entryPeriod' in config
              ? `突破${config.entryPeriod}/${config.exitPeriod}`
              : `EMA${config.fastPeriod}/${config.slowPeriod}`
  return `${name} · ${'atrPeriod' in config ? '最大止损' : '止损'} ${(config.stopLossRatio * 100).toFixed(2)}% · 止盈 ${(config.takeProfitRatio * 100).toFixed(2)}%`
}
export const createStrategyVersion = (data: EmaStrategyConfiguration): Promise<string> =>
  request.post({ url: '/quant/backtest/strategy-version/create', data })
export interface StrategyVersion {
  id: string
  strategyId: string
  strategyName: string
  sourceHash: string
  configuration?: StrategyConfiguration | null
}
export const listStrategyVersions = (): Promise<StrategyVersion[]> =>
  request.get({ url: '/quant/backtest/strategy-versions' })
export interface ParameterSet {
  id: string
  parametersJson: string
  parametersHash: string
}
export interface BacktestComparison {
  id: string
  strategyVersionId: string
  strategyHash: string
  strategyName: string
  datasetId: string
  totalTrades: number
  netProfit: number
  returnRatio: number
  maxDrawdownRatio: number
}
export interface DatasetQuality {
  id: string
  status: 'VALID' | 'INVALID'
  exchange: string
  pair: string
  timeframe: string
  tradingMode: string
  sha256: string
  source: string
  firstTimestamp: number
  lastTimestamp: number
  candles: number
  gaps: number
  error?: string
}
export const listParameterSets = (): Promise<ParameterSet[]> =>
  request.get({ url: '/quant/backtest/parameter-sets' })
export const createParameterSet = (
  data: Pick<BacktestRequest, 'startingBalance' | 'stakeAmount' | 'fee'>
): Promise<string> => request.post({ url: '/quant/backtest/parameter-set/create', data })
export const compareBacktests = (data: string[]): Promise<BacktestComparison[]> =>
  request.post({ url: '/quant/backtest/compare', data })
export const listDatasets = (): Promise<DatasetQuality[]> =>
  request.get({ url: '/quant/backtest/datasets' })
export interface DatasetDownloadTask {
  exchange_name: 'okx' | 'binance'
  pair_name: 'BTC/USDT' | 'ETH/USDT'
  timeframe: '1h' | '4h'
  id: string
  dataset_id: string
  start_date: string
  end_date: string
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED'
  candles?: number
  dataset_hash?: string
  error_message?: string
  created_at: number
}
export const createDatasetDownload = (data: {
  requestKey: string
  datasetId: string
  startDate: string
  endDate: string
  exchange?: 'okx' | 'binance'
  pair?: 'BTC/USDT' | 'ETH/USDT'
  timeframe?: '1h' | '4h'
}): Promise<string> => request.post({ url: '/quant/backtest/dataset-download/create', data })
export const listDatasetDownloads = (): Promise<DatasetDownloadTask[]> =>
  request.get({ url: '/quant/backtest/dataset-download/list' })
export interface OptimizationBatch {
  id: string
  dataset_id: string
  train_start: string
  split_date: string
  validation_end: string
  created_at: number
}
export const createOptimization = (data: object): Promise<string> =>
  request.post({ url: '/quant/backtest/optimization/create', data })
export const listOptimizations = (): Promise<OptimizationBatch[]> =>
  request.get({ url: '/quant/backtest/optimization/list' })
interface AuditReview {
  id: string
  decision: string
  comment: string
  evidenceHash: string
  createdAt: number
}
export interface OptimizationResult extends OptimizationBatch {
  terminal: boolean
  autoSelected: false
  ranking: Array<{
    parameterSetId: string
    rank?: number
    trainStatus: string
    validationStatus: string
    trainReturn?: number
    validationReturn?: number
    overfitGap?: number
    validationDrawdown?: number
    validationTrades?: number
  }>
  researchDraft: {
    ruleVersion: string
    evidenceSha256: string
    conclusion: string
    risks: string[]
    manualChecks: string[]
    autoApplied: false
  }
  reviews: AuditReview[]
  paperAdmission: {
    mode: 'READ_ONLY'
    eligible: boolean
    activationAllowed: false
    evidenceSha256: string
    checks: Array<{ id: string; label: string; passed: boolean; evidence: string }>
    reviews: AuditReview[]
  }
}
export const getOptimization = (id: string): Promise<OptimizationResult> =>
  request.get({ url: '/quant/backtest/optimization/get', params: { id } })
export const reviewOptimization = (
  id: string,
  data: { decision: 'ACCEPTED' | 'REJECTED'; comment: string; evidenceHash: string }
): Promise<string> =>
  request.post({ url: '/quant/backtest/optimization/review', params: { id }, data })
export const reviewPaperAdmission = (
  id: string,
  data: { decision: 'READY' | 'NOT_READY'; comment: string; evidenceHash: string }
): Promise<string> =>
  request.post({ url: '/quant/backtest/optimization/admission/review', params: { id }, data })
export const exportResearchReport = (id: string): Promise<Blob> =>
  request.download({ url: '/quant/backtest/optimization/research-report', params: { id } })
export interface PaperSession {
  id: string
  batch_id: string
  parameter_set_id: string
  admission_evidence_hash: string
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'
  created_at: number
  executionEnabled: false
  activationAllowed: false
  nextAction: string
  reviews?: Array<{
    id: string
    decision: string
    comment: string
    admissionEvidenceHash: string
    createdAt: number
  }>
}
export const createPaperSession = (data: {
  batchId: string
  parameterSetId: string
}): Promise<string> => request.post({ url: '/quant/backtest/paper-session/create', data })
export const listPaperSessions = (): Promise<PaperSession[]> =>
  request.get({ url: '/quant/backtest/paper-session/list' })
export const getPaperSession = (id: string): Promise<PaperSession> =>
  request.get({ url: '/quant/backtest/paper-session/get', params: { id } })
export const reviewPaperSession = (
  id: string,
  data: { decision: 'APPROVED' | 'REJECTED'; comment: string; admissionEvidenceHash: string }
): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-session/review', params: { id }, data })
export interface PaperReadinessSnapshot {
  id: string
  manifestJson: string
  manifestHash: string
  ready: boolean
  createdAt: number
}
export const createPaperReadiness = (id: string): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-session/readiness/create', params: { id } })
export const listPaperReadiness = (id: string): Promise<PaperReadinessSnapshot[]> =>
  request.get({ url: '/quant/backtest/paper-session/readiness/list', params: { id } })
export interface PaperExecution {
  id: string
  session_id: string
  readiness_hash: string
  status: 'WAITING_ENABLE' | 'STARTING' | 'RUNNING' | 'STOP_REQUESTED' | 'STOPPED' | 'FAILED'
  container_name: string
  created_at: number
  executionEnabled: boolean
  activationAllowed: false
  containerStarted: boolean
}
export const createPaperExecution = (sessionId: string): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-execution/create', params: { sessionId } })
export const listPaperExecutions = (): Promise<PaperExecution[]> =>
  request.get({ url: '/quant/backtest/paper-execution/list' })
export const stopPaperExecution = (id: string, comment: string): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-execution/stop', params: { id }, data: { comment } })
export interface PaperCommandPreview {
  id: string
  previewJson: string
  previewHash: string
  workDirectory: string
  createdAt: number
}
export const createPaperCommandPreview = (id: string): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-execution/preview/create', params: { id } })
export const getPaperCommandPreview = (id: string): Promise<PaperCommandPreview> =>
  request.get({ url: '/quant/backtest/paper-execution/preview/get', params: { id } })
export interface PaperStartToken {
  id: string
  executionId: string
  previewHash: string
  token: string
  status: 'ISSUED'
  issuedAt: number
  expiresAt: number
  singleDisplay: true
  executionStarted: false
}
export const issuePaperStartToken = (
  id: string,
  data: { previewHash: string; confirmation: 'CONFIRM_DRY_RUN_START'; comment: string }
): Promise<PaperStartToken> =>
  request.post({ url: '/quant/backtest/paper-execution/start-token/issue', params: { id }, data })
export const startPaperExecution = (
  id: string,
  data: { previewHash: string; token: string }
): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-execution/start', params: { id }, data })
export interface PaperExecutionObservation {
  executionId: string
  status: string
  containerName: string
  executionEnabled: boolean
  preflightPassed: boolean
  checks: Array<{ id: string; passed: boolean; evidence: string }>
  logExists: boolean
  logTail: string
  logTruncated: boolean
  runtime: {
    engineRunningSeen: boolean
    runningStartedAt?: number
    lastHeartbeatAt?: number
    lastMarketDataAt?: number
    networkErrorCount: number
    fatalErrorCount: number
    soakSeconds: number
    heartbeatAgeSeconds: number
    soakPassed: boolean
    currentHealthy: boolean
  }
  portfolio: {
    available: boolean
    databasePresent: boolean
    databaseBytes: number
    initialBalance: number
    estimatedAvailableBalance: number
    openPositions: number
    closedTrades: number
    openOrders: number
    totalOrders: number
    realizedProfit: number
    investedStake: number
    latestTradeAt?: string
    latestOrderAt?: string
    latestWalletAt?: string
    walletBalance?: number
    portfolioValue?: number
    positionValue?: number
    error?: string
  }
  observedAt: number
}
export const observePaperExecution = (
  id: string,
  lines = 200
): Promise<PaperExecutionObservation> =>
  request.get({ url: '/quant/backtest/paper-execution/observation', params: { id, lines } })
export interface PaperObservationSnapshot {
  id: string
  executionStatus: string
  heartbeatAgeSeconds: number
  networkErrorCount: number
  fatalErrorCount: number
  soakSeconds: number
  soakPassed: boolean
  estimatedAvailableBalance: number
  openPositions: number
  openOrders: number
  evidenceHash: string
  observedAt: number
}
export interface PaperAlert {
  id: string
  alertType:
    | 'STALE_HEARTBEAT'
    | 'NETWORK_ERROR'
    | 'FATAL_ERROR'
    | 'PROCESS_EXITED'
    | 'RISK_LIMIT_BREACH'
    | 'ORDER_RECONCILIATION_FAILED'
  severity: 'WARN' | 'HIGH'
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'
  evidence: string
  firstObservedAt: number
  lastObservedAt: number
  acknowledgedAt?: number
  acknowledgedBy?: number
  resolvedAt?: number
  resolutionComment?: string
}
export interface PaperAlertAction {
  id: string
  alertId: string
  actionType: 'ACKNOWLEDGE' | 'RESOLVE'
  fromStatus: string
  toStatus: string
  actorId: number
  comment: string
  createdAt: number
}
export interface PaperOrder {
  id: string
  idempotencyKey: string
  sourceOrderId: string
  tradeId?: string
  pairSymbol: string
  orderSide: string
  orderType: string
  orderStatus: 'OPEN' | 'FILLED' | 'CANCELED' | 'UNKNOWN'
  price: number
  amount: number
  filled: number
  cost: number
  reconciliationStatus: 'MATCHED' | 'UNKNOWN'
  firstSeenAt: number
  lastSeenAt: number
}
export interface PaperOrderReconciliation {
  id: string
  sourceOrderCount: number
  ledgerOrderCount: number
  unknownOrderCount: number
  reconciliationStatus: 'PASSED' | 'FAILED'
  evidenceHash: string
  errorMessage?: string
  reconciledAt: number
}
export const listPaperObservationSnapshots = (id: string): Promise<PaperObservationSnapshot[]> =>
  request.get({ url: '/quant/backtest/paper-execution/observation-snapshots', params: { id } })
export const listPaperAlerts = (id: string): Promise<PaperAlert[]> =>
  request.get({ url: '/quant/backtest/paper-execution/alerts', params: { id } })
export const actPaperAlert = (
  alertId: string,
  data: { action: 'ACKNOWLEDGE' | 'RESOLVE'; comment: string }
): Promise<string> =>
  request.post({ url: '/quant/backtest/paper-execution/alert/action', params: { alertId }, data })
export const listPaperAlertActions = (id: string): Promise<PaperAlertAction[]> =>
  request.get({ url: '/quant/backtest/paper-execution/alert-actions', params: { id } })
export const listPaperOrders = (id: string): Promise<PaperOrder[]> =>
  request.get({ url: '/quant/backtest/paper-execution/orders', params: { id } })
export const listPaperOrderReconciliations = (id: string): Promise<PaperOrderReconciliation[]> =>
  request.get({ url: '/quant/backtest/paper-execution/reconciliations', params: { id } })
export interface LiveAdmissionSummary {
  id: string
  reportHash: string
  createdAt: number
  confirmationState: 'PENDING_CONFIRMATION' | 'DOUBLE_CONFIRMED'
  activationAllowed: false
}
export interface LiveAdmissionReport extends LiveAdmissionSummary {
  reportJson: string
  liveTradingAllowed: false
  confirmations: Array<{
    id: string
    actorId: number
    confirmationType: 'EVIDENCE_REVIEW' | 'KEY_BOUNDARY_REVIEW'
    confirmationPhrase: string
    comment: string
    reportHash: string
    createdAt: number
  }>
}
export const createLiveAdmission = (backtestId?: string): Promise<string> =>
  request.post({ url: '/quant/backtest/live-admission/create', params: { backtestId } })
export const listLiveAdmissions = (): Promise<LiveAdmissionSummary[]> =>
  request.get({ url: '/quant/backtest/live-admission/list' })
export const getLiveAdmission = (id: string): Promise<LiveAdmissionReport> =>
  request.get({ url: '/quant/backtest/live-admission/get', params: { id } })
export const confirmLiveAdmission = (
  id: string,
  data: {
    confirmationType: 'EVIDENCE_REVIEW' | 'KEY_BOUNDARY_REVIEW'
    confirmationPhrase: string
    comment: string
    reportHash: string
  }
): Promise<string> =>
  request.post({ url: '/quant/backtest/live-admission/confirm', params: { id }, data })
export const exportLiveAdmission = (id: string): Promise<Blob> =>
  request.download({ url: '/quant/backtest/live-admission/export', params: { id } })
export interface LiveStrategyBinding {
  strategyVersionId: string
  sourceHash: string
  configuration: StrategyConfiguration
}
export interface LiveControlPolicy {
  strategy?: LiveStrategyBinding
  id: string
  accountId: string
  selectedAccount: boolean
  admissionReportId: string
  admissionReportHash: string
  policyVersion: string
  exchangeName: string
  pairSymbol: string
  tradingMode: 'spot'
  maxOrderNotional: number
  maxDailyNotional: number
  maxTotalExposure: number
  maxOpenOrders: number
  status: 'HALTED' | 'ARMED_OFFLINE'
  createdAt: number
  updatedAt: number
  liveExecutionEnabled: boolean
  credentialProvider: 'UNCONFIGURED' | 'WINDOWS_DPAPI_FILE'
  privateApiConnected: boolean
  realOrderEndpointAvailable: boolean
  activationAllowed: boolean
  decisions?: LiveOrderDecision[]
  audits?: Array<{
    id: string
    actorId: number
    eventType: string
    fromStatus?: string
    toStatus?: string
    message: string
    createdAt: number
  }>
}
export interface LiveOrderDecision {
  id: string
  clientOrderId: string
  requestHash: string
  side: 'BUY' | 'SELL'
  orderType: 'LIMIT'
  price: number
  amount: number
  notional: number
  currentExposure: number
  dailyExecutedNotional: number
  openOrders: number
  decision: 'ALLOWED_OFFLINE' | 'REJECTED'
  reasonCode: string
  reasonMessage: string
  executed: false
  createdAt: number
}
export const createLiveControl = (reportId: string): Promise<string> =>
  request.post({ url: '/quant/backtest/live-control/create', params: { reportId } })
export const listLiveControls = (): Promise<LiveControlPolicy[]> =>
  request.get({ url: '/quant/backtest/live-control/list' })
export const getLiveControl = (id: string): Promise<LiveControlPolicy> =>
  request.get({ url: '/quant/backtest/live-control/get', params: { id } })
export const armLiveControl = (
  id: string,
  data: { confirmation: 'CONFIRM_OFFLINE_GATE_ARM'; comment: string }
): Promise<string> =>
  request.post({ url: '/quant/backtest/live-control/arm', params: { id }, data })
export const emergencyStopLiveControl = (id: string, comment: string): Promise<string> =>
  request.post({
    url: '/quant/backtest/live-control/emergency-stop',
    params: { id },
    data: { comment }
  })
export const checkLiveOrder = (
  id: string,
  data: {
    clientOrderId: string
    side: 'BUY' | 'SELL'
    orderType: 'LIMIT'
    price: number
    amount: number
    currentExposure: number
    dailyExecutedNotional: number
    openOrders: number
  }
): Promise<LiveOrderDecision> =>
  request.post({ url: '/quant/backtest/live-control/order-check', params: { id }, data })
export const getOkxPrivateReadiness = (
  id: string
): Promise<{
  credentialConfigured: boolean
  privateReadAvailable: boolean
  realOrderAvailable: false
}> => request.get({ url: '/quant/backtest/live-control/private-readiness', params: { id } })
export const verifyOkxPrivateRead = (
  id: string,
  data: {
    confirmation: 'CONFIRM_OKX_PRIVATE_READ' | 'CONFIRM_BINANCE_PRIVATE_READ'
    comment: string
  }
): Promise<{ connected: true; responseCode: '0'; dataCount: number; ordersSent: 0 }> =>
  request.post({ url: '/quant/backtest/live-control/private-read', params: { id }, data })
export interface LiveAutomationSignal {
  id: string
  candleAt: number
  signalType: 'NONE' | 'BUY' | 'SELL'
  closePrice: number
  fastEma: number
  slowEma: number
  signalHash: string
  clientOrderId?: string
  decisionId?: string
  exchangeOrderId?: string
  status: string
  message?: string
  createdAt: number
  updatedAt: number
}
export interface LiveAutomationReconciliation {
  id: string
  totalEquity: number
  btcExposure: number
  exchangeOpenOrders: number
  platformOpenOrders: number
  sessionLoss: number
  reconciliationStatus: 'PASSED' | 'MISMATCH'
  evidenceHash: string
  errorMessage?: string
  reconciledAt: number
}
export interface LiveAutomationAlert {
  id: string
  alertType: string
  severity: 'HIGH'
  status: 'OPEN' | 'RESOLVED'
  message: string
  firstSeenAt: number
  lastSeenAt: number
  resolvedAt?: number
}
export interface LiveAutomationSession {
  accountId: string
  exchangeName: string
  selectedAccount: boolean
  runConfiguration?: LiveRunBudget & {
    sessionId: string
    reportHash: string
    accountId?: string
    exchangeName?: string
  }
  strategy?: LiveStrategyBinding
  id: string
  policyId: string
  strategyName: string
  timeframe: string
  orderNotional: number
  maxSessionLoss: number
  startEquity: number
  highEquity: number
  lastEquity: number
  status: 'RUNNING' | 'STOPPED' | 'FAILED' | 'RISK_STOPPED'
  lastHeartbeatAt?: number
  lastCandleAt?: number
  stopReason?: string
  startedAt: number
  stoppedAt?: number
  updatedAt: number
  signals?: LiveAutomationSignal[]
  reconciliations?: LiveAutomationReconciliation[]
  alerts?: LiveAutomationAlert[]
}
export interface LiveExchangeOrder {
  id: string
  clientOrderId: string
  exchangeOrderId?: string
  instrumentId: string
  side: 'BUY' | 'SELL'
  price: number
  amount: number
  notional: number
  status: string
  filledAmount: number
  averagePrice?: number
  submittedAt?: number
  updatedAt: number
  cancelDeadlineAt?: number
}
export const startLiveAutomation = (
  id: string,
  data: { confirmation: 'CONFIRM_AUTO_LIVE_START'; comment: string } & Partial<LiveRunBudget>
): Promise<string> =>
  request.post({ url: '/quant/backtest/live-control/automation/start', params: { id }, data })
export const stopLiveAutomation = (sessionId: string, comment: string): Promise<string> =>
  request.post({
    url: '/quant/backtest/live-control/automation/stop',
    params: { sessionId },
    data: { comment }
  })
export const listLiveAutomations = (id: string): Promise<LiveAutomationSession[]> =>
  request.get({ url: '/quant/backtest/live-control/automation/list', params: { id } })
export const getLiveAutomation = (sessionId: string): Promise<LiveAutomationSession> =>
  request.get({ url: '/quant/backtest/live-control/automation/get', params: { sessionId } })
export interface LiveRecoveryCheck {
  checkId: string
  alertId: string
  sessionId: string
  accountId: string
  exchangeName: string
  checkedAt: number
  expiresAt: number
  evidenceHash: string
  readyForResolution: boolean
  activationAllowed: false
  checks: Array<{ id: string; passed: boolean; evidence: string }>
}
export interface LiveAlertAction {
  id: string
  alertId: string
  actorId: number
  actionType: 'CHECK' | 'RESOLVE'
  fromStatus: string
  toStatus: string
  comment?: string
  evidenceHash: string
  createdAt: number
  expiresAt?: number
}
export const checkLiveAlert = (alertId: string): Promise<LiveRecoveryCheck> =>
  request.post({ url: '/quant/backtest/live-control/automation/alert/check', params: { alertId } })
export const resolveLiveAlert = (
  alertId: string,
  data: { checkId: string; evidenceHash: string; comment: string }
): Promise<{ actionId: string; status: 'RESOLVED'; activationAllowed: false }> =>
  request.post({
    url: '/quant/backtest/live-control/automation/alert/resolve',
    params: { alertId },
    data
  })
export const listLiveAlertActions = (sessionId: string): Promise<LiveAlertAction[]> =>
  request.get({
    url: '/quant/backtest/live-control/automation/alert-actions',
    params: { sessionId }
  })
export const listLiveOrders = (id: string): Promise<LiveExchangeOrder[]> =>
  request.get({ url: '/quant/backtest/live-control/order/list', params: { id } })

export interface LiveRunBudget {
  orderNotional: number
  maxSessionLoss: number
  feeBps: number
  slippageBps: number
}
export interface LiveRunPlan {
  reportId: string
  reportHash: string
  strategy?: LiveStrategyBinding
  policyId?: string
  candidateExchange: string
  executionAccount: { id: string; exchange: string }
  preflightPerformed: boolean
  checkedAt?: number
  funds?: {
    availableUsdt: number
    availableBtc: number
    btcExposureUsdt: number
    valuationScope: string
  }
  orderPreview?: {
    side: string
    price: number
    amount: number
    notional: number
    budgetRemainder: number
  }
  accountBudget?: { dailyReservedNotional: number; dailyRemainingNotional: number }
  fundsReserved?: false
  ordersSent?: 0
  budget: LiveRunBudget
  limits: {
    maxOrderNotional: number
    maxSessionLoss: number
    maxDailyNotional: number
    maxTotalExposure: number
  }
  checks: { id: string; passed: boolean; evidence: string }[]
  readyForStartRequest: boolean
  evidenceHash: string
  costAssumptionsOnly: true
  readOnly: true
}
export const getLiveRunPlan = (reportId: string, budget?: LiveRunBudget): Promise<LiveRunPlan> =>
  request.get({ url: '/quant/backtest/live-control/run-plan', params: { reportId, ...budget } })
export const checkLiveRunFunds = (reportId: string, budget: LiveRunBudget): Promise<LiveRunPlan> =>
  request.post({
    url: '/quant/backtest/live-control/run-check',
    params: { reportId },
    data: budget
  })
