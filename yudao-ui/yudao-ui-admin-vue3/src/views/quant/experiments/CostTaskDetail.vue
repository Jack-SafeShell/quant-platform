<template>
  <p>任务编号 {{ taskId }}</p>
  <p v-if="loading" role="status">正在读取验证任务…</p>
  <el-alert v-else-if="error" :title="error" type="warning" :closable="false" show-icon />
  <template v-else-if="task">
    <p>{{ strategyConfigurationLabel(task.strategyConfiguration) }} · {{ task.datasetId }}</p>
    <el-alert
      v-if="task.status === 'FAILED'"
      title="验证失败"
      :description="task.errorMessage || '原任务没有记录失败原因。'"
      type="error"
      :closable="false"
      show-icon
    />
    <template v-else-if="task.status === 'SUCCEEDED'">
      <p>以下为原回测记录。“—”表示缺少有效数据。期末强制平仓还需核对结算时间和净收益。</p>
      <el-alert
        v-if="!trades.length"
        title="原结果中没有可核对的成交明细。"
        type="warning"
        :closable="false"
      />
      <el-table v-else :data="trades" max-height="420">
        <el-table-column type="index" width="50" />
        <el-table-column label="开仓 / 平仓时间" min-width="215">
          <template #default="{ row }">
            <div>{{ textValue(row.openedAt) }}</div>
            <div>{{ textValue(row.closedAt) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="方向 / 原状态" min-width="105">
          <template #default="{ row }">
            <div>{{ row.isShort === false ? '多头' : row.isShort === true ? '空头' : '—' }}</div>
            <div>{{ row.isOpen === false ? '已平仓' : row.isOpen === true ? '未平仓' : '—' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="数量" min-width="100">
          <template #default="{ row }">{{ value(row.amount) }}</template>
        </el-table-column>
        <el-table-column label="开仓 / 平仓价" min-width="125">
          <template #default="{ row }">
            <div>{{ value(row.open_rate) }}</div>
            <div>{{ value(row.close_rate) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="开仓 / 平仓费率" min-width="130">
          <template #default="{ row }">
            <div>{{ rate(row.fee_open) }}</div>
            <div>{{ rate(row.fee_close) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="退出原因" min-width="125">
          <template #default="{ row }">{{
            row.exitReason === 'force_exit' ? '期末强制平仓' : textValue(row.exitReason)
          }}</template>
        </el-table-column>
        <el-table-column label="净收益（USDT）" min-width="140">
          <template #default="{ row }">{{ value(row.netProfit) }}</template>
        </el-table-column>
      </el-table>
    </template>
    <p v-else>验证尚未完成。请在验证完成后点击“计算比较”。</p>
  </template>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getBacktest, strategyConfigurationLabel, type BacktestTask } from '@/api/quant/backtest'

const props = defineProps<{ taskId: string; strategyVersionId: string }>()
const task = ref<BacktestTask>()
const trades = ref<Record<string, unknown>[]>([])
const loading = ref(true)
const error = ref('')
const textValue = (s: unknown) => (typeof s === 'string' && s.trim() ? s : '—')
const value = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : '—')
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 8 })
const rate = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? percent.format(n) : '—')

onMounted(async () => {
  try {
    const detail = await getBacktest(props.taskId)
    if (detail.id !== props.taskId || detail.strategyVersionId !== props.strategyVersionId) {
      error.value = '任务与所选方案不符，请刷新实验后核对。'
      return
    }
    task.value = detail
    if (detail.status === 'SUCCEEDED' && detail.resultJson) {
      const rows: unknown = JSON.parse(detail.resultJson)?.trades
      if (Array.isArray(rows)) {
        trades.value = rows.map((row) =>
          row && typeof row === 'object' && !Array.isArray(row) ? row : {}
        )
      }
    }
  } catch (e) {
    error.value =
      e instanceof SyntaxError
        ? '原结果格式异常，无法展示成交明细。'
        : '无法读取原验证任务，请关闭后重试。'
  } finally {
    loading.value = false
  }
})
</script>
