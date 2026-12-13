<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { Music } from 'lucide-vue-next'
import { EMOTION_MAP, getEmotionIntensityLabel } from '@/constants/weather'
import type { WeeklyStoryPoint } from '@/stores/moodStore'

echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps<{
  points: WeeklyStoryPoint[]
  surfaceTone: 'light' | 'dark'
}>()

const chartEl = ref<HTMLDivElement | null>(null)
let chartInstance: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

const recordedPoints = computed(() => props.points.filter((p) => p.record !== null))

const brightestDay = computed<WeeklyStoryPoint | null>(() => {
  if (recordedPoints.value.length === 0) return null
  return recordedPoints.value.reduce((best, curr) =>
    (curr.clarityRank ?? 0) >= (best.clarityRank ?? 0) ? curr : best
  )
})

const needsHugDay = computed<WeeklyStoryPoint | null>(() => {
  if (recordedPoints.value.length < 2) return null
  const lowest = recordedPoints.value.reduce((low, curr) =>
    (curr.clarityRank ?? 99) <= (low.clarityRank ?? 99) ? curr : low
  )
  return lowest.date === brightestDay.value?.date ? null : lowest
})

/** 纯情绪名称纵轴（彻底去物理气象化） */
const yLabels: Record<number, string> = {
  1: '⛈️ 焦虑',
  2: '🌧️ 难过',
  3: '🌫️ 疲惫',
  4: '⛅ 平静',
  5: '☀️ 开心'
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderChart() {
  if (!chartEl.value) return
  if (!chartInstance) {
    chartInstance = echarts.init(chartEl.value)
  }

  const isDark = props.surfaceTone === 'dark'
  const textColor = isDark ? '#d7e0ec' : '#3b4a5e'
  const lineColor = isDark ? '#f3b562' : '#e68a2e'
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(30, 41, 59, 0.12)'

  const seriesData = props.points.map((pt) => {
    if (!pt.record || pt.clarityRank === null) return null
    return {
      value: pt.clarityRank,
      itemStyle: {
        color: EMOTION_MAP[pt.record.emotion].color,
        borderColor: isDark ? '#0f172a' : '#ffffff',
        borderWidth: 2
      }
    }
  })

  chartInstance.setOption({
    grid: { top: 20, right: 20, bottom: 28, left: 66 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.96)',
      borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)',
      textStyle: {
        color: isDark ? '#f1f5f9' : '#1e293b',
        fontSize: 12.5
      },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params]
        const first = list[0] as { dataIndex?: number } | undefined
        const idx = first?.dataIndex ?? -1
        const pt = props.points[idx]
        if (!pt || !pt.record) {
          return `${pt?.date || ''}<br/>当天未记录情绪`
        }
        const label = getEmotionIntensityLabel(pt.record.emotion, pt.record.intensity)
        const note = pt.record.note ? escapeHtml(pt.record.note) : '（无文字备注）'
        const trackLine = pt.record.listeningTrackTitle
          ? `<div style="margin-top:4px;opacity:0.9;">🎵 当时在听：《${escapeHtml(pt.record.listeningTrackTitle)}》</div>`
          : ''
        return `<div style="max-width:240px;white-space:normal;line-height:1.55;">
          <strong>${pt.date} · ${EMOTION_MAP[pt.record.emotion].emoji} ${label}</strong><br/>
          <span style="opacity:0.85;">${note}</span>
          ${trackLine}
        </div>`
      }
    },
    xAxis: {
      type: 'category',
      data: props.points.map((p) => p.shortLabel),
      axisLine: { lineStyle: { color: gridColor } },
      axisTick: { show: false },
      axisLabel: { color: textColor, fontSize: 11.5 }
    },
    yAxis: {
      type: 'value',
      min: 1,
      max: 5,
      interval: 1,
      splitLine: { lineStyle: { color: gridColor, type: 'dashed' } },
      axisLabel: {
        color: textColor,
        fontSize: 11.5,
        formatter: (val: number) => yLabels[val] || ''
      }
    },
    series: [
      {
        type: 'line',
        smooth: 0.35,
        connectNulls: true,
        symbol: 'circle',
        symbolSize: 10,
        data: seriesData,
        lineStyle: {
          width: 3,
          color: lineColor
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: isDark ? 'rgba(243, 181, 98, 0.28)' : 'rgba(230, 138, 46, 0.24)' },
            { offset: 1, color: 'rgba(230, 138, 46, 0.01)' }
          ])
        }
      }
    ]
  })
}

onMounted(() => {
  renderChart()
  if (chartEl.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      chartInstance?.resize()
    })
    resizeObserver.observe(chartEl.value)
  }
})

watch(
  () => [props.points, props.surfaceTone],
  () => {
    renderChart()
  },
  { deep: true }
)

onUnmounted(() => {
  resizeObserver?.disconnect()
  chartInstance?.dispose()
  chartInstance = null
})
</script>

<template>
  <div class="glass-card trend-card">
    <div class="trend-head">
      <div>
        <h3 class="trend-title">近 7 天情绪变化曲线</h3>
        <p class="trend-sub">不给情绪打好坏分，只记录心情起伏、故事备注与当时在听的音乐</p>
      </div>
    </div>

    <div ref="chartEl" class="chart-canvas" />

    <!-- 让数据回到故事 -->
    <div v-if="brightestDay || needsHugDay" class="story-highlights">
      <div v-if="brightestDay && brightestDay.record" class="story-box">
        <span class="story-badge bright">
          {{ EMOTION_MAP[brightestDay.record.emotion].emoji }} 本周最明亮的一天 · {{ brightestDay.date }}
        </span>
        <p class="story-quote">
          {{ brightestDay.record.note || '这天虽然没写备注，但留下了轻盈好心情的印记。' }}
        </p>
        <span v-if="brightestDay.record.listeningTrackTitle" class="story-track">
          <Music :size="11" />
          <span>当时在听：《{{ brightestDay.record.listeningTrackTitle }}》</span>
        </span>
      </div>

      <div v-if="needsHugDay && needsHugDay.record" class="story-box">
        <span class="story-badge hug">
          {{ EMOTION_MAP[needsHugDay.record.emotion].emoji }} 本周最需要拥抱的一天 · {{ needsHugDay.date }}
        </span>
        <p class="story-quote">
          {{ needsHugDay.record.note || '谢谢当时挺过来的自己，所有低落都会慢慢过去。' }}
        </p>
        <span v-if="needsHugDay.record.listeningTrackTitle" class="story-track">
          <Music :size="11" />
          <span>当时在听：《{{ needsHugDay.record.listeningTrackTitle }}》</span>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.trend-card {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.trend-title {
  margin: 0 0 3px;
  font-size: 16.5px;
}

.trend-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.chart-canvas {
  width: 100%;
  height: 235px;
}

.story-highlights {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
}

.story-box {
  padding: 13px 15px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.story-badge {
  font-size: 12px;
  font-weight: 600;
}

.story-badge.bright {
  color: var(--accent);
}

.story-badge.hug {
  color: var(--warm-rose);
}

.story-quote {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.story-track {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--text-muted);
}
</style>
