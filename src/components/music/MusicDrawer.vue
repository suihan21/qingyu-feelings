<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Link2,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X
} from 'lucide-vue-next'
import { MOOD_PLAYLIST_MAP, MOOD_PLAYLISTS } from '@/constants/musicCatalog'
import { EMOTION_LIST, EMOTION_MAP } from '@/constants/weather'
import { useMusicStore } from '@/stores/musicStore'
import { useUiStore } from '@/stores/uiStore'
import type { EmotionType } from '@/types/domain'

const music = useMusicStore()
const ui = useUiStore()

const showAddPanel = ref(false)
const addMode = ref<'local' | 'url'>('local')
const targetMood = ref<EmotionType>(music.activePlaylistMood)
const urlTitle = ref('')
const urlInput = ref('')
const addError = ref('')
const fileInputEl = ref<HTMLInputElement | null>(null)

watch(
  () => music.activePlaylistMood,
  (m) => {
    targetMood.value = m
  }
)

const currentPlaylistMeta = computed(() => MOOD_PLAYLIST_MAP[music.activePlaylistMood])

const playingColor = computed(() =>
  music.currentTrack ? EMOTION_MAP[music.currentTrack.mood].color : '#5DA9C9'
)

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function handleSeek(event: Event) {
  const val = Number((event.target as HTMLInputElement).value)
  music.seekTo(val)
}

function handleVolume(event: Event) {
  const val = Number((event.target as HTMLInputElement).value)
  music.setVolume(val)
}

function triggerFileSelect() {
  fileInputEl.value?.click()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return
  const added = music.importLocalFiles(input.files, targetMood.value)
  input.value = ''
  if (added.length > 0) {
    ui.showToast(
      `已导入 ${added.length} 首本地音频至「${MOOD_PLAYLIST_MAP[targetMood.value].shortName}」`,
      'success'
    )
    await music.playTrack(added[0].id, true)
    showAddPanel.value = false
  }
}

function handleAddUrl() {
  addError.value = ''
  try {
    const created = music.addCustomUrlTrack(urlTitle.value, urlInput.value, targetMood.value)
    urlTitle.value = ''
    urlInput.value = ''
    showAddPanel.value = false
    ui.showToast(`已将《${created.title}》加入「${MOOD_PLAYLIST_MAP[targetMood.value].shortName}」`, 'success')
  } catch (err) {
    addError.value = err instanceof Error ? err.message : '添加失败'
  }
}

function handleRemoveCustom(id: string, title: string) {
  music.removeCustomTrack(id)
  ui.showToast(`已从歌单移除《${title}》`, 'info', 2200)
}

