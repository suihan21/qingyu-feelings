import type {
  AtmosphereType,
  EmotionType,
  IntensityLevel,
  MoodRecord,
  SecretTheme,
  TreeholeIntentTag
} from '@/types/domain'

export interface InternalSecretRecord {
  id: string
  authorId: string
  sealCode: string
  theme: SecretTheme
  content: string
  keptUserIds: string[]
  status: 'ACTIVE' | 'WITHDRAWN'
  createdAt: string
}

export interface InternalTreeholePost {
  id: string
  authorId: string
  authorNickname: string
  alias: string
  isAnonymous: boolean
  intentTag: TreeholeIntentTag
  content: string
  hugUserIds: string[]
  replies: Array<{
    id: string
    postId: string
    authorId: string
    alias: string
    isAuthor: boolean
    isCaretaker: boolean
    isPreset: boolean
    content: string
    createdAt: string
  }>
  status: 'ACTIVE' | 'USER_DELETED'
  createdAt: string
}

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function daysAgoDate(daysAgo: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return formatLocalDate(d)
}

function hoursAgoIso(hoursAgo: number): string {
  const d = new Date(Date.now() - hoursAgo * 3600 * 1000)
  return d.toISOString()
}

/**
 * 为默认体验用户预置近 12 天纯情绪故事轨迹与「当时在听」示例
 */
export function buildSeedMoods(userId: string): MoodRecord[] {
  const samples: Array<{
    daysAgo: number
    emotion: EmotionType
    intensity: IntensityLevel
    weather: AtmosphereType
    note: string
    listeningTrackTitle?: string
  }> = [
    {
      daysAgo: 11,
      emotion: 'calm',
      intensity: 2,
      weather: 'breeze',
      note: '早起泡了一杯手冲，通勤路上安安静静听完一整张专辑。',
      listeningTrackTitle: '慢云与风琴'
    },
    {
      daysAgo: 9,
      emotion: 'tired',
      intensity: 2,
      weather: 'fog',
      note: '连着开了三个会，脑袋有点发木，决定今晚十点前就躺平充电。',
      listeningTrackTitle: '低电量充电曲'
    },
    {
      daysAgo: 6,
      emotion: 'anxious',
      intensity: 2,
      weather: 'storm',
      note: '方案临近截止有点坐立难安，把待办拆成三小步后心稳住了一些。',
      listeningTrackTitle: '4-7-8 慢呼吸引导音'
    },
    {
      daysAgo: 5,
      emotion: 'sad',
      intensity: 1,
      weather: 'rain',
      note: '下班路上突然有点想家，回去煮了碗热面条，心里暖和多了。',
      listeningTrackTitle: '窗边钢琴诗'
    },
    {
      daysAgo: 4,
      emotion: 'calm',
      intensity: 2,
      weather: 'breeze',
      note: '慢慢把卡住的问题理顺了，整个人松弛下来。',
      listeningTrackTitle: '白日茶烟'
    },
    {
      daysAgo: 3,
      emotion: 'happy',
      intensity: 3,
      weather: 'sunny',
      note: '熬了几天的小目标终于交付成功！成就感满满，奖励自己一顿好的。',
      listeningTrackTitle: '暖光八音盒'
    },
    {
      daysAgo: 2,
      emotion: 'tired',
      intensity: 1,
      weather: 'fog',
      note: '周中有点乏，下楼买了块热烤红薯犒劳自己。'
    },
    {
      daysAgo: 1,
      emotion: 'happy',
      intensity: 2,
      weather: 'sunny',
      note: '老朋友突然发来消息约周末散步，期待值拉满。',
      listeningTrackTitle: '微甜午后 Lo-fi'
    }
  ]

  return samples.map((s, idx) => ({
    id: `seed-mood-${idx + 1}`,
    userId,
    date: daysAgoDate(s.daysAgo),
    emotion: s.emotion,
    intensity: s.intensity,
    weather: s.weather,
    note: s.note,
    listeningTrackTitle: s.listeningTrackTitle,
    createdAt: new Date(Date.now() - s.daysAgo * 86400 * 1000).toISOString()
  }))
}

