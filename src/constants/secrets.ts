import type { SecretTheme } from '@/types/domain'

export const MIN_SECRET_LENGTH = 12
export const MAX_SECRET_LENGTH = 400
export const DAILY_SECRET_EXCHANGE_LIMIT = 5

export interface SecretThemeMeta {
  id: SecretTheme
  label: string
  shortLabel: string
  description: string
  sealColor: string
  softBg: string
  placeholder: string
}

export const SECRET_THEMES: SecretThemeMeta[] = [
  {
    id: 'crush_regret',
    label: '暗恋与遗憾',
    shortLabel: '暗恋遗憾',
    description: '那些没说出口的喜欢，或者停在半路的告别',
    sealColor: '#D96B84',
    softBg: 'rgba(217, 107, 132, 0.16)',
    placeholder: '写下那个一直没敢寄出的念头，或一个只有自己记得的瞬间…'
  },
  {
    id: 'hidden_pride',
    label: '藏起的骄傲',
    shortLabel: '藏起骄傲',
    description: '不好意思向熟人炫耀的小小成就与暗暗的发光时刻',
    sealColor: '#E5A93C',
    softBg: 'rgba(229, 169, 60, 0.16)',
    placeholder: '写下那件你其实很为自己骄傲、却一直低调藏着的小事…'
  },
  {
    id: 'unspoken_pressure',
    label: '不敢说的压力',
    shortLabel: '隐秘压力',
    description: '怕家人担心、怕朋友觉得脆弱，只能独自咽下的重担',
    sealColor: '#5D7FA8',
    softBg: 'rgba(93, 127, 168, 0.18)',
    placeholder: '把那个在熟人面前总是笑说“没事”的真实压力放进信封里…'
  },
  {
    id: 'just_say_it',
    label: '只是想说出来',
    shortLabel: '心底悄悄话',
    description: '没有标准答案，只是想找个完全陌生的耳畔轻声放下',
    sealColor: '#8678BF',
    softBg: 'rgba(134, 120, 191, 0.18)',
    placeholder: '把一个藏在心里很久的秘密交给你素未谋面的那一位陌生人…'
  }
]

export const SECRET_THEME_MAP: Record<SecretTheme, SecretThemeMeta> = SECRET_THEMES.reduce(
  (acc, item) => {
    acc[item.id] = item
    return acc
  },
  {} as Record<SecretTheme, SecretThemeMeta>
)

const SEAL_PREFIXES = ['深海来信', '星河密缄', '晚风封笺', '微光来信', '远岸漂流']

export function generateSealCode(): string {
  const prefix = SEAL_PREFIXES[Math.floor(Math.random() * SEAL_PREFIXES.length)]
  const num = String(Math.floor(Math.random() * 899) + 100)
  return `${prefix} · #${num}`
}
