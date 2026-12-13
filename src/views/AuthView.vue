<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { KeyRound, Mail, Shield, Sparkles } from 'lucide-vue-next'
import PrivacyTermsModal from '@/components/common/PrivacyTermsModal.vue'
import { useAuthStore } from '@/stores/authStore'
import { useMoodStore } from '@/stores/moodStore'
import { useSecretStore } from '@/stores/secretStore'
import { useTreeholeStore } from '@/stores/treeholeStore'
import { useUiStore } from '@/stores/uiStore'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const moodStore = useMoodStore()
const treeholeStore = useTreeholeStore()
const secretStore = useSecretStore()
const ui = useUiStore()

const email = ref('')
const code = ref('')
const nickname = ref('')
const devCodeHint = ref('')
const errorMsg = ref('')
const countdown = ref(0)
const mailSent = ref(false)
const showTerms = ref(false)
const redirecting = ref(false)
let timer: number | null = null

function getSafeRedirectTarget(): string {
  const raw = typeof route.query.redirect === 'string' ? route.query.redirect.trim() : ''
  if (raw.startsWith('/') && !raw.startsWith('//') && raw !== '/auth') {
    return raw
  }
  return '/'
}

async function finishRedirect(toastText?: string) {
  if (redirecting.value) return
  redirecting.value = true
  try {
    if (toastText) {
      ui.showToast(toastText, 'success')
    }
    await Promise.allSettled([
      moodStore.fetchMyMoods(true),
      treeholeStore.fetchPublicFeed(),
      treeholeStore.fetchMyPosts(),
      secretStore.fetchMySecretsAndQuota()
    ])
    await router.replace(getSafeRedirectTarget())
  } finally {
    redirecting.value = false
  }
}

onMounted(async () => {
  await auth.init()
  if (auth.isAuthenticated && route.name === 'auth') {
    await finishRedirect()
  }
})

// 兼容 Magic Link 邮件点击回调：当会话自动建立时，同步数据并跳回目标页（防与 OTP 手动提交双触发）
watch(
  () => auth.isAuthenticated,
  async (loggedIn) => {
    if (loggedIn && route.name === 'auth' && !redirecting.value) {
      await finishRedirect('邮箱免密登录成功，欢迎回到晴雨间')
    }
  }
)

onUnmounted(() => {
  if (timer !== null) window.clearInterval(timer)
})

function startCountdown() {
  countdown.value = 60
  if (timer !== null) window.clearInterval(timer)
  timer = window.setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0 && timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
  }, 1000)
}