export function buildSeedTreeholePosts(): InternalTreeholePost[] {
  return [
    {
      id: 'seed-post-1',
      authorId: 'seed-user-a',
      authorNickname: '阿澈',
      alias: '雨滴#24',
      isAnonymous: true,
      intentTag: 'hug_only',
      content:
        '最近总觉得自己在假装很懂事，明明已经很累了，别人问起还是习惯性说“没事我能搞定”。今天不想听大道理，只想静静歇五分钟，讨一个抱抱。',
      hugUserIds: [],
      replies: [],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(0.35)
    },
    {
      id: 'seed-post-2',
      authorId: 'seed-user-b',
      authorNickname: '林深',
      alias: '薄雾#61',
      isAnonymous: true,
      intentTag: 'talk',
      content:
        '换了新城市工作第三个月，白天同事们都很客气，可是一到周末出租屋安静下来，还是会突然觉得有点空落落的。大家刚搬到陌生城市时是怎么熬过这段适应期的呀？',
      hugUserIds: ['seed-user-c', 'seed-user-d'],
      replies: [
        {
          id: 'seed-reply-1',
          postId: 'seed-post-2',
          authorId: 'seed-user-c',
          alias: '微风#12',
          isAuthor: false,
          isCaretaker: false,
          isPreset: false,
          content: '我当时每周六固定去同一家社区小咖啡馆坐一小时，后来老板记住我喝热拿铁，那一刻突然觉得这座城市接纳了我。',
          createdAt: hoursAgoIso(1.2)
        },
        {
          id: 'seed-reply-2',
          postId: 'seed-post-2',
          authorId: 'seed-user-d',
          alias: '云朵#88',
          isAuthor: false,
          isCaretaker: false,
          isPreset: true,
          content: '抱抱你，先别急着振作，慢慢来。',
          createdAt: hoursAgoIso(0.8)
        }
      ],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(2.1)
    },
    {
      id: 'seed-post-3',
      authorId: 'seed-user-e',
      authorNickname: '小橘',
      alias: '晚霞#39',
      isAnonymous: true,
      intentTag: 'silver_lining',
      content:
        '今天下班路过楼下水果店，老板看我一脸疲惫，顺手多塞了我两颗刚洗好的青提，说“吃点甜的开心一下”。一瞬间把今天改了六版稿子的委屈全冲散了。',
      hugUserIds: ['seed-user-a', 'seed-user-b', 'seed-user-f', 'seed-user-g'],
      replies: [
        {
          id: 'seed-reply-3',
          postId: 'seed-post-3',
          authorId: 'seed-user-f',
          alias: '海盐#15',
          isAuthor: false,
          isCaretaker: false,
          isPreset: false,
          content: '隔着屏幕也被这两颗青提甜到了，希望你今晚好梦！',
          createdAt: hoursAgoIso(3.4)
        }
      ],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(4.5)
    },
    {
      id: 'seed-post-4',
      authorId: 'seed-user-g',
      authorNickname: '远山',
      alias: '纸船#73',
      isAnonymous: true,
      intentTag: 'hug_only',
      content:
        '半夜醒来突然对未来好焦虑，怕自己走错路，又怕停在原地。明明知道天亮以后还是会照常去上班，但此刻心跳还是好快。',
      hugUserIds: ['caretaker-bot'],
      replies: [
        {
          id: 'seed-reply-caretaker-1',
          postId: 'seed-post-4',
          authorId: 'caretaker-bot',
          alias: '情绪小站守夜人',
          isAuthor: false,
          isCaretaker: true,
          isPreset: true,
          content: '焦虑的念头在安静时总会被放大。先跟着做三次慢呼吸，小站守夜人在这里陪你坐一会儿。',
          createdAt: hoursAgoIso(5.8)
        }
      ],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(6.2)
    }
  ]
}

/**
 * 预置 10 封覆盖 4 大火漆主题的匿名秘密来信，供 Phase 1 顺畅连续体验「以 1 换 1」
 */
