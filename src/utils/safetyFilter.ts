import type { SafetyCheckResult } from '@/types/domain'

/**
 * B 类：心理危机 / 自伤倾向词库（优先检测，触发温和心理援助卡片，绝不冷冰冰报“违规”）
 */
const CRISIS_PATTERNS: RegExp[] = [
  /不想活/,
  /活着没意思/,
  /活着好累想死/,
  /我想死/,
  /想自杀/,
  /自杀/,
  /轻生/,
  /跳楼/,
  /割腕/,
  /自残/,
  /结束生命/,
  /离开这个世界/,
  /从楼上跳/,
  /吞安眠药/,
  /不想再醒来/
]

/**
 * A 类：常规违规词库（广告引流、恶意攻击、隐私泄露等）
 */
const VIOLATION_RULES: Array<{ category: string; pattern: RegExp; tip: string }> = [
  {
    category: '隐私号码保护',
    pattern: /(?<!\d)1[3-9]\d{9}(?!\d)/,
    tip: '检测到疑似手机号。为保护你的隐私，匿名树洞请勿包含个人联系方式。'
  },
  {
    category: '广告引流',
    pattern: /(加微信|加v|vx号|代刷|兼职日结|博彩|刷单|办证|卖片|免费领红包)/i,
    tip: '检测到疑似广告或引流信息，树洞仅用于真实情绪倾诉与温柔互助。'
  },
  {
    category: '恶意攻击',
    pattern: /(去死吧|蠢货|废物东西|傻逼|草泥马|滚出|脑残|贱人)/i,
    tip: '检测到可能伤害他人的激烈字眼。这里是一个温柔的地方，换一种方式表达吧。'
  }
]

/**
 * 去除零宽字符与常见隔断符号，提升前端提示准确度（Phase 2 后端配合 AC 自动机二次兜底）
 */
function normalizeText(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\s·•\-_*~`|/\\]+/g, '')
}

export function checkContentSafety(rawText: string): SafetyCheckResult {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return { level: 'safe' }
  }

  const normalized = normalizeText(trimmed)

  // 1. 优先识别 B 类心理危机表达
  for (const regex of CRISIS_PATTERNS) {
    if (regex.test(trimmed) || regex.test(normalized)) {
      return {
        level: 'crisis',
        category: '心理危机关怀',
        message: '我们感受到了你此刻承受着很重的痛苦。你不必独自扛过这一刻。'
      }
    }
  }

  // 2. 再识别 A 类常规违规表达
  for (const rule of VIOLATION_RULES) {
    if (rule.pattern.test(trimmed) || rule.pattern.test(normalized)) {
      return {
        level: 'violation',
        category: rule.category,
        message: rule.tip
      }
    }
  }

  return { level: 'safe' }
}

export const CRISIS_HELPLINES = [
  {
    name: '全国统一心理援助热线',
    number: '12356',
    desc: '24 小时公益心理支持与危机干预'
  },
  {
    name: '希望 24 热线（生命教育与危机干预）',
    number: '400-161-9995',
    desc: '全天候免费倾听，随时有人接起你的电话'
  },
  {
    name: '北京心理危机研究与干预中心',
    number: '010-82951332',
    desc: '专业心理危机援助热线'
  }
]

/**
 * 「不能说的秘密」防敷衍与凑字检测：
 * 拦截过短文本、纯数字/纯符号以及极少字符循环重复刷盲盒的行为
 */
export function validateSecretQuality(
  rawText: string,
  minLength = 12
): { valid: boolean; reason?: string } {
  const compact = rawText.replace(/\s+/g, '')
  if (compact.length < minLength) {
    return {
      valid: false,
      reason: `真诚的秘密至少需要 ${minLength} 个字（当前 ${compact.length} 字），写完后再换取陌生人的心事吧。`
    }
  }

  // 拦截纯数字或纯标点符号
  if (/^[\d\p{P}\p{S}]+$/u.test(compact)) {
    return {
      valid: false,
      reason: '请写下一句真实的话，纯数字或符号无法封缄交换陌生人的秘密。'
    }
  }

  // 拦截单字/极少字符循环重复（如 111111111111 / 哈哈哈哈哈哈哈哈哈哈哈哈 / abababababab）
  const uniqueChars = new Set(Array.from(compact.toLowerCase())).size
  if (uniqueChars <= 3) {
    return {
      valid: false,
      reason: '检测到大量重复字符。请认真写下属于你的秘密，敷衍凑字无法交换陌生人的真心。'
    }
  }

  // 拦截连续同一字符超过 6 次
  if (/(.)\1{6,}/u.test(compact)) {
    return {
      valid: false,
      reason: '请去掉过长的重复字符，用真诚的文字封进这封信里吧。'
    }
  }

  return { valid: true }
}
