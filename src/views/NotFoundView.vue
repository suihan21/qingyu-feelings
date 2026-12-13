<script setup lang="ts">
import { CloudSun, Compass } from 'lucide-vue-next'
</script>

<template>
  <section class="not-found-page">
    <div class="glass-card-strong nf-card">
      <div class="nf-icon">
        <Compass :size="30" />
      </div>
      <span class="nf-code">404</span>
      <h1 class="serif-title nf-title">这阵风把页面吹远了</h1>
      <p class="nf-desc">
        你访问的地址不存在或已变更。不如先回到情绪站歇五分钟，选一种此刻的心情氛围。
      </p>
      <div class="nf-actions">
        <RouterLink to="/" class="btn-primary">
          <CloudSun :size="16" />
          <span>回到情绪站</span>
        </RouterLink>
        <RouterLink to="/shredder" class="btn-ghost">
          <span>去私密碎纸机</span>
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.not-found-page {
  width: 100%;
  max-width: 520px;
  margin: 0 auto;
  padding: 56px 18px 120px;
}

.nf-card {
  padding: 42px 28px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.nf-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--accent-soft);
  color: var(--accent);
}

.nf-code {
  font-size: 12px;
  letter-spacing: 0.16em;
  color: var(--text-muted);
}

.nf-title {
  margin: 0;
  font-size: 24px;
}

.nf-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.75;
  color: var(--text-secondary);
}

.nf-actions {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}
</style>
