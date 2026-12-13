import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { BUILTIN_MUSIC_TRACKS, MOOD_PLAYLIST_MAP } from '@/constants/musicCatalog'
import type { EmotionType } from '@/types/domain'
import type { MusicTrack, PlayMode } from '@/types/music'
import { musicEngine } from '@/utils/musicEngine'
import { useUiStore } from './uiStore'

const CUSTOM_MUSIC_KEY = 'qingyu_custom_music_v1'

function loadPersistedCustomTracks(): MusicTrack[] {
  try {
    const raw = localStorage.getItem(CUSTOM_MUSIC_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as MusicTrack[]) : []
  } catch {
    return []
  }
}

function savePersistedCustomTracks(tracks: MusicTrack[]): void {
  localStorage.setItem(CUSTOM_MUSIC_KEY, JSON.stringify(tracks))
}

export const useMusicStore = defineStore('music', () => {
  const customUrlTracks = ref<MusicTrack[]>(loadPersistedCustomTracks())
  const sessionFileTracks = ref<MusicTrack[]>([])

  const currentTrackId = ref<string>(BUILTIN_MUSIC_TRACKS[3].id) // 默认对应初始平静情绪的第一首
  const activePlaylistMood = ref<EmotionType>('calm')
  const isPlaying = ref(false)
  const followMood = ref(true)
  const playMode = ref<PlayMode>('list')
  const volume = ref(0.72)
  const drawerOpen = ref(false)
  const currentTimeSec = ref(0)
  const durationSec = ref(BUILTIN_MUSIC_TRACKS[3].durationSec)

  const allTracks = computed<MusicTrack[]>(() => [
    ...sessionFileTracks.value,
    ...customUrlTracks.value,
    ...BUILTIN_MUSIC_TRACKS
  ])

  const currentTrack = computed<MusicTrack | null>(
    () => allTracks.value.find((t) => t.id === currentTrackId.value) || BUILTIN_MUSIC_TRACKS[0]
  )

  function getTracksByMood(mood: EmotionType): MusicTrack[] {
    return allTracks.value.filter((t) => t.mood === mood)
  }

  const activePlaylistTracks = computed<MusicTrack[]>(() => getTracksByMood(activePlaylistMood.value))

  // 初始化播放器回调
  musicEngine.setVolume(volume.value)
  musicEngine.setCallbacks({
    onProgress(cur, dur) {
      currentTimeSec.value = cur
      durationSec.value = dur
    },
    onEnded() {
      if (playMode.value === 'single' && currentTrack.value) {
        void playTrack(currentTrack.value.id, false, false)
      } else {
        void nextTrack()
      }
    },
    onError(msg) {
      isPlaying.value = false
      const ui = useUiStore()
      ui.showToast(msg, 'warn', 3600)
    }
  })

  async function playTrack(trackId: string, fromManualPick = false, crossfade = true) {
    const target = allTracks.value.find((t) => t.id === trackId)
    if (!target) return

    const ui = useUiStore()
    if (fromManualPick && followMood.value && target.mood !== ui.currentEmotion) {
      followMood.value = false
      ui.showToast('已切为手动选曲模式，切换情绪不会打断当前听歌', 'info', 2800)
    }

    currentTrackId.value = target.id
    activePlaylistMood.value = target.mood
    durationSec.value = target.durationSec
    currentTimeSec.value = 0

    const ok = await musicEngine.playTrack(target, crossfade)
    isPlaying.value = ok
  }

  async function togglePlay() {
    if (isPlaying.value) {
      musicEngine.pause()
      isPlaying.value = false
      return
    }
    if (currentTrack.value) {
      const ok = await musicEngine.playTrack(currentTrack.value, false)
      isPlaying.value = ok
    }
  }

  async function nextTrack() {
    const cur = currentTrack.value
    const mood = cur ? cur.mood : activePlaylistMood.value
    const list = getTracksByMood(mood)
    if (list.length === 0) return
    const idx = cur ? list.findIndex((t) => t.id === cur.id) : -1
    const next = list[(idx + 1) % list.length]
    await playTrack(next.id, false, true)
  }

  async function prevTrack() {
    const cur = currentTrack.value
    const mood = cur ? cur.mood : activePlaylistMood.value
    const list = getTracksByMood(mood)
    if (list.length === 0) return
    const idx = cur ? list.findIndex((t) => t.id === cur.id) : 0
    const prev = list[(idx - 1 + list.length) % list.length]
    await playTrack(prev.id, false, true)
  }

  /**
   * 情绪站切换情绪时调用：
   * 若「跟随当前情绪」开启，播放中会自动淡入淡出切到对应情绪歌单；未播放时静默对齐待播歌单
   */
  async function onMoodChanged(emotion: EmotionType) {
    if (!followMood.value) return
    activePlaylistMood.value = emotion
    const list = getTracksByMood(emotion)
    if (list.length === 0) return

    if (currentTrack.value?.mood === emotion) return

    const first = list[0]
    if (isPlaying.value) {
      await playTrack(first.id, false, true)
    } else {
      currentTrackId.value = first.id
      durationSec.value = first.durationSec
      currentTimeSec.value = 0
    }
  }

  async function playEmotionPlaylist(emotion: EmotionType) {
    followMood.value = true
    activePlaylistMood.value = emotion
    const list = getTracksByMood(emotion)
    if (list.length === 0) return

    if (isPlaying.value && currentTrack.value?.mood === emotion) {
      drawerOpen.value = true
      return
    }

    await playTrack(list[0].id, false, true)
    const ui = useUiStore()
    ui.showToast(`开始播放「${MOOD_PLAYLIST_MAP[emotion].shortName}」· ${list[0].title}`, 'info', 2600)
  }

  function setFollowMood(enabled: boolean) {
    followMood.value = enabled
    const ui = useUiStore()
    if (enabled) {
      ui.showToast('已开启「跟随当前情绪」，切换情绪将平滑切歌', 'info', 2400)
      void onMoodChanged(ui.currentEmotion)
    } else {
      ui.showToast('已关闭自动跟随，可自由收听任意情绪歌单', 'info', 2400)
    }
  }

  function togglePlayMode() {
    playMode.value = playMode.value === 'list' ? 'single' : 'list'
  }

  function setVolume(vol: number) {
    volume.value = Math.max(0, Math.min(1, vol))
    musicEngine.setVolume(volume.value)
  }

  function seekTo(sec: number) {
    musicEngine.seekTo(sec)
  }

  function openDrawer(mood?: EmotionType) {
    if (mood) activePlaylistMood.value = mood
    drawerOpen.value = true
  }

  function closeDrawer() {
    drawerOpen.value = false
  }

  function importLocalFiles(files: FileList | File[], mood: EmotionType): MusicTrack[] {
    const arr = Array.from(files)
    const added: MusicTrack[] = []
    for (const file of arr) {
      const objectUrl = URL.createObjectURL(file)
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 36) || '本地音频'
      const track: MusicTrack = {
        id: `local-file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        subtitle: '本地导入音频 · 本次会话可播',
        mood,
        durationSec: 180,
        sourceType: 'local_file',
        audioUrl: objectUrl,
        isCustom: true
      }
      sessionFileTracks.value.unshift(track)
      added.push(track)
    }
    if (added.length > 0) {
      activePlaylistMood.value = mood
    }
    return added
  }

  function addCustomUrlTrack(title: string, url: string, mood: EmotionType): MusicTrack {
    const cleanUrl = url.trim()
    const cleanTitle = title.trim().slice(0, 36)
    if (!cleanTitle) {
      throw new Error('请填写曲目名称')
    }
    if (!/^(https?:\/\/|\/)/i.test(cleanUrl)) {
      throw new Error('请输入以 http://、https:// 或 / 开头的有效音频链接')
    }
    const track: MusicTrack = {
      id: `custom-url-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle,
      subtitle: '自定义音频直链',
      mood,
      durationSec: 180,
      sourceType: 'audio_url',
      audioUrl: cleanUrl,
      isCustom: true
    }
    customUrlTracks.value.unshift(track)
    savePersistedCustomTracks(customUrlTracks.value)
    activePlaylistMood.value = mood
    return track
  }

  function removeCustomTrack(trackId: string) {
    const fileIdx = sessionFileTracks.value.findIndex((t) => t.id === trackId)
    if (fileIdx >= 0) {
      const [removed] = sessionFileTracks.value.splice(fileIdx, 1)
      if (removed.audioUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(removed.audioUrl)
      }
    }

    const urlIdx = customUrlTracks.value.findIndex((t) => t.id === trackId)
    if (urlIdx >= 0) {
      customUrlTracks.value.splice(urlIdx, 1)
      savePersistedCustomTracks(customUrlTracks.value)
    }

    if (currentTrackId.value === trackId) {
      musicEngine.pause()
      isPlaying.value = false
      const fallback = getTracksByMood(activePlaylistMood.value)[0] || BUILTIN_MUSIC_TRACKS[0]
      currentTrackId.value = fallback.id
      durationSec.value = fallback.durationSec
      currentTimeSec.value = 0
    }
  }

  return {
    allTracks,
    currentTrackId,
    currentTrack,
    activePlaylistMood,
    activePlaylistTracks,
    isPlaying,
    followMood,
    playMode,
    volume,
    drawerOpen,
    currentTimeSec,
    durationSec,
    getTracksByMood,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    onMoodChanged,
    playEmotionPlaylist,
    setFollowMood,
    togglePlayMode,
    setVolume,
    seekTo,
    openDrawer,
    closeDrawer,
    importLocalFiles,
    addCustomUrlTrack,
    removeCustomTrack
  }
})
