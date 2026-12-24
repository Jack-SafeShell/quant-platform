import assert from 'node:assert/strict'
import test from 'node:test'
import { prepareAssessment } from '../src/views/quant/experiments/assessmentWindows.ts'

const periods = [
  { experimentId: 'b', validationStart: '2026-06-01', validationEnd: '2026-07-01' },
  { experimentId: 'a', validationStart: '2026-05-01', validationEnd: '2026-06-01' }
]

function assessment() {
  return {
    windows: structuredClone(periods),
    evidenceHash: 'example',
    rows: [
      {
        strategyVersionId: 'v1',
        windowCount: 2,
        worstBaseReturn: 0.01,
        worstStressReturn: -0.01,
        maxBaseDrawdown: 0.05,
        minWindowTrades: 5,
        totalTrades: 17,
        windows: [
          { experimentId: 'a', baseReturn: 0.01, stressReturn: 0, baseDrawdown: 0.03, trades: 5 },
          {
            experimentId: 'b',
            baseReturn: 0.02,
            stressReturn: -0.01,
            baseDrawdown: 0.05,
            trades: 12
          }
        ]
      },
      {
        strategyVersionId: 'v2',
        windowCount: 2,
        worstBaseReturn: 0,
        worstStressReturn: 0,
        maxBaseDrawdown: 0,
        minWindowTrades: 0,
        totalTrades: 0,
        windows: ['b', 'a'].map((experimentId) => ({
          experimentId,
          baseReturn: 0,
          stressReturn: 0,
          baseDrawdown: 0,
          trades: 0
        }))
      }
    ]
  }
}

test('按实验编号关联时段，保留原始导出和候选顺序', () => {
  const source = assessment()
  const snapshot = structuredClone(source)
  const view = prepareAssessment(source, ['b', 'a'])
  assert.deepEqual(view.source, snapshot)
  assert.deepEqual(source, snapshot)
  assert.deepEqual(
    view.rows.map((row) => row.strategyVersionId),
    ['v1', 'v2']
  )
  const [a, b] = view.rows[0].details
  assert.equal(a.validationStart, '2026-05-01')
  assert.equal(a.trades, 5)
  assert.equal(b.validationStart, '2026-06-01')
  assert.equal(b.baseDrawdown, 0.05)
  assert.equal(b.trades, 12)
  assert.equal(b.changePoints, -3)
  assert.deepEqual(
    [a.lowestBase, a.lowestStress, b.lowestBase, b.lowestStress],
    [true, false, false, true]
  )
})

test('零成交保留为零，并列最低时全部标记', () => {
  const { rows } = prepareAssessment(assessment(), ['a', 'b'])
  assert.equal(rows[1].details.length, 2)
  for (const item of rows[1].details) {
    assert.equal(item.trades, 0)
    assert.equal(item.changePoints, 0)
    assert.ok(item.lowestBase && item.lowestStress)
  }
})

test('原始精度区分显示时相同的收益', () => {
  const source = assessment()
  source.rows[0].windows[1].baseReturn = 0.0100001
  const { rows } = prepareAssessment(source, ['a', 'b'])
  assert.equal(rows[0].details[1].lowestBase, false)
})

test('拒绝缺失、重复、跨实验或与汇总不符的明细', () => {
  assert.equal(prepareAssessment(assessment(), ['a', 'other']), undefined)
  for (const change of [
    (s) => s.windows.pop(),
    (s) => (s.windows[1].validationEnd = '2026-06-02'),
    (s) => (s.windows[0].experimentId = 'a'),
    (s) => (s.rows[1].strategyVersionId = 'v1'),
    (s) => s.rows[1].windows.pop(),
    (s) => (s.rows[1].windows[0].experimentId = 'a'),
    (s) => (s.rows[1].windows[0].experimentId = 'other'),
    (s) => (s.rows[1].windows[0].trades = null),
    (s) => (s.rows[0].windows[0].baseDrawdown = -1),
    (s) => (s.rows[0].windows[0].stressReturn = NaN),
    (s) => (s.rows[0].worstBaseReturn = -1),
    (s) => (s.rows[0].maxBaseDrawdown = 0.06),
    (s) => (s.rows[0].totalTrades = 50)
  ]) {
    const source = assessment()
    change(source)
    assert.equal(prepareAssessment(source, ['a', 'b']), undefined, change.toString())
  }
})
