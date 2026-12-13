<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle,
  ArrowRight,
  Check,
  Flag,
  Lock,
  LockKeyhole,
  Mail,
  MailOpen,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-vue-next'
import CrisisSupportModal from '@/components/treehole/CrisisSupportModal.vue'
import {
  MAX_SECRET_LENGTH,
  MIN_SECRET_LENGTH,
  SECRET_THEME_MAP,
  SECRET_THEMES
} from '@/constants/secrets'
import { REPORT_REASONS } from '@/constants/weather'
import { useAuthStore } from '@/stores/authStore'
import { useSecretStore } from '@/stores/secretStore'
import { useUiStore } from '@/stores/uiStore'
import type { SecretTheme } from '@/types/domain'
import { checkContentSafety, validateSecretQuality } from '@/utils/safetyFilter'

type RitualStage = 'writing' | 'sealing' | 'envelope_ready' | 'reading' | 'closing'

const router = useRouter()
const auth = useAuthStore()
const secretStore = useSecretStore()
const ui = useUiStore()

const activeSubTab = ref<'exchange' | 'mine'>('exchange')
const stage = ref<RitualStage>('writing')

const selectedTheme = ref<SecretTheme>('crush_regret')
const draft = ref('')
const preferSameTheme = ref(false)
const submitError = ref('')
const showCrisisModal = ref(false)
const showReportBox = ref(false)
const reportReason = ref(REPORT_REASONS[0])
const confirmWithdrawId = ref<string | null>(null)
const requestedSameTheme = ref(false)

let stageTimer: number | null = null

onMounted(async () => {
  await auth.init()
  await secretStore.fetchMySecretsAndQuota()
  // 若内存中已有尚未合上的信封，恢复到待拆/阅读态；不持久化任何他人原文
  if (secretStore.activeEnvelope) {
    stage.value = 'envelope_ready'
  }
})

watch(
  () => auth.isAuthenticated,
  async (loggedIn) => {
    if (loggedIn) {
      await secretStore.fetchMySecretsAndQuota()
    }
  }
)

onUnmounted(() => {
  if (stageTimer !== null) window.clearTimeout(stageTimer)
})

const currentThemeMeta = computed(() => SECRET_THEME_MAP[selectedTheme.value])

const envelopeThemeMeta = computed(() =>
  secretStore.activeEnvelope ? SECRET_THEME_MAP[secretStore.activeEnvelope.theme] : null
)

const compactLength = computed(() => draft.value.replace(/\s+/g, '').length)

const liveSafety = computed(() => checkContentSafety(draft.value))

const isQuotaExhausted = computed(() => secretStore.quota.remainingToday <= 0)

function clearStageTimer() {
  if (stageTimer !== null) {
    window.clearTimeout(stageTimer)
    stageTimer = null
  }
}

async function performExchange() {
  submitError.value = ''

  // 1. 优先识别 B 类心理危机（温柔弹窗援助，不投出也不清空草稿）
  const safety = checkContentSafety(draft.value)
  if (safety.level === 'crisis') {
    showCrisisModal.value = true
    return
  }

  // 2. A 类违规检测
  if (safety.level === 'violation') {
    submitError.value = safety.message || '内容包含不适合投递的信息，请修改后再试'
    return
  }

  // 3. 12 字与防敷衍重复检测
  const quality = validateSecretQuality(draft.value, MIN_SECRET_LENGTH)
  if (!quality.valid) {
    submitError.value = quality.reason || '请认真写下你的秘密后再交换'
    return
  }

  if (isQuotaExhausted.value) {
    submitError.value = `今天已经交换了 ${secretStore.quota.limit} 封秘密，明天再来吧。`
    return
  }

  requestedSameTheme.value = preferSameTheme.value

  try {
    await secretStore.exchangeSecret({
      content: draft.value,
      theme: selectedTheme.value,
      preferSameTheme: preferSameTheme.value
    })
    draft.value = ''
    showReportBox.value = false
    stage.value = 'sealing'

    clearStageTimer()
    stageTimer = window.setTimeout(() => {
      stage.value = 'envelope_ready'
    }, 1350)
  } catch (err) {
    submitError.value = err instanceof Error ? err.message : '交换失败，请稍后重试'
  }
}

async function handleCastClick() {
  if (!auth.isAuthenticated) {
    ui.showToast('请先登录后再以秘密换秘密（全程对外匿名）', 'info', 3400)
    router.push({ path: '/auth', query: { redirect: '/secrets' } })
    return
  }
  await performExchange()
}

