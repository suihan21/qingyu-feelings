<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight, Music, Trash2 } from 'lucide-vue-next'
import { EMOTION_LIST, EMOTION_MAP, getEmotionIntensityLabel } from '@/constants/weather'
import type { EmotionType, MoodRecord } from '@/types/domain'

const props = defineProps<{
  recordsByDate: Record<string, MoodRecord[]>
}>()

const emit = defineEmits<{
  (e: 'deleteRecord', id: string): void
}>()

const now = new Date()
const viewYear = ref(now.getFullYear())
const viewMonth = ref(now.getMonth()) // 0-indexed
const selectedDate = ref<string | null>(null)

const weekHeaders = ['一', '二', '三', '四', '五', '六', '日']

const monthLabel = computed(() => `${viewYear.value} 年 ${viewMonth.value + 1} 月`)

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

interface CalendarCell {
  key: string
  dayNum: number | null
  dateStr: string | null
  isToday: boolean
  records: MoodRecord[]
  mainRecord: MoodRecord | null
}

const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`

const cells = computed<CalendarCell[]>(() => {
  const firstDay = new Date(viewYear.value, viewMonth.value, 1)
  const daysInMonth = new Date(viewYear.value, viewMonth.value + 1, 0).getDate()
  const startOffset = (firstDay.getDay() + 6) % 7
  const list: CalendarCell[] = []

  for (let i = 0; i < startOffset; i++) {
    list.push({
      key: `empty-${i}`,
      dayNum: null,
      dateStr: null,
      isToday: false,
      records: [],
      mainRecord: null
    })
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${viewYear.value}-${pad(viewMonth.value + 1)}-${pad(day)}`
    const recs = props.recordsByDate[dateStr] || []
    list.push({
      key: dateStr,
      dayNum: day,
      dateStr,
      isToday: dateStr === todayKey,
      records: recs,
      mainRecord: recs[0] || null
    })
  }

  return list
})

const monthStats = computed(() => {
  const counts: Record<EmotionType, number> = {
    happy: 0,
    calm: 0,
    tired: 0,
    sad: 0,
    anxious: 0
  }
  for (const cell of cells.value) {
    if (cell.mainRecord) {
      counts[cell.mainRecord.emotion] += 1
    }
  }
  return EMOTION_LIST.map((item) => ({
    ...item,
    count: counts[item.type]
  }))
})

const selectedRecords = computed(() =>
  selectedDate.value ? props.recordsByDate[selectedDate.value] || [] : []
)

function prevMonth() {
  if (viewMonth.value === 0) {
    viewMonth.value = 11
    viewYear.value -= 1
  } else {
    viewMonth.value -= 1
  }
  selectedDate.value = null
}

function nextMonth() {
  if (viewMonth.value === 11) {
    viewMonth.value = 0
    viewYear.value += 1
  } else {
    viewMonth.value += 1
  }
  selectedDate.value = null
}

