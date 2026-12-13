import type { MusicTrack, SynthRecipe } from '@/types/music'

export interface MusicEngineCallbacks {
  onProgress: (currentSec: number, durationSec: number) => void
  onEnded: () => void
  onError: (message: string) => void
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/**
 * 混合双轨情绪音乐引擎：
 * 1. 内置 15 首真旋律 Web Audio 多声部原声（温暖电钢琴 / 八音盒 / Lo-fi 铺底 / 毛毡钢琴 / 慢呼吸谐波）
 * 2. HTML5 Audio 轨道（支持本地导入 MP3/WAV 或外部音频直链）
 * 统一提供柔和淡入淡出切歌、音量调节与实时进度回调
 */
class HybridMusicEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private warmthFilter: BiquadFilterNode | null = null
  private delayNode: DelayNode | null = null
  private delayFeedback: GainNode | null = null
  private delayWet: GainNode | null = null

  private audioEl: HTMLAudioElement | null = null
  private currentTrack: MusicTrack | null = null
  private isPlaying = false
  private volume = 0.72

  private stepTimer: number | null = null
  private progressTimer: number | null = null
  private stepCount = 0
  private synthElapsedSec = 0
  private lastTickMs = 0
  private switchSeq = 0

  private callbacks: MusicEngineCallbacks = {
    onProgress: () => {},
    onEnded: () => {},
    onError: () => {}
  }

  public setCallbacks(cb: MusicEngineCallbacks): void {
    this.callbacks = cb
  }

  private ensureWebAudio(): boolean {
    if (this.ctx) return true
    if (typeof window === 'undefined') return false
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return false

    const ctx = new AudioCtx()
    const warmth = ctx.createBiquadFilter()
    warmth.type = 'lowpass'
    warmth.frequency.value = 1800
    warmth.Q.value = 0.6

    // 柔和空间延迟混响，让合成旋律听起来温暖通透而不干涩
    const delay = ctx.createDelay(1.0)
    delay.delayTime.value = 0.34
    const feedback = ctx.createGain()
    feedback.gain.value = 0.28
    const delayFilter = ctx.createBiquadFilter()
    delayFilter.type = 'lowpass'
    delayFilter.frequency.value = 1350
    const wet = ctx.createGain()
    wet.gain.value = 0.26

    const master = ctx.createGain()
    master.gain.value = 0.0001

    warmth.connect(master)
    warmth.connect(delay)
    delay.connect(delayFilter)
    delayFilter.connect(feedback)
    feedback.connect(delay)
    delayFilter.connect(wet)
    wet.connect(master)
    master.connect(ctx.destination)

    this.ctx = ctx
    this.warmthFilter = warmth
    this.delayNode = delay
    this.delayFeedback = feedback
    this.delayWet = wet
    this.masterGain = master
    return true
  }

