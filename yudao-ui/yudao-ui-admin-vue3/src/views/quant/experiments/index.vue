<template>
  <HistoryGuide />
  <el-tabs v-model="historyCheckTab">
    <el-tab-pane label="换几段历史检查" name="segments"
      ><SegmentedHistoryPanel
        :versions="versions"
        :parameters="parameters"
        :datasets="datasets"
        :enabled="enabled"
    /></el-tab-pane>
    <el-tab-pane label="参数小幅变化检查" name="stability" lazy
      ><ParameterStabilityPanel
        :versions="versions"
        :parameters="parameters"
        :datasets="datasets"
        :enabled="enabled"
    /></el-tab-pane>
  </el-tabs>
  <ContentWrap title="用同一段历史比较多个策略">
    <p
      >用相同资金、费率和数据比较候选方案，查看历史赚亏与买卖记录。收益、回撤和执行表现共同决定后续选择。</p
    >
    <el-alert v-if="errorMessage" :title="errorMessage" type="error" :closable="false" />
    <el-form label-width="110px" class="mt-4" @submit.prevent="submit">
      <el-form-item label="候选方案">
        <el-select
          v-model="form.strategyVersionIds"
          multiple
          class="w-100%"
          :multiple-limit="5"
          placeholder="选择 2 至 5 个策略版本"
        >
          <el-option
            v-for="(version, index) in versions"
            :key="version.id"
            :value="version.id"
            :label="`${label(version.configuration)} · 版本 ${index + 1}`"
          />
        </el-select>
      </el-form-item>
      <el-form-item
        ><el-button
          v-hasPermi="['quant:backtest:create']"
          :loading="presetLoading"
          @click="addPresets"
          >添加三组 EMA 研究预设</el-button
        ><el-button @click="router.push('/quant/backtest')">自定义策略配置</el-button></el-form-item
      >
      <el-form-item label="资金与费率">
        <el-select
          v-model="form.parameterSetId"
          class="w-100%"
          placeholder="所有方案共用一个资金参数集"
          ><el-option v-for="p in parameters" :key="p.id" :value="p.id" :label="parameterLabel(p)"
        /></el-select>
      </el-form-item>
      <el-form-item label="行情数据"
        ><el-select v-model="form.datasetId" class="w-100%"
          ><el-option
            v-for="d in datasets.filter((d) => d.status === 'VALID')"
            :key="d.id"
            :value="d.id"
            :label="`${d.exchange.toUpperCase()} · ${d.pair} · ${d.timeframe === '4h' ? '4小时' : '1小时'} · ${new Date(d.firstTimestamp).toISOString().slice(0, 10)} 至 ${new Date(d.lastTimestamp).toISOString().slice(0, 10)}`" /></el-select
      ></el-form-item>
      <p class="text-gray-500"
        >可比较均线、突破、RSI、布林带、趋势过滤及ATR波动止损规则；每组使用同一币种与周期，策略周期按K线根数计算。预热240根：1小时10天、4小时40天。</p
      >
      <p class="text-gray-500"
        >前一段用于比较方案；后一段从切分日开始，用来检查换一段行情后是否还能保持表现。两段各至少 7
        天，结束日不计入。</p
      >
      <el-form-item label="前一段历史"
        ><el-date-picker
          v-model="trainDates"
          type="daterange"
          value-format="YYYY-MM-DD"
          start-placeholder="UTC 开始日"
          end-placeholder="切分日（不含）"
      /></el-form-item>
      <el-form-item label="后一段结束日"
        ><el-date-picker
          v-model="form.validationEnd"
          value-format="YYYY-MM-DD"
          placeholder="从训练切分日开始验证，结束日不含"
      /></el-form-item>
      <el-form-item
        ><el-button
          v-hasPermi="['quant:backtest:create']"
          type="primary"
          :loading="submitting"
          :disabled="!enabled"
          @click="submit"
          >开始比较这些策略</el-button
        ><span class="ml-3">每个方案生成训练、验证各一次回测，两段各至少 7 天。</span></el-form-item
      >
    </el-form>
  </ContentWrap>

  <ContentWrap title="我的实验（最近 50 组）">
    <el-button :loading="loading" @click="refresh">刷新</el-button>
    <el-table :data="experiments" class="mt-3">
      <el-table-column prop="datasetId" label="数据集" min-width="160" />
      <el-table-column label="前一段历史" min-width="220"
        ><template #default="s"
          >{{ s.row.trainStart }} ～ {{ s.row.splitDate }}</template
        ></el-table-column
      >
      <el-table-column label="验证区间" min-width="220"
        ><template #default="s"
          >{{ s.row.splitDate }} ～ {{ s.row.validationEnd }}</template
        ></el-table-column
      >
      <el-table-column label="创建时间" min-width="180"
        ><template #default="s">{{ time(s.row.createdAt) }}</template></el-table-column
      >
      <el-table-column label="操作" width="110"
        ><template #default="s"
          ><el-button link type="primary" @click="selectExperiment(s.row.id)"
            >查看结果</el-button
          ></template
        ></el-table-column
      >
    </el-table>
  </ContentWrap>

  <ContentWrap title="多时段候选评估">
    <p
      >选择2至4个同数据、同资金和同候选的已完成实验；验证时段不得重叠。各时段重置资金，结果不合并为组合收益。</p
    >
    <el-select
      v-model="assessmentIds"
      multiple
      :multiple-limit="4"
      class="w-100%"
      @change="clearAssessment"
    >
      <el-option
        v-for="e in experiments"
        :key="e.id"
        :value="e.id"
        :label="`${e.datasetId} · ${e.splitDate} ～ ${e.validationEnd} · ${e.id.slice(0, 8)}`"
      />
    </el-select>
    <p
      >单边手续费/每边滑点：基础10/5基点，压力20/10基点；每个验证时段至少5笔成交只是研究筛选标准。</p
    >
    <el-button
      class="mt-3"
      :loading="assessmentLoading"
      :disabled="assessmentIds.length < 2"
      @click="loadAssessment"
      >评估候选</el-button
    >
    <JsonExport
      class="mt-3"
      :data="assessment?.source"
      :filename="
        assessment && `candidate-assessment-${assessment.source.evidenceHash.slice(0, 12)}.json`
      "
      >导出评估证据</JsonExport
    >
    <el-alert
      v-if="assessmentError"
      :title="assessmentError"
      type="warning"
      :closable="false"
      class="mt-3"
    />
    <template v-if="assessmentIssues.length">
      <el-alert
        type="warning"
        :closable="false"
        class="mt-3"
        :title="`本次未生成排名，请核对以下 ${assessmentIssues.length} 项记录。`"
        description="验证区间按 UTC 计算，不含结束日。核对后请重新点击“评估候选”。"
      />
      <el-table :data="assessmentIssues">
        <el-table-column label="验证时段 / 实验" min-width="220">
          <template #default="{ row }">
            <div>{{ row.validationStart }} ～ {{ row.validationEnd }}</div>
            <el-button
              link
              type="primary"
              :disabled="loading"
              @click="openAssessmentExperiment(row, row.strategyVersionId)"
            >
              查看实验 {{ row.experimentId.slice(0, 8) }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column label="方案" min-width="235">
          <template #default="{ row }">
            <div>{{ label(row.configuration) }}</div>
            <span class="text-sm">版本 {{ row.strategyVersionId.slice(0, 8) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="需核对的原因" min-width="210">
          <template #default="{ row }">
            <div v-for="reason in row.reasons" :key="reason">{{ reason }}</div>
          </template>
        </el-table-column>
        <el-table-column label="原始记录" min-width="145">
          <template #default="{ row }">
            <el-button v-if="row.taskId" link type="primary" @click="costTask = row">
              核对验证任务
            </el-button>
            <span v-else>请查看原实验</span>
          </template>
        </el-table-column>
      </el-table>
    </template>
    <template v-else-if="assessment">
      <p>
        共 {{ assessment.source.validationDays }} 个验证日 · 证据
        {{ assessment.source.evidenceHash.slice(0, 12) }} · 仅研究建议，不更改参数或启动交易
      </p>
      <p>展开方案查看各验证时段。两档收益分别标记最低值，并列时全部标记。</p>
      <el-table :data="assessment.rows" row-key="strategyVersionId">
        <el-table-column type="expand" label="明细" width="65">
          <template #default="{ row: candidate }">
            <div class="px-4">
              <p>
                验证区间按 UTC 计算，不含结束日。收益变化为压力收益减去基础收益，单位为百分点。
              </p>
              <el-table :data="candidate.details" row-key="experimentId" size="small" stripe>
                <el-table-column label="验证区间" min-width="190">
                  <template #default="{ row }">
                    {{ row.validationStart }} ～ {{ row.validationEnd }}
                  </template>
                </el-table-column>
                <el-table-column label="基础收益" min-width="125">
                  <template #default="{ row }">
                    {{ percent(row.baseReturn) }}
                    <el-tag v-if="row.lowestBase" type="warning" size="small">最低</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="压力收益" min-width="125">
                  <template #default="{ row }">
                    {{ percent(row.stressReturn) }}
                    <el-tag v-if="row.lowestStress" type="warning" size="small">最低</el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="收益变化（百分点）" min-width="140">
                  <template #default="{ row }">{{ row.changePoints.toFixed(3) }}</template>
                </el-table-column>
                <el-table-column label="原回测最大回撤" min-width="120">
                  <template #default="{ row }">{{ percent(row.baseDrawdown) }}</template>
                </el-table-column>
                <el-table-column prop="trades" label="成交笔数" min-width="85" />
                <el-table-column label="原实验" min-width="145">
                  <template #default="{ row }">
                    <el-button
                      link
                      type="primary"
                      :disabled="loading"
                      @click="openAssessmentExperiment(row, candidate.strategyVersionId)"
                    >
                      查看实验 {{ row.experimentId.slice(0, 8) }}
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="rank" label="排序" width="65" />
        <el-table-column label="方案" min-width="220"
          ><template #default="s">{{ label(s.row.configuration) }}</template></el-table-column
        >
        <el-table-column label="评估" min-width="150"
          ><template #default="s">{{
            assessmentLabel(s.row.classification)
          }}</template></el-table-column
        >
        <el-table-column label="正收益时段" width="115"
          ><template #default="s"
            >{{ s.row.positiveWindows }}/{{ s.row.windowCount }}</template
          ></el-table-column
        >
        <el-table-column label="最差基础收益"
          ><template #default="s">{{ percent(s.row.worstBaseReturn) }}</template></el-table-column
        >
        <el-table-column label="最差压力收益"
          ><template #default="s">{{ percent(s.row.worstStressReturn) }}</template></el-table-column
        >
        <el-table-column label="原回测最大回撤"
          ><template #default="s">{{ percent(s.row.maxBaseDrawdown) }}</template></el-table-column
        >
        <el-table-column prop="minWindowTrades" label="最少时段成交" />
        <el-table-column prop="tradesPer30Days" label="成交/30日" />
      </el-table>
      <p
        v-for="limitation in assessment.source.limitations"
        :key="limitation"
        class="text-gray-500"
        >{{ limitation }}</p
      >
    </template>
  </ContentWrap>

  <ContentWrap v-if="result" title="比较历史表现与回看结论">
    <p ref="experimentSummary">
      实验 {{ result.id }} · {{ parameterSummary }} ·
      {{ result.terminal ? '全部回测结束，按验证收益排序' : '回测执行中，暂不排名' }}
    </p>
    <Echart v-if="chartRows.length" :options="comparisonOptions" :not-merge="true" height="300px" />
    <el-table :data="result.rows" row-key="strategyVersionId">
      <el-table-column prop="rank" label="排名" width="65" />
      <el-table-column label="方案" min-width="245">
        <template #default="{ row }">
          <el-tag
            v-if="row.strategyVersionId === focusedVersion"
            :type="assessment ? 'primary' : 'warning'"
            size="small"
          >
            {{ assessment ? '所选方案' : '待核对' }}
          </el-tag>
          {{ label(row.configuration) }}
        </template>
      </el-table-column>
      <el-table-column label="训练 / 验证" width="205"
        ><template #default="s"
          >{{ taskStatus(s.row.trainStatus) }} / {{ taskStatus(s.row.validationStatus) }}</template
        ></el-table-column
      >
      <el-table-column label="训练收益" width="105"
        ><template #default="s">{{ percent(s.row.trainReturn) }}</template></el-table-column
      >
      <el-table-column label="验证收益" width="105"
        ><template #default="s">{{ percent(s.row.validationReturn) }}</template></el-table-column
      >
      <el-table-column label="验证回撤" width="105"
        ><template #default="s">{{ percent(s.row.validationDrawdown) }}</template></el-table-column
      >
      <el-table-column label="收益差" width="100"
        ><template #default="s">{{ percent(s.row.overfitGap) }}</template></el-table-column
      >
      <el-table-column prop="validationTrades" label="验证成交" width="95" />
      <el-table-column label="当前阶段" min-width="160"
        ><template #default="s">{{ stage(s.row) }}</template></el-table-column
      >
      <el-table-column label="操作" width="125"
        ><template #default="s"
          ><el-button link type="primary" @click="openReview(s.row)"
            >查看回看结论</el-button
          ></template
        ></el-table-column
      >
    </el-table>
    <p class="text-gray-500"
      >历史排名用于比较过去的表现，建议再用另一段历史检查结果是否稳定。此处的收益率已计入所选费率，不能等同于未来实盘收益。</p
    >
  </ContentWrap>

  <ContentWrap v-if="result" title="费用与滑点敏感性">
    <p>按验证段的原始成交估算费用和不利滑点，开仓和平仓分别计费。1 基点等于 0.01%。</p>
    <p>“计算比较”只更新估算，不会重跑回测。导出记录保留计算时的验证状态。</p>
    <el-form :inline="true" @submit.prevent="loadCosts">
      <el-form-item label="单边手续费（基点）"
        ><el-input-number v-model="costAssumptions.feeBps" :min="0" :max="100" :precision="0"
      /></el-form-item>
      <el-form-item label="每边滑点（基点）"
        ><el-input-number v-model="costAssumptions.slippageBps" :min="0" :max="100" :precision="0"
      /></el-form-item>
      <el-button :loading="costLoading" @click="loadCosts">计算比较</el-button>
      <JsonExport :data="costs" :filename="costs && `costs-${costs.experimentId}.json`"
        >导出详细记录</JsonExport
      >
    </el-form>
    <el-alert v-if="costError" :title="costError" type="warning" :closable="false" />
    <template v-if="costs">
      <p>
        验证段 {{ result.splitDate }} ～ {{ result.validationEnd }}（UTC，结束日不含） · 手续费
        {{ costs.feeBps }} / 滑点 {{ costs.slippageBps }} 基点 · 初始
        {{ costs.startingBalance }} USDT
      </p>
      <el-table :data="costRows" row-key="strategyVersionId">
        <el-table-column label="方案" min-width="230"
          ><template #default="s">{{ label(s.row.configuration) }}</template></el-table-column
        >
        <el-table-column label="成本估算" min-width="235">
          <template #default="{ row }">
            <el-tag :type="row.feedback.type" size="small">{{ row.feedback.label }}</el-tag>
            <el-button
              v-if="row.feedback.action && row.taskId"
              class="ml-2"
              link
              type="primary"
              @click="costTask = row"
              >{{ row.feedback.action }}</el-button
            >
            <div v-if="row.feedback.hint" class="text-sm text-[var(--el-text-color-regular)]">
              {{ row.feedback.hint }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="原净收益"
          ><template #default="s">{{ money(s.row.baseNetProfit) }}</template></el-table-column
        >
        <el-table-column label="调整后净收益"
          ><template #default="s">{{ money(s.row.adjustedNetProfit) }}</template></el-table-column
        >
        <el-table-column label="调整后收益率"
          ><template #default="s">{{ percent(s.row.adjustedReturn) }}</template></el-table-column
        >
        <el-table-column label="估算手续费"
          ><template #default="s">{{ money(s.row.estimatedFees) }}</template></el-table-column
        >
        <el-table-column label="估算滑点成本"
          ><template #default="s">{{
            money(s.row.estimatedSlippageCost)
          }}</template></el-table-column
        >
        <el-table-column label="已平仓权益回撤"
          ><template #default="s">{{ percent(s.row.realizedDrawdown) }}</template></el-table-column
        >
      </el-table>
    </template>
    <p
      >已平仓权益回撤只在退出时计算，与原回测逐 K
      线回撤口径不同。费用变化可能改变入场、退出及资金可用性，此处不重跑信号或撮合，也不修改原排名、审批和运行参数。</p
    >
  </ContentWrap>

  <el-dialog
    :model-value="!!costTask"
    title="核对验证任务"
    width="min(94%, 1080px)"
    destroy-on-close
    @close="costTask = undefined"
  >
    <CostTaskDetail
      v-if="costTask"
      :key="costTask.taskId"
      :task-id="costTask.taskId"
      :strategy-version-id="costTask.strategyVersionId"
    />
  </el-dialog>

  <el-dialog v-model="reviewVisible" title="回看结论与研究笔记" width="80%">
    <template v-if="activeBatch && activeRow">
      <p>{{ label(activeRow.configuration) }} · 版本 {{ activeRow.strategyVersionId }}</p>
      <p>{{ activeBatch.researchDraft.conclusion }}</p>
      <el-alert
        v-for="risk in activeBatch.researchDraft.risks"
        :key="risk"
        :title="risk"
        type="warning"
        :closable="false"
        class="mt-2"
      />
      <p>这里记录你对历史结果的判断，保存笔记即可完成本次回看；不会创建模拟盘或运行交易。</p>
      <el-input
        v-model="reviewComment"
        class="mt-3"
        maxlength="500"
        placeholder="写下你对收益、回撤、成交次数和成本的判断"
        type="textarea"
      />
      <div class="mt-3">
        <el-button
          v-hasPermi="['quant:backtest:create']"
          type="primary"
          :disabled="!activeBatch.terminal"
          :loading="acting"
          @click="acceptResearch"
          >保存：保留这个方案</el-button
        >
        <el-button
          v-hasPermi="['quant:backtest:create']"
          type="danger"
          plain
          :disabled="!activeBatch.terminal"
          :loading="acting"
          @click="rejectReview"
          >保存：暂不采用</el-button
        >
        <el-button @click="router.push('/quant/backtest')">查看单次回看和买卖记录</el-button>
      </div>
      <el-table :data="activeBatch.reviews" class="mt-3"
        ><el-table-column label="回看判断"
          ><template #default="s">{{
            s.row.decision === 'ACCEPTED' ? '保留研究' : '暂不采用'
          }}</template></el-table-column
        ><el-table-column prop="comment" label="意见" /><el-table-column label="时间"
          ><template #default="s">{{ time(s.row.createdAt) }}</template></el-table-column
        ></el-table
      >
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import HistoryGuide from '../HistoryGuide.vue'
import CostTaskDetail from './CostTaskDetail.vue'
import JsonExport from './JsonExport.vue'
import { prepareAssessment } from './assessmentWindows'
import { computed, nextTick, onMounted, onBeforeUnmount, reactive, ref } from 'vue'
import SegmentedHistoryPanel from './SegmentedHistoryPanel.vue'
import ParameterStabilityPanel from './ParameterStabilityPanel.vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Echart } from '@/components/Echart'
import type { EChartsOption } from 'echarts'
import {
  assessCandidates,
  type AssessmentWindow,
  type CandidateAssessmentIssue,
  getCostSensitivity,
  type CostSensitivity,
  type CostSensitivityRow,
  createStrategyExperiment,
  listStrategyExperiments,
  getStrategyExperiment,
  type StrategyExperiment,
  type StrategyExperimentResult,
  type ExperimentRow
} from '@/api/quant/experiments'
import {
  getCapabilities,
  listStrategyVersions,
  listParameterSets,
  listDatasets,
  createStrategyVersion,
  getOptimization,
  reviewOptimization,
  strategyConfigurationLabel,
  type StrategyVersion,
  type ParameterSet,
  type DatasetQuality,
  type OptimizationResult
} from '@/api/quant/backtest'

