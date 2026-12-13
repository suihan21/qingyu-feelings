<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { CloudRain, RotateCcw, Scissors, ShieldCheck, Wind } from 'lucide-vue-next'
import { EMOTION_LIST } from '@/constants/weather'
import { useAuthStore } from '@/stores/authStore'
import { useMoodStore } from '@/stores/moodStore'
import { useUiStore } from '@/stores/uiStore'
import type { EmotionType } from '@/types/domain'

type RitualMode = 'shred' | 'rain' | 'wind'

const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()
const moodStore = useMoodStore()

const draft = ref('')
const phase = ref<'writing' | 'destroying' | 'done'>('writing')
const activeRitual = ref<RitualMode>('shred')
const snapshotLines = ref<string[]>([])
const taggedEmotion = ref<EmotionType | null>(null)

const ritualMeta: Record<RitualMode, { label: string; doneText: string; hint: string }> = {
  shred: {
    label: '放进碎纸机',
    hint: '适合烦躁、吐槽与想撕掉的坏心情',
    doneText: '纸条已彻底粉碎并从浏览器内存中抹除。'
  },
  rain: {
    label: '融进雨里',
    hint: '适合委屈、难过与说不出口的心事',
    doneText: '文字已化作雨滴落进夜色，不再留下痕迹。'
  },
  wind: {
    label: '随风吹散',
    hint: '适合疲惫、杂念与想放下的纠结',
    doneText: '思绪已随风飘散，内存已完全清空。'
  }
}

const stripIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

const canDestroy = computed(() => draft.value.trim().length > 0 && phase.value === 'writing')

function startRitual(mode: RitualMode) {
  if (!canDestroy.value) return
  activeRitual.value = mode
  snapshotLines.value = draft.value
    .trim()
    .split(/\n+/)
    .slice(0, 6)
  phase.value = 'destroying'

  // 动画播放期间立即清空输入源，确保结束后内存中不残留原文
  window.setTimeout(() => {
    draft.value = ''
    snapshotLines.value = []
    taggedEmotion.value = null
    phase.value = 'done'
  }, 1650)
}

function resetCanvas() {
  draft.value = ''
  snapshotLines.value = []
  taggedEmotion.value = null
  phase.value = 'writing'
}

async function quickTagEmotion(emotion: EmotionType) {
  await auth.init()
  if (!auth.isAuthenticated) {
    if (auth.cloudMode) {
      ui.showToast('请先用邮箱免密登录，即可将情绪标签保存到个人日历', 'info', 3400)
      router.push('/auth?redirect=/shredder')
      return
    }
    await auth.quickDemoLogin()
  }
  const meta = EMOTION_LIST.find((e) => e.type === emotion)
  if (!meta) return
  try {
    ui.setEmotion(emotion, 2)
    await moodStore.recordMood({
      emotion,
      intensity: 2,
      note: ''
    })
    taggedEmotion.value = emotion
    ui.showToast('仅记录了此刻情绪标签，未保存任何发泄原文', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '保存情绪标签失败，请稍后重试', 'warn')
  }
}
</script>

