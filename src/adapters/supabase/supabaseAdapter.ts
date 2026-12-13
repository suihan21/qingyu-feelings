import type { User } from '@supabase/supabase-js'
import { formatLocalDate } from '@/adapters/local/seedData'
import { EMOTION_MAP } from '@/constants/weather'
import type {
  AdminModerationAction,
  AdminOpsDashboard,
  AdminReportItem,
  AdminReportStatus,
  AnalyticsTrackPayload,
  AtmosphereType,
  CreateMoodPayload,
  CreateTreeholePayload,
  EmotionType,
  ExchangeSecretPayload,
  ExchangeSecretResult,
  IntensityLevel,
  MoodRecord,
  MySecretRecord,
  SecretQuota,
  TreeholeIntentTag,
  TreeholePostPublic,
  TreeholeReply,
  TreeholeReportPayload,
  UserSession
} from '@/types/domain'
import type { IDataAdapter, SendVerifyCodeOptions } from '../types'
import { getSupabaseClient } from './client'

interface MoodRecordRow {
  id: string
  user_id: string
  record_date: string
  emotion: EmotionType
  intensity: number
  weather: AtmosphereType
  note: string
  listening_track_title: string | null
  created_at: string
}

function mapMoodRow(row: MoodRecordRow): MoodRecord {
  return {
    id: row.id,
    userId: row.user_id,
    date: row.record_date,
    emotion: row.emotion,
    intensity: (Math.min(3, Math.max(1, row.intensity)) as IntensityLevel) || 2,
    weather: row.weather,
    note: row.note || '',
    listeningTrackTitle: row.listening_track_title || undefined,
    createdAt: row.created_at
  }
}

function normalizeError(err: { message?: string } | null, fallback: string): Error {
  const msg = err?.message?.trim()
  if (!msg) return new Error(fallback)
  if (msg.startsWith('CRISIS_DETECTED:')) {
    return new Error(msg.replace('CRISIS_DETECTED:', ''))
  }
  if (/Email rate limit exceeded|over_email_send_rate_limit/i.test(msg)) {
    return new Error('验证码邮件发送达到当前频率上限，请稍后再试（或稍后配置自定义 SMTP 放宽额度）')
  }
  if (/Token has expired or is invalid/i.test(msg)) {
    return new Error('验证码不正确或已过期，请检查最新邮件或重新获取')
  }
  return new Error(msg)
}

async function buildUserSession(user: User, accessToken: string): Promise<UserSession> {
  const supabase = getSupabaseClient()
  const { data: profile } = await supabase
    .from('profiles')
    .select('nickname, created_at')
    .eq('id', user.id)
    .maybeSingle()

  const fallbackNick = (user.email || '').split('@')[0] || '观云旅人'
  const isAdmin = user.app_metadata?.role === 'admin'

  return {
    user: {
      id: user.id,
      email: user.email || '',
      nickname: profile?.nickname || fallbackNick,
      isAdmin,
      createdAt: profile?.created_at || user.created_at || new Date().toISOString()
    },
    token: accessToken
  }
}