defineOptions({ name: 'QuantExperiments' })
const router = useRouter()
const historyCheckTab = ref('segments')
const form = reactive({
  strategyVersionIds: [] as string[],
  parameterSetId: '',
  datasetId: '',
  validationEnd: ''
})
const trainDates = ref<string[]>([])
const versions = ref<StrategyVersion[]>([]),
  parameters = ref<ParameterSet[]>([]),
  datasets = ref<DatasetQuality[]>([])
const experiments = ref<StrategyExperiment[]>([]),
  result = ref<StrategyExperimentResult>()
const experimentSummary = ref<HTMLElement>()
const focusedVersion = ref<string>()
const assessmentIds = ref<string[]>([]),
  assessment = ref<ReturnType<typeof prepareAssessment>>()
const assessmentIssues = ref<CandidateAssessmentIssue[]>([])
let assessmentRequest = 0
const assessmentLoading = ref(false),
  assessmentError = ref('')
function assessmentLabel(value: string) {
  return (
    (
      {
        RESEARCH_CANDIDATE: '可供研究复核',
        INSUFFICIENT_TRADES: '成交样本不足',
        INCONSISTENT: '时段收益不一致',
        COST_SENSITIVE: '成本敏感'
      } as Record<string, string>
    )[value] || value
  )
}
function clearAssessment() {
  ++assessmentRequest
  focusedVersion.value = undefined
  assessment.value = undefined
  assessmentIssues.value = []
  assessmentError.value = ''
  assessmentLoading.value = false
}
async function loadAssessment() {
  if (assessmentLoading.value || assessmentIds.value.length < 2) return
  clearAssessment()
  const requestId = assessmentRequest
  const ids = [...assessmentIds.value].sort()
  assessmentLoading.value = true
  try {
    const value = await assessCandidates({
      experimentIds: ids,
      feeBps: 10,
      slippageBps: 5,
      stressFeeBps: 20,
      stressSlippageBps: 10
    })
    if (disposed || requestId !== assessmentRequest) return
    if ('issues' in value) {
      if (
        !Array.isArray(value.issues) ||
        !value.issues.length ||
        value.issues.some(
          (issue) =>
            !ids.includes(issue.experimentId) ||
            !issue.strategyVersionId ||
            !Array.isArray(issue.reasons) ||
            !issue.reasons.length
        )
      ) {
        assessmentError.value = '评估记录不完整或与所选实验不符，请刷新后重试。'
        return
      }
      assessmentIssues.value = value.issues
    } else {
      assessment.value = prepareAssessment(value, ids)
      if (!assessment.value)
        assessmentError.value = '分时段明细不完整或与所选实验不符，请重新评估。'
    }
  } catch {
    if (requestId === assessmentRequest)
      assessmentError.value = '评估失败，请检查实验是否使用相同数据、资金和方案，验证时段是否重叠。'
  } finally {
    if (requestId === assessmentRequest) assessmentLoading.value = false
  }
}
async function openAssessmentExperiment(period: AssessmentWindow, strategyVersionId: string) {
  if (loading.value) return
  const requestId = assessmentRequest
  loading.value = true
  assessmentError.value = ''
  try {
    const detail = await getStrategyExperiment(period.experimentId)
    if (disposed || requestId !== assessmentRequest) return
    if (
      detail.id !== period.experimentId ||
      detail.splitDate !== period.validationStart ||
      detail.validationEnd !== period.validationEnd ||
      !detail.rows.some((row) => row.strategyVersionId === strategyVersionId)
    ) {
      assessmentError.value = '实验与评估记录不符，请重新评估。'
      return
    }
    showExperiment(detail)
    focusedVersion.value = strategyVersionId
    await nextTick()
    experimentSummary.value?.scrollIntoView({ block: 'center' })
  } catch {
    if (requestId === assessmentRequest) assessmentError.value = '读取原实验失败，请重试。'
  } finally {
    loading.value = false
  }
}
const enabled = ref(false),
  loading = ref(false),
  submitting = ref(false),
  presetLoading = ref(false),
  acting = ref(false)
