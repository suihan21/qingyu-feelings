import type {
  AdminModerationAction,
  AdminOpsDashboard,
  AdminReportItem,
  AdminReportStatus,
  AnalyticsTrackPayload,
  CreateMoodPayload,
  CreateTreeholePayload,
  ExchangeSecretPayload,
  ExchangeSecretResult,
  MoodRecord,
  MySecretRecord,
  SecretQuota,
  TreeholeIntentTag,
  TreeholePostPublic,
  TreeholeReply,
  TreeholeReportPayload,
  UserSession
} from '@/types/domain'

export interface SendVerifyCodeOptions {
  nickname?: string
  redirectPath?: string
}

export interface IAuthService {
  getSession(): Promise<UserSession | null>
  onAuthStateChange?(callback: (session: UserSession | null) => void): () => void
  sendVerifyCode(email: string, options?: SendVerifyCodeOptions): Promise<{ devCode?: string }>
  verifyAndLogin(email: string, code: string, nickname?: string): Promise<UserSession>
  quickDemoLogin(): Promise<UserSession>
  logout(): Promise<void>
}

/**
 * 情绪天气服务：契约层严格仅操作当前登录用户数据，不提供任何按他人 userId 查询的方法
 */
export interface IMoodService {
  listMyMoods(): Promise<MoodRecord[]>
  recordMood(payload: CreateMoodPayload): Promise<MoodRecord>
  deleteMood(recordId: string): Promise<void>
}

export interface ITreeholeService {
  listPublicFeed(filterTag?: TreeholeIntentTag | 'all'): Promise<TreeholePostPublic[]>
  listMyPosts(): Promise<TreeholePostPublic[]>
  createPost(payload: CreateTreeholePayload): Promise<TreeholePostPublic>
  deletePost(postId: string): Promise<void>
  toggleHug(postId: string): Promise<{ hugCount: number; hasHugged: boolean }>
  addReply(postId: string, content: string, isPreset: boolean): Promise<TreeholeReply>
  reportPost(payload: TreeholeReportPayload): Promise<void>
  reportReply(replyId: string, reason: string): Promise<void>
  hidePostLocally(postId: string): Promise<void>
}

export interface ISecretService {
  getDailyQuota(): Promise<SecretQuota>
  listMySecrets(): Promise<MySecretRecord[]>
  exchangeSecret(payload: ExchangeSecretPayload): Promise<ExchangeSecretResult>
  keepStrangerSecret(secretId: string): Promise<{ keptCount: number }>
  withdrawMySecret(secretId: string): Promise<void>
  reportStrangerSecret(secretId: string, reason: string): Promise<void>
}

export interface IAdminService {
  listReports(status?: AdminReportStatus | 'ALL'): Promise<AdminReportItem[]>
  handleReport(reportId: string, action: AdminModerationAction): Promise<void>
  getOpsDashboard(days?: number): Promise<AdminOpsDashboard>
}

export interface IAnalyticsService {
  track(payload: AnalyticsTrackPayload): Promise<void>
}

export interface IDataAdapter {
  mode: 'local' | 'supabase'
  auth: IAuthService
  mood: IMoodService
  treehole: ITreeholeService
  secret: ISecretService
  admin: IAdminService
  analytics: IAnalyticsService
}