async function handleQuickDemoCast() {
  await auth.quickDemoLogin()
  await secretStore.fetchMySecretsAndQuota()
  await performExchange()
}

function openStrangerEnvelope() {
  if (!secretStore.activeEnvelope) return
  stage.value = 'reading'
}

async function handleKeepSecret() {
  if (!secretStore.activeEnvelope || secretStore.activeEnvelope.hasKept) return
  try {
    await secretStore.keepActiveSecret()
    ui.showToast('已静静替 TA 守住这个秘密', 'success', 2400)
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '操作失败，请稍后重试', 'warn')
  }
}

function handleCloseEnvelope() {
  showReportBox.value = false
  stage.value = 'closing'
  clearStageTimer()
  stageTimer = window.setTimeout(() => {
    secretStore.closeActiveEnvelope()
    stage.value = 'writing'
    ui.showToast('信封已合上消散，对方秘密未留存于本地', 'info', 2600)
  }, 520)
}

async function handleReportEnvelope() {
  if (!secretStore.activeEnvelope) return
  try {
    await secretStore.reportActiveSecret(reportReason.value)
    showReportBox.value = false
    stage.value = 'writing'
    ui.showToast('已冻结内容快照并立即销毁该信展示，感谢守护社区安全', 'success', 3200)
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '举报失败，请稍后重试', 'warn')
  }
}

