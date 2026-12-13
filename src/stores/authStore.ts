import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { dataAdapter, isCloudMode } from '@/adapters'
import type { UserSession } from '@/types/domain'

export const useAuthStore = defineStore('auth', () => {
  const session = ref<UserSession | null>(null)
  const initialized = ref(false)
  const loading = ref(false)
  let unsubscribeAuth: (() => void) | null = null

  const isAuthenticated = computed(() => Boolean(session.value))
  const currentUser = computed(() => session.value?.user || null)
  const isAdmin = computed(() => Boolean(session.value?.user.isAdmin))
  const cloudMode = computed(() => isCloudMode)

  async function init() {
    if (initialized.value) return
    session.value = await dataAdapter.auth.getSession()
    if (dataAdapter.auth.onAuthStateChange && !unsubscribeAuth) {
      unsubscribeAuth = dataAdapter.auth.onAuthStateChange((nextSession) => {
        session.value = nextSession
      })
    }
    initialized.value = true
  }

  async function sendVerifyCode(email: string) {
    loading.value = true
    try {
      return await dataAdapter.auth.sendVerifyCode(email)
    } finally {
      loading.value = false
    }
  }

  async function verifyAndLogin(email: string, code: string, nickname?: string) {
    loading.value = true
    try {
      session.value = await dataAdapter.auth.verifyAndLogin(email, code, nickname)
      return session.value
    } finally {
      loading.value = false
    }
  }

  async function quickDemoLogin() {
    loading.value = true
    try {
      session.value = await dataAdapter.auth.quickDemoLogin()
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