export function buildSeedSecrets(): InternalSecretRecord[] {
  return [
    {
      id: 'seed-secret-1',
      authorId: 'seed-stranger-1',
      sealCode: '深海来信 · #104',
      theme: 'crush_regret',
      content:
        '大学毕业散伙饭那天，我其实一直攥着一张写满字的小纸条想塞进你包里，最后看你笑得太亮，我又偷偷折回口袋了。现在我们各自在不同城市生活，偶尔在地铁听见那首老歌，还是会祝你平安顺遂。',
      keptUserIds: ['seed-stranger-2', 'seed-stranger-3', 'seed-stranger-4'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(28)
    },
    {
      id: 'seed-secret-2',
      authorId: 'seed-stranger-2',
      sealCode: '星河密缄 · #219',
      theme: 'crush_regret',
      content:
        '我到现在还留着五年前一张已经褪色的电影票根，票面字都快看不清了，却始终没舍得扔。那场电影演了什么我早就忘了，只记得散场时外面起了风，你把外套披到了我肩上。',
      keptUserIds: ['seed-stranger-5', 'seed-stranger-6'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(41)
    },
    {
      id: 'seed-secret-3',
      authorId: 'seed-stranger-3',
      sealCode: '晚风封笺 · #312',
      theme: 'crush_regret',
      content:
        '其实和最好的朋友渐渐失联并不是因为吵架，只是有一阵我状态特别差，怕把坏情绪传给她，便一直拖着没回消息。等我好起来想重新联络时，发现已经过去整整两年，再也不知道怎么开口说第一句你好。',
      keptUserIds: ['seed-stranger-1', 'seed-stranger-7', 'seed-stranger-8', 'seed-stranger-9'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(52)
    },
    {
      id: 'seed-secret-4',
      authorId: 'seed-stranger-4',
      sealCode: '微光来信 · #408',
      theme: 'hidden_pride',
      content:
        '谁都不知道，我偷偷存了两年的零花钱，上个月终于靠自己把从小欠下的助学贷款全部提前结清了。没发朋友圈也没告诉任何人，那天晚上一个人在出租屋煮了碗加两个荷包蛋的面，边吃边笑出了眼泪。',
      keptUserIds: ['seed-stranger-1', 'seed-stranger-2', 'seed-stranger-5', 'seed-stranger-6', 'seed-stranger-10'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(19)
    },
    {
      id: 'seed-secret-5',
      authorId: 'seed-stranger-5',
      sealCode: '远岸漂流 · #527',
      theme: 'hidden_pride',
      content:
        '我其实是个重度社恐，连在便利店多要一根吸管都要做心理建设。但上周看到一位老奶奶提着很重的菜篮上楼梯，我鼓起勇气跑过去帮她一路提到了四楼。这件事很小，可我暗暗为自己骄傲了一整周。',
      keptUserIds: ['seed-stranger-3', 'seed-stranger-8'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(34)
    },
    {
      id: 'seed-secret-6',
      authorId: 'seed-stranger-6',
      sealCode: '深海来信 · #615',
      theme: 'unspoken_pressure',
      content:
        '每次给家里打电话都说最近工作顺手、钱也够花，其实上个月团队裁员我差点就在名单里，连续两周半夜三点盯着天花板算房租。不是不信任爸妈，只是不想让他们隔着几百公里跟着整夜睡不着。',
      keptUserIds: ['seed-stranger-2', 'seed-stranger-4', 'seed-stranger-7'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(12)
    },
    {
      id: 'seed-secret-7',
      authorId: 'seed-stranger-7',
      sealCode: '晚风封笺 · #733',
      theme: 'unspoken_pressure',
      content:
        '身边所有人都觉得我情绪特别稳定、特别靠谱，遇到难事总爱来找我拿主意。可只有我自己知道，每次关上家门的那一秒，我其实也特别想当一次不用照顾任何人感受的小孩。',
      keptUserIds: ['seed-stranger-1', 'seed-stranger-5', 'seed-stranger-9', 'seed-stranger-10'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(25)
    },
    {
      id: 'seed-secret-8',
      authorId: 'seed-stranger-8',
      sealCode: '星河密缄 · #842',
      theme: 'unspoken_pressure',
      content:
        '辞掉别人眼里的“体面工作”转行已经半年了，收入只有从前的一半。每次同学聚会我都笑着说还在适应，其实偶尔也会怀疑自己是不是太任性，但只要想到不用再每天失眠去上班，我还是想再咬牙坚持一年。',
      keptUserIds: ['seed-stranger-3'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(47)
    },
    {
      id: 'seed-secret-9',
      authorId: 'seed-stranger-9',
      sealCode: '微光来信 · #901',
      theme: 'just_say_it',
      content:
        '我有一个听起来有点幼稚的小习惯：每次在陌生城市住酒店，离开前都会把被子折整齐，在便签纸上画一个很小的笑脸留给保洁阿姨。也不知道有没有人真的注意到过，但这样做会让我觉得这趟奔波很温柔。',
      keptUserIds: ['seed-stranger-4', 'seed-stranger-6', 'seed-stranger-10'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(16)
    },
    {
      id: 'seed-secret-10',
      authorId: 'seed-stranger-10',
      sealCode: '远岸漂流 · #958',
      theme: 'just_say_it',
      content:
        '二十八岁了，我还是会在特别累的晚上偷偷去买一盒小学时最爱的草莓味牛奶，坐在路边长椅上慢慢喝完再回家。不想向任何人解释为什么，只是那一小盒甜味总能把我拉回很安心的时候。',
      keptUserIds: ['seed-stranger-1', 'seed-stranger-2', 'seed-stranger-7', 'seed-stranger-8'],
      status: 'ACTIVE',
      createdAt: hoursAgoIso(30)
    }
  ]
}