async function handleWithdraw(secretId: string) {
  if (confirmWithdrawId.value !== secretId) {
    confirmWithdrawId.value = secretId
    return
  }
  try {
    await secretStore.withdrawSecret(secretId)
    confirmWithdrawId.value = null
    ui.showToast('已撤回并彻底销毁这封秘密，不再参与漂流交换', 'success')
  } catch (err) {
    ui.showToast(err instanceof Error ? err.message : '撤回失败，请稍后重试', 'warn')
  }
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<template>
  <section class="secrets-page">
    <!-- 顶部诗意头图与规则徽章 -->
    <div class="page-head">
      <div class="rule-badge">
        <LockKeyhole :size="14" />
        <span>
          以 1 换 1 · 无评论 · 阅后即合 · 今日还可交换 {{ secretStore.quota.remainingToday }}/{{
            secretStore.quota.limit
          }}
          封
        </span>
      </div>
      <h1 class="page-title serif-title">不能说的秘密</h1>
      <p class="page-desc">
        把不能对熟人说的秘密封进火漆信封投向深海，交换拆开一位陌生人的心底来信。读完只留一句安静的「替你保密」，合上即消散。
      </p>
    </div>

    <!-- 轻量双子视图切换 -->
    <div class="sub-tab-bar" role="tablist" aria-label="秘密空间视图">
      <button
        type="button"
        role="tab"
        :aria-selected="activeSubTab === 'exchange'"
        class="sub-tab"
        :class="{ active: activeSubTab === 'exchange' }"
        @click="activeSubTab = 'exchange'"
      >
        <Mail :size="15" />
        <span>封存并交换一封</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeSubTab === 'mine'"
        class="sub-tab"
        :class="{ active: activeSubTab === 'mine' }"
        @click="activeSubTab = 'mine'"
      >
        <Lock :size="15" />
        <span>我封存的秘密（{{ secretStore.mySecrets.length }}）</span>
      </button>
    </div>

    <!-- ===== 子视图 1：秘密交换舞台 ===== -->
    <div v-if="activeSubTab === 'exchange'" class="exchange-stage-wrap">
      <!-- 1. 书写与选择火漆主题 -->
      <div v-if="stage === 'writing'" class="glass-card compose-card">
        <div class="section-label-row">
          <span class="section-label">第一步 · 选一枚火漆封缄主题</span>
          <span class="section-hint">严格隔离情绪站与树洞身份</span>
        </div>

        <div class="theme-grid" role="radiogroup" aria-label="选择火漆信封主题">
          <button
            v-for="theme in SECRET_THEMES"
            :key="theme.id"
            type="button"
            class="theme-card"
            :class="{ selected: selectedTheme === theme.id }"
            :style="{ '--seal-color': theme.sealColor, '--seal-soft': theme.softBg }"
            @click="selectedTheme = theme.id"
          >
            <span class="wax-dot" />
            <div class="theme-copy">
              <strong>{{ theme.label }}</strong>
              <span>{{ theme.description }}</span>
            </div>
          </button>
        </div>

        <div class="letter-box">
          <textarea
            v-model="draft"
            rows="6"
            :maxlength="MAX_SECRET_LENGTH"
            class="letter-input"
            :placeholder="currentThemeMeta.placeholder"
            @input="submitError = ''"
          />
          <div class="letter-meta">
            <span class="min-hint" :class="{ ready: compactLength >= MIN_SECRET_LENGTH }">
              <ShieldCheck :size="13" />
              <span>
                {{
                  compactLength >= MIN_SECRET_LENGTH
                    ? '已满 12 字，可以盖章投递'
                    : `至少 ${MIN_SECRET_LENGTH} 字以防敷衍凑字（还差 ${MIN_SECRET_LENGTH - compactLength} 字）`
                }}
              </span>
            </span>
            <span class="count-num">{{ draft.length }}/{{ MAX_SECRET_LENGTH }}</span>
          </div>
        </div>

        <!-- A 类违规或防敷衍温和提醒 -->
        <div v-if="liveSafety.level === 'violation' || submitError" class="warn-strip">
          <AlertCircle :size="16" />
          <span>{{ submitError || liveSafety.message }}</span>
        </div>

        <!-- 同主题优先匹配开关 -->
        <label class="prefer-row">
          <input v-model="preferSameTheme" type="checkbox" class="prefer-checkbox" />
          <div class="prefer-copy">
            <strong>优先换到同主题秘密（{{ currentThemeMeta.label }}）</strong>
            <span>不勾选则随机盲盒跨主题交换；若同主题暂无未读，将自动温柔切换至其他主题来信</span>
          </div>
        </label>

        <!-- 提交按钮栏 -->
        <div class="submit-row">
          <template v-if="auth.isAuthenticated">
            <button
              type="button"
              class="btn-primary seal-cta"
              :style="{ '--btn-seal': currentThemeMeta.sealColor }"
              :disabled="isQuotaExhausted || draft.trim().length === 0"
              @click="handleCastClick"
            >
              <Mail :size="16" />
              <span>
                {{
                  isQuotaExhausted
                    ? `今日 ${secretStore.quota.limit} 封交换已满，明天再来`
                    : '盖上火漆并交换一封陌生来信'
                }}
              </span>
            </button>
          </template>
          <template v-else>
            <RouterLink
              v-if="auth.cloudMode"
              to="/auth?redirect=/secrets"
              class="btn-primary seal-cta"
            >
              <span>邮箱验证码登录并交换一封</span>
              <ArrowRight :size="15" />
            </RouterLink>
            <template v-else>
              <button
                type="button"
                class="btn-primary seal-cta"
                :disabled="draft.trim().length === 0"
                @click="handleQuickDemoCast"
              >
                <span>一键体验登录并交换一封</span>
                <ArrowRight :size="15" />
              </button>
              <RouterLink to="/auth?redirect=/secrets" class="btn-ghost">邮箱验证码登录</RouterLink>
            </template>
          </template>
        </div>
      </div>

      <!-- 2. 盖火漆封缄投出仪式动画 -->
      <div v-else-if="stage === 'sealing'" class="glass-card ritual-stage">
        <div
          class="casting-envelope"
          :style="{ '--seal-color': currentThemeMeta.sealColor }"
        >
          <div class="env-flap" />
          <div class="wax-seal-stamp">
            <LockKeyhole :size="18" />
          </div>
        </div>
        <p class="stage-title serif-title">正在盖上「{{ currentThemeMeta.label }}」火漆…</p>
        <p class="stage-sub">你的秘密已匿名封缄投入深海，正在为你打捞一封陌生人的来信。</p>
      </div>

      <!-- 3. 收到陌生来信 · 待破封 -->
      <div
        v-else-if="stage === 'envelope_ready' && secretStore.activeEnvelope && envelopeThemeMeta"
        class="glass-card ritual-stage"
      >
        <span class="match-pill">
          <Sparkles :size="13" />
          <span>
            {{
              requestedSameTheme && !secretStore.lastMatchedSameTheme
                ? `同主题暂已被拆完，为你随机打捞来一封「${envelopeThemeMeta.label}」`
                : `一封来自陌生人的「${envelopeThemeMeta.label}」火漆信已漂来`
            }}
          </span>
        </span>

        <button
          type="button"
          class="sealed-envelope-btn"
          :style="{ '--seal-color': envelopeThemeMeta.sealColor }"
          aria-label="点击火漆破封拆信"
          @click="openStrangerEnvelope"
        >
          <div class="env-body">
            <div class="env-flap" />
            <span class="env-code">{{ secretStore.activeEnvelope.sealCode }}</span>
            <span class="wax-seal-trigger">
              <MailOpen :size="20" />
            </span>
            <span class="env-tap-tip">轻点蜡印 · 破封拆信</span>
          </div>
        </button>

        <p class="stage-sub">
          此信仅供你安静阅读一次，没有评论区，合上后即刻从眼前消散。
        </p>
      </div>

      <!-- 4. 静静读信态（零评论 · 仅替你保密与合上消散） -->
      <div
        v-else-if="(stage === 'reading' || stage === 'closing') && secretStore.activeEnvelope && envelopeThemeMeta"
        class="glass-card letter-read-card"
        :class="{ dissolving: stage === 'closing' }"
        :style="{ '--seal-color': envelopeThemeMeta.sealColor }"
      >
        <div class="letter-top">
          <div class="letter-crest">
            <span class="crest-seal" />
            <div>
              <strong>{{ secretStore.activeEnvelope.sealCode }}</strong>
              <span class="crest-theme">{{ envelopeThemeMeta.label }}</span>
            </div>
          </div>
          <span class="ephemeral-tag">阅后即合 · 不留痕</span>
        </div>

        <blockquote class="letter-body serif-title">
          {{ secretStore.activeEnvelope.content }}
        </blockquote>

        <p class="kept-whisper">
          {{
            secretStore.activeEnvelope.keptCount > 0
              ? `已有 ${secretStore.activeEnvelope.keptCount} 位陌生人静静替 TA 守住这个秘密`
              : '你是第一位拆开这封秘密的陌生人'
          }}
        </p>

        <div class="read-actions">
          <button
            type="button"
            class="keep-btn"
            :class="{ kept: secretStore.activeEnvelope.hasKept }"
            :disabled="secretStore.activeEnvelope.hasKept || stage === 'closing'"
            @click="handleKeepSecret"
          >
            <Check v-if="secretStore.activeEnvelope.hasKept" :size="16" />
            <LockKeyhole v-else :size="16" />
            <span>{{ secretStore.activeEnvelope.hasKept ? '已替你保密' : '替你保密' }}</span>
          </button>

          <button
            type="button"
            class="btn-primary close-env-btn"
            :disabled="stage === 'closing'"
            @click="handleCloseEnvelope"
          >
            合上信封（阅后消散）
          </button>

          <button
            type="button"
            class="report-link"
            @click="showReportBox = !showReportBox"
          >
            <Flag :size="13" />
            <span>举报并销毁展示</span>
          </button>
        </div>

        <!-- 读信举报快照表单 -->
        <div v-if="showReportBox" class="report-box">
          <span class="report-hint">举报后系统将冻结内容快照供治理审核，并立刻销毁此信展示：</span>
          <div class="report-row">
            <select v-model="reportReason" class="report-select">
              <option v-for="r in REPORT_REASONS" :key="r" :value="r">{{ r }}</option>
            </select>
            <button type="button" class="btn-primary" @click="handleReportEnvelope">确认举报</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== 子视图 2：我封存的秘密 ===== -->
    <div v-else class="mine-section">
      <div v-if="!auth.isAuthenticated" class="glass-card empty-mine">
        <p>登录后即可查看自己封存投出的秘密、被多少位陌生人「替你保密」，并可随时撤回销毁。</p>
        <RouterLink to="/auth?redirect=/secrets" class="btn-primary">前往登录</RouterLink>
      </div>

      <div v-else-if="secretStore.mySecrets.length === 0" class="glass-card empty-mine">
        <p>你还没有封存过秘密。写下一封不能对熟人说的悄悄话，去换一封陌生人的来信吧。</p>
        <button type="button" class="btn-primary" @click="activeSubTab = 'exchange'">
          去封存第一封秘密
        </button>
      </div>

      <div v-else class="my-secrets-list">
        <article
          v-for="item in secretStore.mySecrets"
          :key="item.id"
          class="glass-card my-secret-card"
          :style="{ '--seal-color': SECRET_THEME_MAP[item.theme].sealColor }"
        >
          <div class="my-secret-top">
            <div class="my-secret-badges">
              <span class="wax-dot small" />
              <strong>{{ item.sealCode }}</strong>
              <span class="theme-pill">{{ SECRET_THEME_MAP[item.theme].label }}</span>
            </div>
            <button
              type="button"
              class="withdraw-btn"
              @click="handleWithdraw(item.id)"
            >
              <Trash2 :size="13" />
              <span>{{ confirmWithdrawId === item.id ? '再次点击确认彻底销毁' : '撤回销毁' }}</span>
            </button>
          </div>

          <p class="my-secret-body">{{ item.content }}</p>

          <div class="my-secret-foot">
            <span class="kept-count-pill">
              <LockKeyhole :size="13" />
              <span>
                {{
                  item.keptCount > 0
                    ? `已被 ${item.keptCount} 位陌生人静静替你保密`
                    : '正在漂流中，等待第一位拆开并替你保密的陌生人'
                }}
              </span>
            </span>
            <span class="secret-time">{{ formatDateTime(item.createdAt) }}</span>
          </div>
        </article>
      </div>
    </div>

    <CrisisSupportModal :visible="showCrisisModal" @close="showCrisisModal = false" />
  </section>
</template>

<style scoped>
.secrets-page {
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
  padding: 20px 18px 124px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.page-head {
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.rule-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 15px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 12px;
  color: var(--text-secondary);
  backdrop-filter: blur(14px);
}

.page-title {
  margin: 4px 0 0;
  font-size: 28px;
}

.page-desc {
  margin: 0;
  max-width: 550px;
  font-size: 14px;
  line-height: 1.72;
  color: var(--text-secondary);
}

.sub-tab-bar {
  display: flex;
  justify-content: center;
  gap: 8px;
}

.sub-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 18px;
  border-radius: var(--radius-pill);
  background: var(--pill-bg);
  border: 1px solid var(--glass-border);
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text-secondary);
  backdrop-filter: blur(14px);
  transition: background 0.2s ease, color 0.2s ease;
}

