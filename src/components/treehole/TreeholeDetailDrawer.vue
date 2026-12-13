<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Flag, HeartHandshake, Lock, Send, Sparkles, Trash2, X } from 'lucide-vue-next'
import { INTENT_TAG_MAP, REPORT_REASONS, WARM_PRESET_REPLIES } from '@/constants/weather'
import { useAuthStore } from '@/stores/authStore'
import { useTreeholeStore } from '@/stores/treeholeStore'
import { useUiStore } from '@/stores/uiStore'
import type { TreeholePostPublic } from '@/types/domain'
import { checkContentSafety } from '@/utils/safetyFilter'

const props = defineProps<{
  post: TreeholePostPublic | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'crisis'): void
}>()

const router = useRouter()
const auth = useAuthStore()
const treeholeStore = useTreeholeStore()
const ui = useUiStore()

const replyInput = ref('')
const sending = ref(false)
const showReportBox = ref(false)
const reportReason = ref(REPORT_REASONS[0])
const reportingReplyId = ref<string | null>(null)
const replyReportReason = ref(REPORT_REASONS[0])
const confirmDelete = ref(false)

const tagMeta = computed(() => (props.post ? INTENT_TAG_MAP[props.post.intentTag] : null))

function formatTime(iso: string): string {
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60000))
  if (diffMin < 60) return `${diffMin} 分钟前`
  const hours = Math.floor(diffMin / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

function ensureLoggedIn(): boolean {
  if (auth.isAuthenticated) return true
  ui.showToast('请先登录后再送出抱抱或温暖回应', 'info')
  emit('close')
  router.push({ path: '/auth', query: { redirect: '/treehole' } })
  return false
}

async function handleHug() {
  if (!props.post || !ensureLoggedIn()) return
  try {
    const res = await treeholeStore.toggleHug(props.post.id)
    if (res.hasHugged) {
      ui.showToast('已送出一个温暖的抱抱', 'success', 2000)
    }
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '操作抱抱失败，请稍后重试', 'warn')
  }
}

async function sendPreset(sentence: string) {
  if (!props.post || !ensureLoggedIn()) return
  sending.value = true
  try {
    await treeholeStore.addReply(props.post.id, sentence, true)
    ui.showToast('暖心短句已送达', 'success', 2000)
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '发送失败', 'warn')
  } finally {
    sending.value = false
  }
}

async function sendFreeReply() {
  if (!props.post || !replyInput.value.trim() || !ensureLoggedIn()) return
  const safety = checkContentSafety(replyInput.value)
  if (safety.level === 'crisis') {
    emit('crisis')
    return
  }
  if (safety.level === 'violation') {
    ui.showToast(safety.message || '内容未通过检测', 'warn')
    return
  }

  sending.value = true
  try {
    await treeholeStore.addReply(props.post.id, replyInput.value, false)
    replyInput.value = ''
    ui.showToast('回应已送出', 'success', 2000)
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '发送失败', 'warn')
  } finally {
    sending.value = false
  }
}

async function submitReport() {
  if (!props.post || !ensureLoggedIn()) return
  try {
    await treeholeStore.reportPost(props.post.id, reportReason.value)
    showReportBox.value = false
    ui.showToast('已保存内容快照并提交举报，感谢你守护社区安全', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '提交举报失败，请稍后重试', 'warn')
  }
}

async function submitReplyReport(replyId: string) {
  if (!ensureLoggedIn()) return
  try {
    await treeholeStore.reportReply(replyId, replyReportReason.value)
    reportingReplyId.value = null
    ui.showToast('已保存该条回应快照并提交审核，感谢守护社区温柔氛围', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '提交举报失败，请稍后重试', 'warn')
  }
}