function sourceLabel(type: string): string {
  if (type === 'local_file') return '本地导入'
  if (type === 'audio_url') return '音频直链'
  return '内置原声'
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-slide">
      <div
        v-if="music.drawerOpen"
        class="drawer-mask"
        role="dialog"
        aria-modal="true"
        aria-label="情绪分类音乐歌单"
        @click.self="music.closeDrawer()"
      >
        <aside class="glass-card-strong music-drawer" :style="{ '--playing-accent': playingColor }">
          <!-- 顶部标题栏 -->
          <div class="drawer-head">
            <div class="head-title-wrap">
              <Music :size="18" class="head-icon" />
              <div>
                <h2 class="serif-title">情绪分类歌单</h2>
                <p class="head-sub">跨页持续播放 · 按 5 类情绪分类陪伴</p>
              </div>
            </div>
            <button type="button" class="close-btn" aria-label="关闭音乐抽屉" @click="music.closeDrawer()">
              <X :size="18" />
            </button>
          </div>

          <!-- 正在播放主控卡片 -->
          <div v-if="music.currentTrack" class="now-playing-card">
            <div class="np-top">
              <div class="np-info">
                <span class="np-mood-chip">
                  {{ EMOTION_MAP[music.currentTrack.mood].emoji }}
                  {{ MOOD_PLAYLIST_MAP[music.currentTrack.mood].shortName }}
                </span>
                <strong class="np-title">{{ music.currentTrack.title }}</strong>
                <span class="np-sub">{{ music.currentTrack.subtitle }}</span>
              </div>
              <span class="source-pill">{{ sourceLabel(music.currentTrack.sourceType) }}</span>
            </div>

            <!-- 进度条 -->
            <div class="progress-wrap">
              <input
                type="range"
                min="0"
                :max="Math.max(1, Math.floor(music.durationSec))"
                :value="Math.floor(music.currentTimeSec)"
                class="range-slider"
                aria-label="播放进度"
                @input="handleSeek"
              />
              <div class="time-row">
                <span>{{ formatTime(music.currentTimeSec) }}</span>
                <span>{{ formatTime(music.durationSec) }}</span>
              </div>
            </div>

            <!-- 播放控制 + 音量 -->
            <div class="transport-row">
              <button
                type="button"
                class="icon-ctl"
                :title="music.playMode === 'single' ? '单曲循环' : '歌单列表循环'"
                @click="music.togglePlayMode()"
              >
                <Repeat1 v-if="music.playMode === 'single'" :size="16" />
                <Repeat v-else :size="16" />
              </button>

              <div class="center-ctls">
                <button type="button" class="icon-ctl" aria-label="上一首" @click="music.prevTrack()">
                  <SkipBack :size="18" />
                </button>
                <button
                  type="button"
                  class="play-circle"
                  :aria-label="music.isPlaying ? '暂停' : '播放'"
                  @click="music.togglePlay()"
                >
                  <Pause v-if="music.isPlaying" :size="20" />
                  <Play v-else :size="20" />
                </button>
                <button type="button" class="icon-ctl" aria-label="下一首" @click="music.nextTrack()">
                  <SkipForward :size="18" />
                </button>
              </div>

              <div class="volume-wrap">
                <Volume2 :size="15" />
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  :value="music.volume"
                  class="vol-slider"
                  aria-label="音量"
                  @input="handleVolume"
                />
              </div>
            </div>

            <!-- 跟随情绪开关 -->
            <label class="follow-row">
              <div class="follow-copy">
                <strong>
                  <Sparkles :size="13" />
                  <span>跟随当前情绪自动切歌</span>
                </strong>
                <span>切换情绪时柔和淡入对应歌单；手动选其他情绪曲目会自动暂停跟随</span>
              </div>
              <input
                type="checkbox"
                class="follow-checkbox"
                :checked="music.followMood"
                @change="music.setFollowMood(($event.target as HTMLInputElement).checked)"
              />
            </label>
          </div>

          <!-- 5 类情绪分类 Tabs -->
          <div class="mood-tabs" role="tablist" aria-label="按情绪浏览歌单">
            <button
              v-for="item in MOOD_PLAYLISTS"
              :key="item.mood"
              type="button"
              role="tab"
              :aria-selected="music.activePlaylistMood === item.mood"
              class="mood-tab"
              :class="{ active: music.activePlaylistMood === item.mood }"
              @click="music.activePlaylistMood = item.mood"
            >
              <span>{{ EMOTION_MAP[item.mood].emoji }}</span>
              <span>{{ EMOTION_MAP[item.mood].shortLabel }}</span>
            </button>
          </div>

          <!-- 当前分类介绍 + 添加自有音乐按钮 -->
          <div class="playlist-head">
            <div>
              <strong class="pl-name">{{ currentPlaylistMeta.name }}</strong>
              <p class="pl-tagline">{{ currentPlaylistMeta.tagline }}</p>
            </div>
            <button
              type="button"
              class="btn-ghost add-toggle-btn"
              @click="showAddPanel = !showAddPanel"
            >
              <Plus :size="14" />
              <span>添加音乐</span>
            </button>
          </div>

          <!-- 添加自有音乐折叠面板（支持本地 MP3 与音频直链） -->
          <Transition name="fade-slide">
            <div v-if="showAddPanel" class="add-panel">
              <div class="add-mode-tabs">
                <button
                  type="button"
                  class="mode-btn"
                  :class="{ active: addMode === 'local' }"
                  @click="addMode = 'local'"
                >
                  <Upload :size="13" />
                  <span>导入本地音频</span>
                </button>
                <button
                  type="button"
                  class="mode-btn"
                  :class="{ active: addMode === 'url' }"
                  @click="addMode = 'url'"
                >
                  <Link2 :size="13" />
                  <span>粘贴音频直链</span>
                </button>
              </div>

              <label class="field-row">
                <span>归属情绪分类</span>
                <select v-model="targetMood" class="mood-select">
                  <option v-for="emo in EMOTION_LIST" :key="emo.type" :value="emo.type">
                    {{ emo.emoji }} {{ emo.label }}
                  </option>
                </select>
              </label>

              <div v-if="addMode === 'local'" class="local-upload-box">
                <input
                  ref="fileInputEl"
                  type="file"
                  accept="audio/*"
                  multiple
                  class="hidden-input"
                  @change="handleFileChange"
                />
                <button type="button" class="btn-primary upload-btn" @click="triggerFileSelect">
                  <Upload :size="15" />
                  <span>选择本地 MP3 / WAV / OGG 文件</span>
                </button>
                <p class="upload-tip">
                  支持多选，导入后立即可播（本地文件仅在本次页面会话有效；如需长期托管，也可把音频放到 <code>public/music/</code> 目录）。
                </p>
              </div>

              <div v-else class="url-form">
                <input
                  v-model="urlTitle"
                  type="text"
                  maxlength="36"
                  placeholder="曲目名称（如：夜色钢琴曲）"
                  class="drawer-input"
                />
                <input
                  v-model="urlInput"
                  type="url"
                  placeholder="音频直链（https://...mp3 或 /music/xxx.mp3）"
                  class="drawer-input"
                />
                <p v-if="addError" class="add-error">{{ addError }}</p>
                <button type="button" class="btn-primary" @click="handleAddUrl">
                  添加到「{{ MOOD_PLAYLIST_MAP[targetMood].shortName }}」
                </button>
              </div>
            </div>
          </Transition>

          <!-- 曲目列表 -->
          <div class="track-list">
            <div
              v-for="track in music.activePlaylistTracks"
              :key="track.id"
              class="track-row"
              :class="{ current: music.currentTrackId === track.id }"
              @click="music.playTrack(track.id, true)"
            >
              <div class="track-left">
                <span class="play-indicator">
                  <Pause v-if="music.currentTrackId === track.id && music.isPlaying" :size="14" />
                  <Play v-else :size="14" />
                </span>
                <div class="track-texts">
                  <strong>{{ track.title }}</strong>
                  <span>{{ track.subtitle }}</span>
                </div>
              </div>

              <div class="track-right">
                <span class="mini-src">{{ sourceLabel(track.sourceType) }}</span>
                <span class="dur-txt">{{ formatTime(track.durationSec) }}</span>
                <button
                  v-if="track.isCustom"
                  type="button"
                  class="remove-btn"
                  title="移除自定义曲目"
                  @click.stop="handleRemoveCustom(track.id, track.title)"
                >
                  <Trash2 :size="13" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  justify-content: flex-end;
  background: rgba(11, 18, 32, 0.52);
  backdrop-filter: blur(6px);
}

