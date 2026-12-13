import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { dataAdapter } from '@/adapters'
import { formatLocalDate } from '@/adapters/local/seedData'
import { EMOTION_MAP, getEmotionIntensityLabel } from '@/constants/weather'
import type { CreateMoodPayload, MoodRecord } from '@/types/domain'
import { useAuthStore } from './authStore'
import { useUiStore } from './uiStore'

export interface WeeklyStoryPoint {
  date: string
  shortLabel: string
  record: MoodRecord | null
  clarityRank: number | null
}

export const useMoodStore = defineStore('mood', () => {
  const records = ref<MoodRecord[]>([])
  const loading = ref(false)

  const todayDate = computed(() => formatLocalDate(new Date()))

  const todayRecords = computed(() => records.value.filter((r) => r.date === todayDate.value))

  const latestToday = computed<MoodRecord | null>(() => todayRecords.value[0] || null)

  /**
   * 按日期聚合每天的情绪切片（最新一次作为主情绪）
   */
  const recordsByDate = computed<Record<string, MoodRecord[]>>(() => {
    const map: Record<string, MoodRecord[]> = {}
    for (const r of records.value) {
      if (!map[r.date]) map[r.date] = []
      map[r.date].push(r)
    }
    return map
  })

  const uniqueCheckinDays = computed(() => Object.keys(recordsByDate.value).length)

  /**
   * 最近 7 天情绪晴朗度故事序列
   */
  const weeklyStory = computed<WeeklyStoryPoint[]>(() => {
    const points: WeeklyStoryPoint[] = []
    const weekdayNames = ['日', '一', '二', '三', '四', '五', '六']

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date()
      d.setDate(d.getDate() - offset)
      const dateStr = formatLocalDate(d)
      const dayList = recordsByDate.value[dateStr] || []
      const main = dayList[0] || null
      points.push({
        date: dateStr,
        shortLabel: offset === 0 ? '今天' : `${d.getMonth() + 1}/${d.getDate()} 周${weekdayNames[d.getDay()]}`,
        record: main,
        clarityRank: main ? EMOTION_MAP[main.emotion].clarityRank : null
      })
    }
    return points
  })

  async function fetchMyMoods(syncTodayWeather = true) {
    const auth = useAuthStore()
    if (!auth.isAuthenticated) {
      records.value = []
      return
    }
    loading.value = true
    try {
      records.value = await dataAdapter.mood.listMyMoods()
      if (syncTodayWeather && latestToday.value) {
        const ui = useUiStore()
        ui.setEmotion(latestToday.value.emotion, latestToday.value.intensity)
      }
    } finally {
      loading.value = false
    }
  }

  async function recordMood(payload: CreateMoodPayload) {
    const created = await dataAdapter.mood.recordMood(payload)
    records.value = [created, ...records.value]
    return created
  }

  async function deleteMood(recordId: string) {
    await dataAdapter.mood.deleteMood(recordId)
    records.value = records.value.filter((r) => r.id !== recordId)
  }

  function clearLocalCache() {
    records.value = []
  }

  function exportPersonalJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: '晴雨间 · 个人情绪档案',
      privacyNotice: '本文件仅包含你本人的私密情绪记录，不含任何他人或社区数据。',
      totalRecords: records.value.length,
      records: records.value.map((r) => ({
        date: r.date,
        emotion: EMOTION_MAP[r.emotion].label,
        intensityLabel: getEmotionIntensityLabel(r.emotion, r.intensity),
        note: r.note,
        listeningTrack: r.listeningTrackTitle || null,
        recordedAt: r.createdAt
      }))
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `qingyu-emotion-archive-${todayDate.value}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  return {
    records,
    loading,
    todayDate,
    todayRecords,
    latestToday,
    recordsByDate,
    uniqueCheckinDays,
    weeklyStory,
    fetchMyMoods,
    recordMood,
    deleteMood,
    clearLocalCache,
    exportPersonalJson
  }
})