const errorMessage = ref(''),
  reviewVisible = ref(false),
  reviewComment = ref('')
const costs = ref<CostSensitivity>(),
  costTask = ref<Pick<CostSensitivityRow, 'taskId' | 'strategyVersionId'>>(),
  costLoading = ref(false),
  costError = ref('')
const costAssumptions = reactive({ feeBps: 10, slippageBps: 5 })
let costRequest = 0
function costFeedback(row: CostSensitivityRow, validationStatus?: string) {
  if (row.available) {
    return {
      type: 'success',
      label: row.tradeCount == null ? '已估算' : `已估算 · ${row.tradeCount} 笔`
    }
  }
  // 实验轮询可能比本次估算更新，只允许排队或执行中的任务推进状态。
  const pending = row.status === 'QUEUED' || row.status === 'RUNNING'
  const status =
    pending && validationStatus && validationStatus !== 'QUEUED' ? validationStatus : row.status
  if (status === 'FAILED') {
    return { type: 'danger', label: '验证失败', action: '查看失败原因' }
  }
  if (status === 'QUEUED' || status === 'RUNNING') {
    return {
      type: 'info',
      label: status === 'QUEUED' ? '验证排队中' : '验证进行中',
      hint: '验证完成后点击“计算比较”。'
    }
  }
  if (pending && status === 'SUCCEEDED') {
    return { type: 'info', label: '验证已完成', hint: '点击“计算比较”更新估算。' }
  }
  if (row.reason === 'MISSING_OR_UNSUPPORTED_TRADE_EVIDENCE') {
    return {
      type: 'warning',
      label: '成交证据不足',
      action: '核对原结果',
      hint: '请核对成交数量、价格、费率和结算记录。'
    }
  }
  return { type: 'warning', label: '暂无法估算', action: '查看验证任务' }
}
const costRows = computed(() =>
  costs.value?.rows.map((row) => {
    const strategy = result.value?.rows.find(
      (item) => item.strategyVersionId === row.strategyVersionId
    )
    return {
      ...row,
      configuration: strategy?.configuration,
      feedback: costFeedback(row, strategy?.validationStatus)
    }
  })
)
function showExperiment(detail: StrategyExperimentResult) {
  ++costRequest
  focusedVersion.value = undefined
  costs.value = undefined
  costTask.value = undefined
  costError.value = ''
  costLoading.value = false
  result.value = detail
}
function money(value?: number) {
  return value == null ? '-' : Number(value).toFixed(6)
}
async function loadCosts() {
  const id = result.value?.id
  if (!id) return
  const requestId = ++costRequest
  costLoading.value = true
  costs.value = undefined
  costError.value = ''
  try {
    const data = await getCostSensitivity(id, costAssumptions.feeBps, costAssumptions.slippageBps)
    if (data.experimentId !== id) throw new Error('成本记录与所选实验不符')
    if (!disposed && requestId === costRequest && result.value?.id === id) costs.value = data
  } catch {
    if (requestId === costRequest) costError.value = '成本比较读取失败，请重试。'
  } finally {
    if (requestId === costRequest) costLoading.value = false
  }
}
const activeBatch = ref<OptimizationResult>(),
  activeRow = ref<ExperimentRow>()
