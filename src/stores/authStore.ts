import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { dataAdapter, isCloudMode } from '@/adapters'
import type { SendVerifyCodeOptions } from '@/adapters/types'
import type { UserSession } from '@/types/domain'
import { trackEvent } from '@/utils/analytics'

export const useAuthStore = defineStore('auth', () => {
  const session = ref<UserSession | null>(null)
  const initialized = ref(false)
  const loading = ref(false)
  let unsubscribeAuth: (() => void) | null = null
  let initPromise: Promise<void> | null = null

  const isAuthenticated = computed(() => Boolean(session.value))
  const currentUser = computed(() => session.value?.user || null)
  const isAdmin = computed(() => Boolean(session.value?.user.isAdmin))
  const cloudMode = computed(() => isCloudMode)

  async function init() {
    if (initialized.value) return
    if (!initPromise) {
      initPromise = (async () => {
        try {
          session.value = await dataAdapter.auth.getSession()
        } catch {
          session.value = null
        }
        if (dataAdapter.auth.onAuthStateChange && !unsubscribeAuth) {
          unsubscribeAuth = dataAdapter.auth.onAuthStateChange((nextSession) => {
            const wasLoggedIn = Boolean(session.value)
            session.value = nextSession
            if (!wasLoggedIn && nextSession) {
              trackEvent('auth_login', typeof window !== 'undefined' ? window.location.pathname : '/auth')
            }
          })
        }
        initialized.value = true
      })()
    }
    await initPromise
  }

  async function sendVerifyCode(email: string, options?: SendVerifyCodeOptions) {
    loading.value = true
    try {
      const res = await dataAdapter.auth.sendVerifyCode(email, options)
      trackEvent('auth_email_sent', '/auth')
      return res
    } finally {
      loading.value = false
    }
  }

  async function verifyAndLogin(email: string, code: string, nickname?: string) {
    loading.value = true
    try {
      session.value = await dataAdapter.auth.verifyAndLogin(email, code, nickname)
      trackEvent('auth_login', '/auth')
      return session.value
    } finally {
      loading.value = false
    }
  }

  async function quickDemoLogin() {
    loading.value = true
    try {
      session.value = await dataAdapter.auth.quickDemoLogin()
      trackEvent('auth_login', '/auth')
      return session.value
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    await dataAdapter.auth.logout()
    session.value = null
  }

  return {
    session,
    initialized,
    loading,
    isAuthenticated,
    currentUser,
    isAdmin,
    cloudMode,
    init,
    sendVerifyCode,
    verifyAndLogin,
    quickDemoLogin,
    logout
  }
})
