import { dataAdapter } from '@/adapters'
import type { AnalyticsEventType } from '@/types/domain'

const VISITOR_ID_KEY = 'qingyu_vid_v1'
const ATTRIBUTION_KEY = 'qingyu_attr_v1'

export interface VisitorAttribution {
  channel: string
  utmCampaign: string
  landingPath: string
}

export interface PromoChannelMeta {
  code: string
  label: string
  hint: string
}

export const PROMO_CHANNELS: PromoChannelMeta[] = [
  { code: 'xiaohongshu', label: '小红书', hint: '笔记主页 / 置顶评论引流' },
  { code: 'bilibili', label: 'B 站', hint: '视频简介 / 评论区置顶' },
  { code: 'douyin', label: '抖音', hint: '短视频主页 / 简介' },
  { code: 'jike', label: '即刻', hint: '独立开发 / 夜间树洞圈子' },
  { code: 'v2ex', label: 'V2EX', hint: '分享创造 /go/create' },
  { code: 'wechat', label: '微信朋友圈 / 社群', hint: '熟人邀测与兴趣群分享' },
  { code: 'sspai', label: '少数派', hint: 'Matrix 独立开发投稿' },
  { code: 'douban', label: '豆瓣小组', hint: '失眠 / 情绪自助小组' }
]

const CHANNEL_ALIAS_MAP: Record<string, string> = {
  xhs: 'xiaohongshu',
  red: 'xiaohongshu',
  xiaohongshu: 'xiaohongshu',
  bili: 'bilibili',
  bilibili: 'bilibili',
  dy: 'douyin',
  douyin: 'douyin',
  tiktok: 'douyin',
  jike: 'jike',
  okjike: 'jike',
  v2ex: 'v2ex',
  wx: 'wechat',
  wechat: 'wechat',
  weixin: 'wechat',
  pyq: 'wechat',
  sspai: 'sspai',
  douban: 'douban',
  weibo: 'weibo',
  github: 'github',
  direct: 'direct'
}

export function getChannelLabel(channel: string): string {
  const normalized = normalizeChannelSlug(channel)
  const hit = PROMO_CHANNELS.find((c) => c.code === normalized)
  if (hit) return hit.label
  if (normalized === 'direct') return '直接访问 / 书签'
  if (normalized === 'weibo') return '微博'
  if (normalized === 'github') return 'GitHub'
  if (normalized === 'search') return '搜索引擎'
  if (normalized === 'referral') return '其他外部链接'
  return normalized
}

export function normalizeChannelSlug(raw: string | null | undefined): string {
  const cleaned = (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32)
  if (!cleaned) return 'direct'
  return CHANNEL_ALIAS_MAP[cleaned] || cleaned
}

function inferChannelFromReferrer(referrer: string): string {
  if (!referrer) return 'direct'
  try {
    const host = new URL(referrer).hostname.toLowerCase()
    if (typeof window !== 'undefined' && host === window.location.hostname.toLowerCase()) {
      return 'direct'
    }
    if (host.includes('xiaohongshu') || host.includes('xhslink')) return 'xiaohongshu'
    if (host.includes('bilibili') || host.includes('b23.tv')) return 'bilibili'
    if (host.includes('douyin') || host.includes('iesdouyin')) return 'douyin'
    if (host.includes('okjike') || host.includes('jike')) return 'jike'
    if (host.includes('v2ex')) return 'v2ex'
    if (host.includes('weixin') || host.includes('wechat') || host.includes('qq.com')) return 'wechat'
    if (host.includes('sspai')) return 'sspai'
    if (host.includes('douban')) return 'douban'
    if (host.includes('weibo')) return 'weibo'
    if (host.includes('github')) return 'github'
    if (host.includes('baidu') || host.includes('google') || host.includes('bing') || host.includes('sogou')) {
      return 'search'
    }
    return 'referral'
  } catch {
    return 'direct'
  }
}

function generateVisitorId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `v_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`
  }
  return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`
}

export function getOrCreateVisitorId(): string {
  if (typeof window === 'undefined') return 'v_server_noop'
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY)
    if (existing && existing.length >= 8) return existing
    const next = generateVisitorId()
    localStorage.setItem(VISITOR_ID_KEY, next)
    return next
  } catch {
    return generateVisitorId()
  }
}

export function captureAttributionFromLocation(): VisitorAttribution {
  const fallback: VisitorAttribution = {
    channel: 'direct',
    utmCampaign: '',
    landingPath: '/'
  }
  if (typeof window === 'undefined') return fallback

  const params = new URLSearchParams(window.location.search)
  const explicitRaw = params.get('utm_source') || params.get('from') || params.get('ref')
  const campaignRaw = (params.get('utm_campaign') || '')
    .trim()
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 64)

  let stored: VisitorAttribution | null = null
  try {
    const raw = localStorage.getItem(ATTRIBUTION_KEY)
    if (raw) stored = JSON.parse(raw) as VisitorAttribution
  } catch {
    stored = null
  }

  // 若 URL 明确携带新推广渠道参数，则更新当前访客归因（服务端仍只保留用户首次注册归因）
  if (explicitRaw) {
    const attr: VisitorAttribution = {
      channel: normalizeChannelSlug(explicitRaw),
      utmCampaign: campaignRaw,
      landingPath: window.location.pathname || '/'
    }
    try {
      localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attr))
    } catch {
      // ignore storage quota errors
    }
    return attr
  }

  if (stored?.channel) {
    return stored
  }

  const inferred = inferChannelFromReferrer(document.referrer || '')
  const initial: VisitorAttribution = {
    channel: inferred,
    utmCampaign: campaignRaw,
    landingPath: window.location.pathname || '/'
  }
  try {
    localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(initial))
  } catch {
    // ignore storage quota errors
  }
  return initial
}

let lastTrackedRoute = ''
let lastTrackedAt = 0

/**
 * 轻量去标识化行为统计：
 * - 仅上报路由路径、渠道归因与事件类型计数，绝不采集任何情绪备注、树洞或秘密原文
 * - 碎纸机严格遵守零网络请求承诺：仅在进入 /shredder 路由时计 1 次访问，销毁按钮绝不发请求
 */
export function trackEvent(eventType: AnalyticsEventType, routePath?: string): void {
  if (typeof window === 'undefined') return
  const attr = captureAttributionFromLocation()
  const path = (routePath || window.location.pathname || '/').split('?')[0].slice(0, 64)
  const visitorId = getOrCreateVisitorId()

  void dataAdapter.analytics
    .track({
      visitorId,
      eventType,
      routePath: path,
      channel: attr.channel,
      utmCampaign: attr.utmCampaign
    })
    .catch(() => {
      // 统计永不阻塞或干扰前台主流程
    })
}

export function trackPageView(routePath: string): void {
  if (typeof window === 'undefined') return
  const cleanPath = (routePath || '/').split('?')[0]
  const now = Date.now()
  // 防止短时间重复路由事件双计
  if (cleanPath === lastTrackedRoute && now - lastTrackedAt < 1200) {
    return
  }
  lastTrackedRoute = cleanPath
  lastTrackedAt = now

  trackEvent('page_view', cleanPath)
  if (cleanPath === '/shredder') {
    trackEvent('shredder_visit', cleanPath)
  }
}

export function buildPromoUrl(origin: string, channelCode: string, landingPath = '/'): string {
  const base = origin.replace(/\/+$/, '')
  const path = landingPath.startsWith('/') ? landingPath : `/${landingPath}`
  const sep = path.includes('?') ? '&' : '?'
  return `${base}${path}${sep}utm_source=${encodeURIComponent(channelCode)}`
}
