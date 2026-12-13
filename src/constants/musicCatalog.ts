import type { EmotionType } from '@/types/domain'
import type { MoodPlaylistMeta, MusicTrack } from '@/types/music'

export const MOOD_PLAYLISTS: MoodPlaylistMeta[] = [
  {
    mood: 'happy',
    name: '晴朗律动 · 轻快光影',
    shortName: '开心歌单',
    tagline: '明亮温暖的大调和弦与清脆八音盒，放大心里的好心情'
  },
  {
    mood: 'calm',
    name: '松弛放空 · 慢云纯音',
    shortName: '平静歌单',
    tagline: '柔和电钢琴与舒缓长音，适合专注、阅读或安静发呆'
  },
  {
    mood: 'tired',
    name: '温柔回血 · 低电量疗愈',
    shortName: '疲惫歌单',
    tagline: '极低刺激度的暖色铺底音，陪你慢慢卸下疲惫、恢复电量'
  },
  {
    mood: 'sad',
    name: '安静陪伴 · 柔琴慢语',
    shortName: '难过歌单',
    tagline: '克制温柔的抒情小调钢琴，不催你开心，只是安静坐在一旁'
  },
  {
    mood: 'anxious',
    name: '呼吸降噪 · 稳住心神',
    shortName: '焦虑歌单',
    tagline: '慢速稳定律动与深海谐波，帮助紧绷的思绪逐步落潮'
  }
]

export const MOOD_PLAYLIST_MAP: Record<EmotionType, MoodPlaylistMeta> = MOOD_PLAYLISTS.reduce(
  (acc, item) => {
    acc[item.mood] = item
    return acc
  },
  {} as Record<EmotionType, MoodPlaylistMeta>
)

/**
 * 内置 15 首按 5 大情绪精心编排的旋律化原声（每类情绪 3 首）
 * 若在 public/music/ 放入真实 MP3，也可直接在此处登记 sourceType: 'audio_url'
 */