export const supabaseAdapter: IDataAdapter = {
  mode: 'supabase',

  auth: {
    async getSession(): Promise<UserSession | null> {
      const supabase = getSupabaseClient()
      const { data: sessionData } = await supabase.auth.getSession()
      if (!sessionData.session) return null

      // 使用 getUser() 向服务端二次校核令牌有效性
      const { data: userData, error } = await supabase.auth.getUser()
      if (error || !userData.user) return null

      return buildUserSession(userData.user, sessionData.session.access_token)
    },

    onAuthStateChange(callback: (session: UserSession | null) => void): () => void {
      const supabase = getSupabaseClient()
      const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
        if (!nextSession?.user) {
          callback(null)
          return
        }
        // 按 Supabase 最佳实践将回调内的数据库查询延后至下一微任务/宏任务，避免锁重入与未捕获异常
        const capturedUser = nextSession.user
        const capturedToken = nextSession.access_token
        window.setTimeout(() => {
          void buildUserSession(capturedUser, capturedToken)
            .then(callback)
            .catch(() => {
              const fallbackNick = (capturedUser.email || '').split('@')[0] || '观云旅人'
              callback({
                user: {
                  id: capturedUser.id,
                  email: capturedUser.email || '',
                  nickname: fallbackNick,
                  isAdmin: capturedUser.app_metadata?.role === 'admin',
                  createdAt: capturedUser.created_at || new Date().toISOString()
                },
                token: capturedToken
              })
            })
        }, 0)
      })
      return () => {
        data.subscription.unsubscribe()
      }
    },

    async sendVerifyCode(email: string, options?: SendVerifyCodeOptions): Promise<{ devCode?: string }> {
      const normalized = email.trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
        throw new Error('请输入有效的邮箱地址')
      }
      const supabase = getSupabaseClient()
      let redirectTo: string | undefined
      if (typeof window !== 'undefined') {
        const safeRedirect =
          options?.redirectPath &&
          options.redirectPath.startsWith('/') &&
          !options.redirectPath.startsWith('//')
            ? options.redirectPath
            : ''
        redirectTo = safeRedirect
          ? `${window.location.origin}/auth?redirect=${encodeURIComponent(safeRedirect)}`
          : `${window.location.origin}/auth`
      }
      const cleanNick = options?.nickname?.trim().slice(0, 24)
      const { error } = await supabase.auth.signInWithOtp({
        email: normalized,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: redirectTo,
          data: cleanNick ? { nickname: cleanNick } : undefined
        }
      })
      if (error) {
        throw normalizeError(error, '发送验证码失败，请稍后重试')
      }
      return {}
    },

    async verifyAndLogin(email: string, code: string, nickname?: string): Promise<UserSession> {
      const normalized = email.trim().toLowerCase()
      const token = code.trim()
      if (!token) {
        throw new Error('请输入邮箱收到的 6 位验证码')
      }

      const supabase = getSupabaseClient()
      const { data, error } = await supabase.auth.verifyOtp({
        email: normalized,
        token,
        type: 'email'
      })

      if (error || !data.user || !data.session) {
        throw normalizeError(error, '验证码校验失败，请重试')
      }

      const cleanNick = nickname?.trim().slice(0, 24)
      if (cleanNick) {
        await supabase
          .from('profiles')
          .upsert({ id: data.user.id, email: normalized, nickname: cleanNick, updated_at: new Date().toISOString() })
      }

      return buildUserSession(data.user, data.session.access_token)
    },

    async quickDemoLogin(): Promise<UserSession> {
      throw new Error('线上正式环境已关闭本地演示账号，请使用邮箱验证码登录')
    },

    async logout(): Promise<void> {
      const supabase = getSupabaseClient()
      await supabase.auth.signOut()
    }
  },

  mood: {
    async listMyMoods(): Promise<MoodRecord[]> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase
        .from('mood_records')
        .select('id, user_id, record_date, emotion, intensity, weather, note, listening_track_title, created_at')
        .order('created_at', { ascending: false })
        .limit(365)

      if (error) {
        throw normalizeError(error, '加载情绪记录失败')
      }
      return (data as MoodRecordRow[]).map(mapMoodRow)
    },

    async recordMood(payload: CreateMoodPayload): Promise<MoodRecord> {
      const supabase = getSupabaseClient()
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        throw new Error('请先登录后再保存情绪记录')
      }

      const { data, error } = await supabase
        .from('mood_records')
        .insert({
          user_id: userData.user.id,
          record_date: payload.date || formatLocalDate(new Date()),
          emotion: payload.emotion,
          intensity: payload.intensity,
          weather: payload.weather || EMOTION_MAP[payload.emotion].atmosphere,
          note: (payload.note || '').trim().slice(0, 140),
          listening_track_title: payload.listeningTrackTitle?.trim().slice(0, 60) || null
        })
        .select('id, user_id, record_date, emotion, intensity, weather, note, listening_track_title, created_at')
        .single()

      if (error || !data) {
        throw normalizeError(error, '保存情绪记录失败')
      }
      return mapMoodRow(data as MoodRecordRow)
    },

    async deleteMood(recordId: string): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.from('mood_records').delete().eq('id', recordId)
      if (error) {
        throw normalizeError(error, '删除情绪记录失败')
      }
    }
  },

  treehole: {
    async listPublicFeed(filterTag: TreeholeIntentTag | 'all' = 'all'): Promise<TreeholePostPublic[]> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('list_public_treehole', {
        p_tag: filterTag,
        p_limit: 50
      })
      if (error) {
        throw normalizeError(error, '加载树洞广场失败')
      }
      return (data as TreeholePostPublic[]) || []
    },

    async listMyPosts(): Promise<TreeholePostPublic[]> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('list_my_treehole_posts')
      if (error) {
        throw normalizeError(error, '加载我的树洞足迹失败')
      }
      return (data as TreeholePostPublic[]) || []
    },

    async createPost(payload: CreateTreeholePayload): Promise<TreeholePostPublic> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('create_treehole_post', {
        p_content: payload.content,
        p_is_anonymous: payload.isAnonymous,
        p_intent_tag: payload.intentTag
      })
      if (error || !data) {
        throw normalizeError(error, '发布树洞失败')
      }
      return data as TreeholePostPublic
    },

    async deletePost(postId: string): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('delete_my_treehole_post', { p_post_id: postId })
      if (error) {
        throw normalizeError(error, '删除树洞失败')
      }
    },

    async toggleHug(postId: string): Promise<{ hugCount: number; hasHugged: boolean }> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('toggle_treehole_hug', { p_post_id: postId })
      if (error || !data) {
        throw normalizeError(error, '操作抱抱失败')
      }
      return data as { hugCount: number; hasHugged: boolean }
    },

    async addReply(postId: string, content: string, isPreset: boolean): Promise<TreeholeReply> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('add_treehole_reply', {
        p_post_id: postId,
        p_content: content,
        p_is_preset: isPreset
      })
      if (error || !data) {
        throw normalizeError(error, '发送回应失败')
      }
      return data as TreeholeReply
    },

    async reportPost(payload: TreeholeReportPayload): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('report_content', {
        p_target_type: 'treehole',
        p_target_id: payload.postId,
        p_reason: payload.reason
      })
      if (error) {
        throw normalizeError(error, '提交举报失败')
      }
    },

    async reportReply(replyId: string, reason: string): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('report_content', {
        p_target_type: 'treehole_reply',
        p_target_id: replyId,
        p_reason: reason
      })
      if (error) {
        throw normalizeError(error, '提交举报失败')
      }
    },

    async hidePostLocally(postId: string): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('hide_item_locally', {
        p_target_type: 'treehole',
        p_target_id: postId
      })
      if (error) {
        throw normalizeError(error, '折叠失败')
      }
    }
  },

  secret: {
    async getDailyQuota(): Promise<SecretQuota> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('get_secret_daily_quota')
      if (error || !data) {
        return { usedToday: 0, remainingToday: 5, limit: 5 }
      }
      return data as SecretQuota
    },

    async listMySecrets(): Promise<MySecretRecord[]> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('list_my_secrets')
      if (error) {
        throw normalizeError(error, '加载我封存的秘密失败')
      }
      return (data as MySecretRecord[]) || []
    },

    async exchangeSecret(payload: ExchangeSecretPayload): Promise<ExchangeSecretResult> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('exchange_secret', {
        p_content: payload.content,
        p_theme: payload.theme,
        p_prefer_same_theme: payload.preferSameTheme
      })
      if (error || !data) {
        throw normalizeError(error, '交换秘密失败，请稍后重试')
      }
      return data as ExchangeSecretResult
    },

    async keepStrangerSecret(secretId: string): Promise<{ keptCount: number }> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('keep_stranger_secret', { p_secret_id: secretId })
      if (error || !data) {
        throw normalizeError(error, '标记替你保密失败')
      }
      return data as { keptCount: number }
    },

    async withdrawMySecret(secretId: string): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('withdraw_my_secret', { p_secret_id: secretId })
      if (error) {
        throw normalizeError(error, '撤回销毁失败')
      }
    },

    async reportStrangerSecret(secretId: string, reason: string): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('report_content', {
        p_target_type: 'secret',
        p_target_id: secretId,
        p_reason: reason
      })
      if (error) {
        throw normalizeError(error, '举报失败')
      }
    }
  },

  admin: {
    async listReports(status: AdminReportStatus | 'ALL' = 'PENDING'): Promise<AdminReportItem[]> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('admin_list_reports', { p_status: status })
      if (error) {
        throw normalizeError(error, '加载审核队列失败')
      }
      return (data as AdminReportItem[]) || []
    },

    async handleReport(reportId: string, action: AdminModerationAction): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('admin_handle_report', {
        p_report_id: reportId,
        p_action: action
      })
      if (error) {
        throw normalizeError(error, '处置举报失败')
      }
    },

    async getOpsDashboard(days = 14): Promise<AdminOpsDashboard> {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.rpc('admin_get_ops_dashboard', {
        p_days: days
      })
      if (error || !data) {
        throw normalizeError(error, '加载运营数据看板失败（请确认已执行 0002 数据库迁移 SQL）')
      }
      return data as AdminOpsDashboard
    }
  },

  analytics: {
    async track(payload: AnalyticsTrackPayload): Promise<void> {
      const supabase = getSupabaseClient()
      const { error } = await supabase.rpc('track_analytics_event', {
        p_visitor_id: payload.visitorId,
        p_event_type: payload.eventType,
        p_route_path: payload.routePath,
        p_channel: payload.channel,
        p_utm_campaign: payload.utmCampaign || ''
      })
      if (error) {
        // 统计接口静默降级，避免未执行迁移前报错影响前台体验
        return
      }
    }
  }
}