async function handleSendCode() {
  errorMsg.value = ''
  try {
    const res = await auth.sendVerifyCode(email.value, {
      nickname: nickname.value,
      redirectPath: getSafeRedirectTarget()
    })
    devCodeHint.value = res.devCode || ''
    mailSent.value = true
    startCountdown()
    if (res.devCode) {
      ui.showToast(`验证码已发送（本地体验码：${res.devCode}）`, 'info', 6000)
    } else {
      ui.showToast('登录验证邮件已发送！请打开邮箱点击「Sign in」一键登录（或填入验证码）', 'success', 6500)
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '发送失败'
  }
}

async function handleVerifyLogin() {
  errorMsg.value = ''
  if (!code.value.trim()) {
    errorMsg.value = auth.cloudMode
      ? '若点击邮件中的「Sign in」链接将自动登录；若使用验证码登录，请先填入邮件中的数字验证码。'
      : '请输入收到的 6 位验证码'
    return
  }
  try {
    redirecting.value = true
    await auth.verifyAndLogin(email.value, code.value, nickname.value)
    redirecting.value = false
    await finishRedirect('欢迎回到晴雨间')
  } catch (err) {
    redirecting.value = false
    errorMsg.value = err instanceof Error ? err.message : '登录失败'
  }
}

async function handleQuickDemo() {
  errorMsg.value = ''
  try {
    redirecting.value = true
    await auth.quickDemoLogin()
    redirecting.value = false
    await finishRedirect('已进入体验账号「观云旅人」（含 12 天示例情绪日历）')
  } catch (err) {
    redirecting.value = false
    errorMsg.value = err instanceof Error ? err.message : '体验登录失败'
  }
}
</script>

<template>
  <section class="auth-page">
    <div class="glass-card-strong auth-card">
      <div class="auth-head">
        <span class="auth-badge">一套身份 · 两条链路</span>
        <h1 class="serif-title auth-title">登录晴雨间</h1>
        <p class="auth-sub">
          {{
            auth.cloudMode
              ? '输入邮箱即可免密进入：支持点击邮件一键登录链接或填写 6 位验证码。'
              : '用邮箱验证码快速进入，记录只属于自己的情绪轨迹，或在匿名树洞里收一份抱抱。'
          }}
        </p>
      </div>

      <!-- 一键体验入口（仅在无云端配置的本地离线模式展示，线上生产版自动隐藏） -->
      <template v-if="!auth.cloudMode">
        <button type="button" class="demo-btn" :disabled="auth.loading" @click="handleQuickDemo">
          <Sparkles :size="16" />
          <span>一键体验登录（含预置 12 天情绪日历）</span>
        </button>

        <div class="divider">
          <span>或使用邮箱验证码登录 / 注册</span>
        </div>
      </template>

      <form class="auth-form" @submit.prevent="handleVerifyLogin">
        <label class="field">
          <span class="field-label">邮箱地址</span>
          <div class="input-row">
            <Mail :size="16" class="input-icon" />
            <input
              v-model="email"
              type="email"
              required
              placeholder="name@example.com"
              class="text-input"
            />
          </div>
        </label>

        <label class="field">
          <span class="field-label">
            {{ auth.cloudMode ? '登录验证（点邮件「Sign in」一键登录，或填 6 位验证码）' : '6 位验证码' }}
          </span>
          <div class="code-row">
            <div class="input-row flex-1">
              <KeyRound :size="16" class="input-icon" />
              <input
                v-model="code"
                type="text"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="8"
                placeholder="若邮件含验证码则填此"
                class="text-input"
              />
            </div>
            <button
              type="button"
              class="btn-ghost code-btn"
              :disabled="!email || countdown > 0 || auth.loading"
              @click="handleSendCode"
            >
              {{ countdown > 0 ? `${countdown}s 后重发` : auth.cloudMode ? '发送登录邮件' : '获取验证码' }}
            </button>
          </div>
          <span v-if="!auth.cloudMode && devCodeHint" class="dev-hint">
            本地模拟验证码：<strong>{{ devCodeHint }}</strong>（可直接填入体验完整校验流程）
          </span>
          <span v-else-if="auth.cloudMode && mailSent" class="dev-hint">
            验证邮件已发出！直接打开邮箱点击 <strong>Sign in</strong> 链接即可自动跳回登录（若未收到请检查垃圾箱）。
          </span>
          <span v-else-if="auth.cloudMode" class="otp-tip">
            无密码登录：首次验证将自动注册账号，点击邮件链接或填验证码均可登录。
          </span>
        </label>

        <label class="field">
          <span class="field-label">昵称（新用户选填，树洞默认对外隐藏）</span>
          <input
            v-model="nickname"
            type="text"
            maxlength="16"
            placeholder="例如：观云旅人"
            class="text-input plain"
          />
        </label>

        <p v-if="errorMsg" class="error-tip">{{ errorMsg }}</p>

        <button type="submit" class="btn-primary submit-full" :disabled="auth.loading">
          进入晴雨间
        </button>
      </form>

      <div class="pledge-box">
        <Shield :size="15" class="pledge-icon" />
        <div>
          <strong>隐私与治理说明</strong>
          <p>
            1. 情绪记录受数据库行级安全（RLS）保护，仅对你本人可见；<br />
            2. 树洞与秘密默认对外匿名，后台仅在非公开安全区留存合规治理记录。
          </p>
          <button type="button" class="terms-link" @click="showTerms = true">
            查看完整《隐私政策与社区治理说明》
          </button>
        </div>
      </div>
    </div>

    <PrivacyTermsModal :visible="showTerms" @close="showTerms = false" />
  </section>
</template>

<style scoped>
.auth-page {
  width: 100%;
  max-width: 480px;
  margin: 0 auto;
  padding: 28px 18px 96px;
}

.auth-card {
  padding: 30px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.auth-head {
  text-align: center;
}

.auth-badge {
  display: inline-block;
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 500;
}

.auth-title {
  margin: 10px 0 6px;
  font-size: 26px;
}

.auth-sub {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.demo-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 13px 18px;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  border: 1px solid var(--accent);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 600;
  transition: transform 0.18s ease, background 0.2s ease;
}

.demo-btn:hover {
  transform: translateY(-1px);
  background: var(--pill-hover);
}

.divider {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--text-muted);
}

.divider::before,
.divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--glass-border-subtle);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
}

.input-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}

.text-input {
  width: 100%;
  padding: 11px 0;
  border: none;
  background: transparent;
  outline: none;
  font-size: 14px;
}

.text-input.plain {
  padding: 11px 12px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  border: 1px solid var(--glass-border-subtle);
}

.code-row {
  display: flex;
  gap: 8px;
}

.flex-1 {
  flex: 1;
}

.code-btn {
  white-space: nowrap;
  border-radius: var(--radius-md);
}

.dev-hint {
  font-size: 12px;
  color: var(--accent);
}

.otp-tip {
  font-size: 11.5px;
  color: var(--text-muted);
}

.terms-link {
  margin-top: 6px;
  padding: 0;
  font-size: 12px;
  color: var(--accent);
  text-decoration: underline;
}

.error-tip {
  margin: 0;
  padding: 9px 12px;
  border-radius: var(--radius-md);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 13px;
}

.submit-full {
  width: 100%;
  padding: 13px;
  margin-top: 4px;
}

.pledge-box {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
  border-radius: var(--radius-md);
  background: var(--glass-bg-subtle);
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-secondary);
}

.pledge-icon {
  color: var(--accent);
  flex-shrink: 0;
  margin-top: 2px;
}

.pledge-box p {
  margin: 3px 0 0;
}
</style>