.music-drawer {
  width: 100%;
  max-width: 470px;
  height: 100%;
  border-radius: 26px 0 0 26px;
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  overflow-y: auto;
}

.drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.head-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
}

.head-icon {
  color: var(--playing-accent);
}

.head-title-wrap h2 {
  margin: 0;
  font-size: 20px;
}

.head-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--text-muted);
}

.close-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}

.close-btn:hover {
  background: var(--glass-bg-subtle);
  color: var(--text-primary);
}

/* ===== 正在播放卡片 ===== */
.now-playing-card {
  padding: 16px;
  border-radius: var(--radius-lg);
  background: color-mix(in srgb, var(--playing-accent) 12%, var(--glass-bg-subtle));
  border: 1px solid color-mix(in srgb, var(--playing-accent) 34%, var(--glass-border-subtle));
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.np-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.np-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.np-mood-chip {
  font-size: 11.5px;
  color: var(--text-secondary);
}

.np-title {
  font-size: 16px;
}

.np-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.source-pill {
  padding: 3px 9px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  font-size: 11px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.progress-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.range-slider,
.vol-slider {
  width: 100%;
  accent-color: var(--playing-accent);
  cursor: pointer;
}

.time-row {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
}

.transport-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.center-ctls {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.icon-ctl {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
}

.icon-ctl:hover {
  background: var(--glass-bg-subtle);
  color: var(--text-primary);
}

.play-circle {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  transition: transform 0.16s ease;
}

.play-circle:hover {
  transform: scale(1.05);
}

.volume-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: 96px;
  color: var(--text-muted);
}

.follow-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--glass-border-subtle);
  cursor: pointer;
}

