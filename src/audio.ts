import { Howl, Howler } from 'howler';

type SfxKey = 'correct' | 'wrong' | 'boost' | 'buy' | 'lap' | 'click' | 'countdown' | 'go';

export class AudioManager {
  private bgmRace: Howl;
  private bgmShop: Howl;
  private sfx: Record<SfxKey, Howl>;
  private unlocked = false;
  private muted = false;
  private currentBgm: 'none' | 'race' | 'shop' = 'none';

  // Continuous WebAudio engine hum
  private engineCtx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineRunning = false;

  constructor() {
    this.bgmRace = new Howl({
      src: ['assets/audio/bgm_race.mp3'],
      loop: true,
      volume: 0.34,
    });
    this.bgmShop = new Howl({
      src: ['assets/audio/bgm_shop.mp3'],
      loop: true,
      volume: 0.36,
    });

    this.sfx = {
      correct: new Howl({ src: ['assets/audio/sfx_correct.wav'], volume: 0.7 }),
      wrong: new Howl({ src: ['assets/audio/sfx_wrong.wav'], volume: 0.65 }),
      boost: new Howl({ src: ['assets/audio/sfx_boost.wav'], volume: 0.55 }),
      buy: new Howl({ src: ['assets/audio/sfx_buy.wav'], volume: 0.72 }),
      lap: new Howl({ src: ['assets/audio/sfx_lap.wav'], volume: 0.72 }),
      click: new Howl({ src: ['assets/audio/sfx_click.wav'], volume: 0.5 }),
      countdown: new Howl({ src: ['assets/audio/sfx_countdown.wav'], volume: 0.6 }),
      go: new Howl({ src: ['assets/audio/sfx_go.wav'], volume: 0.7 }),
    };
  }

  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC && !this.engineCtx) {
        this.engineCtx = new AC();
        const osc = this.engineCtx.createOscillator();
        const filter = this.engineCtx.createBiquadFilter();
        const gain = this.engineCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 68;
        filter.type = 'lowpass';
        filter.frequency.value = 220;
        gain.gain.value = 0.0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.engineCtx.destination);
        osc.start();
        this.engineOsc = osc;
        this.engineGain = gain;
      }
      if (this.engineCtx && this.engineCtx.state === 'suspended') {
        this.engineCtx.resume().catch(() => {});
      }
    } catch {
      // Ignore WebAudio init error on headless environments
    }
  }

  playBgm(mode: 'race' | 'shop' | 'none'): void {
    if (!this.unlocked) return;
    if (this.currentBgm === mode) return;
    this.currentBgm = mode;
    this.bgmRace.stop();
    this.bgmShop.stop();
    if (mode === 'race') {
      this.bgmRace.play();
    } else if (mode === 'shop') {
      this.bgmShop.play();
    }
  }

  playSfx(key: SfxKey): void {
    if (!this.unlocked || this.muted) return;
    this.sfx[key].play();
  }

  updateEngine(active: boolean, speedRatio: number): void {
    if (!this.unlocked || !this.engineCtx || !this.engineOsc || !this.engineGain) return;
    const now = this.engineCtx.currentTime;
    const targetGain = active && !this.muted ? 0.045 : 0.0;
    const targetFreq = 62 + Math.max(0, Math.min(2.0, speedRatio)) * 95;
    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.1);
    this.engineRunning = active;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    Howler.mute(this.muted);
    if (this.engineGain && this.engineCtx) {
      this.engineGain.gain.setTargetAtTime(this.muted || !this.engineRunning ? 0 : 0.045, this.engineCtx.currentTime, 0.05);
    }
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }
}
