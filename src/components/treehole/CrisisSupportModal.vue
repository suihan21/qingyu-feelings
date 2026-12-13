<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Heart, PhoneCall, Trash2, X } from 'lucide-vue-next'
import { CRISIS_HELPLINES } from '@/utils/safetyFilter'

const props = defineProps<{
  visible: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const router = useRouter()
const breathPhase = ref<'吸气（4 秒）' | '轻停（4 秒）' | '缓缓呼出（6 秒）'>('吸气（4 秒）')
let breathTimer: number | null = null

const phases: Array<{ label: '吸气（4 秒）' | '轻停（4 秒）' | '缓缓呼出（6 秒）'; ms: number }> = [
  { label: '吸气（4 秒）', ms: 4000 },
  { label: '轻停（4 秒）', ms: 4000 },
  { label: '缓缓呼出（6 秒）', ms: 6000 }
]

let phaseIdx = 0

function tickBreath() {
  breathPhase.value = phases[phaseIdx].label
  const duration = phases[phaseIdx].ms
  phaseIdx = (phaseIdx + 1) % phases.length
  breathTimer = window.setTimeout(tickBreath, duration)
}

onMounted(() => {
  tickBreath()
})

onUnmounted(() => {
  if (breathTimer !== null) window.clearTimeout(breathTimer)
})

function goShredder() {
  emit('close')
  router.push('/shredder')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-slide">
      <div v-if="props.visible" class="modal-mask" role="dialog" aria-modal="true" aria-label="温暖援助关怀">
        <div class="glass-card-strong crisis-card">
          <button type="button" class="close-btn" aria-label="关闭" @click="emit('close')">
            <X :size="18" />
          </button>

          <div class="crisis-head">
            <span class="care-icon">
              <Heart :size="20" />
            </span>
            <h2 class="serif-title">你并不孤单，此刻不必一个人扛着</h2>
            <p class="care-lead">
              我们留意到你刚才写下的文字透着很深的疲惫或痛苦。为避免公开围观带来二次伤害，这条内容暂未进入公共流；但有人愿意认真倾听你的声音。
            </p>
          </div>

          <!-- 柔和呼吸节奏环 -->
          <div class="breath-box">
            <div class="breath-orb" />
            <div class="breath-copy">
              <strong>先跟着节奏慢呼吸一次</strong>
              <span>{{ breathPhase }}</span>
            </div>
          </div>

          <!-- 24 小时免费心理援助热线 -->
          <div class="helpline-list">
            <div v-for="line in CRISIS_HELPLINES" :key="line.number" class="helpline-item">
              <div class="line-info">
                <strong>{{ line.name }}</strong>
                <span>{{ line.desc }}</span>
              </div>
              <a :href="`tel:${line.number}`" class="phone-pill">
                <PhoneCall :size="14" />
                <span>{{ line.number }}</span>
              </a>
            </div>
          </div>

          <div class="crisis-actions">
            <button type="button" class="btn-ghost" @click="goShredder">
              <Trash2 :size="15" />
              <span>转去私密发泄空间（仅自己可见）</span>
            </button>
            <button type="button" class="btn-primary" @click="emit('close')">
              我知道了，先留在这里缓一缓
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(11, 18, 32, 0.62);
  backdrop-filter: blur(8px);
}

.crisis-card {
  position: relative;
  width: 100%;
  max-width: 580px;
  padding: 28px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-height: 90vh;
  overflow-y: auto;
}

.close-btn {
  position: absolute;
  top: 16px;
  right: 16px;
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

.crisis-head {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.care-icon {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--warm-rose-soft);
  color: var(--warm-rose);
}

.crisis-head h2 {
  margin: 2px 0 0;
  font-size: 21px;
}

.care-lead {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-secondary);
}

.breath-box {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
}

.breath-orb {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  flex-shrink: 0;
  background: radial-gradient(circle, var(--accent) 0%, transparent 72%);
  animation: slowBreath 14s ease-in-out infinite;
}

@keyframes slowBreath {
  0%,
  100% {
    transform: scale(0.75);
    opacity: 0.5;
  }
  30%,
  56% {
    transform: scale(1.18);
    opacity: 0.95;
  }
}

.breath-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13.5px;
}

.breath-copy span {
  color: var(--accent);
  font-weight: 500;
}

.helpline-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.helpline-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
}

.line-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.line-info strong {
  font-size: 13.5px;
}

.line-info span {
  font-size: 12px;
  color: var(--text-muted);
}

.phone-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: var(--radius-pill);
  background: var(--warm-rose-soft);
  color: var(--warm-rose);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.crisis-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
</style>
