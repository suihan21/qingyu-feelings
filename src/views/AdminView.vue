<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Ban, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-vue-next'
import { dataAdapter } from '@/adapters'
import { useAuthStore } from '@/stores/authStore'
import { useUiStore } from '@/stores/uiStore'
import type { AdminModerationAction, AdminReportItem, AdminReportStatus } from '@/types/domain'

const auth = useAuthStore()
const ui = useUiStore()

const statusFilter = ref<AdminReportStatus | 'ALL'>('PENDING')
const reports = ref<AdminReportItem[]>([])
const loading = ref(false)
const actingId = ref<string | null>(null)
const errorMsg = ref('')

const filterOptions: Array<{ value: AdminReportStatus | 'ALL'; label: string }> = [
  { value: 'PENDING', label: '待审核' },
  { value: 'REMOVED', label: '已下架' },
  { value: 'DISMISSED', label: '已忽略' },
  { value: 'ALL', label: '全部记录' }
]

async function fetchReports() {
  if (!auth.isAdmin) return
  loading.value = true
  errorMsg.value = ''
  try {
    reports.value = await dataAdapter.admin.listReports(statusFilter.value)
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载举报队列失败'
  } finally {
    loading.value = false
  }
}

async function selectStatus(next: AdminReportStatus | 'ALL') {
  statusFilter.value = next
  await fetchReports()
}

async function handleAction(reportId: string, action: AdminModerationAction) {
  actingId.value = reportId
  try {
    await dataAdapter.admin.handleReport(reportId, action)
    const msg =
      action === 'remove_and_ban'
        ? '已下架该内容并限制发布者互动权限'
        : action === 'remove'
          ? '已下架该违规内容'
          : '已标记该举报为忽略'
    ui.showToast(msg, 'success')
    await fetchReports()
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '处置失败', 'warn')
  } finally {
    actingId.value = null
  }
}

onMounted(async () => {
  await auth.init()
  if (auth.isAdmin) {
    await fetchReports()
  }
})

function statusLabel(s: AdminReportStatus): string {
  if (s === 'PENDING') return '待审核'
  if (s === 'REMOVED') return '已下架'
  return '已忽略'
}
</script>

