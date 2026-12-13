<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { EmotionType, IntensityLevel } from '@/types/domain'

const props = defineProps<{
  emotion: EmotionType
  intensity: IntensityLevel
  quietMode: boolean
}>()

const isMobile = ref(false)

function handleResize() {
  isMobile.value = window.innerWidth < 768
}

onMounted(() => {
  handleResize()
  window.addEventListener('resize', handleResize, { passive: true })
})

onUnmounted(() => {
  window.removeEventListener('resize', handleResize)
})

interface ParticleSpec {
  id: number
  left: string
  top: string
  delay: string
  duration: string
  size: string
  opacity: number
  drift: string
}

function seeded(idx: number, salt: number): number {
  const x = Math.sin(idx * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** 开心：向上漂浮的暖色微光粒 */
const warmMotes = computed<ParticleSpec[]>(() => {
  if (props.emotion !== 'happy') return []
  const base = 12 + props.intensity * 7
  const count = isMobile.value ? Math.round(base * 0.6) : base
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: `${(seeded(i, 21) * 94 + 3).toFixed(2)}%`,
    top: `${(20 + seeded(i, 22) * 74).toFixed(2)}%`,
    delay: `${(-seeded(i, 23) * 8).toFixed(2)}s`,
    duration: `${(7.5 + seeded(i, 24) * 5.5).toFixed(2)}s`,
    size: `${(5 + seeded(i, 25) * 9).toFixed(1)}px`,
    opacity: Number((0.28 + seeded(i, 26) * 0.44).toFixed(2)),
    drift: `${((seeded(i, 27) - 0.5) * 44).toFixed(0)}px`
  }))
})

/** 平静：柔和轻盈的微光丝带 */
const calmThreads = computed<ParticleSpec[]>(() => {
  if (props.emotion !== 'calm') return []
  const count = props.intensity === 1 ? 3 : props.intensity === 2 ? 5 : 7
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: '-22%',
    top: `${(14 + seeded(i, 41) * 66).toFixed(2)}%`,
    delay: `${(-seeded(i, 42) * 10).toFixed(2)}s`,
    duration: `${(13 - props.intensity * 1.4 + seeded(i, 43) * 4).toFixed(2)}s`,
    size: `${(120 + seeded(i, 44) * 170).toFixed(0)}px`,
    opacity: Number((0.2 + seeded(i, 45) * 0.24).toFixed(2)),
    drift: '0px'
  }))
})

/** 难过 / 焦虑（2~3档）：柔和情绪微雨粒子，不表达物理降雨量 */
const rainStreaks = computed<ParticleSpec[]>(() => {
  if (props.emotion !== 'sad' && !(props.emotion === 'anxious' && props.intensity >= 2)) {
    return []
  }
  const base = props.emotion === 'anxious' ? 22 + props.intensity * 12 : 16 + props.intensity * 14
  const count = isMobile.value ? Math.round(base * 0.52) : base
  const speedBase =
    props.emotion === 'anxious' ? 0.68 : props.intensity === 1 ? 1.45 : props.intensity === 2 ? 1.05 : 0.78

  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: `${(seeded(i, 1) * 112 - 6).toFixed(2)}%`,
    top: `${(-seeded(i, 2) * 26).toFixed(2)}%`,
    delay: `${(-seeded(i, 3) * 2.4).toFixed(2)}s`,
    duration: `${(speedBase + seeded(i, 4) * 0.48).toFixed(2)}s`,
    size: `${(14 + seeded(i, 5) * (props.intensity * 8)).toFixed(0)}px`,
    opacity: Number((0.18 + seeded(i, 6) * 0.38).toFixed(2)),
    drift: props.emotion === 'anxious' ? '-15deg' : '-8deg'
  }))
})
</script>

