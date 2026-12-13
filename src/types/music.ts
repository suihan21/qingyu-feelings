import type { EmotionType } from './domain'

export type MusicSourceType = 'synth' | 'audio_url' | 'local_file'

export type PlayMode = 'list' | 'single'

export type SynthTimbre = 'musicbox' | 'rhodes' | 'lofi_pad' | 'piano_soft' | 'breath_drone'

export interface SynthRecipe {
  bpm: number
  timbre: SynthTimbre
  /** 每个和弦为 MIDI 音高数组，按小节轮换 */
  chords: number[][]
  /** 柔和主旋律音阶 MIDI 池 */
  melodyScale: number[]
  /** 柔和程度 / 低通滤波截止频率 (Hz) */
  warmthHz: number
  /** 音符稀疏度 0..1 */
  melodyDensity: number
  /** 整体音量微调系数 */
  gainScale?: number
}

export interface MusicTrack {
  id: string
  title: string
  subtitle: string
  mood: EmotionType
  durationSec: number
  sourceType: MusicSourceType
  synthRecipe?: SynthRecipe
  audioUrl?: string
  isCustom?: boolean
}

export interface MoodPlaylistMeta {
  mood: EmotionType
  name: string
  shortName: string
  tagline: string
}
