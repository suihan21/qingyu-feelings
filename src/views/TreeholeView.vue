<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EyeOff,
  HeartHandshake,
  MessageCircle,
  PenLine,
  Sparkles,
  Trash2
} from 'lucide-vue-next'
import CrisisSupportModal from '@/components/treehole/CrisisSupportModal.vue'
import TreeholeComposeModal from '@/components/treehole/TreeholeComposeModal.vue'
import TreeholeDetailDrawer from '@/components/treehole/TreeholeDetailDrawer.vue'
import { INTENT_TAG_MAP, INTENT_TAGS } from '@/constants/weather'
import { useAuthStore } from '@/stores/authStore'
import { useTreeholeStore } from '@/stores/treeholeStore'
import { useUiStore } from '@/stores/uiStore'
import type { TreeholeIntentTag, TreeholePostPublic } from '@/types/domain'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const treeholeStore = useTreeholeStore()
const ui = useUiStore()

const showComposer = ref(false)
const showCrisisModal = ref(false)
const activePostId = ref<string | null>(null)

const activePost = computed<TreeholePostPublic | null>(
  () => treeholeStore.publicPosts.find((p) => p.id === activePostId.value) || null
)

onMounted(async () => {
  await Promise.all([auth.init(), treeholeStore.fetchPublicFeed('all')])
  if (route.query.compose === '1') {
    openComposer()
    router.replace({ path: '/treehole' })
  }
})

function openComposer() {
  if (!auth.isAuthenticated) {
    ui.showToast('请先登录后再发布树洞（发布时默认对外匿名）', 'info', 3500)
    router.push({ path: '/auth', query: { redirect: '/treehole?compose=1' } })
    return
  }
  showComposer.value = true
}

async function selectFilter(tag: TreeholeIntentTag | 'all') {
  await treeholeStore.fetchPublicFeed(tag)
}

async function handleHug(post: TreeholePostPublic) {
  if (!auth.isAuthenticated) {
    ui.showToast('请先登录后再送出抱抱', 'info')
    router.push({ path: '/auth', query: { redirect: '/treehole' } })
    return
  }
  try {
    const res = await treeholeStore.toggleHug(post.id)
    if (res.hasHugged) {
      ui.showToast('送出了一个暖暖的抱抱', 'success', 1800)
    }
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '操作抱抱失败，请稍后重试', 'warn')
  }
}

async function handleHide(postId: string) {
  if (!auth.isAuthenticated) {
    treeholeStore.publicPosts = treeholeStore.publicPosts.filter((p) => p.id !== postId)
    ui.showToast('已在本页暂时折叠（登录后可跨设备记住隐藏状态）', 'info', 2600)
    return
  }
  try {
    await treeholeStore.hidePostLocally(postId)
    ui.showToast('已折叠这条树洞，不再对你展示', 'info', 2200)
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '折叠失败，请稍后重试', 'warn')
  }
}

async function handleDelete(postId: string) {
  try {
    await treeholeStore.deletePost(postId)
    ui.showToast('已删除你的树洞', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '删除失败，请稍后重试', 'warn')
  }
}

function formatRelativeTime(iso: string): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (diffMin < 60) return `${diffMin} 分钟前`
  const hours = Math.floor(diffMin / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}
</script>