  private ensureAudioEl(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio()
      el.preload = 'auto'
      el.crossOrigin = 'anonymous'
      el.addEventListener('timeupdate', () => {
        if (this.currentTrack?.sourceType !== 'synth' && this.isPlaying) {
          const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : this.currentTrack?.durationSec || 180
          this.callbacks.onProgress(el.currentTime, dur)
        }
      })
      el.addEventListener('ended', () => {
        if (this.currentTrack?.sourceType !== 'synth') {
          this.isPlaying = false
          this.callbacks.onEnded()
        }
      })
      el.addEventListener('error', () => {
        if (this.currentTrack && this.currentTrack.sourceType !== 'synth') {
          this.isPlaying = false
          this.callbacks.onError(`音频《${this.currentTrack.title}》加载失败，请检查链接或格式是否受浏览器支持`)
        }
      })
      this.audioEl = el
    }
    return this.audioEl
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol))
    if (this.audioEl) {
      this.audioEl.volume = this.volume
    }
    if (this.ctx && this.masterGain && this.isPlaying && this.currentTrack?.sourceType === 'synth') {
      const now = this.ctx.currentTime
      const scale = this.currentTrack.synthRecipe?.gainScale ?? 0.9
      this.masterGain.gain.setTargetAtTime(this.volume * 0.34 * scale, now, 0.08)
    }
  }

  public async playTrack(track: MusicTrack, crossfade = true): Promise<boolean> {
    const seq = ++this.switchSeq
    const isSameTrack = this.currentTrack?.id === track.id

    // 若之前在播放且需要柔和切歌，先做简短淡出
    if (this.isPlaying && crossfade && !isSameTrack) {
      await this.fadeOutActive(260)
      if (seq !== this.switchSeq) return false
    } else if (!isSameTrack) {
      this.stopInternal(false)
    }

    this.currentTrack = track

    if (track.sourceType === 'synth' && track.synthRecipe) {
      return this.startSynth(track, isSameTrack)
    }

    if (track.audioUrl) {
      return this.startHtmlAudio(track, isSameTrack)
    }

    this.callbacks.onError('该曲目缺少可播放音源')
    return false
  }

  private async startSynth(track: MusicTrack, resume: boolean): Promise<boolean> {
    this.stopHtmlAudio()
    if (!this.ensureWebAudio() || !this.ctx || !this.masterGain || !this.warmthFilter) {
      this.callbacks.onError('当前浏览器不支持 Web Audio 播放')
      return false
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }

    const recipe = track.synthRecipe!
    const now = this.ctx.currentTime
    this.warmthFilter.frequency.setTargetAtTime(recipe.warmthHz, now, 0.25)

    if (!resume) {
      this.stepCount = 0
      this.synthElapsedSec = 0
    }

    this.isPlaying = true
    const targetGain = this.volume * 0.34 * (recipe.gainScale ?? 0.9)
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now)
    this.masterGain.gain.linearRampToValueAtTime(Math.max(targetGain, 0.0001), now + 0.55)

    this.stopTimers()
    // 每半拍触发一次调度步进，兼顾和弦铺底与轻快分解旋律
    const stepMs = Math.max(240, Math.round((60 / recipe.bpm / 2) * 1000))
    this.playSynthStep(recipe, this.stepCount++)
    this.stepTimer = window.setInterval(() => {
      if (!this.isPlaying || this.currentTrack?.id !== track.id) return
      this.playSynthStep(recipe, this.stepCount++)
    }, stepMs)

    this.lastTickMs = Date.now()
    this.progressTimer = window.setInterval(() => {
      if (!this.isPlaying || this.currentTrack?.id !== track.id) return
      const nowMs = Date.now()
      this.synthElapsedSec += (nowMs - this.lastTickMs) / 1000
      this.lastTickMs = nowMs
      if (this.synthElapsedSec >= track.durationSec) {
        this.synthElapsedSec = track.durationSec
        this.callbacks.onProgress(track.durationSec, track.durationSec)
        this.stopInternal(false)
        this.callbacks.onEnded()
      } else {
        this.callbacks.onProgress(this.synthElapsedSec, track.durationSec)
      }
    }, 500)

    return true
  }

  private async startHtmlAudio(track: MusicTrack, resume: boolean): Promise<boolean> {
    this.stopSynthTimersAndFade()
    const el = this.ensureAudioEl()
    if (!resume || el.src !== track.audioUrl) {
      el.src = track.audioUrl!
      el.currentTime = 0
    }
    el.volume = this.volume
    try {
      await el.play()
      this.isPlaying = true
      return true
    } catch {
      this.isPlaying = false
      this.callbacks.onError(`无法播放《${track.title}》，请点击播放重试或更换有效音频链接`)
      return false
    }
  }

  public pause(): void {
    this.isPlaying = false
    this.stopTimers()
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause()
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.3)
    }
  }

  public seekTo(seconds: number): void {
    if (!this.currentTrack) return
    const clamped = Math.max(0, Math.min(seconds, this.currentTrack.durationSec))
    if (this.currentTrack.sourceType === 'synth') {
      this.synthElapsedSec = clamped
      this.callbacks.onProgress(clamped, this.currentTrack.durationSec)
    } else if (this.audioEl && Number.isFinite(this.audioEl.duration)) {
      this.audioEl.currentTime = Math.min(clamped, this.audioEl.duration)
      this.callbacks.onProgress(this.audioEl.currentTime, this.audioEl.duration)
    }
  }

  private async fadeOutActive(ms: number): Promise<void> {
    this.stopTimers()
    if (this.ctx && this.masterGain && this.currentTrack?.sourceType === 'synth') {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now)
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + ms / 1000)
    }
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause()
    }
    await new Promise((resolve) => window.setTimeout(resolve, ms))
  }

  private stopSynthTimersAndFade(): void {
    this.stopTimers()
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now)
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.2)
    }
  }

  private stopHtmlAudio(): void {
    if (this.audioEl) {
      this.audioEl.pause()
    }
  }

  private stopTimers(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer)
      this.stepTimer = null
    }
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer)
      this.progressTimer = null
    }
  }

  private stopInternal(resetTrack: boolean): void {
    this.isPlaying = false
    this.stopTimers()
    this.stopHtmlAudio()
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08)
    }
    if (resetTrack) {
      this.currentTrack = null
      this.synthElapsedSec = 0
    }
  }

  /**
   * 单步旋律与和弦调度：每 8 步（1 个 4/4 小节）换一次和弦，其余步进点缀柔和旋律与低音
   */
  private playSynthStep(recipe: SynthRecipe, step: number): void {
    if (!this.ctx || !this.warmthFilter) return
    const now = this.ctx.currentTime
    const beatSec = 60 / recipe.bpm
    const barIdx = Math.floor(step / 8) % recipe.chords.length
    const posInBar = step % 8
    const chord = recipe.chords[barIdx]

    // 1. 小节第 1 拍：温柔铺底和弦 + 温暖根音低音
    if (posInBar === 0) {
      const chordDur = beatSec * 4.2
      chord.forEach((midi, idx) => {
        const stagger = recipe.timbre === 'piano_soft' || recipe.timbre === 'musicbox' ? idx * 0.045 : 0
        this.triggerVoice(midiToFreq(midi), now + stagger, chordDur, recipe.timbre, 0.16 / Math.sqrt(chord.length))
      })
      // 柔和低八度根音
      this.triggerVoice(midiToFreq(chord[0] - 12), now, chordDur, 'breath_drone', 0.14)
    }

    // 2. 第 5 拍（半小节处）：轻微呼应和弦内音，保持律动呼吸感
    if (posInBar === 4 && recipe.timbre !== 'breath_drone') {
      const midNote = chord[Math.min(1, chord.length - 1)]
      this.triggerVoice(midiToFreq(midNote + 12), now, beatSec * 1.9, recipe.timbre, 0.09)
    }

    // 3. 旋律点缀：使用确定性节奏律动 + 少量自然随机变化，让乐段既好听又不机械重复
    const melodyPattern = [0, 2, 3, 5, 6]
    if (melodyPattern.includes(posInBar) && Math.random() < recipe.melodyDensity) {
      const scale = recipe.melodyScale
      const idx = (step * 3 + barIdx * 2 + Math.floor(Math.random() * 2)) % scale.length
      const midi = scale[idx]
      const noteDur = recipe.timbre === 'musicbox' ? beatSec * 1.6 : beatSec * 2.1
      this.triggerVoice(midiToFreq(midi), now, noteDur, recipe.timbre, 0.13)
    }
  }

  private triggerVoice(
    freq: number,
    startTime: number,
    duration: number,
    timbre: SynthRecipe['timbre'],
    peakGain: number
  ): void {
    if (!this.ctx || !this.warmthFilter) return
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()

    let attack = 0.04
    let release = Math.max(0.35, duration * 0.72)

    switch (timbre) {
      case 'musicbox':
        osc.type = 'sine'
        attack = 0.008
        release = duration * 0.88
        // 叠加一点清脆泛音
        {
          const harmonic = this.ctx.createOscillator()
          const hGain = this.ctx.createGain()
          harmonic.type = 'sine'
          harmonic.frequency.setValueAtTime(freq * 2, startTime)
          hGain.gain.setValueAtTime(0.0001, startTime)
          hGain.gain.linearRampToValueAtTime(peakGain * 0.28, startTime + 0.008)
          hGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45)
          harmonic.connect(hGain)
          hGain.connect(this.warmthFilter)
          harmonic.start(startTime)
          harmonic.stop(startTime + duration * 0.5)
        }
        break
      case 'rhodes':
        osc.type = 'triangle'
        attack = 0.02
        release = duration * 0.8
        break
      case 'piano_soft':
        osc.type = 'triangle'
        attack = 0.015
        release = duration * 0.85
        break
      case 'lofi_pad':
        osc.type = 'sine'
        attack = 0.45
        release = duration * 0.9
        break
      case 'breath_drone':
        osc.type = 'sine'
        attack = 0.65
        release = duration * 0.95
        break
    }

    osc.frequency.setValueAtTime(freq, startTime)
    env.gain.setValueAtTime(0.0001, startTime)
    env.gain.linearRampToValueAtTime(peakGain, startTime + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + attack + release)

    osc.connect(env)
    env.connect(this.warmthFilter)
    osc.start(startTime)
    osc.stop(startTime + attack + release + 0.08)
  }

  public dispose(): void {
    this.stopInternal(true)
    this.delayNode?.disconnect()
    this.delayFeedback?.disconnect()
    this.delayWet?.disconnect()
    this.ctx?.close()
    this.ctx = null
  }
}

export const musicEngine = new HybridMusicEngine()
