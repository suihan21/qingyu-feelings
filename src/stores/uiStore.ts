import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { resolveSurfaceTone } from '@/constants/weather'
import type { EmotionType, IntensityLevel } from '@/types/domain'
import { useMusicStore } from './musicStore'

export interface ToastNotice {
  id: number
  text: string
  tone: 'info' | 'success' | 'warn'
}

export const useUiStore = defineStore('ui', () => {
  const currentEmotion = ref<EmotionType>('calm')
  const currentIntensity = ref<IntensityLevel>(2)
  const quietMode = ref(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )

  const toast = ref<ToastNotice | null>(null)
  let toastTimer: number | null = null

  const surfaceTone = computed<'light' | 'dark'>(() => resolveSurfaceTone(currentEmotion.value))

  function syncDomAttributes() {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.surface = surfaceTone.value
    document.documentElement.dataset.quiet = quietMode.value ? 'true' : 'false'
  }

  watch([surfaceTone, quietMode], syncDomAttributes, { immediate: true })

  function setEmotion(emotion: EmotionType, intensity?: IntensityLevel) {
    currentEmotion.value = emotion
    if (intensity) currentIntensity.value = intensity
    const music = useMusicStore()
    void music.onMoodChanged(emotion)
  }

  function setIntensity(intensity: IntensityLevel) {
    currentIntensity.value = intensity
  }

  function toggleQuietMode() {
    quietMode.value = !quietMode.value
    showToast(quietMode.value ? '已开启静谧模式（减缓情绪背景动效）' : '已恢复自然情绪氛围动效', 'info')
  }

  function showToast(text: string, tone: 'info' | 'success' | 'warn' = 'info', duration = 3000) {
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer)
    }
    toast.value = { id: Date.now(), text, tone }
    toastTimer = window.setTimeout(() => {
      toast.value = null
      toastTimer = null
    }, duration)
  }

  return {
    currentEmotion,
    currentIntensity,
    surfaceTone,
    quietMode,
    toast,
    setEmotion,
    setIntensity,
    toggleQuietMode,
    showToast
  }
})
