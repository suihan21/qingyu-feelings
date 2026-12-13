<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { DailyOpsMetric } from '@/types/domain'

echarts.use([LineChart, BarChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer])

const props = defineProps<{
  series: DailyOpsMetric[]
  surfaceTone: 'light' | 'dark'
}>()

const trafficEl = ref<HTMLDivElement | null>(null)
const moduleEl = ref<HTMLDivElement | null>(null)

let trafficChart: echarts.ECharts | null = null
let moduleChart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

function shortDate(isoDate: string): string {
  return isoDate.slice(5)
}

function renderCharts() {
  const isDark = props.surfaceTone === 'dark'
  const textColor = isDark ? '#d7e0ec' : '#3b4a5e'
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(30, 41, 59, 0.11)'
  const tooltipBg = isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.96)'
  const tooltipBorder = isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)'
  const tooltipText = isDark ? '#f1f5f9' : '#1e293b'
  const dates = props.series.map((d) => shortDate(d.date))

  if (trafficEl.value) {
    if (!trafficChart) trafficChart = echarts.init(trafficEl.value)
    trafficChart.setOption({
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        textStyle: { color: tooltipText, fontSize: 12 }
      },
      legend: {
        top: 0,
        textStyle: { color: textColor, fontSize: 11.5 }
      },
      grid: { top: 34, right: 16, bottom: 26, left: 36 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 11 }
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: gridColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 11 }
      },
      series: [
        {
          name: '访问人数 (UV)',
          type: 'line',
          smooth: 0.35,
          symbolSize: 6,
          data: props.series.map((d) => d.visitors),
          itemStyle: { color: '#5da9c9' },
          lineStyle: { width: 2.5 }
        },
        {
          name: '活跃用户 (DAU)',
          type: 'line',
          smooth: 0.35,
          symbolSize: 6,
          data: props.series.map((d) => d.activeUsers),
          itemStyle: { color: '#f2a93b' },
          lineStyle: { width: 2.5 }
        },
        {
          name: '新增注册',
          type: 'bar',
          barMaxWidth: 16,
          data: props.series.map((d) => d.newUsers),
          itemStyle: { color: 'rgba(16, 185, 129, 0.72)', borderRadius: [4, 4, 0, 0] }
        }
      ]
    })
  }

  if (moduleEl.value) {
    if (!moduleChart) moduleChart = echarts.init(moduleEl.value)
    moduleChart.setOption({
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        textStyle: { color: tooltipText, fontSize: 12 }
      },
      legend: {
        top: 0,
        textStyle: { color: textColor, fontSize: 11.5 }
      },
      grid: { top: 34, right: 16, bottom: 26, left: 36 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: gridColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 11 }
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: gridColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 11 }
      },
      series: [
        {
          name: '情绪打卡',
          type: 'bar',
          stack: 'usage',
          barMaxWidth: 20,
          data: props.series.map((d) => d.moodCheckins),
          itemStyle: { color: '#f2a93b' }
        },
        {
          name: '树洞发布',
          type: 'bar',
          stack: 'usage',
          barMaxWidth: 20,
          data: props.series.map((d) => d.treeholePosts),
          itemStyle: { color: '#5da9c9' }
        },
        {
          name: '秘密交换',
          type: 'bar',
          stack: 'usage',
          barMaxWidth: 20,
          data: props.series.map((d) => d.secretExchanges),
          itemStyle: { color: '#e06b7f' }
        },
        {
          name: '碎纸机访问',
          type: 'bar',
          stack: 'usage',
          barMaxWidth: 20,
          data: props.series.map((d) => d.shredderVisits),
          itemStyle: { color: '#9a8fb8', borderRadius: [4, 4, 0, 0] }
        }
      ]
    })
  }
}

onMounted(() => {
  renderCharts()
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      trafficChart?.resize()
      moduleChart?.resize()
    })
    if (trafficEl.value) resizeObserver.observe(trafficEl.value)
    if (moduleEl.value) resizeObserver.observe(moduleEl.value)
  }
})

watch(
  () => [props.series, props.surfaceTone],
  () => renderCharts(),
  { deep: true }
)

onUnmounted(() => {
  resizeObserver?.disconnect()
  trafficChart?.dispose()
  moduleChart?.dispose()
  trafficChart = null
  moduleChart = null
})
</script>

<template>
  <div class="charts-grid">
    <div class="glass-card chart-box">
      <div class="chart-head">
        <h3>每日访问、活跃与新增注册</h3>
        <span>按北京时间统计 · 访客按匿名浏览器 ID 去重</span>
      </div>
      <div ref="trafficEl" class="chart-canvas" />
    </div>

    <div class="glass-card chart-box">
      <div class="chart-head">
        <h3>每日核心模块使用次数</h3>
        <span>不含种子内容 · 碎纸机仅统计页面进入次数</span>
      </div>
      <div ref="moduleEl" class="chart-canvas" />
    </div>
  </div>
</template>

<style scoped>
.charts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.chart-box {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chart-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.chart-head h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.chart-head span {
  font-size: 11.5px;
  color: var(--text-muted);
}

.chart-canvas {
  width: 100%;
  height: 235px;
}

@media (max-width: 820px) {
  .charts-grid {
    grid-template-columns: 1fr;
  }
}
</style>
