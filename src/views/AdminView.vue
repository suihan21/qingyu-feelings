<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Activity,
  Ban,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Lock,
  Mail,
  MessageCircleHeart,
  RefreshCw,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Users
} from 'lucide-vue-next'
import { dataAdapter } from '@/adapters'
import OpsTrendCharts from '@/components/admin/OpsTrendCharts.vue'
import { useAuthStore } from '@/stores/authStore'
import { useUiStore } from '@/stores/uiStore'
import type {
  AdminModerationAction,
  AdminOpsDashboard,
  AdminReportItem,
  AdminReportStatus,
  AdminReportTargetType
} from '@/types/domain'
import { buildPromoUrl, getChannelLabel, PROMO_CHANNELS } from '@/utils/analytics'

const auth = useAuthStore()
const ui = useUiStore()

const activeSection = ref<'ops' | 'moderation'>('ops')

// 运营看板状态
const windowDays = ref<7 | 14 | 30>(14)
const opsData = ref<AdminOpsDashboard | null>(null)
const opsLoading = ref(false)
const opsError = ref('')

// UTM 推广链接生成器状态
const promoLanding = ref<'/' | '/shredder' | '/secrets' | '/treehole'>('/')
const copiedChannel = ref<string | null>(null)

// 举报审核状态
const statusFilter = ref<AdminReportStatus | 'ALL'>('PENDING')
const reports = ref<AdminReportItem[]>([])
const loadingReports = ref(false)
const actingId = ref<string | null>(null)
const reportError = ref('')

const windowOptions: Array<{ value: 7 | 14 | 30; label: string }> = [
  { value: 7, label: '近 7 天' },
  { value: 14, label: '近 14 天' },
  { value: 30, label: '近 30 天' }
]

const landingOptions: Array<{ value: '/' | '/shredder' | '/secrets' | '/treehole'; label: string }> = [
  { value: '/', label: '情绪站首页 (/)' },
  { value: '/shredder', label: '私密碎纸机 (/shredder)' },
  { value: '/secrets', label: '不能说的秘密 (/secrets)' },
  { value: '/treehole', label: '匿名树洞 (/treehole)' }
]

const filterOptions: Array<{ value: AdminReportStatus | 'ALL'; label: string }> = [
  { value: 'PENDING', label: '待审核' },
  { value: 'REMOVED', label: '已下架' },
  { value: 'DISMISSED', label: '已忽略' },
  { value: 'ALL', label: '全部记录' }
]

const siteOrigin = computed(() =>
  typeof window !== 'undefined' ? window.location.origin : 'https://qingyu-feelings.vercel.app'
)

const pendingCount = computed(() => opsData.value?.summary.pendingReports ?? 0)

async function fetchOpsDashboard() {
  if (!auth.isAdmin) return
  opsLoading.value = true
  opsError.value = ''
  try {
    opsData.value = await dataAdapter.admin.getOpsDashboard(windowDays.value)
  } catch (err) {
    opsError.value = err instanceof Error ? err.message : '加载运营数据看板失败'
  } finally {
    opsLoading.value = false
  }
}

async function selectWindow(days: 7 | 14 | 30) {
  windowDays.value = days
  await fetchOpsDashboard()
}

async function fetchReports() {
  if (!auth.isAdmin) return
  loadingReports.value = true
  reportError.value = ''
  try {
    reports.value = await dataAdapter.admin.listReports(statusFilter.value)
  } catch (err) {
    reportError.value = err instanceof Error ? err.message : '加载举报队列失败'
  } finally {
    loadingReports.value = false
  }
}

async function selectStatus(next: AdminReportStatus | 'ALL') {
  statusFilter.value = next
  await fetchReports()
}

async function refreshCurrentTab() {
  if (activeSection.value === 'ops') {
    await fetchOpsDashboard()
  } else {
    await Promise.allSettled([fetchReports(), fetchOpsDashboard()])
  }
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
    await Promise.allSettled([fetchReports(), fetchOpsDashboard()])
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '处置失败', 'warn')
  } finally {
    actingId.value = null
  }
}