export const BUILTIN_MUSIC_TRACKS: MusicTrack[] = [
  // ===== 开心 / 期待 (happy) =====
  {
    id: 'synth-happy-1',
    title: '暖光八音盒',
    subtitle: '清脆八音盒 · 明亮 C 大调',
    mood: 'happy',
    durationSec: 150,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 96,
      timbre: 'musicbox',
      // Cmaj7 -> Am7 -> Fmaj7 -> G6
      chords: [
        [60, 64, 67, 71],
        [57, 60, 64, 67],
        [53, 57, 60, 64],
        [55, 59, 62, 64]
      ],
      melodyScale: [72, 74, 76, 79, 81, 84],
      warmthHz: 3200,
      melodyDensity: 0.72,
      gainScale: 0.92
    }
  },
  {
    id: 'synth-happy-2',
    title: '微甜午后 Lo-fi',
    subtitle: '暖色电钢琴 · 轻快律动',
    mood: 'happy',
    durationSec: 165,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 88,
      timbre: 'rhodes',
      // Fmaj7 -> Em7 -> Dm7 -> Cmaj9
      chords: [
        [53, 57, 60, 64],
        [52, 55, 59, 62],
        [50, 53, 57, 60],
        [48, 52, 55, 59, 62]
      ],
      melodyScale: [67, 69, 72, 74, 76, 79],
      warmthHz: 2400,
      melodyDensity: 0.62,
      gainScale: 0.95
    }
  },
  {
    id: 'synth-happy-3',
    title: '轻步向晴',
    subtitle: '柔琴与暖音 · D 大调微光',
    mood: 'happy',
    durationSec: 158,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 102,
      timbre: 'piano_soft',
      // Dmaj7 -> Bm7 -> Gmaj7 -> A6
      chords: [
        [50, 54, 57, 61],
        [47, 50, 54, 57],
        [55, 59, 62, 66],
        [57, 61, 64, 66]
      ],
      melodyScale: [69, 71, 74, 76, 78, 81],
      warmthHz: 2900,
      melodyDensity: 0.68,
      gainScale: 0.92
    }
  },

  // ===== 平静 (calm) =====
  {
    id: 'synth-calm-1',
    title: '慢云与风琴',
    subtitle: '空气感电钢琴 · 松弛漫游',
    mood: 'calm',
    durationSec: 180,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 72,
      timbre: 'rhodes',
      // Gmaj7 -> Em9 -> Cmaj7 -> Dadd9
      chords: [
        [55, 59, 62, 66],
        [52, 55, 59, 66],
        [48, 52, 55, 59],
        [50, 54, 57, 64]
      ],
      melodyScale: [67, 69, 71, 74, 76, 79],
      warmthHz: 1950,
      melodyDensity: 0.48,
      gainScale: 0.9
    }
  },
  {
    id: 'synth-calm-2',
    title: '白日茶烟',
    subtitle: '温润铺底和弦 · 放空纯音',
    mood: 'calm',
    durationSec: 195,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 66,
      timbre: 'lofi_pad',
      // Cmaj9 -> Fmaj7 -> Am7 -> Gsus4
      chords: [
        [48, 55, 59, 62],
        [53, 57, 60, 64],
        [57, 60, 64, 67],
        [55, 60, 62, 67]
      ],
      melodyScale: [64, 67, 69, 72, 74],
      warmthHz: 1550,
      melodyDensity: 0.38,
      gainScale: 0.88
    }
  },
  {
    id: 'synth-calm-3',
    title: '空谷微澜',
    subtitle: '轻柔八音盒 · 静水流深',
    mood: 'calm',
    durationSec: 175,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 74,
      timbre: 'musicbox',
      // EbMaj7 -> Cm7 -> AbMaj7 -> Bb6
      chords: [
        [51, 55, 58, 62],
        [48, 51, 55, 58],
        [56, 60, 63, 67],
        [58, 62, 65, 67]
      ],
      melodyScale: [67, 70, 72, 75, 77, 79],
      warmthHz: 2100,
      melodyDensity: 0.46,
      gainScale: 0.85
    }
  },

  // ===== 疲惫 (tired) =====
  {
    id: 'synth-tired-1',
    title: '低电量充电曲',
    subtitle: '极柔暖雾铺底 · 卸载疲惫',
    mood: 'tired',
    durationSec: 200,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 58,
      timbre: 'lofi_pad',
      // Fmaj9 -> Dm9 -> Bbmaj7 -> C6
      chords: [
        [53, 57, 60, 67],
        [50, 53, 57, 64],
        [46, 50, 53, 57],
        [48, 52, 55, 57]
      ],
      melodyScale: [65, 67, 69, 72, 74],
      warmthHz: 1200,
      melodyDensity: 0.32,
      gainScale: 0.85
    }
  },
  {
    id: 'synth-tired-2',
    title: '柔软棉被',
    subtitle: '毛毡柔音钢琴 · 慢速摇篮感',
    mood: 'tired',
    durationSec: 190,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 60,
      timbre: 'piano_soft',
      // AbMaj7 -> Fm7 -> DbMaj7 -> Ebadd9
      chords: [
        [56, 60, 63, 67],
        [53, 56, 60, 63],
        [49, 53, 56, 60],
        [51, 55, 58, 65]
      ],
      melodyScale: [68, 70, 72, 75, 77],
      warmthHz: 1350,
      melodyDensity: 0.36,
      gainScale: 0.86
    }
  },
  {
    id: 'synth-tired-3',
    title: '留一盏小灯',
    subtitle: '低频暖色谐波 · 休眠疗愈',
    mood: 'tired',
    durationSec: 210,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 54,
      timbre: 'breath_drone',
      // C5 -> Fadd9 -> Am7 -> G5
      chords: [
        [48, 55, 60, 64],
        [53, 60, 65, 67],
        [45, 52, 57, 60],
        [43, 50, 55, 62]
      ],
      melodyScale: [60, 64, 67, 72],
      warmthHz: 1050,
      melodyDensity: 0.28,
      gainScale: 0.84
    }
  },

  // ===== 难过 (sad) =====
  {
    id: 'synth-sad-1',
    title: '窗边钢琴诗',
    subtitle: '温柔小调毛毡钢琴 · 安静陪伴',
    mood: 'sad',
    durationSec: 185,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 62,
      timbre: 'piano_soft',
      // Am9 -> Fmaj7 -> Cmaj7 -> Em7
      chords: [
        [45, 52, 55, 59],
        [41, 48, 52, 57],
        [48, 52, 55, 59],
        [40, 47, 50, 55]
      ],
      melodyScale: [64, 67, 69, 71, 72, 76],
      warmthHz: 1600,
      melodyDensity: 0.45,
      gainScale: 0.88
    }
  },
  {
    id: 'synth-sad-2',
    title: '不用急着放晴',
    subtitle: '抒情电钢琴 · 接住每一份委屈',
    mood: 'sad',
    durationSec: 192,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 58,
      timbre: 'rhodes',
      // Dm9 -> Bbmaj7 -> Gm7 -> A7sus4
      chords: [
        [50, 53, 57, 64],
        [46, 50, 53, 57],
        [43, 46, 50, 53],
        [45, 50, 52, 55]
      ],
      melodyScale: [62, 65, 67, 69, 72, 74],
      warmthHz: 1450,
      melodyDensity: 0.42,
      gainScale: 0.88
    }
  },
  {
    id: 'synth-sad-3',
    title: '纸船漂过微光',
    subtitle: '暖色铺底与微弱钟声 · 轻声安慰',
    mood: 'sad',
    durationSec: 180,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 60,
      timbre: 'lofi_pad',
      // Em9 -> Cmaj7 -> Am7 -> Bm7
      chords: [
        [40, 47, 54, 55],
        [48, 52, 55, 59],
        [45, 48, 52, 55],
        [47, 50, 54, 57]
      ],
      melodyScale: [64, 66, 67, 71, 74],
      warmthHz: 1380,
      melodyDensity: 0.35,
      gainScale: 0.86
    }
  },

  // ===== 焦虑 (anxious) =====
  {
    id: 'synth-anxious-1',
    title: '4-7-8 慢呼吸引导音',
    subtitle: '稳频呼吸谐波 · 帮心跳慢下来',
    mood: 'anxious',
    durationSec: 210,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 52,
      timbre: 'breath_drone',
      // Dsus2 -> Gmaj7 -> Bm7 -> Asus4
      chords: [
        [50, 52, 57, 62],
        [43, 50, 54, 59],
        [47, 54, 57, 62],
        [45, 50, 52, 57]
      ],
      melodyScale: [62, 64, 66, 69, 74],
      warmthHz: 1120,
      melodyDensity: 0.25,
      gainScale: 0.86
    }
  },
  {
    id: 'synth-anxious-2',
    title: '深海稳频铺底',
    subtitle: '低频包裹感 · 屏蔽杂乱念头',
    mood: 'anxious',
    durationSec: 220,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 56,
      timbre: 'lofi_pad',
      // Csus2 -> Am7 -> Fmaj7 -> Gsus2
      chords: [
        [48, 50, 55, 60],
        [45, 52, 55, 60],
        [41, 48, 52, 57],
        [43, 45, 50, 55]
      ],
      melodyScale: [60, 62, 64, 67, 72],
      warmthHz: 980,
      melodyDensity: 0.28,
      gainScale: 0.85
    }
  },
  {
    id: 'synth-anxious-3',
    title: '思绪落潮',
    subtitle: '极简柔琴单音 · 秩序与安稳',
    mood: 'anxious',
    durationSec: 185,
    sourceType: 'synth',
    synthRecipe: {
      bpm: 64,
      timbre: 'piano_soft',
      // Gsus2 -> Em7 -> Cmaj9 -> Dsus4
      chords: [
        [43, 50, 55, 57],
        [40, 47, 50, 55],
        [48, 52, 55, 62],
        [50, 55, 57, 62]
      ],
      melodyScale: [62, 64, 67, 69, 71, 74],
      warmthHz: 1320,
      melodyDensity: 0.36,
      gainScale: 0.86
    }
  }
]