async function handleDelete() {
  if (!props.post) return
  if (!confirmDelete.value) {
    confirmDelete.value = true
    return
  }
  try {
    await treeholeStore.deletePost(props.post.id)
    confirmDelete.value = false
    ui.showToast('已从树洞流中移除这条记录', 'success')
    emit('close')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '删除失败，请稍后重试', 'warn')
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-slide">
      <div
        v-if="props.post"
        class="drawer-mask"
        role="dialog"
        aria-modal="true"
        aria-label="树洞详情"
        @click.self="emit('close')"
      >
        <aside class="glass-card-strong drawer-panel">
          <div class="drawer-head">
            <div class="author-meta">
              <span class="alias-name">{{ props.post.alias }}</span>
              <span v-if="props.post.isAnonymous" class="tiny-badge">匿名</span>
              <span v-if="tagMeta" class="tiny-badge accent">{{ tagMeta.label }}</span>
              <span class="time-label">{{ formatTime(props.post.createdAt) }}</span>
            </div>
            <button type="button" class="close-btn" aria-label="关闭" @click="emit('close')">
              <X :size="18" />
            </button>
          </div>

          <p class="full-content">{{ props.post.content }}</p>

          <!-- 抱抱 & 治理操作栏 -->
          <div class="detail-bar">
            <button
              type="button"
              class="hug-pill"
              :class="{ active: props.post.hasHugged }"
              @click="handleHug"
            >
              <HeartHandshake :size="16" />
              <span>{{ props.post.hasHugged ? '已抱抱' : '给一个抱抱' }} · {{ props.post.hugCount }}</span>
            </button>

            <div class="tool-actions">
              <button
                v-if="props.post.isMine"
                type="button"
                class="subtle-btn danger"
                @click="handleDelete"
              >
                <Trash2 :size="14" />
                <span>{{ confirmDelete ? '再次点击确认删除' : '删除' }}</span>
              </button>
              <button
                v-else
                type="button"
                class="subtle-btn"
                @click="showReportBox = !showReportBox"
              >
                <Flag :size="14" />
                <span>举报</span>
              </button>
            </div>
          </div>

          <!-- 举报快照表单 -->
          <div v-if="showReportBox" class="report-panel">
            <span class="report-title">选择举报原因（系统将自动冻结当前内容快照供审核）</span>
            <select v-model="reportReason" class="report-select">
              <option v-for="r in REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
            </select>
            <div class="report-btns">
              <button type="button" class="btn-ghost" @click="showReportBox = false">取消</button>
              <button type="button" class="btn-primary" @click="submitReport">提交举报</button>
            </div>
          </div>

          <!-- 快捷暖心短句 -->
          <div class="preset-section">
            <span class="section-title">一键送出暖心短句</span>
            <div class="preset-chips">
              <button
                v-for="sentence in WARM_PRESET_REPLIES"
                :key="sentence"
                type="button"
                class="preset-chip"
                :disabled="sending"
                @click="sendPreset(sentence)"
              >
                {{ sentence }}
              </button>
            </div>
          </div>

          <!-- 回应列表 -->
          <div class="replies-section">
            <span class="section-title">温暖回应（{{ props.post.replies.length }}）</span>

            <div v-if="props.post.replies.length === 0" class="empty-replies">
              还没有人说话，你可以成为第一个递出温暖的人。
            </div>

            <div v-else class="reply-list">
              <div
                v-for="reply in props.post.replies"
                :key="reply.id"
                class="reply-item"
                :class="{ caretaker: reply.isCaretaker }"
              >
                <div class="reply-top">
                  <span class="reply-alias">
                    <Sparkles v-if="reply.isCaretaker" :size="13" />
                    <span>{{ reply.alias }}</span>
                    <em v-if="reply.isCaretaker" class="caretaker-tag">自动陪伴</em>
                  </span>
                  <div class="reply-right-meta">
                    <span class="time-label">{{ formatTime(reply.createdAt) }}</span>
                    <button
                      v-if="!reply.isCaretaker && !reply.isAuthor"
                      type="button"
                      class="reply-flag-btn"
                      title="举报这条回应"
                      @click="reportingReplyId = reportingReplyId === reply.id ? null : reply.id"
                    >
                      <Flag :size="11" />
                    </button>
                  </div>
                </div>
                <p class="reply-body">{{ reply.content }}</p>
                <div v-if="reportingReplyId === reply.id" class="reply-report-inline">
                  <select v-model="replyReportReason" class="report-select compact">
                    <option v-for="r in REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
                  </select>
                  <button type="button" class="btn-ghost compact-btn" @click="reportingReplyId = null">
                    取消
                  </button>
                  <button type="button" class="btn-primary compact-btn" @click="submitReplyReport(reply.id)">
                    举报回应
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- 条件自由回应区（#只想抱抱 自动锁住自由评论，远离说教） -->
          <div v-if="tagMeta?.allowFreeReply" class="reply-composer">
            <input
              v-model="replyInput"
              type="text"
              maxlength="200"
              class="reply-input"
              placeholder="写一句克制、温柔的回应（200 字以内）…"
              @keyup.enter="sendFreeReply"
            />
            <button
              type="button"
              class="btn-primary send-btn"
              :disabled="!replyInput.trim() || sending"
              @click="sendFreeReply"
            >
              <Send :size="15" />
            </button>
          </div>
          <div v-else class="hug-only-guard">
            <Lock :size="14" />
            <span>发帖人选择了「#只想抱抱」，本帖已关闭自由文字评论。用抱抱或快捷暖心短句陪伴 TA 吧。</span>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 65;
  display: flex;
  justify-content: flex-end;
  background: rgba(11, 18, 32, 0.5);
  backdrop-filter: blur(6px);
}