<template>
  <section class="treehole-page">
    <div class="treehole-head">
      <div class="head-copy">
        <span class="sort-badge">
          <Sparkles :size="13" />
          <span>暖心排序 · 优先看见还没收到抱抱的心事</span>
        </span>
        <h1 class="serif-title head-title">匿名树洞广场</h1>
        <p class="head-desc">
          对外隐藏昵称与属地，单帖独立化名。这里不用点赞评判对错，只用抱抱和温柔回应陪彼此坐一会儿。
        </p>
      </div>

      <button type="button" class="btn-primary compose-cta" @click="openComposer">
        <PenLine :size="16" />
        <span>写一条树洞</span>
      </button>
    </div>

    <!-- 意图标签筛选 -->
    <div class="filter-bar" role="tablist" aria-label="树洞氛围筛选">
      <button
        type="button"
        class="filter-pill"
        :class="{ active: treeholeStore.activeTag === 'all' }"
        @click="selectFilter('all')"
      >
        全部心事
      </button>
      <button
        v-for="tag in INTENT_TAGS"
        :key="tag.id"
        type="button"
        class="filter-pill"
        :class="{ active: treeholeStore.activeTag === tag.id }"
        @click="selectFilter(tag.id)"
      >
        {{ tag.label }}
      </button>
    </div>

    <!-- 公共流卡片 -->
    <div v-if="treeholeStore.publicPosts.length === 0" class="glass-card empty-feed">
      <p>这个标签下暂时很安静，要成为第一个分享心事的人吗？</p>
      <button type="button" class="btn-primary" @click="openComposer">写一条树洞</button>
    </div>

    <div v-else class="feed-list">
      <article v-for="post in treeholeStore.publicPosts" :key="post.id" class="glass-card post-card">
        <div class="post-top">
          <div class="post-author">
            <span class="alias">{{ post.alias }}</span>
            <span class="tag-chip">{{ INTENT_TAG_MAP[post.intentTag].label }}</span>
            <span v-if="post.hugCount === 0" class="zero-hug-chip">等待第一个抱抱</span>
          </div>
          <span class="post-time">{{ formatRelativeTime(post.createdAt) }}</span>
        </div>

        <p class="post-body" @click="activePostId = post.id">{{ post.content }}</p>

        <!-- 首条暖心回应预览 -->
        <div v-if="post.replies.length > 0" class="reply-preview" @click="activePostId = post.id">
          <span class="preview-author">{{ post.replies[0].alias }}：</span>
          <span class="preview-text">{{ post.replies[0].content }}</span>
        </div>

        <div class="post-footer">
          <div class="left-actions">
            <button
              type="button"
              class="hug-btn"
              :class="{ active: post.hasHugged }"
              @click="handleHug(post)"
            >
              <HeartHandshake :size="16" />
              <span>{{ post.hasHugged ? '已抱抱' : '抱抱' }}</span>
              <strong v-if="post.hugCount > 0">{{ post.hugCount }}</strong>
            </button>

            <button type="button" class="reply-btn" @click="activePostId = post.id">
              <MessageCircle :size="15" />
              <span>
                {{
                  post.replyCount > 0
                    ? `${post.replyCount} 条暖心回应`
                    : INTENT_TAG_MAP[post.intentTag].allowFreeReply
                      ? '温柔回应'
                      : '送一句暖话'
                }}
              </span>
            </button>
          </div>

          <div class="right-actions">
            <button
              v-if="post.isMine"
              type="button"
              class="mini-action danger"
              title="删除我的树洞"
              @click="handleDelete(post.id)"
            >
              <Trash2 :size="14" />
              <span>删除</span>
            </button>
            <button
              v-else
              type="button"
              class="mini-action"
              title="不想看这条"
              @click="handleHide(post.id)"
            >
              <EyeOff :size="14" />
              <span>不想看</span>
            </button>
          </div>
        </div>
      </article>
    </div>

    <TreeholeComposeModal
      :visible="showComposer"
      @close="showComposer = false"
      @crisis="showCrisisModal = true"
    />

    <TreeholeDetailDrawer
      :post="activePost"
      @close="activePostId = null"
      @crisis="showCrisisModal = true"
    />

    <CrisisSupportModal :visible="showCrisisModal" @close="showCrisisModal = false" />
  </section>
</template>

<style scoped>
.treehole-page {
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
  padding: 20px 18px 124px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.treehole-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 4px;
}

.head-copy {
  flex: 1 1 360px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.sort-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 12px;
  color: var(--text-secondary);
}

.head-title {
  margin: 0;
  font-size: 28px;
}

.head-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--text-secondary);
}

.compose-cta {
  padding: 12px 22px;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filter-pill {
  padding: 7px 15px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 13px;
  color: var(--text-secondary);
  backdrop-filter: blur(12px);
  transition: background 0.2s ease, color 0.2s ease;
}

.filter-pill:hover {
  background: var(--pill-hover);
  color: var(--text-primary);
}

.filter-pill.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

.empty-feed {
  padding: 40px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  color: var(--text-secondary);
}

.feed-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.post-card {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 13px;
}

.post-card:hover {
  transform: translateY(-2px);
}

.post-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.post-author {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.alias {
  font-size: 14px;
  font-weight: 600;
}

.tag-chip {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11.5px;
  font-weight: 500;
}

.zero-hug-chip {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--warm-rose-soft);
  color: var(--warm-rose);
  font-size: 11px;
  font-weight: 500;
}

.post-time {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
}

.post-body {
  margin: 0;
  font-size: 15px;
  line-height: 1.8;
  white-space: pre-wrap;
  cursor: pointer;
}

.reply-preview {
  padding: 10px 13px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary);
  cursor: pointer;
}

.preview-author {
  font-weight: 600;
  color: var(--text-primary);
}

.post-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 4px;
}

.left-actions,
.right-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hug-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  font-size: 13px;
  transition: transform 0.18s ease, background 0.2s ease, border-color 0.2s ease, color 0.2s ease;
}

.hug-btn:hover {
  transform: scale(1.04);
  background: var(--warm-rose-soft);
}

.hug-btn.active {
  background: var(--warm-rose-soft);
  border-color: var(--warm-rose);
  color: var(--warm-rose);
}

.reply-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 13px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  font-size: 13px;
  color: var(--text-secondary);
}

.reply-btn:hover {
  background: var(--pill-hover);
  color: var(--text-primary);
}

.mini-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 9px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--text-muted);
}

.mini-action:hover {
  background: var(--glass-bg-subtle);
  color: var(--text-primary);
}

.mini-action.danger:hover {
  color: var(--danger);
}
</style>
