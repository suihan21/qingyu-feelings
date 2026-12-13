将你喜欢的真实音频文件（.mp3 / .wav / .ogg / .m4a）放入此目录后：
1. 你可以在网页右侧「情绪分类歌单」抽屉里直接导入本地音频立刻试听；
2. 如果希望长期托管并自动出现在某个情绪分类歌单里，可在 src/constants/musicCatalog.ts 中新增一项：
   {
     id: 'local-happy-custom-1',
     title: '你的曲目名',
     subtitle: '自定义音频',
     mood: 'happy', // happy | calm | tired | sad | anxious
     durationSec: 180,
     sourceType: 'audio_url',
     audioUrl: '/music/your-song.mp3'
   }