.sub-tab.active {
  background: var(--pill-active-bg);
  color: var(--pill-active-text);
  border-color: transparent;
}

/* ===== 书写卡片 ===== */
.compose-card {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 10px;
}

.section-label {
  font-size: 13.5px;
  font-weight: 600;
}

.section-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.theme-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.theme-card {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  padding: 13px 14px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
  border: 1.5px solid transparent;
  text-align: left;
  transition: transform 0.18s ease, background 0.2s ease, border-color 0.2s ease;
}

.theme-card:hover {
  transform: translateY(-1px);
  background: var(--pill-hover);
}

.theme-card.selected {
  background: var(--seal-soft);
  border-color: var(--seal-color);
}

.wax-dot {
  width: 14px;
  height: 14px;
  margin-top: 3px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--seal-color);
  box-shadow: 0 0 10px var(--seal-color);
}

.wax-dot.small {
  width: 10px;
  height: 10px;
  margin-top: 0;
}

.theme-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.theme-copy strong {
  font-size: 13.5px;
}

.theme-copy span {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text-muted);
}

.letter-input {
  width: 100%;
  min-height: 160px;
  resize: vertical;
  padding: 16px 18px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--glass-border-subtle);
  background: var(--glass-bg-subtle);
  font-size: 14.5px;
  line-height: 1.85;
  outline: none;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.letter-input:focus {
  border-color: var(--accent);
  background: var(--glass-bg-strong);
}