.follow-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.follow-copy strong {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
}

.follow-copy span {
  font-size: 11px;
  line-height: 1.45;
  color: var(--text-muted);
}

.follow-checkbox {
  width: 17px;
  height: 17px;
  accent-color: var(--playing-accent);
  flex-shrink: 0;
}

/* ===== 情绪 Tabs ===== */
.mood-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}

.mood-tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 4px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid transparent;
  font-size: 12px;
  color: var(--text-secondary);
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}

.mood-tab:hover {
  background: var(--pill-hover);
  color: var(--text-primary);
}

.mood-tab.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
}

.playlist-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.pl-name {
  font-size: 14.5px;
}

.pl-tagline {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}

.add-toggle-btn {
  padding: 6px 12px;
  font-size: 12px;
  white-space: nowrap;
}

/* ===== 添加自定义音乐 ===== */
.add-panel {
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.add-mode-tabs {
  display: flex;
  gap: 6px;
}

.mode-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 7px 10px;
  border-radius: var(--radius-md);
  background: var(--pill-bg);
  font-size: 12px;
  color: var(--text-secondary);
}

.mode-btn.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
}

.field-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.mood-select,
.drawer-input {
  padding: 8px 11px;
  border-radius: 10px;
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border-subtle);
  font-size: 13px;
  outline: none;
}

.drawer-input {
  width: 100%;
}

.hidden-input {
  display: none;
}

.local-upload-box,
.url-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.upload-btn {
  width: 100%;
}

.upload-tip {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--text-muted);
}

.add-error {
  margin: 0;
  font-size: 12px;
  color: var(--danger);
}

/* ===== 曲目列表 ===== */
.track-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.track-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 0.18s ease, border-color 0.18s ease;
}

.track-row:hover {
  background: var(--pill-hover);
}

.track-row.current {
  border-color: var(--playing-accent);
  background: color-mix(in srgb, var(--playing-accent) 14%, var(--glass-bg-subtle));
}

.track-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.play-indicator {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--pill-bg);
  color: var(--text-primary);
}

.track-row.current .play-indicator {
  background: var(--playing-accent);
  color: #ffffff;
}

.track-texts {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.track-texts strong {
  font-size: 13.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-texts span {
  font-size: 11.5px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.mini-src {
  padding: 2px 7px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  font-size: 10.5px;
  color: var(--text-muted);
}

.dur-txt {
  font-size: 11.5px;
  color: var(--text-muted);
}

.remove-btn {
  padding: 5px;
  border-radius: 6px;
  color: var(--text-muted);
}

.remove-btn:hover {
  background: var(--danger-soft);
  color: var(--danger);
}

@media (max-width: 640px) {
  .music-drawer {
    border-radius: 22px 22px 0 0;
    height: 88vh;
    align-self: flex-end;
  }
}
</style>