<template>
  <div class="emotion-backdrop" :class="[`mood-${emotion}`, `intensity-${intensity}`]" aria-hidden="true">
    <!-- 开心：纯抽象弥散暖光晕（非具象太阳） -->
    <div v-if="emotion === 'happy'" class="warm-aura-group">
      <div class="sun-halo aura-primary" />
      <div class="sun-halo aura-secondary" />
    </div>

    <!-- 开心微光粒 -->
    <span
      v-for="m in warmMotes"
      :key="`mote-${m.id}`"
      class="weather-particle warm-mote"
      :style="{
        left: m.left,
        top: m.top,
        width: m.size,
        height: m.size,
        opacity: m.opacity,
        animationDelay: m.delay,
        animationDuration: m.duration,
        '--drift-x': m.drift
      }"
    />

    <!-- 平静 / 焦虑：抽象流动云影层 -->
    <div v-if="emotion === 'calm' || emotion === 'anxious'" class="veil-layer">
      <div class="weather-cloud veil-a" :class="{ moody: emotion === 'anxious' }" />
      <div class="weather-cloud veil-b" :class="{ moody: emotion === 'anxious' }" />
      <div class="weather-cloud veil-c" :class="{ moody: emotion === 'anxious' }" />
    </div>

    <!-- 平静微光丝 -->
    <span
      v-for="w in calmThreads"
      :key="`thread-${w.id}`"
      class="weather-particle calm-thread"
      :style="{
        left: w.left,
        top: w.top,
        width: w.size,
        opacity: w.opacity,
        animationDelay: w.delay,
        animationDuration: w.duration
      }"
    />

    <!-- 疲惫：低对比柔雾层 + 角落暖色休憩小光团 -->
    <template v-if="emotion === 'tired'">
      <div class="weather-fog mist-layer-1" />
      <div class="weather-fog mist-layer-2" />
      <div v-if="intensity >= 2" class="weather-fog mist-layer-3" />
      <div class="rest-corner-glow" />
    </template>

    <!-- 难过：远景柔和暖光斑（情绪安抚暖点） -->
    <div v-if="emotion === 'sad'" class="comfort-bokeh">
      <span class="bokeh-orb b1" />
      <span class="bokeh-orb b2" />
      <span class="bokeh-orb b3" />
    </div>

    <!-- 难过 / 焦虑微雨丝粒子 -->
    <div v-if="rainStreaks.length > 0" class="streak-container">
      <span
        v-for="r in rainStreaks"
        :key="`streak-${r.id}`"
        class="weather-particle rain-streak"
        :style="{
          left: r.left,
          top: r.top,
          height: r.size,
          opacity: r.opacity,
          animationDelay: r.delay,
          animationDuration: r.duration,
          '--rain-angle': r.drift
        }"
      />
    </div>

    <!-- 焦虑：严格低频弥散暗涌微光（非具象闪电，静谧模式下关闭） -->
    <div v-if="emotion === 'anxious' && !quietMode && intensity >= 2" class="weather-lightning anxious-pulse" />

    <!-- 难过 / 焦虑边缘柔暗角，营造安全包裹感 -->
    <div v-if="emotion === 'sad' || emotion === 'anxious'" class="sanctuary-vignette" />
  </div>
</template>

<style scoped>
.emotion-backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
  transition: background 1.1s ease;
}

