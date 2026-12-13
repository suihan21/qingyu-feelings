<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  CalendarDays,
  Download,
  HeartHandshake,
  Lock,
  LockKeyhole,
  LogOut,
  MessageCircleHeart,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-vue-next'
import PrivacyTermsModal from '@/components/common/PrivacyTermsModal.vue'
import MoodCalendar from '@/components/profile/MoodCalendar.vue'
import WeeklyTrendChart from '@/components/profile/WeeklyTrendChart.vue'
import { SECRET_THEME_MAP } from '@/constants/secrets'
import { INTENT_TAG_MAP } from '@/constants/weather'
import { useAuthStore } from '@/stores/authStore'
import { useMoodStore } from '@/stores/moodStore'
import { useSecretStore } from '@/stores/secretStore'
import { useTreeholeStore } from '@/stores/treeholeStore'
import { useUiStore } from '@/stores/uiStore'

const router = useRouter()
const auth = useAuthStore()
const moodStore = useMoodStore()
const treeholeStore = useTreeholeStore()
const secretStore = useSecretStore()
const ui = useUiStore()

const activeTab = ref<'weather' | 'treehole' | 'secrets'>('weather')
const confirmWithdrawId = ref<string | null>(null)
const showTerms = ref(false)

async function loadProfileData() {
  await Promise.allSettled([
    moodStore.fetchMyMoods(false),
    treeholeStore.fetchMyPosts(),
    secretStore.fetchMySecretsAndQuota()
  ])
}

onMounted(async () => {
  await auth.init()
  if (auth.isAuthenticated) {
    await loadProfileData()
  }
})

watch(
  () => auth.isAuthenticated,
  async (loggedIn) => {
    if (loggedIn) {
      await loadProfileData()
    }
  }
)

async function handleDeleteMood(id: string) {
  try {
    await moodStore.deleteMood(id)
    ui.showToast('已删除该条情绪记录', 'info')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '删除情绪记录失败', 'warn')
  }
}

async function handleDeletePost(postId: string) {
  try {
    await treeholeStore.deletePost(postId)
    ui.showToast('已从树洞公共流与个人足迹中移除', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '删除树洞失败', 'warn')
  }
}

async function handleWithdrawSecret(secretId: string) {
  if (confirmWithdrawId.value !== secretId) {
    confirmWithdrawId.value = secretId
    return
  }
  try {
    await secretStore.withdrawSecret(secretId)
    confirmWithdrawId.value = null
    ui.showToast('已撤回并彻底销毁这封秘密', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '撤回秘密失败', 'warn')
  }
}

async function handleLogout() {
  await auth.logout()
  moodStore.clearLocalCache()
  secretStore.clearLocalCache()
  ui.showToast('已退出登录', 'info')
  router.push('/')
}

async function handleQuickDemo() {
  await auth.quickDemoLogin()
  await Promise.all([
    moodStore.fetchMyMoods(true),
    treeholeStore.fetchMyPosts(),
    secretStore.fetchMySecretsAndQuota()
  ])
  ui.showToast('欢迎回来，已加载个人情绪档案', 'success')
}

function handleExport() {
  moodStore.exportPersonalJson()
  ui.showToast('个人情绪档案 JSON 已开始下载', 'success')
}
</script>

