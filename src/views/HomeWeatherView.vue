<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowRight,
  CalendarDays,
  Check,
  Headphones,
  Lock,
  MessageCircleHeart,
  Music,
  Trash2
} from 'lucide-vue-next'
import { MOOD_PLAYLIST_MAP } from '@/constants/musicCatalog'
import { EMOTION_LIST, EMOTION_MAP, getEmotionIntensityLabel } from '@/constants/weather'
import { useAuthStore } from '@/stores/authStore'
import { useMoodStore } from '@/stores/moodStore'
import { useMusicStore } from '@/stores/musicStore'
import { useUiStore } from '@/stores/uiStore'
import type { EmotionType, IntensityLevel } from '@/types/domain'

const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()
const moodStore = useMoodStore()
const music = useMusicStore()

const noteText = ref('')
const saving = ref(false)
const justSaved = ref(false)
const showGentleGuide = ref(false)

onMounted(async () => {
  await auth.init()
  if (auth.isAuthenticated) {
    await moodStore.fetchMyMoods(true)
  }
})

const activeMeta = computed(() => EMOTION_MAP[ui.currentEmotion])

const currentEmotionLabel = computed(() =>
  getEmotionIntensityLabel(ui.currentEmotion, ui.currentIntensity)
)

const currentPlaylist = computed(() => MOOD_PLAYLIST_MAP[ui.currentEmotion])

const isListeningCurrentMood = computed(
  () => music.isPlaying && music.currentTrack?.mood === ui.currentEmotion
)

const todayDateLabel = computed(() => {
  const now = new Date()
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  return `${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${weekdays[now.getDay()]}`
})

const intensityOptions: Array<{ level: IntensityLevel; label: string }> = [
  { level: 1, label: '轻微' },
  { level: 2, label: '常规' },
  { level: 3, label: '强烈' }
]

function selectEmotion(type: EmotionType) {
  justSaved.value = false
  ui.setEmotion(type, ui.currentIntensity)
}

async function handleSaveMood() {
  if (!auth.isAuthenticated) {
    ui.showToast('请先登录，你的情绪记录才会安全保存到个人日历中', 'info', 3500)
    router.push({ path: '/auth', query: { redirect: '/' } })
    return
  }

  saving.value = true
  try {
    const listeningTitle =
      music.isPlaying && music.currentTrack ? music.currentTrack.title : undefined
    await moodStore.recordMood({
      emotion: ui.currentEmotion,
      intensity: ui.currentIntensity,
      note: noteText.value,
      listeningTrackTitle: listeningTitle
    })
    noteText.value = ''
    justSaved.value = true
    showGentleGuide.value = activeMeta.value.isHeavy
    const suffix = listeningTitle ? `（已记录当时在听《${listeningTitle}》）` : ''
    ui.showToast(`已记录此刻心情「${currentEmotionLabel.value}」${suffix}`, 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '保存情绪记录失败，请稍后重试', 'warn')
  } finally {
    saving.value = false
  }
}

async function handleQuickDemoSave() {
  await auth.quickDemoLogin()
  await moodStore.fetchMyMoods(false)
  await handleSaveMood()
}

function formatSliceTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<template>
  <section class="emotion-page">
    <!-- 顶部纯情绪宣言 -->
    <div class="hero-header">
      <div class="date-pill">
        <span>{{ todayDateLabel }}</span>
        <span class="dot-sep" />
        <span>{{ activeMeta.emoji }} {{ currentEmotionLabel }}</span>
      </div>
      <h1 class="hero-title serif-title">此刻，你的情绪处于什么状态？</h1>
      <p class="hero-poetic">{{ activeMeta.poeticLine }}</p>
    </div>

    <!-- 核心低阻力打卡玻璃卡片 -->
    <div class="glass-card checkin-card">
      <!-- 5 情绪大按钮 -->
      <div class="emotion-grid" role="radiogroup" aria-label="选择此刻情绪">
        <button
          v-for="item in EMOTION_LIST"
          :key="item.type"
          type="button"
          class="emotion-tile"
          :class="{ selected: ui.currentEmotion === item.type }"
          :style="{ '--emo-color': item.color, '--emo-soft': item.softColor }"
          @click="selectEmotion(item.type)"
        >
          <span class="emo-emoji">{{ item.emoji }}</span>
          <span class="emo-label">{{ item.label }}</span>
          <span class="emo-sub">{{ item.vibeTag }}</span>
        </button>
      </div>

      <!-- 强度 1~3 档情绪表达 + 专属情绪分类音乐快捷入口 -->
      <div class="controls-strip">
        <div class="intensity-control">
          <span class="strip-label">情绪浓度</span>
          <div class="intensity-pills">
            <button
              v-for="opt in intensityOptions"
              :key="opt.level"
              type="button"
              class="mini-pill"
              :class="{ active: ui.currentIntensity === opt.level }"
              @click="ui.setIntensity(opt.level)"
            >
              {{ opt.label }}
            </button>
          </div>
          <span class="intensity-preview">{{ currentEmotionLabel }}</span>
        </div>

        <div class="extra-toggles">
          <button
            type="button"
            class="mini-pill"
            :class="{ active: isListeningCurrentMood }"
            @click="music.playEmotionPlaylist(ui.currentEmotion)"
          >
            <Headphones :size="14" />
            <span>
              {{
                isListeningCurrentMood
                  ? `正在播放 · ${music.currentTrack?.title}`
                  : `听「${currentPlaylist.shortName}」`
              }}
            </span>
          </button>
        </div>
      </div>

      <!-- 可选一句备注 -->
      <div class="note-box">
        <textarea
          v-model="noteText"
          rows="2"
          maxlength="140"
          class="note-input"
          placeholder="顺手记一句此刻的想法或小事（选填，不写也能直接打卡）…"
        />
        <div class="note-footer">
          <span class="privacy-tag">
            <Lock :size="13" />
            <span>
              情绪记录仅本人可见，永不进入树洞
              <template v-if="music.isPlaying && music.currentTrack">
                · 将顺带记下在听《{{ music.currentTrack.title }}》
              </template>
            </span>
          </span>
          <span class="char-count">{{ noteText.length }}/140</span>
        </div>
      </div>

      <!-- 提交操作栏 -->
      <div class="action-row">
        <template v-if="auth.isAuthenticated">
          <button type="button" class="btn-primary submit-btn" :disabled="saving" @click="handleSaveMood">
            <Check v-if="justSaved" :size="16" />
            <span>
              {{
                saving
                  ? '正在保存…'
                  : moodStore.todayRecords.length > 0
                    ? `更新今日情绪切片（今日已记 ${moodStore.todayRecords.length} 次）`
                    : '记下此刻情绪'
              }}
            </span>
          </button>

          <RouterLink to="/profile" class="btn-ghost">
            <CalendarDays :size="15" />
            <span>查看情绪日历</span>
          </RouterLink>
        </template>

        <template v-else>
          <template v-if="auth.cloudMode">
            <RouterLink to="/auth?redirect=/" class="btn-primary submit-btn">
              <span>邮箱免密登录并记下此刻</span>
              <ArrowRight :size="15" />
            </RouterLink>
            <RouterLink to="/shredder" class="btn-ghost">
              <Trash2 :size="15" />
              <span>免登录先玩碎纸机</span>
            </RouterLink>
          </template>
          <template v-else>
            <button type="button" class="btn-primary submit-btn" @click="handleQuickDemoSave">
              <span>一键体验登录并记下此刻</span>
              <ArrowRight :size="15" />
            </button>
            <RouterLink to="/auth" class="btn-ghost">
              <span>邮箱验证码登录</span>
            </RouterLink>
          </template>
        </template>
      </div>
    </div>

    <!-- 负向情绪打卡后的温柔单向引流（绝不自动同步内容） -->
    <Transition name="fade-slide">
      <div v-if="showGentleGuide && activeMeta.gentlePrompt" class="glass-card gentle-guide">
        <div class="guide-body">
          <p class="guide-text">{{ activeMeta.gentlePrompt }}</p>
          <p class="guide-sub">提示：跳转后不会带入刚才的情绪备注，两条链路隐私完全隔离。</p>
        </div>
        <div class="guide-actions">
          <RouterLink to="/shredder" class="btn-ghost">
            <Trash2 :size="15" />
            <span>去私密碎纸机</span>
          </RouterLink>
          <RouterLink to="/treehole?compose=1" class="btn-primary">
            <MessageCircleHeart :size="15" />
            <span>去树洞讨个抱抱</span>
          </RouterLink>
        </div>
      </div>
    </Transition>

    <!-- 今日情绪切片时间轴 -->
    <div v-if="auth.isAuthenticated && moodStore.todayRecords.length > 0" class="glass-card today-slices">
      <div class="slices-header">
        <span class="slices-title">今日情绪切片</span>
        <span class="slices-tip">最新记录将作为此刻的首页情绪氛围</span>
      </div>
      <div class="slices-list">
        <div v-for="rec in moodStore.todayRecords" :key="rec.id" class="slice-item">
          <span class="slice-emoji">{{ EMOTION_MAP[rec.emotion].emoji }}</span>
          <div class="slice-content">
            <div class="slice-top">
              <strong>{{ getEmotionIntensityLabel(rec.emotion, rec.intensity) }}</strong>
              <span class="slice-time">{{ formatSliceTime(rec.createdAt) }}</span>
            </div>
            <p v-if="rec.note" class="slice-note">{{ rec.note }}</p>
            <p v-else class="slice-note empty">静静打了个卡，没有写备注。</p>
            <span v-if="rec.listeningTrackTitle" class="listening-chip">
              <Music :size="11" />
              <span>当时在听：《{{ rec.listeningTrackTitle }}》</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.emotion-page {
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
  padding: 20px 18px 116px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.hero-header {
  text-align: center;
  padding: 16px 8px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.date-pill {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 16px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 12.5px;
  color: var(--text-secondary);
  backdrop-filter: blur(14px);
}

.dot-sep {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--accent);
}

.hero-title {
  margin: 0;
  font-size: clamp(24px, 4vw, 34px);
  font-weight: 600;
  line-height: 1.35;
}

.hero-poetic {
  margin: 0;
  max-width: 540px;
  font-size: 14.5px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.checkin-card {
  padding: 26px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.emotion-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.emotion-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 16px 8px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
  border: 1.5px solid transparent;
  transition: transform 0.2s ease, background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
}

.emotion-tile:hover {
  transform: translateY(-3px);
  background: var(--pill-hover);
}

.emotion-tile.selected {
  background: var(--emo-soft);
  border-color: var(--emo-color);
  box-shadow: 0 10px 24px -10px var(--emo-color);
  transform: translateY(-2px);
}

.emo-emoji {
  font-size: 30px;
  line-height: 1;
}

.emo-label {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.emo-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

.controls-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
}

.intensity-control {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.strip-label {
  font-size: 12.5px;
  color: var(--text-muted);
}

.intensity-pills,
.extra-toggles {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.mini-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  color: var(--text-secondary);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border-subtle);
  transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
}

.mini-pill:hover {
  background: var(--pill-hover);
  color: var(--text-primary);
}

.mini-pill.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

.intensity-preview {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--accent);
}

.note-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.note-input {
  width: 100%;
  resize: none;
  padding: 14px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--glass-border-subtle);
  background: var(--glass-bg-subtle);
  font-size: 14px;
  line-height: 1.65;
  outline: none;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.note-input:focus {
  border-color: var(--accent);
  background: var(--glass-bg-strong);
}

.note-input::placeholder {
  color: var(--text-muted);
}

.note-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--text-muted);
}

.privacy-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.submit-btn {
  flex: 1 1 240px;
  padding: 13px 24px;
  font-size: 14.5px;
}

.gentle-guide {
  padding: 20px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  border-color: var(--accent);
}

.guide-body {
  flex: 1 1 280px;
}

.guide-text {
  margin: 0 0 4px;
  font-size: 14.5px;
  font-weight: 500;
  line-height: 1.6;
}

.guide-sub {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.guide-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.today-slices {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.slices-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}

.slices-title {
  font-size: 14px;
  font-weight: 600;
}

.slices-tip {
  font-size: 12px;
  color: var(--text-muted);
}

.slices-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.slice-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
}

.slice-emoji {
  font-size: 22px;
  line-height: 1.2;
}

.slice-content {
  flex: 1;
  min-width: 0;
}

.slice-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13.5px;
  margin-bottom: 3px;
}

.slice-time {
  font-size: 12px;
  color: var(--text-muted);
}

.slice-note {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--text-secondary);
}

.slice-note.empty {
  color: var(--text-muted);
  font-style: italic;
}

.listening-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 7px;
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
  font-weight: 500;
}

@media (max-width: 680px) {
  .checkin-card {
    padding: 18px;
  }

  .emotion-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
