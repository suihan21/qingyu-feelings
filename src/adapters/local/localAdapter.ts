import {
  DAILY_SECRET_EXCHANGE_LIMIT,
  generateSealCode,
  MAX_SECRET_LENGTH,
  MIN_SECRET_LENGTH
} from '@/constants/secrets'
import { EMOTION_MAP, generateSinglePostAlias, INTENT_TAG_MAP, WARM_PRESET_REPLIES } from '@/constants/weather'
import type {
  AdminModerationAction,
  AdminOpsDashboard,
  AdminReportItem,
  AdminReportStatus,
  AdminReportTargetType,
  AnalyticsTrackPayload,
  CreateMoodPayload,
  CreateTreeholePayload,
  DailyOpsMetric,
  ExchangeSecretPayload,
  ExchangeSecretResult,
  MoodRecord,
  MySecretRecord,
  SecretEnvelopePublic,
  SecretQuota,
  TreeholeIntentTag,
  TreeholePostPublic,
  TreeholeReply,
  TreeholeReportPayload,
  UserProfile,
  UserSession
} from '@/types/domain'
import { checkContentSafety, validateSecretQuality } from '@/utils/safetyFilter'
import type { IDataAdapter, SendVerifyCodeOptions } from '../types'
import {
  buildSeedMoods,
  buildSeedSecrets,
  buildSeedTreeholePosts,
  formatLocalDate,
  type InternalSecretRecord,
  type InternalTreeholePost
} from './seedData'

const KEYS = {
  SESSION: 'qingyu_session_v1',
  USERS: 'qingyu_users_v1',
  MOODS: 'qingyu_moods_v1',
  POSTS: 'qingyu_posts_v1',
  REPORTS: 'qingyu_reports_v1',
  HIDDEN_POSTS: 'qingyu_hidden_posts_v1',
  RATE_LIMIT: 'qingyu_rate_limit_v1',
  ALIAS_MAP: 'qingyu_post_alias_map_v1',
  PENDING_CODES: 'qingyu_pending_codes_v1',
  SECRETS: 'qingyu_secrets_v1',
  SECRETS_SEEN: 'qingyu_secrets_seen_v1',
  SECRETS_HIDDEN: 'qingyu_secrets_hidden_v1',
  SECRETS_QUOTA: 'qingyu_secrets_quota_v1',
  ANALYTICS_EVENTS: 'qingyu_analytics_events_v1',
  USER_ATTRIBUTIONS: 'qingyu_user_attributions_v1'
}

interface LocalAnalyticsEvent {
  date: string
  visitorId: string
  userId: string | null
  eventType: AnalyticsTrackPayload['eventType']
  routePath: string
  channel: string
  createdAt: string
}

const DEMO_USER_ID = 'demo-user-qingyu'

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value))
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function ensureSeeded(): void {
  const posts = readJson<InternalTreeholePost[] | null>(KEYS.POSTS, null)
  if (!posts) {
    writeJson(KEYS.POSTS, buildSeedTreeholePosts())
  }
  const secrets = readJson<InternalSecretRecord[] | null>(KEYS.SECRETS, null)
  if (!secrets) {
    writeJson(KEYS.SECRETS, buildSeedSecrets())
  }
}

function requireSession(): UserSession {
  const session = readJson<UserSession | null>(KEYS.SESSION, null)
  if (!session) {
    throw new Error('请先登录后再继续操作')
  }
  return session
}

function getOrCreateReplyAlias(postId: string, userId: string): string {
  const map = readJson<Record<string, string>>(KEYS.ALIAS_MAP, {})
  const key = `${postId}::${userId}`
  if (!map[key]) {
    map[key] = generateSinglePostAlias()
    writeJson(KEYS.ALIAS_MAP, map)
  }
  return map[key]
}

/**
 * 脱敏序列化：确保对外输出绝不包含 authorId、邮箱或内部字段
 */
function toPublicPost(post: InternalTreeholePost, currentUserId: string | null): TreeholePostPublic {
  return {
    id: post.id,
    alias: post.isAnonymous ? post.alias : post.authorNickname,
    isAnonymous: post.isAnonymous,
    intentTag: post.intentTag,
    content: post.content,
    hugCount: post.hugUserIds.length,
    hasHugged: currentUserId ? post.hugUserIds.includes(currentUserId) : false,
    isMine: currentUserId ? post.authorId === currentUserId : false,
    replyCount: post.replies.length,
    replies: post.replies.map((r) => ({
      id: r.id,
      postId: r.postId,
      alias: r.alias,
      isAuthor: r.isAuthor,
      isCaretaker: r.isCaretaker,
      isPreset: r.isPreset,
      content: r.content,
      createdAt: r.createdAt
    })),
    createdAt: post.createdAt
  }
}

