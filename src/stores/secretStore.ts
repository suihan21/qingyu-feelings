import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { dataAdapter } from '@/adapters'
import { DAILY_SECRET_EXCHANGE_LIMIT } from '@/constants/secrets'
import type {
  ExchangeSecretPayload,
  MySecretRecord,
  SecretEnvelopePublic,
  SecretQuota
} from '@/types/domain'
import { useAuthStore } from './authStore'

export const useSecretStore = defineStore('secret', () => {
  const mySecrets = ref<MySecretRecord[]>([])
  const quota = ref<SecretQuota>({
    usedToday: 0,
    remainingToday: DAILY_SECRET_EXCHANGE_LIMIT,
    limit: DAILY_SECRET_EXCHANGE_LIMIT
  })

  /**
   * 拆开的陌生人秘密仅驻留于内存，阅后合上信封或刷新页面立即彻底销毁，绝不持久化
   */
  const activeEnvelope = ref<SecretEnvelopePublic | null>(null)
  const lastMatchedSameTheme = ref(false)
  const loading = ref(false)

  const totalKeptByStrangers = computed(() =>
    mySecrets.value.reduce((sum, s) => sum + s.keptCount, 0)
  )

  async function fetchMySecretsAndQuota() {
    const auth = useAuthStore()
    quota.value = await dataAdapter.secret.getDailyQuota()
    if (!auth.isAuthenticated) {
      mySecrets.value = []
      return
    }
    loading.value = true
    try {
      mySecrets.value = await dataAdapter.secret.listMySecrets()
    } finally {
      loading.value = false
    }
  }

  async function exchangeSecret(payload: ExchangeSecretPayload) {
    const res = await dataAdapter.secret.exchangeSecret(payload)
    mySecrets.value = [res.mySecret, ...mySecrets.value]
    quota.value = res.quota
    activeEnvelope.value = res.receivedEnvelope
    lastMatchedSameTheme.value = res.matchedSameTheme
    return res
  }

  async function keepActiveSecret() {
    if (!activeEnvelope.value || activeEnvelope.value.hasKept) return
    const res = await dataAdapter.secret.keepStrangerSecret(activeEnvelope.value.id)
    activeEnvelope.value = {
      ...activeEnvelope.value,
      keptCount: res.keptCount,
      hasKept: true
    }
  }

  function closeActiveEnvelope() {
    activeEnvelope.value = null
    lastMatchedSameTheme.value = false
  }

  async function withdrawSecret(secretId: string) {
    await dataAdapter.secret.withdrawMySecret(secretId)
    mySecrets.value = mySecrets.value.filter((s) => s.id !== secretId)
  }

  async function reportActiveSecret(reason: string) {
    if (!activeEnvelope.value) return
    await dataAdapter.secret.reportStrangerSecret(activeEnvelope.value.id, reason)
    activeEnvelope.value = null
    lastMatchedSameTheme.value = false
  }

  function clearLocalCache() {
    mySecrets.value = []
    activeEnvelope.value = null
    quota.value = {
      usedToday: 0,
      remainingToday: DAILY_SECRET_EXCHANGE_LIMIT,
      limit: DAILY_SECRET_EXCHANGE_LIMIT
    }
  }

  return {
    mySecrets,
    quota,
    activeEnvelope,
    lastMatchedSameTheme,
    loading,
    totalKeptByStrangers,
    fetchMySecretsAndQuota,
    exchangeSecret,
    keepActiveSecret,
    closeActiveEnvelope,
    withdrawSecret,
    reportActiveSecret,
    clearLocalCache
  }
})