.letter-meta {
  margin-top: 7px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  color: var(--text-muted);
}

.min-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.min-hint.ready {
  color: #10b981;
}

.warn-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: var(--radius-md);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.prefer-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  cursor: pointer;
}

.prefer-checkbox {
  margin-top: 3px;
  accent-color: var(--accent);
}

.prefer-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.prefer-copy strong {
  font-size: 13px;
}

.prefer-copy span {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-muted);
}

.submit-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.seal-cta {
  flex: 1 1 240px;
  padding: 13px 22px;
  font-size: 14.5px;
}

/* ===== 封缄与待拆信封舞台 ===== */
.ritual-stage {
  min-height: 360px;
  padding: 36px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 16px;
}

.match-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  font-size: 12.5px;
  color: var(--text-secondary);
}

.casting-envelope {
  position: relative;
  width: 240px;
  height: 152px;
  border-radius: 16px;
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border);
  box-shadow: var(--glass-shadow);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: envelopeDrift 1.3s ease-in-out forwards;
}

.env-flap {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 78px;
  background: color-mix(in srgb, var(--seal-color) 18%, var(--glass-bg-subtle));
  clip-path: polygon(0 0, 50% 100%, 100% 0);
}

.wax-seal-stamp {
  position: relative;
  z-index: 2;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--seal-color);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 22px -4px var(--seal-color);
  animation: waxStamp 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes waxStamp {
  0% {
    transform: scale(1.7);
    opacity: 0;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

@keyframes envelopeDrift {
  0%,
  45% {
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 1;
  }
  100% {
    transform: translate3d(0, -48px, 0) scale(0.86);
    opacity: 0;
  }
}

.sealed-envelope-btn {
  padding: 0;
  transition: transform 0.24s ease;
}

.sealed-envelope-btn:hover {
  transform: translateY(-4px) scale(1.02);
}

.env-body {
  position: relative;
  width: min(300px, calc(100vw - 88px));
  height: 192px;
  border-radius: 20px;
  background: var(--glass-bg-strong);
  border: 1.5px solid color-mix(in srgb, var(--seal-color) 52%, var(--glass-border));
  box-shadow: 0 20px 44px -16px var(--seal-color);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.env-code {
  position: relative;
  z-index: 2;
  font-size: 12px;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  margin-top: 12px;
}

.wax-seal-trigger {
  position: relative;
  z-index: 2;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: var(--seal-color);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 0 8px color-mix(in srgb, var(--seal-color) 22%, transparent);
  animation: gentlePulse 2.4s ease-in-out infinite;
}

@keyframes gentlePulse {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.07);
  }
}

.env-tap-tip {
  position: relative;
  z-index: 2;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.stage-title {
  margin: 0;
  font-size: 20px;
}

.stage-sub {
  margin: 0;
  max-width: 420px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-muted);
}

/* ===== 读信卡片 ===== */
.letter-read-card {
  padding: 28px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  border-color: color-mix(in srgb, var(--seal-color) 42%, var(--glass-border));
  transition: opacity 0.48s ease, transform 0.48s ease, filter 0.48s ease;
}

.letter-read-card.dissolving {
  opacity: 0;
  transform: translate3d(0, 18px, 0) scale(0.95);
  filter: blur(8px);
}

.letter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--glass-border-subtle);
}

