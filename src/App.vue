<script setup lang="ts">
import { onMounted } from 'vue'
import AppNav from '@/components/layout/AppNav.vue'
import MiniMusicPlayer from '@/components/music/MiniMusicPlayer.vue'
import MusicDrawer from '@/components/music/MusicDrawer.vue'
import WeatherBackdrop from '@/components/weather/WeatherBackdrop.vue'
import { useAuthStore } from '@/stores/authStore'
import { useMoodStore } from '@/stores/moodStore'
import { useUiStore } from '@/stores/uiStore'

const ui = useUiStore()
const auth = useAuthStore()
const moodStore = useMoodStore()

onMounted(async () => {
  await auth.init()
  if (auth.isAuthenticated) {
    await moodStore.fetchMyMoods(true)
  }
})
</script>

<template>
  <div class="app-shell">
    <!-- 纯情绪抽象氛围背景层 -->
    <WeatherBackdrop
      :emotion="ui.currentEmotion"
      :intensity="ui.currentIntensity"
      :quiet-mode="ui.quietMode"
    />

    <!-- 前景内容层 -->
    <div class="app-foreground">
      <AppNav />

      <main class="app-main">
        <RouterView v-slot="{ Component }">
          <Transition name="fade-slide" mode="out-in">
            <component :is="Component" />
          </Transition>
        </RouterView>
      </main>
    </div>

    <!-- 全局跨页不断流情绪音乐播放器与歌单抽屉 -->
    <MiniMusicPlayer />
    <MusicDrawer />

    <!-- 全局轻量吐司通知 -->
    <Transition name="fade-slide">
      <div v-if="ui.toast" :key="ui.toast.id" class="toast-pill" :class="ui.toast.tone" role="status">
        {{ ui.toast.text }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.app-shell {
  position: relative;
  min-height: 100vh;
}

.app-foreground {
  position: relative;
  z-index: 10;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-main {
  flex: 1;
}

.toast-pill {
  position: fixed;
  left: 24px;
  bottom: 24px;
  z-index: 95;
  max-width: min(420px, calc(100vw - 32px));
  padding: 10px 18px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  backdrop-filter: blur(18px);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-primary);
  text-align: left;
  pointer-events: none;
}

.toast-pill.success {
  border-color: rgba(52, 211, 153, 0.55);
}

.toast-pill.warn {
  border-color: var(--danger);
}

@media (max-width: 768px) {
  .toast-pill {
    left: 50%;
    top: 62px;
    bottom: auto;
    transform: translateX(-50%);
    text-align: center;
  }
}
</style>