async function copyChannelLink(channelCode: string) {
  const url = buildPromoUrl(siteOrigin.value, channelCode, promoLanding.value)
  try {
    await navigator.clipboard.writeText(url)
    copiedChannel.value = channelCode
    ui.showToast(`已复制「${getChannelLabel(channelCode)}」专属推广链接`, 'success', 2200)
    window.setTimeout(() => {
      if (copiedChannel.value === channelCode) copiedChannel.value = null
    }, 1800)
  } catch {
    ui.showToast(`请手动复制：${url}`, 'info', 4500)
  }
}

onMounted(async () => {
  await auth.init()
  if (auth.isAdmin) {
    await Promise.allSettled([fetchOpsDashboard(), fetchReports()])
  }
})

function statusLabel(s: AdminReportStatus): string {
  if (s === 'PENDING') return '待审核'
  if (s === 'REMOVED') return '已下架'
  return '已忽略'
}

function targetTypeLabel(t: AdminReportTargetType): string {
  if (t === 'treehole') return '匿名树洞'
  if (t === 'treehole_reply') return '树洞回应'
  return '不能说的秘密'
}

function formatRate(rate: number | null): string {
  if (rate === null || rate === undefined) return '—'
  return `${rate}%`
}
</script>

<template>
  <section class="admin-page">
    <!-- 非管理员访问拦截 -->
    <div v-if="!auth.isAuthenticated || !auth.isAdmin" class="glass-card guard-card">
      <ShieldAlert :size="30" class="guard-ico" />
      <h1 class="serif-title">仅站点管理员可访问</h1>
      <p>
        运营看板与内容审核台受服务端 <code>app_metadata.role = 'admin'</code> 严格鉴权，普通账号无法查看统计数据或举报快照。
      </p>
      <p v-if="auth.isAuthenticated" class="guard-tip">
        若您刚在 Supabase SQL Editor 为当前邮箱授予了管理员权限，请先在「我的」页面退出并重新登录一次以刷新 JWT 令牌。
      </p>
      <div class="guard-actions">
        <RouterLink to="/" class="btn-primary">返回情绪站</RouterLink>
        <RouterLink v-if="!auth.isAuthenticated" to="/auth?redirect=/admin" class="btn-ghost">
          管理员登录
        </RouterLink>
      </div>
    </div>

    <!-- 管理员双视图控制台 -->
    <template v-else>
      <div class="admin-head">
        <div>
          <span class="admin-badge">
            <ShieldCheck :size="13" />
            <span>晴雨间管理台 · 最小化聚合统计 & 隐私边界严格隔离</span>
          </span>
          <h1 class="serif-title admin-title">
            {{ activeSection === 'ops' ? '运营数据看板' : '举报快照审核队列' }}
          </h1>
          <p class="admin-sub">
            {{
              activeSection === 'ops'
                ? '仅展示去标识化数量、推广渠道转化与留存率，绝不访问或展示任何情绪文字备注与私密内容。'
                : '此处仅展示用户主动举报的冻结快照，永远无法访问任何用户的私密情绪日历。'
            }}
          </p>
        </div>

        <button
          type="button"
          class="btn-ghost"
          :disabled="opsLoading || loadingReports"
          @click="refreshCurrentTab"
        >
          <RefreshCw :size="15" />
          <span>刷新数据</span>
        </button>
      </div>

      <!-- 顶部主模块切换 -->
      <div class="section-tabs" role="tablist" aria-label="管理员功能切换">
        <button
          type="button"
          role="tab"
          :aria-selected="activeSection === 'ops'"
          class="section-tab"
          :class="{ active: activeSection === 'ops' }"
          @click="activeSection = 'ops'"
        >
          <BarChart3 :size="15" />
          <span>运营数据看板</span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeSection === 'moderation'"
          class="section-tab"
          :class="{ active: activeSection === 'moderation' }"
          @click="activeSection = 'moderation'"
        >
          <ShieldCheck :size="15" />
          <span>举报审核队列</span>
          <span v-if="pendingCount > 0" class="pending-badge">{{ pendingCount }}</span>
        </button>
      </div>

      <!-- ==================== Tab 1: 运营数据看板 ==================== -->
      <div v-if="activeSection === 'ops'" class="ops-section">
        <div class="ops-toolbar">
          <div class="filter-row" role="tablist" aria-label="统计时间范围">
            <button
              v-for="opt in windowOptions"
              :key="opt.value"
              type="button"
              role="tab"
              :aria-selected="windowDays === opt.value"
              class="filter-pill"
              :class="{ active: windowDays === opt.value }"
              @click="selectWindow(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>

          <span class="privacy-pill">
            <Lock :size="12" />
            <span>零私密文本 · 碎纸机交互零请求</span>
          </span>
        </div>

        <p v-if="opsError" class="err-banner">{{ opsError }}</p>

        <div v-if="opsLoading && !opsData" class="glass-card empty-card">
          正在聚合计算运营指标…
        </div>

        <template v-else-if="opsData">
          <!-- 核心 6 项 KPI -->
          <div class="kpi-grid">
            <div class="glass-card kpi-card">
              <div class="kpi-top">
                <span>今日访问人数 (UV)</span>
                <Activity :size="15" class="kpi-ico" />
              </div>
              <strong class="kpi-val">{{ opsData.summary.todayVisitors }}</strong>
              <span class="kpi-sub">今日浏览量 PV {{ opsData.summary.todayPageViews }}</span>
            </div>

            <div class="glass-card kpi-card">
              <div class="kpi-top">
                <span>累计注册用户</span>
                <Users :size="15" class="kpi-ico" />
              </div>
              <strong class="kpi-val">{{ opsData.summary.totalUsers }}</strong>
              <span class="kpi-sub">今日新增 +{{ opsData.summary.todayNewUsers }}</span>
            </div>

            <div class="glass-card kpi-card">
              <div class="kpi-top">
                <span>今日活跃用户 (DAU)</span>
                <Sparkles :size="15" class="kpi-ico" />
              </div>
              <strong class="kpi-val">{{ opsData.summary.todayActiveUsers }}</strong>
              <span class="kpi-sub">今日有访问或互动的登录账号</span>
            </div>

            <div class="glass-card kpi-card">
              <div class="kpi-top">
                <span>次日留存率 (D+1)</span>
                <TrendingUp :size="15" class="kpi-ico" />
              </div>
              <strong class="kpi-val">{{ formatRate(opsData.summary.d1RetentionRate) }}</strong>
              <span class="kpi-sub">
                {{
                  opsData.summary.d1EligibleUsers > 0
                    ? `${opsData.summary.d1RetainedUsers} / ${opsData.summary.d1EligibleUsers} 人次日回访`
                    : '需注册满 1 天后开始统计'
                }}
              </span>
            </div>

            <div class="glass-card kpi-card">
              <div class="kpi-top">
                <span>七日留存率 (D+7)</span>
                <TrendingUp :size="15" class="kpi-ico" />
              </div>
              <strong class="kpi-val">{{ formatRate(opsData.summary.d7RetentionRate) }}</strong>
              <span class="kpi-sub">
                {{
                  opsData.summary.d7EligibleUsers > 0
                    ? `${opsData.summary.d7RetainedUsers} / ${opsData.summary.d7EligibleUsers} 人第 7 日回访`
                    : '需注册满 7 天后开始统计'
                }}
              </span>
            </div>

            <button
              type="button"
              class="glass-card kpi-card clickable"
              @click="activeSection = 'moderation'"
            >
              <div class="kpi-top">
                <span>待审举报队列</span>
                <ShieldCheck :size="15" class="kpi-ico" />
              </div>
              <strong class="kpi-val" :class="{ warn: opsData.summary.pendingReports > 0 }">
                {{ opsData.summary.pendingReports }}
              </strong>
              <span class="kpi-sub">点击前往举报审核队列</span>
            </button>
          </div>

          <!-- 四大核心模块用量条 -->
          <div class="glass-card module-strip">
            <div class="module-item">
              <Sparkles :size="16" class="mod-ico amber" />
              <div>
                <span class="mod-label">情绪打卡</span>
                <strong class="mod-num">
                  今日 {{ opsData.summary.todayMoodCheckins }}
                  <em>/ 累计 {{ opsData.summary.totalMoodCheckins }}</em>
                </strong>
              </div>
            </div>

            <div class="module-item">
              <MessageCircleHeart :size="16" class="mod-ico sky" />
              <div>
                <span class="mod-label">树洞发布</span>
                <strong class="mod-num">
                  今日 {{ opsData.summary.todayTreeholePosts }}
                  <em>/ 累计 {{ opsData.summary.totalTreeholePosts }}</em>
                </strong>
              </div>
            </div>

            <div class="module-item">
              <Mail :size="16" class="mod-ico rose" />
              <div>
                <span class="mod-label">秘密交换</span>
                <strong class="mod-num">
                  今日 {{ opsData.summary.todaySecretExchanges }}
                  <em>/ 累计 {{ opsData.summary.totalSecretExchanges }}</em>
                </strong>
              </div>
            </div>

            <div class="module-item">
              <Scissors :size="16" class="mod-ico violet" />
              <div>
                <span class="mod-label">碎纸机访问（仅入页）</span>
                <strong class="mod-num">
                  今日 {{ opsData.summary.todayShredderVisits }}
                  <em>/ 累计 {{ opsData.summary.totalShredderVisits }}</em>
                </strong>
              </div>
            </div>
          </div>

          <!-- ECharts 双趋势图 -->
          <OpsTrendCharts :series="opsData.dailySeries" :surface-tone="ui.surfaceTone" />

          <!-- 推广平台渠道转化分析 -->
          <div class="glass-card panel-card">
            <div class="panel-head">
              <div>
                <h3>各推广平台引流人数与注册转化率（近 {{ opsData.windowDays }} 天）</h3>
                <p>按 URL 参数 <code>?utm_source=</code> 或来源 Referrer 自动归因，用户注册后锁定首触渠道</p>
              </div>
            </div>

            <div v-if="opsData.channelBreakdown.length === 0" class="empty-inline">
              暂无渠道访问数据，使用下方「推广链接生成器」带参发帖后即可实时统计。
            </div>

            <div v-else class="table-wrap">
              <table class="ops-table">
                <thead>
                  <tr>
                    <th>推广渠道</th>
                    <th>引流人数 (UV)</th>
                    <th>新增注册</th>
                    <th>注册转化率</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in opsData.channelBreakdown" :key="row.channel">
                    <td>
                      <strong>{{ getChannelLabel(row.channel) }}</strong>
                      <code class="slug-tag">{{ row.channel }}</code>
                    </td>
                    <td>{{ row.visitors }}</td>
                    <td>{{ row.signups }}</td>
                    <td>
                      <div class="rate-cell">
                        <span>{{ formatRate(row.conversionRate) }}</span>
                        <div class="rate-bar">
                          <div
                            class="rate-fill"
                            :style="{ width: `${Math.min(100, row.conversionRate || 0)}%` }"
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- 一键生成各平台推广链接 -->
          <div class="glass-card panel-card">
            <div class="panel-head row-between">
              <div>
                <h3>
                  <Link2 :size="15" class="inline-ico" />
                  <span>一键生成各平台专属引流链接（自动带 UTM 归因参数）</span>
                </h3>
                <p>在不同平台发帖时贴对应的专属链接，上方渠道转化表会自动区分小红书 / B 站 / 即刻 / V2EX 效果</p>
              </div>
              <select v-model="promoLanding" class="landing-select" aria-label="选择推广落地页">
                <option v-for="opt in landingOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </div>

            <div class="utm-grid">
              <div v-for="ch in PROMO_CHANNELS" :key="ch.code" class="utm-chip">
                <div class="utm-meta">
                  <strong>{{ ch.label }}</strong>
                  <span>{{ ch.hint }}</span>
                  <code class="utm-url">{{ buildPromoUrl(siteOrigin, ch.code, promoLanding) }}</code>
                </div>
                <button
                  type="button"
                  class="btn-ghost copy-btn"
                  @click="copyChannelLink(ch.code)"
                >
                  <Check v-if="copiedChannel === ch.code" :size="13" />
                  <Copy v-else :size="13" />
                  <span>{{ copiedChannel === ch.code ? '已复制' : '复制' }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 注册群组留存明细 -->
          <div class="glass-card panel-card">
            <div class="panel-head">
              <div>
                <h3>近 10 日新注册群组留存明细</h3>
                <p>仅记录按日是否回访，绝不查看用户个人档案详情</p>
              </div>
            </div>

            <div v-if="opsData.retentionCohorts.length === 0" class="empty-inline">
              暂无近 14 天内的群组留存记录，随着新用户注册次日起将自动展示。
            </div>

            <div v-else class="table-wrap">
              <table class="ops-table">
                <thead>
                  <tr>
                    <th>注册日期</th>
                    <th>新增注册人数</th>
                    <th>次日留存 (D+1)</th>
                    <th>七日留存 (D+7)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="c in opsData.retentionCohorts" :key="c.cohortDate">
                    <td>{{ c.cohortDate }}</td>
                    <td>{{ c.cohortSize }}</td>
                    <td>
                      <template v-if="c.d1Rate !== null">
                        <strong>{{ c.d1Rate }}%</strong>
                        <span class="muted-small">（{{ c.d1Retained }}人）</span>
                      </template>
                      <span v-else class="muted-small">待次日结算</span>
                    </td>
                    <td>
                      <template v-if="c.d7Rate !== null">
                        <strong>{{ c.d7Rate }}%</strong>
                        <span class="muted-small">（{{ c.d7Retained }}人）</span>
                      </template>
                      <span v-else class="muted-small">待满 7 日结算</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
      </div>

      <!-- ==================== Tab 2: 举报审核队列 ==================== -->
      <div v-else class="moderation-section">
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

        <p v-if="reportError" class="err-banner">{{ reportError }}</p>

        <div v-if="loadingReports && reports.length === 0" class="glass-card empty-card">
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
                  {{ targetTypeLabel(rep.targetType) }}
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
      </div>
    </template>
  </section>
</template>

<style scoped>
.admin-page {
  width: 100%;
  max-width: 980px;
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
  gap: 12px;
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
  max-width: 520px;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-secondary);
}