<template>
  <section class="shredder-page">
    <div class="page-head">
      <div class="zero-upload-badge">
        <ShieldCheck :size="15" />
        <span>零上传承诺 · 本页内容仅存于浏览器内存，销毁即彻底清空，绝不发送服务器</span>
      </div>
      <h1 class="page-title serif-title">私密发泄空间</h1>
      <p class="page-desc">
        有些话只想说出来痛快一下，并不想被任何人看见。写完选一种情绪告别仪式，让它彻底消失。
      </p>
    </div>

    <!-- 书写态 -->
    <div v-if="phase === 'writing'" class="glass-card paper-card">
      <textarea
        v-model="draft"
        rows="8"
        class="paper-textarea"
        placeholder="把不想咽下去的委屈、烦躁、抱怨，原原本本倒在这里吧……&#10;写完它就会彻底消失，不会留下一丝记录。"
      />
      <div class="paper-meta">
        <span>字数 {{ draft.length }}（仅驻留当前页面内存）</span>
        <button v-if="draft.length > 0" type="button" class="clear-link" @click="draft = ''">
          清空重写
        </button>
      </div>

      <div class="ritual-grid">
        <button
          type="button"
          class="ritual-btn"
          :disabled="!canDestroy"
          @click="startRitual('shred')"
        >
          <Scissors :size="18" />
          <div class="ritual-copy">
            <strong>{{ ritualMeta.shred.label }}</strong>
            <span>{{ ritualMeta.shred.hint }}</span>
          </div>
        </button>

        <button
          type="button"
          class="ritual-btn"
          :disabled="!canDestroy"
          @click="startRitual('rain')"
        >
          <CloudRain :size="18" />
          <div class="ritual-copy">
            <strong>{{ ritualMeta.rain.label }}</strong>
            <span>{{ ritualMeta.rain.hint }}</span>
          </div>
        </button>

        <button
          type="button"
          class="ritual-btn"
          :disabled="!canDestroy"
          @click="startRitual('wind')"
        >
          <Wind :size="18" />
          <div class="ritual-copy">
            <strong>{{ ritualMeta.wind.label }}</strong>
            <span>{{ ritualMeta.wind.hint }}</span>
          </div>
        </button>
      </div>
    </div>

    <!-- 销毁仪式动效舞台 -->
    <div v-else-if="phase === 'destroying'" class="glass-card ritual-stage">
      <!-- 碎纸机动效 -->
      <div v-if="activeRitual === 'shred'" class="shred-machine">
        <div class="shredder-slot" />
        <div class="shred-strips">
          <div
            v-for="idx in stripIndices"
            :key="idx"
            class="shred-strip"
            :style="{
              animationDelay: `${idx * 45}ms`,
              '--tilt': `${(idx % 2 === 0 ? 1 : -1) * (6 + (idx % 4) * 3)}deg`
            }"
          >
            <p v-for="(line, li) in snapshotLines" :key="li" class="strip-text">{{ line }}</p>
          </div>
        </div>
        <p class="stage-caption">正在粉碎纸条…</p>
      </div>

      <!-- 融进雨里动效 -->
      <div v-else-if="activeRitual === 'rain'" class="rain-dissolve">
        <div class="dissolve-sheet">
          <p v-for="(line, li) in snapshotLines" :key="li" class="dissolve-line">{{ line }}</p>
        </div>
        <p class="stage-caption">文字正在融进雨幕里…</p>
      </div>

      <!-- 随风吹散动效 -->
      <div v-else class="wind-scatter">
        <div class="scatter-lines">
          <span
            v-for="(line, li) in snapshotLines"
            :key="li"
            class="scatter-chip"
            :style="{ animationDelay: `${li * 130}ms` }"
          >
            {{ line }}
          </span>
        </div>
        <p class="stage-caption">思绪正随着晚风慢慢散去…</p>
      </div>
    </div>

    <!-- 销毁完成平静态 -->
    <div v-else class="glass-card done-card">
      <div class="done-badge">✓ 已彻底销毁</div>
      <h2 class="serif-title done-title">{{ ritualMeta[activeRitual].doneText }}</h2>
      <p class="done-sub">深呼吸一口气，心里有没有稍微轻一点？</p>

      <div class="optional-tag-box">
        <p class="tag-prompt">
          可选：顺便为今天记下一个情绪标签（不保存任何刚才的发泄文字）
        </p>
        <div class="mini-emotion-row">
          <button
            v-for="item in EMOTION_LIST"
            :key="item.type"
            type="button"
            class="mini-emo-btn"
            :class="{ picked: taggedEmotion === item.type }"
            @click="quickTagEmotion(item.type)"
          >
            <span>{{ item.emoji }}</span>
            <span>{{ item.label }}</span>
          </button>
        </div>
      </div>

      <div class="done-actions">
        <button type="button" class="btn-primary" @click="resetCanvas">
          <RotateCcw :size="15" />
          <span>再写一张</span>
        </button>
        <RouterLink to="/" class="btn-ghost">回到情绪站</RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.shredder-page {
  width: 100%;
  max-width: 760px;
  margin: 0 auto;
  padding: 20px 18px 124px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.page-head {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.zero-upload-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 7px 16px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 12px;
  color: var(--text-secondary);
  backdrop-filter: blur(14px);
}

.page-title {
  margin: 4px 0 0;
  font-size: 28px;
}

.page-desc {
  margin: 0;
  max-width: 520px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.paper-card {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.paper-textarea {
  width: 100%;
  min-height: 210px;
  resize: vertical;
  padding: 18px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--glass-border-subtle);
  background: var(--glass-bg-subtle);
  font-size: 15px;
  line-height: 1.85;
  outline: none;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.paper-textarea:focus {
  border-color: var(--accent);
  background: var(--glass-bg-strong);
}

.paper-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
}

.clear-link {
  font-size: 12px;
  color: var(--text-secondary);
  text-decoration: underline;
}

.ritual-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.ritual-btn {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 15px 14px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  text-align: left;
  transition: transform 0.2s ease, background 0.2s ease, border-color 0.2s ease;
}

.ritual-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  background: var(--pill-hover);
  border-color: var(--accent);
}

.ritual-btn:disabled {
  opacity: 0.64;
  cursor: not-allowed;
}

.ritual-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.ritual-copy strong {
  font-size: 14px;
}

.ritual-copy span {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text-muted);
}

