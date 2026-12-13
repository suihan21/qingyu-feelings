export type EmotionType = 'happy' | 'calm' | 'tired' | 'sad' | 'anxious'

/**
 * 内部抽象情绪氛围键（兼容早期本地记录中的 snow 值）
 */
export type AtmosphereType = 'sunny' | 'breeze' | 'fog' | 'rain' | 'storm' | 'snow'

export type IntensityLevel = 1 | 2 | 3

export interface UserProfile {
  id: string
  email: string
  nickname: string
  isAdmin?: boolean
  createdAt: string
}

export interface UserSession {
  user: UserProfile
  token: string
}

export interface MoodRecord {
  id: string
  userId: string
  date: string // YYYY-MM-DD (local date)
  emotion: EmotionType
  intensity: IntensityLevel
  /** 内部氛围隐喻标记，展示层严格以 emotion 与情绪强度名称为准 */
  weather: AtmosphereType
  note: string
  /** 若打卡时正在播放情绪音乐，自动记下曲目名（仅本人可见） */
  listeningTrackTitle?: string
  createdAt: string
}

export type TreeholeIntentTag = 'hug_only' | 'talk' | 'silver_lining'

export interface TreeholeReply {
  id: string
  postId: string
  alias: string
  isAuthor: boolean
  isCaretaker: boolean
  isPreset: boolean
  content: string
  createdAt: string
}

/**
 * 树洞对外脱敏 DTO：严禁包含 authorId / email / IP 等可溯源身份字段
 */
export interface TreeholePostPublic {
  id: string
  alias: string
  isAnonymous: boolean
  intentTag: TreeholeIntentTag
  content: string
  hugCount: number
  hasHugged: boolean
  isMine: boolean
  replyCount: number
  replies: TreeholeReply[]
  createdAt: string
}

export interface CreateTreeholePayload {
  content: string
  isAnonymous: boolean
  intentTag: TreeholeIntentTag
}

export interface CreateMoodPayload {
  emotion: EmotionType
  intensity: IntensityLevel
  weather?: AtmosphereType
  note?: string
  listeningTrackTitle?: string
  date?: string
}

export interface TreeholeReportPayload {
  postId: string
  reason: string
}

export type SafetyLevel = 'safe' | 'violation' | 'crisis'

export interface SafetyCheckResult {
  level: SafetyLevel
  category?: string
  message?: string
}

export type SecretTheme =
  | 'crush_regret'
  | 'hidden_pride'
  | 'unspoken_pressure'
  | 'just_say_it'

/**
 * 陌生人秘密来信对外脱敏 DTO：
 * 严禁包含 authorId、昵称或精确时间戳，且阅后即合不存本地列表
 */
export interface SecretEnvelopePublic {
  id: string
  sealCode: string
  theme: SecretTheme
  content: string
  keptCount: number
  hasKept: boolean
}

export interface MySecretRecord {
  id: string
  sealCode: string
  theme: SecretTheme
  content: string
  keptCount: number
  createdAt: string
}

export interface ExchangeSecretPayload {
  content: string
  theme: SecretTheme
  preferSameTheme: boolean
}

export interface SecretQuota {
  usedToday: number
  remainingToday: number
  limit: number
}

export interface ExchangeSecretResult {
  mySecret: MySecretRecord
  receivedEnvelope: SecretEnvelopePublic
  matchedSameTheme: boolean
  quota: SecretQuota
}

export type AdminReportStatus = 'PENDING' | 'REMOVED' | 'DISMISSED'
export type AdminModerationAction = 'remove' | 'remove_and_ban' | 'dismiss'
export type AdminReportTargetType = 'treehole' | 'treehole_reply' | 'secret'

export interface AdminReportItem {
  id: string
  targetType: AdminReportTargetType
  targetId: string
  hasTargetAuthor: boolean
  reason: string
  contentSnapshot: string
  status: AdminReportStatus
  createdAt: string
  resolvedAt?: string | null
}

export type AnalyticsEventType =
  | 'page_view'
  | 'shredder_visit'
  | 'music_play'
  | 'auth_email_sent'
  | 'auth_login'

export interface AnalyticsTrackPayload {
  visitorId: string
  eventType: AnalyticsEventType
  routePath: string
  channel: string
  utmCampaign?: string
}

export interface DailyOpsMetric {
  date: string
  visitors: number
  pageViews: number
  newUsers: number
  activeUsers: number
  moodCheckins: number
  treeholePosts: number
  secretExchanges: number
  shredderVisits: number
}

export interface ChannelMetric {
  channel: string
  visitors: number
  signups: number
  conversionRate: number | null
}

export interface RetentionCohortItem {
  cohortDate: string
  cohortSize: number
  d1Retained: number
  d1Rate: number | null
  d7Retained: number
  d7Rate: number | null
}

export interface AdminOpsSummary {
  totalUsers: number
  todayVisitors: number
  todayPageViews: number
  todayNewUsers: number
  todayActiveUsers: number
  todayMoodCheckins: number
  todayTreeholePosts: number
  todaySecretExchanges: number
  todayShredderVisits: number
  totalMoodCheckins: number
  totalTreeholePosts: number
  totalSecretExchanges: number
  totalShredderVisits: number
  pendingReports: number
  d1EligibleUsers: number
  d1RetainedUsers: number
  d1RetentionRate: number | null
  d7EligibleUsers: number
  d7RetainedUsers: number
  d7RetentionRate: number | null
}

export interface AdminOpsDashboard {
  windowDays: number
  generatedAt: string
  summary: AdminOpsSummary
  dailySeries: DailyOpsMetric[]
  channelBreakdown: ChannelMetric[]
  retentionCohorts: RetentionCohortItem[]
}
