<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import {
  CloudSun,
  Headphones,
  LockKeyhole,
  MessageCircleHeart,
  PauseCircle,
  ShieldCheck,
  Sparkles,
  Trash2,
  User
} from 'lucide-vue-next'
import { useAuthStore } from '@/stores/authStore'
import { useMusicStore } from '@/stores/musicStore'
import { useUiStore } from '@/stores/uiStore'

const route = useRoute()
const router = useRouter()
const ui = useUiStore()
const auth = useAuthStore()
const music = useMusicStore()

const navItems = [
  { to: '/', name: 'weather', label: '情绪站', icon: CloudSun },
  { to: '/treehole', name: 'treehole', label: '树洞', icon: MessageCircleHeart },
  { to: '/secrets', name: 'secrets', label: '秘密', icon: LockKeyhole },
  { to: '/shredder', name: 'shredder', label: '碎纸机', icon: Trash2 },
  { to: '/profile', name: 'profile', label: '我的', icon: User }
]

function goAccount() {
  router.push(auth.isAuthenticated ? '/profile' : '/auth')
}
</script>

<template>
  <header class="top-bar">
    <RouterLink to="/" class="brand-link">
      <span class="brand-badge">
        <CloudSun :size="18" />
      </span>
      <div class="brand-text">
        <span class="brand-name serif-title">晴雨间</span>
        <span class="brand-sub">情绪天气站 × 匿名树洞</span>
      </div>
    </RouterLink>

    <!-- 桌面端顶部悬浮胶囊导航（保持极简 4 项） -->
    <nav class="capsule-nav desktop-nav" aria-label="主导航">
      <RouterLink
        v-for="item in navItems"
        :key="item.name"
        :to="item.to"
        class="nav-pill"
        :class="{ active: route.name === item.name }"
      >
        <component :is="item.icon" :size="16" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>

    <!-- 右上角环境与音乐控制胶囊 -->
    <div class="utility-group">
      <RouterLink
        v-if="auth.isAdmin"
        to="/admin"
        class="icon-pill"
        :class="{ highlighted: route.name === 'admin' }"
        title="管理后台（运营看板与内容审核）"
        aria-label="打开管理后台"
      >
        <ShieldCheck :size="16" />
      </RouterLink>

      <button
        type="button"
        class="icon-pill"
        :class="{ highlighted: music.isPlaying || music.drawerOpen }"
        :title="music.isPlaying ? `正在播放：${music.currentTrack?.title}（点击展开歌单）` : '打开情绪分类歌单'"
        aria-label="打开情绪分类歌单"
        @click="music.openDrawer()"
      >
        <Headphones :size="16" />
      </button>

      <button
        type="button"
        class="icon-pill"
        :class="{ highlighted: ui.quietMode }"
        :title="ui.quietMode ? '静谧模式已开启（点击恢复氛围动效）' : '开启静谧模式（减缓背景氛围动效）'"
        :aria-label="ui.quietMode ? '关闭静谧模式' : '开启静谧模式'"
        @click="ui.toggleQuietMode()"
      >
        <PauseCircle v-if="ui.quietMode" :size="16" />
        <Sparkles v-else :size="16" />
      </button>

      <button type="button" class="account-pill" :aria-label="auth.isAuthenticated ? '个人空间' : '登录'" @click="goAccount">
        <span class="account-dot" :class="{ online: auth.isAuthenticated }" />
        <User :size="14" class="mobile-user-icon" />
        <span class="account-label">
          {{ auth.isAuthenticated ? auth.currentUser?.nickname : '登录' }}
        </span>
      </button>
    </div>
  </header>

  <!-- 移动端底部悬浮导航 -->
  <nav class="capsule-nav mobile-nav" aria-label="移动端主导航">
    <RouterLink
      v-for="item in navItems"
      :key="item.name"
      :to="item.to"
      class="nav-pill"
      :class="{ active: route.name === item.name }"
    >
      <component :is="item.icon" :size="18" />
      <span>{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.top-bar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  max-width: 1080px;
  margin: 0 auto;
  padding: 16px 20px 10px;
}

.brand-link {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 6px 12px 6px 8px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  transition: transform 0.2s ease;
}

.brand-link:hover {
  transform: translateY(-1px);
}

.brand-badge {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  color: var(--accent);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.brand-name {
  font-size: 15px;
  font-weight: 600;
}

.brand-sub {
  font-size: 10.5px;
  color: var(--text-muted);
}

.capsule-nav {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-secondary);
  transition: background 0.22s ease, color 0.22s ease, transform 0.18s ease;
}

.nav-pill:hover {
  color: var(--text-primary);
  background: var(--glass-bg-subtle);
}

.nav-pill.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
}

.utility-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.icon-pill {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  color: var(--text-secondary);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: background 0.2s ease, color 0.2s ease, transform 0.18s ease;
}

.icon-pill:hover {
  background: var(--pill-hover);
  color: var(--text-primary);
  transform: translateY(-1px);
}

.icon-pill.highlighted {
  color: var(--accent);
  border-color: var(--accent);
}

.account-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 36px;
  padding: 0 14px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 13px;
  font-weight: 500;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: background 0.2s ease, transform 0.18s ease;
}

.account-pill:hover {
  background: var(--pill-hover);
  transform: translateY(-1px);
}

.account-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--text-muted);
}

.account-dot.online {
  background: #34d399;
  box-shadow: 0 0 8px rgba(52, 211, 153, 0.7);
}

.mobile-user-icon {
  display: none;
}

.mobile-nav {
  display: none;
}

@media (max-width: 768px) {
  .top-bar {
    padding: 12px 14px 8px;
  }

  .brand-sub,
  .account-label {
    display: none;
  }

  .mobile-user-icon {
    display: inline-flex;
  }

  .account-pill {
    padding: 0 11px;
  }

  .desktop-nav {
    display: none;
  }

  .mobile-nav {
    display: flex;
    position: fixed;
    left: 50%;
    bottom: 14px;
    transform: translateX(-50%);
    z-index: 40;
    width: calc(100% - 28px);
    max-width: 400px;
    justify-content: space-around;
  }

  .mobile-nav .nav-pill {
    flex-direction: column;
    gap: 2px;
    padding: 7px 10px;
    font-size: 11px;
    white-space: nowrap;
  }
}
</style>