/* ===== 销毁仪式动效舞台 ===== */
.ritual-stage {
  min-height: 340px;
  padding: 36px 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.stage-caption {
  margin-top: 24px;
  text-align: center;
  font-size: 13.5px;
  color: var(--text-secondary);
}

.shred-machine {
  width: 100%;
  max-width: 480px;
}

.shredder-slot {
  height: 8px;
  border-radius: 99px;
  background: var(--text-primary);
  opacity: 0.28;
  margin-bottom: 10px;
}

.shred-strips {
  display: grid;
  grid-template-columns: repeat(10, 1fr);
  gap: 4px;
  height: 190px;
  overflow: hidden;
}

.shred-strip {
  padding: 10px 4px;
  border-radius: 6px;
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border);
  overflow: hidden;
  animation: stripDrop 1.45s cubic-bezier(0.45, 0.05, 0.55, 0.95) forwards;
}

.strip-text {
  margin: 0 0 6px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
}

@keyframes stripDrop {
  0% {
    transform: translate3d(0, 0, 0) rotate(0deg);
    opacity: 1;
  }
  25% {
    transform: translate3d(0, 16px, 0) rotate(0deg);
    opacity: 0.95;
  }
  100% {
    transform: translate3d(0, 210px, 0) rotate(var(--tilt, 8deg));
    opacity: 0;
  }
}

.rain-dissolve {
  width: 100%;
  max-width: 460px;
  text-align: center;
}

.dissolve-sheet {
  padding: 24px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-strong);
  animation: meltIntoRain 1.55s ease-in forwards;
}

.dissolve-line {
  margin: 0 0 8px;
  font-size: 15px;
  color: var(--text-secondary);
}

@keyframes meltIntoRain {
  0% {
    filter: blur(0px);
    transform: translate3d(0, 0, 0) scaleY(1);
    opacity: 1;
  }
  55% {
    filter: blur(5px);
    transform: translate3d(0, 26px, 0) scaleY(1.22);
    opacity: 0.65;
  }
  100% {
    filter: blur(18px);
    transform: translate3d(-12px, 110px, 0) scaleY(1.65);
    opacity: 0;
  }
}

.wind-scatter {
  width: 100%;
  max-width: 480px;
}

.scatter-lines {
  display: flex;
  flex-direction: column;
  gap: 10px;
  align-items: center;
}

.scatter-chip {
  display: inline-block;
  max-width: 100%;
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-strong);
  font-size: 14px;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  animation: flyAway 1.35s ease-in forwards;
}

@keyframes flyAway {
  0% {
    transform: translate3d(0, 0, 0) scale(1);
    filter: blur(0px);
    opacity: 1;
  }
  100% {
    transform: translate3d(170px, -68px, 0) scale(0.76) rotate(8deg);
    filter: blur(10px);
    opacity: 0;
  }
}

/* ===== 完成态 ===== */
.done-card {
  padding: 36px 26px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.done-badge {
  padding: 5px 14px;
  border-radius: var(--radius-pill);
  background: rgba(52, 211, 153, 0.18);
  color: #10b981;
  font-size: 12.5px;
  font-weight: 600;
}

.done-title {
  margin: 0;
  font-size: 21px;
}

.done-sub {
  margin: 0;
  font-size: 14px;
  color: var(--text-secondary);
}

.optional-tag-box {
  width: 100%;
  margin-top: 8px;
  padding: 16px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
}

.tag-prompt {
  margin: 0 0 12px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.mini-emotion-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.mini-emo-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border-subtle);
  font-size: 13px;
  transition: transform 0.18s ease, border-color 0.2s ease;
}

.mini-emo-btn:hover {
  transform: translateY(-1px);
  border-color: var(--accent);
}

.mini-emo-btn.picked {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

.done-actions {
  margin-top: 8px;
  display: flex;
  gap: 10px;
}

@media (max-width: 680px) {
  .ritual-grid {
    grid-template-columns: 1fr;
  }
}
</style>