let pendingRequest: { signature: string; key: string } | undefined
let timer: number | undefined
let disposed = false
const chartRows = computed(
  () => result.value?.rows.filter((row) => row.validationReturn != null) || []
)
const comparisonOptions = computed<EChartsOption>(() => ({
  tooltip: { trigger: 'axis' },
  legend: { data: ['验证收益 %', '验证回撤 %'] },
  grid: { left: 55, right: 20, top: 40, bottom: 65 },
  xAxis: {
    type: 'category',
    data: chartRows.value.map((row) =>
      row.configuration
        ? strategyConfigurationLabel(row.configuration).split(' · ')[0]
        : row.strategyVersionId.slice(0, 8)
    )
  },
  yAxis: { type: 'value', name: '%' },
  series: [
    {
      name: '验证收益 %',
      type: 'bar',
      data: chartRows.value.map((row) => Number(row.validationReturn) * 100)
    },
    {
      name: '验证回撤 %',
      type: 'bar',
      data: chartRows.value.map((row) => Number(row.validationDrawdown) * 100)
    }
  ]
}))
const parameterSummary = computed(() => {
  try {
    const p = JSON.parse(result.value?.parametersJson || '{}')
    return `初始 ${p.startingBalance} USDT / 单笔 ${p.stakeAmount} USDT / 每次手续费 ${(Number(p.fee) * 100).toFixed(2)}%`
  } catch {
    return '资金参数待加载'
  }
})
const label = strategyConfigurationLabel
function parameterLabel(p: ParameterSet) {
  try {
    const v = JSON.parse(p.parametersJson)
    return `${v.startingBalance} USDT / 单笔 ${v.stakeAmount} / 手续费 ${(Number(v.fee) * 100).toFixed(2)}%`
  } catch {
    return p.id
  }
}
function percent(value?: number | null) {
  return value == null ? '-' : `${(Number(value) * 100).toFixed(3)}%`
}
function time(value: number) {
  return new Date(value).toLocaleString()
}
function taskStatus(status: string) {
  return (
    (
      { QUEUED: '排队中', RUNNING: '计算中', SUCCEEDED: '已完成', FAILED: '计算失败' } as Record<
        string,
        string
      >
    )[status] || status
  )
}
function stage(row: ExperimentRow) {
  if (row.validationStatus === 'FAILED') return '验证失败'
  if (row.trainStatus === 'FAILED') return '训练失败'
  if (row.trainStatus !== 'SUCCEEDED' || row.validationStatus !== 'SUCCEEDED')
    return '先等待两段历史计算完成'
  if (row.researchDecision === 'REJECTED') return '已记录：暂不采用'
  return row.researchDecision === 'ACCEPTED' ? '已记录：保留研究' : '已完成，查看回看结论'
}
async function refresh() {
  if (loading.value) return
  loading.value = true
  try {
    const list = await listStrategyExperiments()
    const detail = result.value ? await getStrategyExperiment(result.value.id) : undefined
    experiments.value = list
    if (detail && detail.id === result.value?.id) result.value = detail
    errorMessage.value = ''
  } catch {
    errorMessage.value = '工作台刷新失败；已有结果可能不是最新数据，请重试。'
  } finally {
    loading.value = false
  }
}
async function selectExperiment(id: string) {
  if (loading.value) return
  loading.value = true
  try {
    showExperiment(await getStrategyExperiment(id))
    errorMessage.value = ''
  } finally {
    loading.value = false
  }
}
async function addPresets() {
  presetLoading.value = true
  try {
    const ids: string[] = []
    for (const config of [
      { fastPeriod: 12, slowPeriod: 48, stopLossRatio: 0.015, takeProfitRatio: 0.03 },
      { fastPeriod: 20, slowPeriod: 60, stopLossRatio: 0.02, takeProfitRatio: 0.04 },
      { fastPeriod: 30, slowPeriod: 90, stopLossRatio: 0.03, takeProfitRatio: 0.06 }
    ])
      ids.push(await createStrategyVersion(config))
    versions.value = await listStrategyVersions()
    form.strategyVersionIds = ids
    ElMessage.success('三组研究版本已选中；请设置共同实验条件')
  } finally {
    presetLoading.value = false
  }
}
async function submit() {
  if (
    form.strategyVersionIds.length < 2 ||
    !form.parameterSetId ||
    !form.datasetId ||
    trainDates.value?.length !== 2 ||
    !form.validationEnd
  ) {
    ElMessage.warning('请选择至少两个策略、一组金额、历史行情及前后两段日期')
    return
  }
  const data = {
    strategyVersionIds: [...form.strategyVersionIds].sort(),
    parameterSetId: form.parameterSetId,
    datasetId: form.datasetId,
    trainStart: trainDates.value[0],
    splitDate: trainDates.value[1],
    validationEnd: form.validationEnd
  }
  const signature = JSON.stringify(data)
  if (!pendingRequest || pendingRequest.signature !== signature)
    pendingRequest = { signature, key: `experiment-${crypto.randomUUID()}` }
  submitting.value = true
  try {
    const id = await createStrategyExperiment({ ...data, requestKey: pendingRequest.key })
    showExperiment(await getStrategyExperiment(id))
    pendingRequest = undefined
    await refresh()
    ElMessage.success('比较任务已开始，请在下方查看结果')
  } finally {
    submitting.value = false
  }
}
async function openReview(row: ExperimentRow) {
  activeBatch.value = await getOptimization(row.batchId)
  activeRow.value = row
  reviewComment.value = ''
  reviewVisible.value = true
}
async function acceptResearch() {
  const batch = activeBatch.value,
    comment = reviewComment.value.trim()
  if (!batch || !batch.terminal || !comment) {
    ElMessage.warning('请写下你的回看结论')
    return
  }
  acting.value = true
  try {
    await reviewOptimization(batch.id, {
      decision: 'ACCEPTED',
      comment,
      evidenceHash: batch.researchDraft.evidenceSha256
    })
    activeBatch.value = await getOptimization(batch.id)
    await refresh()
    ElMessage.success('回看结论已保存，没有启动模拟盘或交易')
  } finally {
    acting.value = false
  }
}
async function rejectReview() {
  if (!activeBatch.value || !reviewComment.value.trim()) {
    ElMessage.warning('请填写拒绝原因')
    return
  }
  acting.value = true
  try {
    await reviewOptimization(activeBatch.value.id, {
      decision: 'REJECTED',
      comment: reviewComment.value.trim(),
      evidenceHash: activeBatch.value.researchDraft.evidenceSha256
    })
    activeBatch.value = await getOptimization(activeBatch.value.id)
    await refresh()
    ElMessage.success('研究拒绝意见已保存')
  } finally {
    acting.value = false
  }
}
onMounted(async () => {
  try {
    const [caps, v, p, d] = await Promise.all([
      getCapabilities(),
      listStrategyVersions(),
      listParameterSets(),
      listDatasets()
    ])
    enabled.value = caps.enabled
    versions.value = v
    parameters.value = p
    datasets.value = d
    form.parameterSetId = p[0]?.id || ''
    await refresh()
    if (!disposed && experiments.value[0]) await selectExperiment(experiments.value[0].id)
    if (!disposed) timer = window.setInterval(refresh, 15000)
  } catch {
    errorMessage.value = '工作台加载失败，请确认新增接口已部署后刷新。'
  }
})
onBeforeUnmount(() => {
  disposed = true
  if (timer) window.clearInterval(timer)
})
</script>