function selectDay(cell: CalendarCell) {
  if (!cell.dateStr || cell.records.length === 0) return
  selectedDate.value = selectedDate.value === cell.dateStr ? null : cell.dateStr
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<template>
  <div class="glass-card calendar-card">
    <div class="cal-head">
      <div>
        <h3 class="cal-title">情绪月历</h3>
        <p class="cal-sub">每天一个情绪色点，双环代表当日多次切片；点击日期回顾心情故事与在听曲目</p>
      </div>
      <div class="month-nav">
        <button type="button" class="nav-arrow" aria-label="上个月" @click="prevMonth">
          <ChevronLeft :size="16" />
        </button>
        <span class="month-label">{{ monthLabel }}</span>
        <button type="button" class="nav-arrow" aria-label="下个月" @click="nextMonth">
          <ChevronRight :size="16" />
        </button>
      </div>
    </div>

    <div class="cal-grid">
      <span v-for="w in weekHeaders" :key="w" class="week-head">{{ w }}</span>

      <button
        v-for="cell in cells"
        :key="cell.key"
        type="button"
        class="day-cell"
        :class="{
          blank: cell.dayNum === null,
          today: cell.isToday,
          hasRecord: Boolean(cell.mainRecord),
          selected: cell.dateStr === selectedDate
        }"
        :disabled="!cell.mainRecord"
        @click="selectDay(cell)"
      >
        <span v-if="cell.dayNum !== null" class="day-num">{{ cell.dayNum }}</span>
        <span
          v-if="cell.mainRecord"
          class="mood-dot"
          :class="{ multi: cell.records.length > 1 }"
          :style="{
            backgroundColor: EMOTION_MAP[cell.mainRecord.emotion].color,
            boxShadow: `0 0 10px ${EMOTION_MAP[cell.mainRecord.emotion].color}`
          }"
          :title="EMOTION_MAP[cell.mainRecord.emotion].label"
        />
      </button>
    </div>

    <!-- 当月纯情绪图例与天数分布 -->
    <div class="legend-bar">
      <span v-for="stat in monthStats" :key="stat.type" class="legend-item">
        <i class="legend-dot" :style="{ backgroundColor: stat.color }" />
        <span>{{ stat.shortLabel }}</span>
        <strong>{{ stat.count }}天</strong>
      </span>
    </div>

    <!-- 选中日期详情 -->
    <Transition name="fade-slide">
      <div v-if="selectedDate && selectedRecords.length > 0" class="day-detail">
        <div class="detail-head">
          <strong>{{ selectedDate }} 的情绪记录</strong>
          <span>共 {{ selectedRecords.length }} 条切片</span>
        </div>
        <div class="detail-list">
          <div v-for="rec in selectedRecords" :key="rec.id" class="detail-row">
            <span class="rec-emoji">{{ EMOTION_MAP[rec.emotion].emoji }}</span>
            <div class="rec-body">
              <div class="rec-top">
                <strong>{{ getEmotionIntensityLabel(rec.emotion, rec.intensity) }}</strong>
                <span class="rec-time">{{ formatTime(rec.createdAt) }}</span>
              </div>
              <p class="rec-note">{{ rec.note || '当天没有留下文字备注，静静记下了此刻心情。' }}</p>
              <span v-if="rec.listeningTrackTitle" class="rec-track">
                <Music :size="11" />
                <span>当时在听：《{{ rec.listeningTrackTitle }}》</span>
              </span>
            </div>
            <button
              type="button"
              class="del-btn"
              title="删除该条情绪记录"
              @click="emit('deleteRecord', rec.id)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.calendar-card {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.cal-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cal-title {
  margin: 0 0 3px;
  font-size: 16.5px;
}

.cal-sub {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.month-nav {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
}

.nav-arrow {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.nav-arrow:hover {
  background: var(--pill-hover);
}

.month-label {
  font-size: 13.5px;
  font-weight: 600;
  min-width: 90px;
  text-align: center;
}

.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
}

.week-head {
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
  padding: 4px 0 6px;
}

.day-cell {
  aspect-ratio: 1 / 0.92;
  border-radius: 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  background: var(--glass-bg-subtle);
  border: 1.5px solid transparent;
  transition: transform 0.16s ease, border-color 0.2s ease, background 0.2s ease;
}

.day-cell.blank {
  background: transparent;
  cursor: default;
}

.day-cell:disabled {
  cursor: default;
}

.day-cell.hasRecord {
  cursor: pointer;
}

.day-cell.hasRecord:hover {
  transform: translateY(-2px);
  background: var(--pill-hover);
}

.day-cell.today {
  border-color: var(--accent);
}

.day-cell.selected {
  border-color: var(--text-primary);
  background: var(--pill-hover);
}

.day-num {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.mood-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.mood-dot.multi {
  outline: 2px solid var(--text-primary);
  outline-offset: 2px;
}

.legend-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 8px;
  border-top: 1px solid var(--glass-border-subtle);
  font-size: 12px;
  color: var(--text-secondary);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.day-detail {
  padding: 15px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-head {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
}

.detail-head span {
  color: var(--text-muted);
}

.detail-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.detail-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg);
}

.rec-emoji {
  font-size: 20px;
}

.rec-body {
  flex: 1;
}

.rec-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  margin-bottom: 3px;
}

.rec-time {
  font-size: 11.5px;
  color: var(--text-muted);
}

.rec-note {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary);
}

.rec-track {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 6px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 500;
}

.del-btn {
  padding: 6px;
  color: var(--text-muted);
  border-radius: 8px;
}

.del-btn:hover {
  color: var(--danger);
  background: var(--danger-soft);
}
</style>