.letter-crest {
  display: flex;
  align-items: center;
  gap: 11px;
}

.crest-seal {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--seal-color);
  box-shadow: 0 0 14px color-mix(in srgb, var(--seal-color) 65%, transparent);
}

.letter-crest strong {
  display: block;
  font-size: 14px;
}

.crest-theme {
  font-size: 12px;
  color: var(--text-muted);
}

.ephemeral-tag {
  padding: 4px 11px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  font-size: 11.5px;
  color: var(--text-muted);
}

.letter-body {
  margin: 4px 0;
  padding: 20px 22px;
  border-radius: var(--radius-lg);
  background: var(--glass-bg-subtle);
  font-size: 16px;
  line-height: 2;
  white-space: pre-wrap;
}

.kept-whisper {
  margin: 0;
  text-align: center;
  font-size: 12.5px;
  color: var(--text-muted);
}

.read-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.keep-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 11px 22px;
  border-radius: var(--radius-pill);
  background: color-mix(in srgb, var(--seal-color) 20%, var(--glass-bg-subtle));
  border: 1.5px solid var(--seal-color);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
  transition: transform 0.18s ease, background 0.2s ease;
}

.keep-btn:hover:not(:disabled) {
  transform: scale(1.03);
}

.keep-btn.kept {
  background: rgba(16, 185, 129, 0.16);
  border-color: #10b981;
  color: #10b981;
}

.close-env-btn {
  padding: 11px 22px;
}

.report-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 12px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--text-muted);
}

.report-link:hover {
  background: var(--glass-bg-subtle);
  color: var(--danger);
}

.report-box {
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.report-hint {
  font-size: 12px;
  color: var(--text-secondary);
}

.report-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.report-select {
  flex: 1;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-strong);
  border: 1px solid var(--glass-border-subtle);
  font-size: 13px;
}

/* ===== 我封存的秘密 ===== */
.empty-mine {
  padding: 40px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  color: var(--text-secondary);
}

.my-secrets-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.my-secret-card {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.my-secret-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.my-secret-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
}

.theme-pill {
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  background: var(--glass-bg-subtle);
  font-size: 11.5px;
  color: var(--text-secondary);
}

.withdraw-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  font-size: 12px;
  color: var(--danger);
}

.withdraw-btn:hover {
  background: var(--danger-soft);
}

.my-secret-body {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.8;
  white-space: pre-wrap;
}

.my-secret-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--text-muted);
}

.kept-count-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--accent);
  font-weight: 500;
}

@media (max-width: 640px) {
  .compose-card,
  .letter-read-card {
    padding: 18px;
  }

  .theme-grid {
    grid-template-columns: 1fr;
  }
}
</style>