.guard-tip {
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  font-size: 12.5px !important;
}

.guard-actions {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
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

.section-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.section-tab {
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

.section-tab.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

.pending-badge {
  padding: 1px 7px;
  border-radius: var(--radius-pill);
  background: var(--danger);
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
}

.ops-section,
.moderation-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ops-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.privacy-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  font-size: 12px;
  color: var(--text-muted);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.kpi-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}

.kpi-card.clickable:hover {
  transform: translateY(-2px);
  border-color: var(--accent);
}

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.kpi-ico {
  color: var(--accent);
}

.kpi-val {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.15;
}

.kpi-val.warn {
  color: var(--danger);
}

.kpi-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

.module-strip {
  padding: 16px 20px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.module-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.mod-ico {
  flex-shrink: 0;
}
.mod-ico.amber {
  color: #f2a93b;
}
.mod-ico.sky {
  color: #5da9c9;
}
.mod-ico.rose {
  color: #e06b7f;
}
.mod-ico.violet {
  color: #9a8fb8;
}

.mod-label {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
}

.mod-num {
  font-size: 15px;
  font-weight: 600;
}

.mod-num em {
  font-style: normal;
  font-size: 12px;
  font-weight: 400;
  color: var(--text-muted);
}

.panel-card {
  padding: 20px 22px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.panel-head h3 {
  margin: 0 0 4px;
  font-size: 15.5px;
  display: flex;
  align-items: center;
  gap: 6px;
}

.panel-head p {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.panel-head.row-between {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.inline-ico {
  color: var(--accent);
}

.landing-select {
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  font-size: 12.5px;
}

.table-wrap {
  overflow-x: auto;
}

.ops-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.ops-table th,
.ops-table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid var(--glass-border-subtle);
}

.ops-table th {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.slug-tag {
  margin-left: 8px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--glass-bg-subtle);
  font-size: 11px;
  color: var(--text-muted);
}

.rate-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rate-bar {
  width: 84px;
  height: 6px;
  border-radius: 99px;
  background: var(--glass-bg-subtle);
  overflow: hidden;
}

.rate-fill {
  height: 100%;
  border-radius: 99px;
  background: var(--accent);
}

.muted-small {
  font-size: 12px;
  color: var(--text-muted);
}

.utm-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.utm-chip {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.utm-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.utm-meta strong {
  font-size: 13.5px;
}

.utm-meta span {
  font-size: 11.5px;
  color: var(--text-muted);
}

.utm-url {
  font-size: 11px;
  color: var(--accent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.copy-btn {
  flex-shrink: 0;
  padding: 6px 11px;
  font-size: 12px;
}

.empty-inline {
  padding: 20px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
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

.type-chip.treehole_reply {
  background: rgba(93, 169, 201, 0.18);
  color: #5da9c9;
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

@media (max-width: 820px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .module-strip,
  .utm-grid {
    grid-template-columns: 1fr;
  }
}
</style>