<template>
  <section class="admin-page">
    <!-- 非管理员访问拦截 -->
    <div v-if="!auth.isAuthenticated || !auth.isAdmin" class="glass-card guard-card">
      <ShieldAlert :size="30" class="guard-ico" />
      <h1 class="serif-title">仅站点管理员可访问</h1>
      <p>
        内容安全审核台受服务端 <code>app_metadata.role = 'admin'</code> 严格鉴权，普通账号无法查看举报快照或执行治理操作。
      </p>
      <RouterLink to="/" class="btn-primary">返回情绪站</RouterLink>
    </div>

    <!-- 管理员轻审核队列 -->
    <template v-else>
      <div class="admin-head">
        <div>
          <span class="admin-badge">
            <ShieldCheck :size="13" />
            <span>内容安全轻治理后台 · 严格与情绪档案隔离</span>
          </span>
          <h1 class="serif-title admin-title">举报快照审核队列</h1>
          <p class="admin-sub">
            此处仅展示用户主动举报的树洞或秘密冻结快照，永远无法访问任何用户的私密情绪日历。
          </p>
        </div>

        <button type="button" class="btn-ghost" :disabled="loading" @click="fetchReports">
          <RefreshCw :size="15" />
          <span>刷新队列</span>
        </button>
      </div>

      <div class="filter-row" role="tablist" aria-label="审核状态筛选">
        <button
          v-for="opt in filterOptions"
          :key="opt.value"
          type="button"
          role="tab"
          :aria-selected="statusFilter === opt.value"
          class="filter-pill"
          :class="{ active: statusFilter === opt.value }"
          @click="selectStatus(opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>

      <p v-if="errorMsg" class="err-banner">{{ errorMsg }}</p>

      <div v-if="loading && reports.length === 0" class="glass-card empty-card">
        正在加载审核队列…
      </div>

      <div v-else-if="reports.length === 0" class="glass-card empty-card">
        当前筛选下暂无举报记录，社区一片平和。
      </div>

      <div v-else class="report-list">
        <article v-for="rep in reports" :key="rep.id" class="glass-card report-card">
          <div class="rep-top">
            <div class="rep-tags">
              <span class="type-chip" :class="rep.targetType">
                {{ rep.targetType === 'treehole' ? '匿名树洞' : '不能说的秘密' }}
              </span>
              <span class="status-chip" :class="rep.status.toLowerCase()">
                {{ statusLabel(rep.status) }}
              </span>
              <span class="reason-txt">举报原因：{{ rep.reason }}</span>
            </div>
            <span class="rep-time">{{ new Date(rep.createdAt).toLocaleString('zh-CN') }}</span>
          </div>

          <div class="snapshot-box">
            <span class="snapshot-label">冻结内容快照</span>
            <p class="snapshot-text">{{ rep.contentSnapshot }}</p>
          </div>

          <div v-if="rep.status === 'PENDING'" class="rep-actions">
            <button
              type="button"
              class="btn-danger"
              :disabled="actingId === rep.id"
              @click="handleAction(rep.id, 'remove')"
            >
              <Trash2 :size="14" />
              <span>下架内容</span>
            </button>

            <button
              v-if="rep.hasTargetAuthor"
              type="button"
              class="btn-danger strong"
              :disabled="actingId === rep.id"
              @click="handleAction(rep.id, 'remove_and_ban')"
            >
              <Ban :size="14" />
              <span>下架并封禁发布者</span>
            </button>

            <button
              type="button"
              class="btn-ghost"
              :disabled="actingId === rep.id"
              @click="handleAction(rep.id, 'dismiss')"
            >
              <CheckCircle2 :size="14" />
              <span>忽略（未违规）</span>
            </button>
          </div>
        </article>
      </div>
    </template>
  </section>
</template>

<style scoped>
.admin-page {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  padding: 20px 18px 124px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.guard-card {
  padding: 46px 26px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.guard-ico {
  color: var(--accent);
}

.guard-card h1 {
  margin: 0;
  font-size: 24px;
}

.guard-card p {
  margin: 0;
  max-width: 480px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.admin-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
}

.admin-badge {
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

.admin-title {
  margin: 8px 0 4px;
  font-size: 26px;
}

.admin-sub {
  margin: 0;
  font-size: 13.5px;
  color: var(--text-secondary);
}

.filter-row {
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
}

.filter-pill.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

.err-banner {
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.empty-card {
  padding: 38px 24px;
  text-align: center;
  color: var(--text-secondary);
}

.report-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.report-card {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.rep-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rep-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.type-chip,
.status-chip {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  font-size: 11.5px;
  font-weight: 600;
}

.type-chip.treehole {
  background: var(--accent-soft);
  color: var(--accent);
}

.type-chip.secret {
  background: var(--warm-rose-soft);
  color: var(--warm-rose);
}

.status-chip.pending {
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.status-chip.removed {
  background: var(--danger-soft);
  color: var(--danger);
}

.status-chip.dismissed {
  background: rgba(16, 185, 129, 0.16);
  color: #10b981;
}

.reason-txt {
  font-size: 13px;
  font-weight: 500;
}

.rep-time {
  font-size: 12px;
  color: var(--text-muted);
}

.snapshot-box {
  padding: 13px 15px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.snapshot-label {
  font-size: 11px;
  color: var(--text-muted);
}

.snapshot-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.rep-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-danger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 15px;
  border-radius: var(--radius-pill);
  background: var(--danger-soft);
  border: 1px solid var(--danger);
  color: var(--danger);
  font-size: 13px;
  font-weight: 500;
}

.btn-danger.strong {
  background: var(--danger);
  color: #ffffff;
}
</style>