.drawer-panel {
  width: 100%;
  max-width: 500px;
  height: 100%;
  border-radius: 26px 0 0 26px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
}

.drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.author-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.alias-name {
  font-size: 14.5px;
  font-weight: 600;
}

.tiny-badge {
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  font-size: 11px;
  color: var(--text-secondary);
}

.tiny-badge.accent {
  background: var(--accent-soft);
  color: var(--accent);
}

.time-label {
  font-size: 12px;
  color: var(--text-muted);
}

.close-btn {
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
}

.full-content {
  margin: 0;
  font-size: 15.5px;
  line-height: 1.85;
  white-space: pre-wrap;
}

.detail-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--glass-border-subtle);
}

.hug-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  font-size: 13.5px;
  font-weight: 500;
  transition: transform 0.18s ease, background 0.2s ease, color 0.2s ease;
}

.hug-pill:hover {
  transform: scale(1.03);
}

.hug-pill.active {
  background: var(--warm-rose-soft);
  border-color: var(--warm-rose);
  color: var(--warm-rose);
}

.tool-actions {
  display: flex;
  gap: 8px;
}

.subtle-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: var(--radius-pill);
  font-size: 12.5px;
  color: var(--text-muted);
}

.subtle-btn:hover {
  background: var(--glass-bg-subtle);
  color: var(--text-primary);
}

.subtle-btn.danger {
  color: var(--danger);
}

.report-panel {
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.report-title {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.report-select {
  padding: 9px 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border-subtle);
  font-size: 13px;
}

.report-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.section-title {
  display: block;
  margin-bottom: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.preset-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.preset-chip {
  padding: 7px 12px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  font-size: 12.5px;
  color: var(--text-secondary);
  text-align: left;
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}

.preset-chip:hover:not(:disabled) {
  background: var(--warm-rose-soft);
  border-color: var(--warm-rose);
  color: var(--text-primary);
}

.replies-section {
  flex: 1;
}

.empty-replies {
  padding: 18px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}

.reply-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.reply-item {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
}

.reply-item.caretaker {
  border: 1px solid var(--accent);
  background: var(--accent-soft);
}

.reply-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.reply-alias {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
}

.caretaker-tag {
  font-style: normal;
  font-size: 11px;
  font-weight: 400;
  padding: 1px 6px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  color: var(--accent);
}

.reply-body {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.reply-right-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.reply-flag-btn {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  opacity: 0.72;
  transition: opacity 0.16s ease, background 0.16s ease, color 0.16s ease;
}

.reply-flag-btn:hover {
  opacity: 1;
  background: var(--danger-soft);
  color: var(--danger);
}

.reply-report-inline {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.report-select.compact {
  flex: 1 1 150px;
  padding: 6px 9px;
  font-size: 12px;
}

.compact-btn {
  padding: 5px 11px;
  font-size: 12px;
}

.reply-composer {
  display: flex;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--glass-border-subtle);
}

.reply-input {
  flex: 1;
  padding: 10px 14px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  outline: none;
  font-size: 13.5px;
}

.reply-input:focus {
  border-color: var(--accent);
}

.send-btn {
  padding: 0 16px;
}

.hug-only-guard {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-muted);
}

@media (max-width: 640px) {
  .drawer-panel {
    border-radius: 22px 22px 0 0;
    height: 88vh;
    align-self: flex-end;
  }
}
</style>