<template>
  <section class="profile-page">
    <!-- 未登录引导 -->
    <div v-if="!auth.isAuthenticated" class="glass-card guest-card">
      <Lock :size="28" class="guest-icon" />
      <h1 class="serif-title">你的个人情绪空间</h1>
      <p>
        登录后即可沉淀专属的情绪月历与近 7 天心情曲线，并集中查看自己发过的树洞与收到的抱抱。情绪记录严格仅本人可见。
      </p>
      <div class="guest-actions">
        <button v-if="!auth.cloudMode" type="button" class="btn-primary" @click="handleQuickDemo">
          <Sparkles :size="15" />
          <span>一键体验登录（含示例数据）</span>
        </button>
        <RouterLink
          to="/auth?redirect=/profile"
          :class="auth.cloudMode ? 'btn-primary' : 'btn-ghost'"
        >
          邮箱验证码登录
        </RouterLink>
      </div>
    </div>

    <!-- 已登录：双链路唯一交汇点 -->
    <template v-else>
      <div class="glass-card profile-header">
        <div class="user-row">
          <div class="user-info">
            <h1 class="serif-title user-name">{{ auth.currentUser?.nickname }}</h1>
            <span class="user-email">{{ auth.currentUser?.email }}</span>
            <span class="isolation-badge">
              <Lock :size="12" />
              <span>情绪档案仅自己可见 · 他人永远无法查看</span>
            </span>
          </div>

          <div class="header-btns">
            <RouterLink v-if="auth.isAdmin" to="/admin" class="btn-ghost">
              <ShieldCheck :size="15" />
              <span>管理后台</span>
            </RouterLink>
            <button type="button" class="btn-ghost" @click="showTerms = true">
              <span>隐私说明</span>
            </button>
            <button type="button" class="btn-ghost" @click="handleExport">
              <Download :size="15" />
              <span>导出情绪 JSON</span>
            </button>
            <button type="button" class="btn-ghost" @click="handleLogout">
              <LogOut :size="15" />
              <span>退出</span>
            </button>
          </div>
        </div>

        <!-- 四项柔和统计 -->
        <div class="stats-grid">
          <div class="stat-item">
            <strong>{{ moodStore.uniqueCheckinDays }}</strong>
            <span>已记录情绪天数</span>
          </div>
          <div class="stat-item">
            <strong>{{ treeholeStore.myPosts.length }}</strong>
            <span>放进树洞的心事</span>
          </div>
          <div class="stat-item">
            <strong>{{ treeholeStore.totalReceivedHugs }}</strong>
            <span>收到的温暖抱抱</span>
          </div>
          <div class="stat-item">
            <strong>{{ secretStore.mySecrets.length }}</strong>
            <span>封存的秘密</span>
          </div>
        </div>
      </div>

      <!-- 三足迹视图切换 -->
      <div class="tab-bar" role="tablist" aria-label="个人空间足迹切换">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'weather'"
          class="tab-pill"
          :class="{ active: activeTab === 'weather' }"
          @click="activeTab = 'weather'"
        >
          <CalendarDays :size="15" />
          <span>我的情绪档案（仅自己可见）</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'treehole'"
          class="tab-pill"
          :class="{ active: activeTab === 'treehole' }"
          @click="activeTab = 'treehole'"
        >
          <MessageCircleHeart :size="15" />
          <span>我的树洞足迹（{{ treeholeStore.myPosts.length }}）</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'secrets'"
          class="tab-pill"
          :class="{ active: activeTab === 'secrets' }"
          @click="activeTab = 'secrets'"
        >
          <LockKeyhole :size="15" />
          <span>我封存的秘密（{{ secretStore.mySecrets.length }}）</span>
        </button>
      </div>

      <!-- Tab 1: 天气档案 -->
      <div v-if="activeTab === 'weather'" class="tab-content">
        <WeeklyTrendChart :points="moodStore.weeklyStory" :surface-tone="ui.surfaceTone" />
        <MoodCalendar :records-by-date="moodStore.recordsByDate" @delete-record="handleDeleteMood" />
      </div>

      <!-- Tab 2: 我的树洞足迹 -->
      <div v-else-if="activeTab === 'treehole'" class="tab-content">
        <div v-if="treeholeStore.myPosts.length === 0" class="glass-card empty-box">
          <p>你还没有发布过树洞心事。有想说的话，随时可以匿名去树洞坐坐。</p>
          <RouterLink to="/treehole?compose=1" class="btn-primary">去写一条树洞</RouterLink>
        </div>

        <div v-else class="my-posts-list">
          <article v-for="post in treeholeStore.myPosts" :key="post.id" class="glass-card my-post-card">
            <div class="my-post-top">
              <div class="badges">
                <span class="alias-tag">{{ post.isAnonymous ? `对外化名：${post.alias}` : `公开昵称：${post.alias}` }}</span>
                <span class="intent-tag">{{ INTENT_TAG_MAP[post.intentTag].label }}</span>
              </div>
              <button type="button" class="del-post-btn" @click="handleDeletePost(post.id)">
                <Trash2 :size="14" />
                <span>删除</span>
              </button>
            </div>

            <p class="my-post-body">{{ post.content }}</p>

            <div class="my-post-meta">
              <span class="hug-summary">
                <HeartHandshake :size="15" />
                <span>收到 {{ post.hugCount }} 个抱抱 · {{ post.replyCount }} 条回应</span>
              </span>
              <span class="date-txt">{{ new Date(post.createdAt).toLocaleString('zh-CN') }}</span>
            </div>

            <div v-if="post.replies.length > 0" class="my-post-replies">
              <div v-for="r in post.replies" :key="r.id" class="mini-reply">
                <strong>{{ r.alias }}：</strong>
                <span>{{ r.content }}</span>
              </div>
            </div>
          </article>
        </div>
      </div>

      <!-- Tab 3: 我封存的秘密 -->
      <div v-else class="tab-content">
        <div v-if="secretStore.mySecrets.length === 0" class="glass-card empty-box">
          <p>你还没有封存过秘密。写下一封不能对熟人说的心事，去换一封陌生人的火漆来信吧。</p>
          <RouterLink to="/secrets" class="btn-primary">去封存一封秘密</RouterLink>
        </div>

        <div v-else class="my-posts-list">
          <article
            v-for="secret in secretStore.mySecrets"
            :key="secret.id"
            class="glass-card my-post-card"
          >
            <div class="my-post-top">
              <div class="badges">
                <span class="alias-tag">
                  <i
                    class="seal-mini-dot"
                    :style="{ backgroundColor: SECRET_THEME_MAP[secret.theme].sealColor }"
                  />
                  {{ secret.sealCode }}
                </span>
                <span class="intent-tag">{{ SECRET_THEME_MAP[secret.theme].label }}</span>
              </div>
              <button
                type="button"
                class="del-post-btn"
                @click="handleWithdrawSecret(secret.id)"
              >
                <Trash2 :size="14" />
                <span>{{ confirmWithdrawId === secret.id ? '再次点击确认销毁' : '撤回销毁' }}</span>
              </button>
            </div>

            <p class="my-post-body">{{ secret.content }}</p>

            <div class="my-post-meta">
              <span class="secret-kept-summary">
                <LockKeyhole :size="14" />
                <span>
                  {{
                    secret.keptCount > 0
                      ? `已被 ${secret.keptCount} 位陌生人静静替你保密`
                      : '正在漂流中，等待第一位替你保密的陌生人'
                  }}
                </span>
              </span>
              <span class="date-txt">{{ new Date(secret.createdAt).toLocaleString('zh-CN') }}</span>
            </div>
          </article>
        </div>
      </div>
    </template>

    <PrivacyTermsModal :visible="showTerms" @close="showTerms = false" />
  </section>
