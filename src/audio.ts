// Sound is intentionally disabled. Keep the AudioManager interface so the
// existing game flow remains unchanged without producing or loading audio.
export class AudioManager {
  unlock(): void {}

  playBgm(_mode: 'race' | 'shop' | 'none'): void {}

  playSfx(_key: 'correct' | 'wrong' | 'boost' | 'buy' | 'lap' | 'click' | 'countdown' | 'go'): void {}

  updateEngine(_active: boolean, _speedRatio: number): void {}

  toggleMute(): boolean {
    return true;
  }

  isMuted(): boolean {
    return true;
  }
}