/* ===== 5 套纯情绪抽象氛围渐变（与物理昼夜彻底解耦） ===== */
.mood-happy {
  background: linear-gradient(156deg, #fce7c6 0%, #f8d6aa 42%, #efe6df 78%, #dceaf5 100%);
}

.mood-calm {
  background: linear-gradient(166deg, #c3e2f4 0%, #dceef8 50%, #f1f6f9 100%);
}

.mood-tired {
  background: linear-gradient(168deg, #d3d6e2 0%, #e2e3ec 54%, #ece9ee 100%);
}

.mood-sad {
  background: linear-gradient(172deg, #132036 0%, #223552 52%, #364e6e 100%);
}

.mood-anxious {
  background: linear-gradient(172deg, #161a2c 0%, #262c44 52%, #39405c 100%);
}

/* ===== 开心：抽象暖光晕 ===== */
.warm-aura-group {
  position: absolute;
  inset: 0;
}

.sun-halo {
  position: absolute;
  border-radius: 50%;
  filter: blur(28px);
  animation: auraBreath 8s ease-in-out infinite;
}

.aura-primary {
  top: -110px;
  right: -40px;
  width: 440px;
  height: 440px;
  background: radial-gradient(circle, rgba(255, 212, 128, 0.56) 0%, rgba(255, 198, 118, 0.16) 52%, transparent 74%);
}

.aura-secondary {
  bottom: -140px;
  left: -60px;
  width: 380px;
  height: 380px;
  background: radial-gradient(circle, rgba(255, 224, 178, 0.42) 0%, rgba(255, 224, 178, 0) 70%);
  animation-delay: -4s;
}

.intensity-3 .aura-primary {
  width: 540px;
  height: 540px;
}

@keyframes auraBreath {
  0%,
  100% {
    transform: scale(0.94);
    opacity: 0.72;
  }
  50% {
    transform: scale(1.08);
    opacity: 1;
  }
}

.warm-mote {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 250, 224, 0.95) 0%, rgba(255, 212, 130, 0) 75%);
  animation: floatUp linear infinite;
}

@keyframes floatUp {
  0% {
    transform: translate3d(0, 16px, 0) scale(0.8);
    opacity: 0;
  }
  20% {
    opacity: 0.78;
  }
  80% {
    opacity: 0.45;
  }
  100% {
    transform: translate3d(var(--drift-x, 12px), -96px, 0) scale(1.14);
    opacity: 0;
  }
}

/* ===== 平静 / 焦虑：柔云影与微光丝 ===== */
.veil-layer {
  position: absolute;
  inset: 0;
}

.weather-cloud {
  position: absolute;
  border-radius: 999px;
  filter: blur(34px);
  background: rgba(255, 255, 255, 0.54);
  animation: driftVeil linear infinite;
}

.weather-cloud.moody {
  background: rgba(11, 16, 30, 0.48);
}

.veil-a {
  width: 480px;
  height: 130px;
  top: 8%;
  left: -18%;
  animation-duration: 48s;
}

.veil-b {
  width: 560px;
  height: 150px;
  top: 26%;
  left: -26%;
  animation-duration: 64s;
  animation-delay: -24s;
  opacity: 0.74;
}

.veil-c {
  width: 400px;
  height: 110px;
  top: 46%;
  left: -14%;
  animation-duration: 54s;
  animation-delay: -11s;
  opacity: 0.58;
}

.intensity-3 .weather-cloud {
  animation-duration: 30s;
}

@keyframes driftVeil {
  0% {
    transform: translate3d(-15vw, 0, 0);
  }
  100% {
    transform: translate3d(125vw, 0, 0);
  }
}

.calm-thread {
  position: absolute;
  height: 2px;
  border-radius: 99px;
  background: linear-gradient(90deg, rgba(255, 255, 255, 0) 0%, rgba(255, 255, 255, 0.8) 55%, rgba(255, 255, 255, 0) 100%);
  animation: threadGlide linear infinite;
}

@keyframes threadGlide {
  0% {
    transform: translate3d(-20vw, 0, 0);
  }
  100% {
    transform: translate3d(135vw, -16px, 0);
  }
}

/* ===== 疲惫：低对比柔雾 + 休憩暖光团 ===== */
.weather-fog {
  position: absolute;
  left: -20%;
  width: 140%;
  height: 46%;
  border-radius: 50%;
  filter: blur(50px);
  background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.52) 0%, rgba(255, 255, 255, 0) 70%);
  animation: mistSway 18s ease-in-out infinite alternate;
}

.mist-layer-1 {
  top: 10%;
}
.mist-layer-2 {
  bottom: 8%;
  animation-duration: 24s;
  animation-direction: alternate-reverse;
}
.mist-layer-3 {
  top: 38%;
  animation-duration: 16s;
  opacity: 0.78;
}

@keyframes mistSway {
  0% {
    transform: translate3d(-6%, 0, 0);
  }
  100% {
    transform: translate3d(6%, -14px, 0);
  }
}

.rest-corner-glow {
  position: absolute;
  right: 8%;
  bottom: 10%;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(248, 211, 162, 0.34) 0%, rgba(248, 211, 162, 0.08) 46%, transparent 72%);
  filter: blur(10px);
}

/* ===== 难过：暖色安抚光斑 & 微雨丝 ===== */
.comfort-bokeh {
  position: absolute;
  inset: 0;
}

.bokeh-orb {
  position: absolute;
  border-radius: 50%;
  filter: blur(22px);
}

.bokeh-orb.b1 {
  width: 160px;
  height: 160px;
  bottom: 12%;
  left: 8%;
  background: rgba(246, 196, 128, 0.16);
}

.bokeh-orb.b2 {
  width: 110px;
  height: 110px;
  bottom: 24%;
  right: 12%;
  background: rgba(235, 168, 126, 0.14);
}

.bokeh-orb.b3 {
  width: 210px;
  height: 210px;
  top: 14%;
  right: 5%;
  background: rgba(128, 174, 232, 0.14);
}

.streak-container {
  position: absolute;
  inset: 0;
}

.rain-streak {
  position: absolute;
  width: 1.5px;
  border-radius: 99px;
  background: linear-gradient(180deg, rgba(226, 240, 255, 0) 0%, rgba(226, 240, 255, 0.8) 100%);
  transform-origin: top center;
  animation: streakFall linear infinite;
}

@keyframes streakFall {
  0% {
    transform: translate3d(0, -10vh, 0) rotate(var(--rain-angle, -8deg));
  }
  100% {
    transform: translate3d(-9vw, 116vh, 0) rotate(var(--rain-angle, -8deg));
  }
}

/* ===== 焦虑：严格低频弥散呼吸微光（非闪电频闪） ===== */
.anxious-pulse {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 64% 18%, rgba(182, 192, 245, 0.2) 0%, rgba(140, 152, 214, 0.05) 48%, transparent 74%);
  opacity: 0;
  animation: calmPulse 10.5s ease-in-out infinite;
}

@keyframes calmPulse {
  0%,
  72%,
  100% {
    opacity: 0;
  }
  84% {
    opacity: 0.65;
  }
  92% {
    opacity: 0.18;
  }
}

.sanctuary-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 45%, transparent 52%, rgba(9, 14, 26, 0.32) 100%);
}
</style>
