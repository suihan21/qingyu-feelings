<script setup lang="ts">
import { computed, ref } from 'vue'
import { ListMusic, Minimize2, Music, Pause, Play, SkipForward } from 'lucide-vue-next'
import { MOOD_PLAYLIST_MAP } from '@/constants/musicCatalog'
import { EMOTION_MAP } from '@/constants/weather'
import { useMusicStore } from '@/stores/musicStore'

const music = useMusicStore()
const collapsed = ref(false)

const track = computed(() => music.currentTrack)

const accentColor = computed(() =>
  track.value ? EMOTION_MAP[track.value.mood].color : '#5DA9C9'
)

const moodBadge = computed(() =>
  track.value ? MOOD_PLAYLIST_MAP[track.value.mood].shortName : '情绪音乐'
)

const progressPct = computed(() => {
  if (!music.durationSec || music.durationSec <= 0) return 0
  return Math.min(100, Math.max(0, (music.currentTimeSec / music.durationSec) * 100))
})
</script>

<template>
  <div v-if="track" class="mini-player-anchor" :style="{ '--track-accent': accentColor }">
    <!-- 折叠态：轻巧唱片浮标 -->
    <button
      v-if="collapsed"
      type="button"
      class="glass-card-strong disc-fab"
      :class="{ playing: music.isPlaying }"
      :title="`展开播放器 · ${track.title}`"
      aria-label="展开情绪音乐播放器"
      @click="collapsed = false"
    >
      <Music :size="18" />
      <span v-if="music.isPlaying" class="fab-dot" />
    </button>

    <!-- 展开态：悬浮迷你胶囊播放器 -->
    <div v-else class="glass-card-strong mini-capsule" role="region" aria-label="情绪音乐播放器">
      <button
        type="button"
        class="track-trigger"
        title="展开情绪分类歌单"
        @click="music.openDrawer(track.mood)"
      >
        <span class="eq-badge" :class="{ active: music.isPlaying }">
          <template v-if="music.isPlaying">
            <i class="eq-bar b1" />
            <i class="eq-bar b2" />
            <i class="eq-bar b3" />
          </template>
          <Music v-else :size="15" />
        </span>

        <div class="track-meta">
          <span class="track-title">{{ track.title }}</span>
          <span class="track-sub">
            {{ EMOTION_MAP[track.mood].emoji }} {{ moodBadge }}
            <template v-if="music.followMood"> · 跟随情绪</template>
          </span>
        </div>
      </button>

      <div class="mini-controls">
        <button
          type="button"
          class="ctrl-btn primary"
          :title="music.isPlaying ? '暂停' : '播放'"
          :aria-label="music.isPlaying ? '暂停音乐' : '播放音乐'"
          @click="music.togglePlay()"
        >
          <Pause v-if="music.isPlaying" :size="15" />
          <Play v-else :size="15" />
        </button>

        <button
          type="button"
          class="ctrl-btn"
          title="下一首"
          aria-label="下一首"
          @click="music.nextTrack()"
        >
          <SkipForward :size="15" />
        </button>

        <button
          type="button"
          class="ctrl-btn"
          title="打开情绪分类歌单"
          aria-label="打开情绪分类歌单"
          @click="music.openDrawer()"
        >
          <ListMusic :size="15" />
        </button>

        <button
          type="button"
          class="ctrl-btn subtle"
          title="收起播放器"
          aria-label="收起播放器"
          @click="collapsed = true"
        >
          <Minimize2 :size="13" />
        </button>
      </div>

      <!-- 底部极细播放进度条 -->
      <div class="progress-rail">
        <div class="progress-fill" :style="{ width: `${progressPct}%` }" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.mini-player-anchor {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 45;
}

.disc-fab {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--track-accent);
  transition: transform 0.2s ease;
}

.disc-fab:hover {
  transform: scale(1.06);
}

.disc-fab.playing {
  border-color: var(--track-accent);
  box-shadow: 0 0 22px -6px var(--track-accent);
}

.fab-dot {
  position: absolute;
  top: 8px;
  right: 9px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--track-accent);
}

.mini-capsule {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px 11px 10px;
  border-radius: 20px;
  overflow: hidden;
  max-width: min(350px, calc(100vw - 28px));
}

.track-trigger {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  text-align: left;
  flex: 1;
}

.eq-badge {
  width: 34px;
  height: 34px;
  border-radius: 12px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2.5px;
  background: var(--glass-bg-subtle);
  color: var(--track-accent);
}

.eq-badge.active {
  background: color-mix(in srgb, var(--track-accent) 18%, transparent);
}

.eq-bar {
  display: block;
  width: 2.5px;
  height: 12px;
  border-radius: 99px;
  background: var(--track-accent);
  animation: eqBounce 0.9s ease-in-out infinite;
}

.eq-bar.b1 {
  animation-delay: 0s;
}
.eq-bar.b2 {
  animation-delay: -0.3s;
}
.eq-bar.b3 {
  animation-delay: -0.6s;
}

@keyframes eqBounce {
  0%,
  100% {
    transform: scaleY(0.35);
  }
  50% {
    transform: scaleY(1);
  }
}

.track-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.track-title {
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.track-sub {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-controls {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.ctrl-btn {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  transition: background 0.18s ease, color 0.18s ease, transform 0.16s ease;
}

.ctrl-btn:hover {
  background: var(--glass-bg-subtle);
  color: var(--text-primary);
}

.ctrl-btn.primary {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
}

.ctrl-btn.primary:hover {
  transform: scale(1.05);
}

.ctrl-btn.subtle {
  width: 24px;
  height: 24px;
  color: var(--text-muted);
}

.progress-rail {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2.5px;
  background: var(--glass-border-subtle);
}

.progress-fill {
  height: 100%;
  background: var(--track-accent);
  transition: width 0.45s linear;
}

@media (max-width: 768px) {
  .mini-player-anchor {
    right: 14px;
    bottom: 88px;
  }
}
</style>