</template>

<style scoped>
.profile-page {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  padding: 20px 18px 124px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.guest-card {
  padding: 46px 26px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.guest-icon {
  color: var(--accent);
}

.guest-card h1 {
  margin: 0;
  font-size: 26px;
}

.guest-card p {
  margin: 0;
  max-width: 480px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.guest-actions {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

.profile-header {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.user-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.user-info {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.user-name {
  margin: 0;
  font-size: 24px;
}

.user-email {
  font-size: 13px;
  color: var(--text-muted);
}

.isolation-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  padding: 4px 10px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  font-size: 11.5px;
  color: var(--text-secondary);
  width: fit-content;
}

.header-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 640px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.stat-item {
  padding: 14px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.stat-item strong {
  font-size: 24px;
  font-weight: 600;
}

.stat-item span {
  font-size: 12px;
  color: var(--text-muted);
}

.tab-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tab-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 18px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-secondary);
  backdrop-filter: blur(14px);
}

.tab-pill.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

.tab-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.empty-box {
  padding: 36px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  color: var(--text-secondary);
}

.my-posts-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.my-post-card {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.my-post-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.alias-tag,
.intent-tag {
  padding: 3px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
}

.alias-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--glass-bg-subtle);
  color: var(--text-secondary);
}

.seal-mini-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.secret-kept-summary {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--accent);
  font-weight: 500;
}

.intent-tag {
  background: var(--accent-soft);
  color: var(--accent);
}

.del-post-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--danger);
}

.del-post-btn:hover {
  background: var(--danger-soft);
}

.my-post-body {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.75;
  white-space: pre-wrap;
}

.my-post-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.hug-summary {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--warm-rose);
  font-weight: 500;
}

.my-post-replies {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.mini-reply {
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary);
}
</style>
