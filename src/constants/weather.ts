import type { AtmosphereType, EmotionType, IntensityLevel, TreeholeIntentTag } from '@/types/domain'

export interface EmotionMeta {
  type: EmotionType
  label: string
  shortLabel: string
  /** 情绪氛围的抽象视觉意象（非物理气象预报） */
  vibeTag: string
  emoji: string
  atmosphere: AtmosphereType
  /** 仅用于近 7 天情绪变化曲线的纵轴定位，绝不代表好坏打分 */
  clarityRank: number
  color: string
  softColor: string
  intensityNames: Record<IntensityLevel, string>
  poeticLine: string
  isHeavy: boolean
  gentlePrompt?: string
}

export const EMOTION_LIST: EmotionMeta[] = [
  {
    type: 'happy',
    label: '开心 / 期待',
    shortLabel: '开心',
    vibeTag: '暖光氛围',
    emoji: '☀️',
    atmosphere: 'sunny',
    clarityRank: 5,
    color: '#F2A93B',
    softColor: 'rgba(242, 169, 59, 0.22)',
    intensityNames: {
      1: '一点点期待',
      2: '开心舒展',
      3: '满格好心情'
    },
    poeticLine: '心里亮着一小片暖光，把这份轻盈和期待好好存下来吧。',
    isHeavy: false
  },
  {
    type: 'calm',
    label: '平静',
    shortLabel: '平静',
    vibeTag: '柔云氛围',
    emoji: '⛅',
    atmosphere: 'breeze',
    clarityRank: 4,
    color: '#5DA9C9',
    softColor: 'rgba(93, 169, 201, 0.22)',
    intensityNames: {
      1: '安安静静',
      2: '柔和松弛',
      3: '彻底放空'
    },
    poeticLine: '情绪像慢慢漂浮的柔云，不急不躁，也是一种很珍贵的稳妥。',
    isHeavy: false
  },
  {
    type: 'tired',
    label: '疲惫',
    shortLabel: '疲惫',
    vibeTag: '轻雾氛围',
    emoji: '🌫️',
    atmosphere: 'fog',
    clarityRank: 3,
    color: '#9A8FB8',
    softColor: 'rgba(154, 143, 184, 0.24)',
    intensityNames: {
      1: '微倦乏力',
      2: '有点疲惫',
      3: '电量耗尽'
    },
    poeticLine: '思绪像蒙了一层低对比的柔雾，允许自己先停下来充一会儿电。',
    isHeavy: true,
    gentlePrompt: '电量有点低了，要不要放一首轻柔回血的音乐，把压着心头的琐事丢进碎纸机，或去树洞讨个抱抱？'
  },
  {
    type: 'sad',
    label: '难过',
    shortLabel: '难过',
    vibeTag: '微雨氛围',
    emoji: '🌧️',
    atmosphere: 'rain',
    clarityRank: 2,
    color: '#5C7FA8',
    softColor: 'rgba(92, 127, 168, 0.26)',
    intensityNames: {
      1: '小小失落',
      2: '心里难过',
      3: '很委屈'
    },
    poeticLine: '不必强迫自己马上振作，难过的时候，这里永远有安静陪着你的空间。',
    isHeavy: true,
    gentlePrompt: '心里沉甸甸的。想把委屈写进私密碎纸机彻底销毁，还是去树洞里静静收几个抱抱？'
  },
  {
    type: 'anxious',
    label: '焦虑',
    shortLabel: '焦虑',
    vibeTag: '暗涌氛围',
    emoji: '⛈️',
    atmosphere: 'storm',
    clarityRank: 1,
    color: '#887BC4',
    softColor: 'rgba(136, 123, 196, 0.28)',
    intensityNames: {
      1: '轻微紧绷',
      2: '有点焦虑',
      3: '思绪翻涌'
    },
    poeticLine: '念头翻涌时先放慢一次呼吸——所有紧绷的情绪浪潮，最终都会慢慢退去。',
    isHeavy: true,
    gentlePrompt: '思绪有点紧绷。要不要听一会儿呼吸降噪音乐，或把烦心事放进私密碎纸机 / 树洞里？'
  }
]

export const EMOTION_MAP: Record<EmotionType, EmotionMeta> = EMOTION_LIST.reduce(
  (acc, item) => {
    acc[item.type] = item
    return acc
  },
  {} as Record<EmotionType, EmotionMeta>
)

export function getEmotionIntensityLabel(emotion: EmotionType, intensity: IntensityLevel): string {
  return EMOTION_MAP[emotion].intensityNames[intensity]
}

/**
 * 亮/暗玻璃表面完全由情绪氛围本身驱动，不再依赖物理世界昼夜钟表时间
 */
export function resolveSurfaceTone(emotion: EmotionType): 'light' | 'dark' {
  if (emotion === 'sad' || emotion === 'anxious') return 'dark'
  return 'light'
}

export interface IntentTagMeta {
  id: TreeholeIntentTag
  label: string
  shortLabel: string
  description: string
  allowFreeReply: boolean
}

export const INTENT_TAGS: IntentTagMeta[] = [
  {
    id: 'hug_only',
    label: '#只想抱抱',
    shortLabel: '只想抱抱',
    description: '关闭自由文字评论，仅接收抱抱与暖心短句，远离说教',
    allowFreeReply: false
  },
  {
    id: 'talk',
    label: '#聊两句',
    shortLabel: '聊两句',
    description: '欢迎温柔回应（限 200 字以内），一起坐会儿',
    allowFreeReply: true
  },
  {
    id: 'silver_lining',
    label: '#微小确幸',
    shortLabel: '微小确幸',
    description: '分享今天心里的一点小光亮，把温柔传给路过的人',
    allowFreeReply: true
  }
]

export const INTENT_TAG_MAP: Record<TreeholeIntentTag, IntentTagMeta> = INTENT_TAGS.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<TreeholeIntentTag, IntentTagMeta>
)

export const WARM_PRESET_REPLIES: string[] = [
  '抱抱你，先别急着振作，慢慢来。',
  '谢谢你愿意说出来，有人在认真听。',
  '今天辛苦了，允许自己先歇一会儿。',
  '隔着屏幕给你递一杯热茶，暖暖手。',
  '这阵低落总会过去的，陪你坐一会儿。',
  '你已经做得很好了，不必对自己太苛刻。'
]

export const REPORT_REASONS: string[] = [
  '人身攻击 / 恶意嘲讽',
  '广告引流 / 垃圾刷屏',
  '泄露个人隐私信息',
  '令人极度不适的内容',
  '其他违规情形'
]

const ALIAS_WORDS = [
  '云朵',
  '微风',
  '晚霞',
  '雨滴',
  '星屑',
  '青苔',
  '松风',
  '月色',
  '薄雾',
  '纸船',
  '晴空',
  '灯火',
  '海盐',
  '林间',
  '白露',
  '朝露',
  '远山',
  '落叶'
]

export function generateSinglePostAlias(): string {
  const word = ALIAS_WORDS[Math.floor(Math.random() * ALIAS_WORDS.length)]
  const num = String(Math.floor(Math.random() * 89) + 10)
  return `${word}#${num}`
}