/**
 * 滑动窗口限流（Phase 1 本地模拟，Phase 2 由 Redis 承担）
 */
function assertRateLimit(bucket: 'post' | 'reply', userId: string): void {
  const now = Date.now()
  const records = readJson<Record<string, number[]>>(KEYS.RATE_LIMIT, {})
  const key = `${bucket}:${userId}`
  const timestamps = (records[key] || []).filter((ts) => now - ts < 24 * 3600 * 1000)

  if (bucket === 'post') {
    const lastMinute = timestamps.filter((ts) => now - ts < 60 * 1000)
    if (lastMinute.length >= 1) {
      throw new Error('倾诉需要一点呼吸间隙，请等待 1 分钟后再发布下一条树洞。')
    }
    if (timestamps.length >= 10) {
      throw new Error('今天已发布 10 条树洞，先去私密碎纸机里写写，明天再来吧。')
    }
  } else {
    const lastMinute = timestamps.filter((ts) => now - ts < 60 * 1000)
    if (lastMinute.length >= 5) {
      throw new Error('回应速度太快啦，稍等片刻再送出下一份温暖吧。')
    }
  }

  timestamps.push(now)
  records[key] = timestamps
  writeJson(KEYS.RATE_LIMIT, records)
}

export const localAdapter: IDataAdapter = {
  mode: 'local',

  auth: {
    async getSession(): Promise<UserSession | null> {
      ensureSeeded()
      return readJson<UserSession | null>(KEYS.SESSION, null)
    },

    async sendVerifyCode(email: string, _options?: SendVerifyCodeOptions): Promise<{ devCode: string }> {
      const normalized = email.trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error('请输入有效的邮箱地址')
      }
      const code = String(Math.floor(100000 + Math.random() * 900000))
      const pending = readJson<Record<string, { code: string; expiresAt: number }>>(KEYS.PENDING_CODES, {})
      pending[normalized] = { code, expiresAt: Date.now() + 5 * 60 * 1000 }
      writeJson(KEYS.PENDING_CODES, pending)
      return { devCode: code }
    },

    async verifyAndLogin(email: string, code: string, nickname?: string): Promise<UserSession> {
      ensureSeeded()
      const normalized = email.trim().toLowerCase()
      const pending = readJson<Record<string, { code: string; expiresAt: number }>>(KEYS.PENDING_CODES, {})
      const entry = pending[normalized]

      if (!entry || entry.code !== code.trim() || Date.now() > entry.expiresAt) {
        throw new Error('验证码不正确或已过期，请重新获取')
      }
      delete pending[normalized]
      writeJson(KEYS.PENDING_CODES, pending)

      const users = readJson<UserProfile[]>(KEYS.USERS, [])
      let user = users.find((u) => u.email === normalized)
      if (!user) {
        user = {
          id: uid('user'),
          email: normalized,
          nickname: nickname?.trim() || normalized.split('@')[0] || '观云旅人',
          createdAt: new Date().toISOString()
        }
        users.push(user)
        writeJson(KEYS.USERS, users)
      }

      const session: UserSession = {
        user,
        token: `local-jwt-${uid('tok')}`
      }
      writeJson(KEYS.SESSION, session)
      return session
    },

    async quickDemoLogin(): Promise<UserSession> {
      ensureSeeded()
      const users = readJson<UserProfile[]>(KEYS.USERS, [])
      let demoUser = users.find((u) => u.id === DEMO_USER_ID)
      if (!demoUser) {
        demoUser = {
          id: DEMO_USER_ID,
          email: 'traveler@qingyu.local',
          nickname: '观云旅人',
          isAdmin: true,
          createdAt: new Date().toISOString()
        }
        users.push(demoUser)
        writeJson(KEYS.USERS, users)

        // 为体验账户预置近两周情绪日历样本
        const allMoods = readJson<MoodRecord[]>(KEYS.MOODS, [])
        if (!allMoods.some((m) => m.userId === DEMO_USER_ID)) {
          writeJson(KEYS.MOODS, [...allMoods, ...buildSeedMoods(DEMO_USER_ID)])
        }
      } else if (!demoUser.isAdmin) {
        demoUser.isAdmin = true
        writeJson(KEYS.USERS, users)
      }

      const session: UserSession = {
        user: demoUser,
        token: `local-demo-jwt-${DEMO_USER_ID}`
      }
      writeJson(KEYS.SESSION, session)
      return session
    },

    async logout(): Promise<void> {
      localStorage.removeItem(KEYS.SESSION)
    }
  },

  mood: {
    async listMyMoods(): Promise<MoodRecord[]> {
      const session = requireSession()
      const all = readJson<MoodRecord[]>(KEYS.MOODS, [])
      // 强制仅返回当前登录用户本人的记录
      return all
        .filter((m) => m.userId === session.user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    },

    async recordMood(payload: CreateMoodPayload): Promise<MoodRecord> {
      const session = requireSession()
      const all = readJson<MoodRecord[]>(KEYS.MOODS, [])
      const record: MoodRecord = {
        id: uid('mood'),
        userId: session.user.id,
        date: payload.date || formatLocalDate(new Date()),
        emotion: payload.emotion,
        intensity: payload.intensity,
        weather: payload.weather || EMOTION_MAP[payload.emotion].atmosphere,
        note: (payload.note || '').trim().slice(0, 140),
        listeningTrackTitle: payload.listeningTrackTitle?.trim() || undefined,
        createdAt: new Date().toISOString()
      }
      all.unshift(record)
      writeJson(KEYS.MOODS, all)
      return record
    },

    async deleteMood(recordId: string): Promise<void> {
      const session = requireSession()
      const all = readJson<MoodRecord[]>(KEYS.MOODS, [])
      const next = all.filter((m) => !(m.id === recordId && m.userId === session.user.id))
      writeJson(KEYS.MOODS, next)
    }
  },

  treehole: {
    async listPublicFeed(filterTag: TreeholeIntentTag | 'all' = 'all'): Promise<TreeholePostPublic[]> {
      ensureSeeded()
      const session = readJson<UserSession | null>(KEYS.SESSION, null)
      const currentUserId = session?.user.id || null
      const hiddenIds = readJson<string[]>(KEYS.HIDDEN_POSTS, [])
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])

      const active = posts.filter((p) => {
        if (p.status !== 'ACTIVE') return false
        if (hiddenIds.includes(p.id)) return false
        if (filterTag !== 'all' && p.intentTag !== filterTag) return false
        return true
      })

      // 暖心排序策略：零抱抱且 12 小时内的新帖优先加权，其次按时间倒序，杜绝热度内卷
      const now = Date.now()
      const score = (p: InternalTreeholePost) => {
        const ageHours = (now - new Date(p.createdAt).getTime()) / 3600000
        const zeroHugBoost = p.hugUserIds.length === 0 && ageHours < 12 ? 8 : 0
        return zeroHugBoost - ageHours
      }

      return active.sort((a, b) => score(b) - score(a)).map((p) => toPublicPost(p, currentUserId))
    },

    async listMyPosts(): Promise<TreeholePostPublic[]> {
      const session = requireSession()
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      return posts
        .filter((p) => p.status === 'ACTIVE' && p.authorId === session.user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((p) => toPublicPost(p, session.user.id))
    },

    async createPost(payload: CreateTreeholePayload): Promise<TreeholePostPublic> {
      const session = requireSession()
      const content = payload.content.trim()
      if (content.length < 2) {
        throw new Error('再多写几个字吧，把心事慢慢说出来')
      }
      if (content.length > 500) {
        throw new Error('单条树洞请控制在 500 字以内')
      }

      const safety = checkContentSafety(content)
      if (safety.level !== 'safe') {
        throw new Error(safety.message || '内容未通过安全检测')
      }

      assertRateLimit('post', session.user.id)

      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      const post: InternalTreeholePost = {
        id: uid('post'),
        authorId: session.user.id,
        authorNickname: session.user.nickname,
        alias: generateSinglePostAlias(),
        isAnonymous: payload.isAnonymous,
        intentTag: payload.intentTag,
        content,
        hugUserIds: [],
        replies: [],
        status: 'ACTIVE',
        createdAt: new Date().toISOString()
      }

      posts.unshift(post)
      writeJson(KEYS.POSTS, posts)
      return toPublicPost(post, session.user.id)
    },

    async deletePost(postId: string): Promise<void> {
      const session = requireSession()
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      const target = posts.find((p) => p.id === postId)
      if (!target || target.authorId !== session.user.id) {
        throw new Error('仅可删除自己发布的树洞')
      }
      // 软删状态：立即从前端所有公开流与个人列表移除，保留后端合规审计语义
      target.status = 'USER_DELETED'
      writeJson(KEYS.POSTS, posts)
    },

    async toggleHug(postId: string): Promise<{ hugCount: number; hasHugged: boolean }> {
      const session = requireSession()
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      const target = posts.find((p) => p.id === postId && p.status === 'ACTIVE')
      if (!target) {
        throw new Error('该树洞不存在或已被删除')
      }

      const idx = target.hugUserIds.indexOf(session.user.id)
      let hasHugged = false
      if (idx >= 0) {
        target.hugUserIds.splice(idx, 1)
        hasHugged = false
      } else {
        target.hugUserIds.push(session.user.id)
        hasHugged = true
      }

      writeJson(KEYS.POSTS, posts)
      return { hugCount: target.hugUserIds.length, hasHugged }
    },

    async addReply(postId: string, content: string, isPreset: boolean): Promise<TreeholeReply> {
      const session = requireSession()
      const text = content.trim()
      if (!text) throw new Error('回应内容不能为空')
      if (text.length > 200) throw new Error('温柔回应请控制在 200 字以内')

      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      const target = posts.find((p) => p.id === postId && p.status === 'ACTIVE')
      if (!target) {
        throw new Error('该树洞不存在或已被删除')
      }

      // 服务端/适配层强制守卫：仅当内容命中预设白名单才认定为快捷暖心短句
      const verifiedPreset = Boolean(isPreset) && WARM_PRESET_REPLIES.includes(text)
      if (!INTENT_TAG_MAP[target.intentTag].allowFreeReply && !verifiedPreset) {
        throw new Error('发帖人选择了「#只想抱抱」，本帖仅支持抱抱与快捷暖心短句哦')
      }

      if (!verifiedPreset) {
        const safety = checkContentSafety(text)
        if (safety.level !== 'safe') {
          throw new Error(safety.message || '回应内容未通过安全检测')
        }
      }

      assertRateLimit('reply', session.user.id)

      const isAuthor = target.authorId === session.user.id
      const reply = {
        id: uid('reply'),
        postId: target.id,
        authorId: session.user.id,
        alias: isAuthor ? '发帖人' : getOrCreateReplyAlias(target.id, session.user.id),
        isAuthor,
        isCaretaker: false,
        isPreset: verifiedPreset,
        content: text,
        createdAt: new Date().toISOString()
      }

      target.replies.push(reply)
      writeJson(KEYS.POSTS, posts)

      return {
        id: reply.id,
        postId: reply.postId,
        alias: reply.alias,
        isAuthor: reply.isAuthor,
        isCaretaker: reply.isCaretaker,
        isPreset: reply.isPreset,
        content: reply.content,
        createdAt: reply.createdAt
      }
    },

    async reportPost(payload: TreeholeReportPayload): Promise<void> {
      const session = requireSession()
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      const target = posts.find((p) => p.id === payload.postId)
      if (!target) return

      const reports = readJson<
        Array<{
          id: string
          postId: string
          reporterId: string
          reason: string
          contentSnapshot: string
          createdAt: string
        }>
      >(KEYS.REPORTS, [])

      reports.unshift({
        id: uid('report'),
        postId: target.id,
        reporterId: session.user.id,
        reason: payload.reason,
        contentSnapshot: target.content,
        createdAt: new Date().toISOString()
      })
      writeJson(KEYS.REPORTS, reports)
    },

    async reportReply(replyId: string, reason: string): Promise<void> {
      const session = requireSession()
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
      let targetReply: InternalTreeholePost['replies'][number] | undefined
      for (const p of posts) {
        const found = p.replies.find((r) => r.id === replyId)
        if (found) {
          targetReply = found
          break
        }
      }
      if (!targetReply) return

      const reports = readJson<
        Array<{
          id: string
          postId: string
          reporterId: string
          reason: string
          contentSnapshot: string
          createdAt: string
        }>
      >(KEYS.REPORTS, [])

      reports.unshift({
        id: uid('reply-report'),
        postId: `reply:${targetReply.id}`,
        reporterId: session.user.id,
        reason,
        contentSnapshot: targetReply.content,
        createdAt: new Date().toISOString()
      })
      writeJson(KEYS.REPORTS, reports)
    },

    async hidePostLocally(postId: string): Promise<void> {
      const hidden = readJson<string[]>(KEYS.HIDDEN_POSTS, [])
      if (!hidden.includes(postId)) {
        hidden.push(postId)
        writeJson(KEYS.HIDDEN_POSTS, hidden)
      }
    }
  },

  secret: {
    async getDailyQuota(): Promise<SecretQuota> {
      ensureSeeded()
      const session = readJson<UserSession | null>(KEYS.SESSION, null)
      if (!session) {
        return {
          usedToday: 0,
          remainingToday: DAILY_SECRET_EXCHANGE_LIMIT,
          limit: DAILY_SECRET_EXCHANGE_LIMIT
        }
      }
      const todayKey = `${session.user.id}::${formatLocalDate(new Date())}`
      const quotaMap = readJson<Record<string, number>>(KEYS.SECRETS_QUOTA, {})
      const usedToday = quotaMap[todayKey] || 0
      return {
        usedToday,
        remainingToday: Math.max(0, DAILY_SECRET_EXCHANGE_LIMIT - usedToday),
        limit: DAILY_SECRET_EXCHANGE_LIMIT
      }
    },

    async listMySecrets(): Promise<MySecretRecord[]> {
      ensureSeeded()
      const session = requireSession()
      const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, [])
      return secrets
        .filter((s) => s.status === 'ACTIVE' && s.authorId === session.user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((s) => ({
          id: s.id,
          sealCode: s.sealCode,
          theme: s.theme,
          content: s.content,
          keptCount: s.keptUserIds.length,
          createdAt: s.createdAt
        }))
    },

    async exchangeSecret(payload: ExchangeSecretPayload): Promise<ExchangeSecretResult> {
      ensureSeeded()
      const session = requireSession()
      const todayKey = `${session.user.id}::${formatLocalDate(new Date())}`
      const quotaMap = readJson<Record<string, number>>(KEYS.SECRETS_QUOTA, {})
      const usedToday = quotaMap[todayKey] || 0

      if (usedToday >= DAILY_SECRET_EXCHANGE_LIMIT) {
        throw new Error(`今天已经交换了 ${DAILY_SECRET_EXCHANGE_LIMIT} 封秘密，留一点安静消化，明天再来吧。`)
      }

      const content = payload.content.trim()
      if (content.length > MAX_SECRET_LENGTH) {
        throw new Error(`单封秘密请控制在 ${MAX_SECRET_LENGTH} 字以内`)
      }

      const quality = validateSecretQuality(content, MIN_SECRET_LENGTH)
      if (!quality.valid) {
        throw new Error(quality.reason || '请写下一句真实的秘密后再交换')
      }

      const safety = checkContentSafety(content)
      if (safety.level !== 'safe') {
        throw new Error(safety.message || '内容未通过安全检测')
      }

      const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, [])
      const hiddenMap = readJson<Record<string, string[]>>(KEYS.SECRETS_HIDDEN, {})
      const seenMap = readJson<Record<string, string[]>>(KEYS.SECRETS_SEEN, {})
      const hiddenIds = hiddenMap[session.user.id] || []
      const seenIds = seenMap[session.user.id] || []

      // 1. 过滤候选陌生人秘密池（绝不抽到自己、已撤回或已举报屏蔽的信）
      const strangerPool = secrets.filter(
        (s) =>
          s.status === 'ACTIVE' &&
          s.authorId !== session.user.id &&
          !hiddenIds.includes(s.id)
      )

      if (strangerPool.length === 0) {
        throw new Error('此刻漂流海里暂时没有可交换的陌生来信，请稍后再试')
      }

      const unreadPool = strangerPool.filter((s) => !seenIds.includes(s.id))
      const workingPool = unreadPool.length > 0 ? unreadPool : strangerPool

      let picked: InternalSecretRecord
      let matchedSameTheme = false

      if (payload.preferSameTheme) {
        const sameThemeCandidates = workingPool.filter((s) => s.theme === payload.theme)
        if (sameThemeCandidates.length > 0) {
          picked = sameThemeCandidates[Math.floor(Math.random() * sameThemeCandidates.length)]
          matchedSameTheme = true
        } else {
          picked = workingPool[Math.floor(Math.random() * workingPool.length)]
          matchedSameTheme = picked.theme === payload.theme
        }
      } else {
        picked = workingPool[Math.floor(Math.random() * workingPool.length)]
        matchedSameTheme = picked.theme === payload.theme
      }

      // 2. 写入用户封存的新秘密
      const newSecret: InternalSecretRecord = {
        id: uid('secret'),
        authorId: session.user.id,
        sealCode: generateSealCode(),
        theme: payload.theme,
        content,
        keptUserIds: [],
        status: 'ACTIVE',
        createdAt: new Date().toISOString()
      }
      secrets.unshift(newSecret)
      writeJson(KEYS.SECRETS, secrets)

      // 3. 更新已拆封历史与今日配额
      const nextSeen = unreadPool.length > 0 ? [...seenIds, picked.id] : [picked.id]
      seenMap[session.user.id] = nextSeen
      writeJson(KEYS.SECRETS_SEEN, seenMap)

      const nextUsed = usedToday + 1
      quotaMap[todayKey] = nextUsed
      writeJson(KEYS.SECRETS_QUOTA, quotaMap)

      // 4. 严格脱敏陌生人来信 DTO（不含 authorId、昵称、精确时间）
      const receivedEnvelope: SecretEnvelopePublic = {
        id: picked.id,
        sealCode: picked.sealCode,
        theme: picked.theme,
        content: picked.content,
        keptCount: picked.keptUserIds.length,
        hasKept: picked.keptUserIds.includes(session.user.id)
      }

      return {
        mySecret: {
          id: newSecret.id,
          sealCode: newSecret.sealCode,
          theme: newSecret.theme,
          content: newSecret.content,
          keptCount: 0,
          createdAt: newSecret.createdAt
        },
        receivedEnvelope,
        matchedSameTheme,
        quota: {
          usedToday: nextUsed,
          remainingToday: Math.max(0, DAILY_SECRET_EXCHANGE_LIMIT - nextUsed),
          limit: DAILY_SECRET_EXCHANGE_LIMIT
        }
      }
    },

    async keepStrangerSecret(secretId: string): Promise<{ keptCount: number }> {
      const session = requireSession()
      const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, [])
      const target = secrets.find((s) => s.id === secretId && s.status === 'ACTIVE')
      if (!target) {
        return { keptCount: 1 }
      }
      if (!target.keptUserIds.includes(session.user.id)) {
        target.keptUserIds.push(session.user.id)
        writeJson(KEYS.SECRETS, secrets)
      }
      return { keptCount: target.keptUserIds.length }
    },

    async withdrawMySecret(secretId: string): Promise<void> {
      const session = requireSession()
      const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, [])
      const target = secrets.find((s) => s.id === secretId)
      if (!target || target.authorId !== session.user.id) {
        throw new Error('仅可撤回自己封存的秘密')
      }
      target.status = 'WITHDRAWN'
      writeJson(KEYS.SECRETS, secrets)
    },

    async reportStrangerSecret(secretId: string, reason: string): Promise<void> {
      const session = requireSession()
      const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, [])
      const target = secrets.find((s) => s.id === secretId)

      if (target) {
        const reports = readJson<
          Array<{
            id: string
            postId: string
            reporterId: string
            reason: string
            contentSnapshot: string
            createdAt: string
          }>
        >(KEYS.REPORTS, [])

        reports.unshift({
          id: uid('secret-report'),
          postId: `secret:${target.id}`,
          reporterId: session.user.id,
          reason,
          contentSnapshot: target.content,
          createdAt: new Date().toISOString()
        })
        writeJson(KEYS.REPORTS, reports)
      }

      const hiddenMap = readJson<Record<string, string[]>>(KEYS.SECRETS_HIDDEN, {})
      const currentHidden = hiddenMap[session.user.id] || []
      if (!currentHidden.includes(secretId)) {
        currentHidden.push(secretId)
        hiddenMap[session.user.id] = currentHidden
        writeJson(KEYS.SECRETS_HIDDEN, hiddenMap)
      }
    }
  },

  admin: {
    async listReports(status: AdminReportStatus | 'ALL' = 'PENDING'): Promise<AdminReportItem[]> {
      const session = requireSession()
      if (!session.user.isAdmin) {
        throw new Error('无管理员访问权限')
      }
      const raw = readJson<
        Array<{
          id: string
          postId: string
          reporterId: string
          reason: string
          contentSnapshot: string
          status?: AdminReportStatus
          resolvedAt?: string | null
          createdAt: string
        }>
      >(KEYS.REPORTS, [])

      return raw
        .map((r): AdminReportItem => {
          let targetType: AdminReportTargetType = 'treehole'
          let targetId = r.postId
          if (r.postId.startsWith('secret:')) {
            targetType = 'secret'
            targetId = r.postId.replace(/^secret:/, '')
          } else if (r.postId.startsWith('reply:')) {
            targetType = 'treehole_reply'
            targetId = r.postId.replace(/^reply:/, '')
          }
          return {
            id: r.id,
            targetType,
            targetId,
            hasTargetAuthor: true,
            reason: r.reason,
            contentSnapshot: r.contentSnapshot,
            status: r.status || 'PENDING',
            createdAt: r.createdAt,
            resolvedAt: r.resolvedAt || null
          }
        })
        .filter((item) => status === 'ALL' || item.status === status)
    },

    async handleReport(reportId: string, action: AdminModerationAction): Promise<void> {
      const session = requireSession()
      if (!session.user.isAdmin) {
        throw new Error('无管理员操作权限')
      }
      const raw = readJson<
        Array<{
          id: string
          postId: string
          reporterId: string
          reason: string
          contentSnapshot: string
          status?: AdminReportStatus
          resolvedAt?: string | null
          createdAt: string
        }>
      >(KEYS.REPORTS, [])

      const target = raw.find((r) => r.id === reportId)
      if (!target) return

      if (action === 'remove' || action === 'remove_and_ban') {
        if (target.postId.startsWith('secret:')) {
          const secretId = target.postId.replace(/^secret:/, '')
          const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, [])
          const s = secrets.find((item) => item.id === secretId)
          if (s) {
            s.status = 'WITHDRAWN'
            writeJson(KEYS.SECRETS, secrets)
          }
        } else if (target.postId.startsWith('reply:')) {
          const replyId = target.postId.replace(/^reply:/, '')
          const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
          for (const p of posts) {
            p.replies = p.replies.filter((item) => item.id !== replyId)
          }
          writeJson(KEYS.POSTS, posts)
        } else {
          const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, [])
          const p = posts.find((item) => item.id === target.postId)
          if (p) {
            p.status = 'USER_DELETED'
            writeJson(KEYS.POSTS, posts)
          }
        }
        target.status = 'REMOVED'
      } else {
        target.status = 'DISMISSED'
      }
      target.resolvedAt = new Date().toISOString()
      writeJson(KEYS.REPORTS, raw)
    },

    async getOpsDashboard(days = 14): Promise<AdminOpsDashboard> {
      const session = requireSession()
      if (!session.user.isAdmin) {
        throw new Error('无管理员访问权限')
      }
      const windowDays = Math.min(60, Math.max(7, days))
      const users = readJson<UserProfile[]>(KEYS.USERS, [])
      const moods = readJson<MoodRecord[]>(KEYS.MOODS, [])
      const posts = readJson<InternalTreeholePost[]>(KEYS.POSTS, []).filter((p) => !p.id.startsWith('seed-'))
      const secrets = readJson<InternalSecretRecord[]>(KEYS.SECRETS, []).filter((s) => !s.id.startsWith('seed-'))
      const events = readJson<LocalAnalyticsEvent[]>(KEYS.ANALYTICS_EVENTS, [])
      const attrs = readJson<Record<string, { channel: string; date: string }>>(KEYS.USER_ATTRIBUTIONS, {})
      const reports = readJson<Array<{ status?: AdminReportStatus }>>(KEYS.REPORTS, [])

      const today = new Date()
      const todayStr = formatLocalDate(today)
      const dayKeys: string[] = []
      for (let i = windowDays - 1; i >= 0; i--) {
        const d = new Date(today)
        d.setDate(today.getDate() - i)
        dayKeys.push(formatLocalDate(d))
      }
      const startDate = dayKeys[0]

      const dailySeries: DailyOpsMetric[] = dayKeys.map((dateStr) => {
        const dayEvs = events.filter((e) => e.date === dateStr)
        const visitors = new Set(dayEvs.filter((e) => e.eventType === 'page_view').map((e) => e.visitorId)).size
        const pageViews = dayEvs.filter((e) => e.eventType === 'page_view').length
        const shredderVisits = dayEvs.filter((e) => e.eventType === 'shredder_visit').length
        const newUsers = users.filter((u) => formatLocalDate(new Date(u.createdAt)) === dateStr).length
        const dayMoods = moods.filter((m) => formatLocalDate(new Date(m.createdAt)) === dateStr)
        const dayPosts = posts.filter((p) => formatLocalDate(new Date(p.createdAt)) === dateStr)
        const daySecrets = secrets.filter((s) => formatLocalDate(new Date(s.createdAt)) === dateStr)

        const activeSet = new Set<string>()
        dayEvs.forEach((e) => {
          if (e.userId) activeSet.add(e.userId)
        })
        dayMoods.forEach((m) => activeSet.add(m.userId))
        dayPosts.forEach((p) => activeSet.add(p.authorId))
        daySecrets.forEach((s) => activeSet.add(s.authorId))

        return {
          date: dateStr,
          visitors,
          pageViews,
          newUsers,
          activeUsers: activeSet.size,
          moodCheckins: dayMoods.length,
          treeholePosts: dayPosts.length,
          secretExchanges: daySecrets.length,
          shredderVisits
        }
      })

      const chMap = new Map<string, { visitors: Set<string>; signups: number }>()
      events
        .filter((e) => e.eventType === 'page_view' && e.date >= startDate)
        .forEach((e) => {
          if (!chMap.has(e.channel)) chMap.set(e.channel, { visitors: new Set(), signups: 0 })
          chMap.get(e.channel)!.visitors.add(e.visitorId)
        })
      users
        .filter((u) => formatLocalDate(new Date(u.createdAt)) >= startDate)
        .forEach((u) => {
          const ch = attrs[u.id]?.channel || 'direct'
          if (!chMap.has(ch)) chMap.set(ch, { visitors: new Set(), signups: 0 })
          chMap.get(ch)!.signups += 1
        })

      const channelBreakdown = Array.from(chMap.entries())
        .map(([channel, stats]) => {
          const vCount = stats.visitors.size
          return {
            channel,
            visitors: vCount,
            signups: stats.signups,
            conversionRate: vCount > 0 ? Math.min(100, Math.round((stats.signups * 1000) / vCount) / 10) : null
          }
        })
        .sort((a, b) => b.visitors - a.visitors || b.signups - a.signups)

      const todayRow = dailySeries[dailySeries.length - 1]
      return {
        windowDays,
        generatedAt: new Date().toISOString(),
        summary: {
          totalUsers: users.length,
          todayVisitors: todayRow?.visitors || 0,
          todayPageViews: todayRow?.pageViews || 0,
          todayNewUsers: todayRow?.newUsers || 0,
          todayActiveUsers: todayRow?.activeUsers || 0,
          todayMoodCheckins: todayRow?.moodCheckins || 0,
          todayTreeholePosts: todayRow?.treeholePosts || 0,
          todaySecretExchanges: todayRow?.secretExchanges || 0,
          todayShredderVisits: todayRow?.shredderVisits || 0,
          totalMoodCheckins: moods.length,
          totalTreeholePosts: posts.length,
          totalSecretExchanges: secrets.length,
          totalShredderVisits: events.filter((e) => e.eventType === 'shredder_visit').length,
          pendingReports: reports.filter((r) => (r.status || 'PENDING') === 'PENDING').length,
          d1EligibleUsers: 0,
          d1RetainedUsers: 0,
          d1RetentionRate: null,
          d7EligibleUsers: 0,
          d7RetainedUsers: 0,
          d7RetentionRate: null
        },
        dailySeries,
        channelBreakdown,
        retentionCohorts: []
      }
    }
  },

  analytics: {
    async track(payload: AnalyticsTrackPayload): Promise<void> {
      const session = readJson<UserSession | null>(KEYS.SESSION, null)
      const todayStr = formatLocalDate(new Date())
      const events = readJson<LocalAnalyticsEvent[]>(KEYS.ANALYTICS_EVENTS, [])
      events.push({
        date: todayStr,
        visitorId: payload.visitorId,
        userId: session?.user.id || null,
        eventType: payload.eventType,
        routePath: payload.routePath,
        channel: payload.channel || 'direct',
        createdAt: new Date().toISOString()
      })
      // 本地演示模式保留最近 1000 条即可
      writeJson(KEYS.ANALYTICS_EVENTS, events.slice(-1000))

      if (session?.user.id) {
        const attrs = readJson<Record<string, { channel: string; date: string }>>(KEYS.USER_ATTRIBUTIONS, {})
        if (!attrs[session.user.id]) {
          attrs[session.user.id] = { channel: payload.channel || 'direct', date: todayStr }
          writeJson(KEYS.USER_ATTRIBUTIONS, attrs)
        }
      }
    }
  }
}
