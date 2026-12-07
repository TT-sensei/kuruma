import { SHOP_CATEGORIES, SHOP_ITEMS } from './catalog';
import { GradeFilter, SubjectFilter, countRacePool } from './problems';
import { CarCustomization, MathProblem, RaceResultSummary, ScreenState, ShopCategory, ShopItem } from './types';

export interface ShopViewModel {
  coins: number;
  ownedIds: Set<string>;
  customization: CarCustomization;
}

interface SpeedStreak {
  angle: number;
  dist: number;
  len: number;
  speed: number;
  width: number;
  color: string;
}

export class GameUI {
  private uiRoot = document.getElementById('ui-root')!;
  private titleOverlay = document.getElementById('title-overlay')!;
  private shopOverlay = document.getElementById('shop-overlay')!;
  private resultOverlay = document.getElementById('result-overlay')!;
  private slowmoVignette = document.getElementById('slowmo-vignette')!;
  private boostFlash = document.getElementById('boost-flash')!;
  private speedLinesCanvas = document.getElementById('speed-lines-canvas') as HTMLCanvasElement;
  private speedLinesCtx = this.speedLinesCanvas.getContext('2d')!;

  private btnStart = document.getElementById('btn-start') as HTMLButtonElement;
  private btnOpenShop = document.getElementById('btn-open-shop') as HTMLButtonElement;
  private btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
  private btnExitRace = document.getElementById('btn-exit-race') as HTMLButtonElement;
  private titleCoins = document.getElementById('title-coins')!;
  private titleRecord = document.getElementById('title-record')!;

  private hudLap = document.getElementById('hud-lap')!;
  private hudCoins = document.getElementById('hud-coins')!;
  private hudStreakPill = document.getElementById('hud-streak-pill')!;
  private hudStreak = document.getElementById('hud-streak')!;
  private hudSpeedPill = document.getElementById('hud-speed-pill')!;
  private hudSpeed = document.getElementById('hud-speed')!;

  private mathBanner = document.getElementById('math-banner')!;
  private mathOpTag = document.getElementById('math-op-tag')!;
  private mathGateCount = document.getElementById('math-gate-count')!;
  private mathQuestionText = document.getElementById('math-question-text')!;
  private slowmoCancelBtn = document.getElementById('slowmo-cancel-btn') as HTMLButtonElement;

  private toast = document.getElementById('feedback-toast')!;
  private toastMain = document.getElementById('toast-main')!;
  private toastSub = document.getElementById('toast-sub')!;
  private toastTimer: number | null = null;
  private boostFlashTimer: number | null = null;

  // Shop DOM
  private shopCoinsVal = document.getElementById('shop-coins-val')!;
  private shopTabs = document.getElementById('shop-tabs')!;
  private shopItemsEl = document.getElementById('shop-items')!;
  private shopCalcFormula = document.getElementById('shop-calc-formula')!;
  private btnBuyItem = document.getElementById('btn-buy-item') as HTMLButtonElement;
  private btnShopBack = document.getElementById('btn-shop-back') as HTMLButtonElement;
  private btnShopRace = document.getElementById('btn-shop-race') as HTMLButtonElement;

  // Result DOM
  private resultBadge = document.getElementById('result-badge')!;
  private resCorrect = document.getElementById('res-correct')!;
  private resEarned = document.getElementById('res-earned')!;
  private resTotalCoins = document.getElementById('res-total-coins')!;
  private resScore = document.getElementById('res-score')!;
  private btnResultRetry = document.getElementById('btn-result-retry') as HTMLButtonElement;
  private btnResultShop = document.getElementById('btn-result-shop') as HTMLButtonElement;
  private btnResultTitle = document.getElementById('btn-result-title') as HTMLButtonElement;

  private activeCategory: ShopCategory = 'paint';
  private selectedItemId: string | null = null;
  private lastShopVm: ShopViewModel | null = null;
  private slowMoShown = false;
  private speedStreaks: SpeedStreak[] = [];

  // 問題の条件（旧サイトのタイトル画面と同じ選び方）
  private subjectFilter: SubjectFilter = 'both';
  private gradeFilter: GradeFilter = 'all';
  private poolCountEl = document.getElementById('pool-count');

  getSubjectFilter(): SubjectFilter {
    return this.subjectFilter;
  }

  getGradeFilter(): GradeFilter {
    return this.gradeFilter;
  }

  updatePoolCount(): void {
    if (!this.poolCountEl) return;
    const n = countRacePool(this.subjectFilter, this.gradeFilter);
    this.poolCountEl.textContent = `この条件のもんだい：${n}もん`;
  }

  onStartClick: () => void = () => {};
  onOpenShopClick: () => void = () => {};
  onShopBackClick: () => void = () => {};
  onShopRaceClick: () => void = () => {};
  onExitRaceClick: () => void = () => {};
  onResultRetryClick: () => void = () => {};
  onResultShopClick: () => void = () => {};
  onResultTitleClick: () => void = () => {};
  onCancelSlowMoClick: () => void = () => {};
  onMuteClick: () => boolean = () => false;
  onFilterChange: () => void = () => {};
  onBuyItem: (item: ShopItem) => void = () => {};
  onEquipItem: (item: ShopItem) => void = () => {};
  onUiClick: () => void = () => {};

  constructor() {
    this.btnStart.addEventListener('click', () => this.onStartClick());
    this.btnOpenShop.addEventListener('click', () => this.onOpenShopClick());
    this.btnShopBack.addEventListener('click', () => this.onShopBackClick());
    this.btnShopRace.addEventListener('click', () => this.onShopRaceClick());
    this.btnExitRace.addEventListener('click', () => this.onExitRaceClick());
    this.btnResultRetry.addEventListener('click', () => this.onResultRetryClick());
    this.btnResultShop.addEventListener('click', () => this.onResultShopClick());
    this.btnResultTitle.addEventListener('click', () => this.onResultTitleClick());
    this.slowmoCancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onCancelSlowMoClick();
    });

    this.btnMute.addEventListener('click', () => {
      const muted = this.onMuteClick();
      this.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.btnBuyItem.addEventListener('click', () => {
      if (!this.selectedItemId || !this.lastShopVm) return;
      const item = SHOP_ITEMS.find((i) => i.id === this.selectedItemId);
      if (!item) return;
      const isOwned = this.lastShopVm.ownedIds.has(item.id);
      if (isOwned) {
        this.onEquipItem(item);
      } else {
        this.onBuyItem(item);
      }
    });

    // 教科・レベル選択（タイトル画面）
    document.querySelectorAll('[data-subject-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.subjectFilter = (btn as HTMLElement).dataset.subjectFilter as SubjectFilter;
        this.setSelectedOption('[data-subject-filter]', this.subjectFilter, 'data-subject-filter');
        this.updatePoolCount();
        this.onFilterChange();
      });
    });
    document.querySelectorAll('[data-grade-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.gradeFilter = (btn as HTMLElement).dataset.gradeFilter as GradeFilter;
        this.setSelectedOption('[data-grade-filter]', this.gradeFilter, 'data-grade-filter');
        this.updatePoolCount();
        this.onFilterChange();
      });
    });
    this.updatePoolCount();

    this.initSpeedStreaks();
    this.resizeSpeedLines();
  }

  private setSelectedOption(selector: string, activeValue: string, attr: string): void {
    document.querySelectorAll(selector).forEach((button) => {
      const active = button.getAttribute(attr) === activeValue;
      button.classList.toggle('selected', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  private initSpeedStreaks(): void {
    const colors = ['#ffffff', '#5ef2ff', '#ffd426'];
    this.speedStreaks = [];
    for (let i = 0; i < 42; i++) {
      this.speedStreaks.push({
        angle: (i / 42) * Math.PI * 2 + (Math.random() - 0.5) * 0.08,
        dist: 0.35 + Math.random() * 0.65,
        len: 0.12 + Math.random() * 0.24,
        speed: 1.4 + Math.random() * 1.4,
        width: 1.5 + Math.random() * 2.8,
        color: colors[i % colors.length],
      });
    }
  }

  resizeSpeedLines(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.speedLinesCanvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    this.speedLinesCanvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    this.speedLinesCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  updateSpeedLines(dt: number, intensity: number, boosting: boolean): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ctx = this.speedLinesCtx;
    ctx.clearRect(0, 0, w, h);

    if (intensity <= 0.04) return;

    const cx = w * 0.5;
    const cy = h * 0.52;
    const maxR = Math.hypot(cx, cy) * 1.15;

    ctx.save();
    ctx.lineCap = 'round';
    const activeCount = boosting ? this.speedStreaks.length : Math.floor(this.speedStreaks.length * 0.55);

    for (let i = 0; i < activeCount; i++) {
      const s = this.speedStreaks[i];
      s.dist += dt * s.speed * (boosting ? 2.8 : 1.35);
      if (s.dist > 1.25) {
        s.dist = 0.28 + Math.random() * 0.22;
        s.angle += (Math.random() - 0.5) * 0.14;
      }

      const innerR = Math.max(maxR * 0.36, s.dist * maxR);
      const outerR = innerR + s.len * maxR * (boosting ? 1.35 : 0.72);
      const cos = Math.cos(s.angle);
      const sin = Math.sin(s.angle);

      ctx.strokeStyle = boosting ? s.color : '#ffffff';
      ctx.globalAlpha = Math.min(0.85, intensity * (boosting ? 0.8 : 0.32));
      ctx.lineWidth = s.width * (boosting ? 1.45 : 0.85);
      ctx.beginPath();
      ctx.moveTo(cx + cos * innerR, cy + sin * innerR);
      ctx.lineTo(cx + cos * outerR, cy + sin * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }

  triggerBoostFlash(): void {
    if (this.boostFlashTimer !== null) {
      window.clearTimeout(this.boostFlashTimer);
    }
    this.boostFlash.classList.add('active');
    this.boostFlashTimer = window.setTimeout(() => {
      this.boostFlash.classList.remove('active');
      this.boostFlashTimer = null;
    }, 240);
  }

  setScreen(screen: ScreenState): void {
    this.titleOverlay.classList.toggle('hidden', screen !== 'title');
    this.uiRoot.classList.toggle('hidden', screen !== 'playing');
    this.shopOverlay.classList.toggle('hidden', screen !== 'shop');
    this.resultOverlay.classList.toggle('hidden', screen !== 'gameover');
    document.body.classList.toggle('shop-open', screen === 'shop');
    if (screen !== 'playing') {
      this.setSlowMoVisual(false);
      this.updateSpeedLines(0, 0, false);
    }
    if (screen === 'title' || screen === 'shop' || screen === 'gameover') {
      this.hideToast();
    }
  }

  hideToast(): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toast.classList.remove('show');
  }

  setTitleStats(coins: number, highScore: number): void {
    this.titleCoins.textContent = `🪙 ${coins} コイン`;
    if (highScore > 0) {
      this.titleRecord.textContent = `🏆 ベストスコア: ${highScore} てん`;
      this.titleRecord.classList.remove('hidden');
    } else {
      this.titleRecord.classList.add('hidden');
    }
  }

  setSlowMoVisual(active: boolean): void {
    if (this.slowMoShown === active) return;
    this.slowMoShown = active;
    this.slowmoVignette.classList.toggle('active', active);
    this.mathBanner.classList.toggle('slowmo-active', active);
    this.slowmoCancelBtn.classList.toggle('hidden', !active);
  }

  updateHud(
    lap: number,
    totalLaps: number,
    coins: number,
    streak: number,
    speedKmh: number,
    boosting = false
  ): void {
    this.hudLap.textContent = `${lap} / ${totalLaps}`;
    this.hudCoins.textContent = String(coins);
    this.hudSpeed.textContent = `${Math.round(speedKmh)} km/h`;
    this.hudSpeedPill.classList.toggle('boosting', boosting);
    if (streak >= 2) {
      this.hudStreakPill.classList.remove('hidden');
      this.hudStreak.textContent = `🔥 ${streak}`;
    } else {
      this.hudStreakPill.classList.add('hidden');
    }
  }

  updateMathBanner(
    problem: MathProblem | null,
    questionNumber: number,
    totalQuestions: number,
    isFinalLap = false
  ): void {
    if (!problem) {
      this.mathOpTag.textContent = isFinalLap ? 'ファイナル！' : 'つぎのラップへ';
      this.mathOpTag.style.background = '#1fd168';
      this.mathGateCount.textContent = isFinalLap ? 'ゴールまで あとすこし！' : 'スタートラインへ！';
      this.mathQuestionText.textContent = isFinalLap ? 'ゴールまで ダッシュ！' : 'つぎのラップへ ダッシュ！';
      (this.mathQuestionText as HTMLElement).style.fontSize = '';
      return;
    }

    const subjectColors: Record<string, string> = {
      '算数': '#1e90ff',
      '国語': '#a855f7',
      '理科': '#14b8a6',
      '社会': '#ff7a18',
    };
    this.mathOpTag.textContent = problem.subject;
    this.mathOpTag.style.background = subjectColors[problem.subject] || '#1e90ff';
    this.mathGateCount.textContent =
      `モンダイ ${questionNumber} / ${totalQuestions}` +
      (problem.topic ? `　${problem.topic}` : '');
    // 問題文は最長24文字あるので、長いものは文字を小さくして折り返す
    const len = problem.displayText.length;
    const banner = this.mathQuestionText as HTMLElement;
    banner.style.fontSize =
      len <= 10 ? '' : len <= 16 ? '26px' : len <= 20 ? '22px' : '19px';
    this.mathQuestionText.textContent = problem.displayText;

    this.mathBanner.classList.remove('pulse');
    void this.mathBanner.offsetWidth;
    this.mathBanner.classList.add('pulse');
    window.setTimeout(() => this.mathBanner.classList.remove('pulse'), 220);
  }

  showToast(mainText: string, subText: string, kind: 'good' | 'bad' | 'info' | 'boost'): void {
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastMain.textContent = mainText;
    this.toastSub.textContent = subText;
    this.toast.className = `show ${kind}`;
    // 不正解のときは解説も出すので、読めるよう長めに表示する
    const duration = kind === 'boost' ? 1350 : kind === 'bad' ? 3000 : 1500;
    this.toastTimer = window.setTimeout(() => {
      this.toast.classList.remove('show');
      this.toastTimer = null;
    }, duration);
  }

  showResults(summary: RaceResultSummary): void {
    this.resultBadge.textContent = summary.isNewHighScore
      ? '🏆 ニューレコード！'
      : `🔥 さいだい ${summary.bestStreak} れんぞくせいかい！`;
    this.resCorrect.textContent = `${summary.correctCount} / ${summary.totalQuestions}`;
    this.resEarned.textContent = `+${summary.coinsEarned} コイン`;
    this.resTotalCoins.textContent = `${summary.totalCoins} コイン`;
    this.resScore.textContent = `${summary.score} てん`;
  }

  openShop(vm: ShopViewModel): void {
    const affordableUnowned = SHOP_ITEMS.find(
      (i) => !vm.ownedIds.has(i.id) && i.price > 0 && i.price <= vm.coins
    );
    if (affordableUnowned) {
      this.activeCategory = affordableUnowned.category;
      this.selectedItemId = affordableUnowned.id;
    } else {
      this.activeCategory = 'paint';
      this.selectedItemId = vm.customization.paintId;
    }
    this.renderShop(vm);
  }

  private isItemEquipped(item: ShopItem, c: CarCustomization): boolean {
    return (
      c.paintId === item.id ||
      c.wingId === item.id ||
      c.exhaustId === item.id ||
      c.tiresId === item.id ||
      c.turboId === item.id ||
      c.roofId === item.id ||
      c.glowId === item.id
    );
  }

  renderShop(vm: ShopViewModel): void {
    this.lastShopVm = vm;
    this.shopCoinsVal.textContent = `${vm.coins} コイン`;

    this.shopTabs.innerHTML = '';
    for (const cat of SHOP_CATEGORIES) {
      const btn = document.createElement('button');
      btn.className = `shop-tab${cat.id === this.activeCategory ? ' active' : ''}`;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        this.onUiClick();
        this.activeCategory = cat.id;
        const firstInCat = SHOP_ITEMS.find((i) => i.category === cat.id);
        this.selectedItemId = firstInCat ? firstInCat.id : null;
        this.renderShop(vm);
      });
      this.shopTabs.appendChild(btn);
    }

    const items = SHOP_ITEMS.filter((i) => i.category === this.activeCategory);
    if (!this.selectedItemId || !items.some((i) => i.id === this.selectedItemId)) {
      this.selectedItemId = items[0]?.id ?? null;
    }

    this.shopItemsEl.innerHTML = '';
    for (const item of items) {
      const isOwned = vm.ownedIds.has(item.id);
      const isEquipped = this.isItemEquipped(item, vm.customization);

      const card = document.createElement('button');
      card.className = `shop-card${this.selectedItemId === item.id ? ' selected' : ''}${isEquipped ? ' equipped' : ''}`;

      const swatchStyle = item.colorHex
        ? `background: ${item.colorHex};`
        : `background: rgba(255,255,255,0.16);`;

      const priceHtml = isEquipped
        ? `<div class="card-price owned">✅ そうびちゅう</div>`
        : isOwned
          ? `<div class="card-price owned">もっている（タップでそうび）</div>`
          : `<div class="card-price">🪙 ${item.price} コイン</div>`;

      card.innerHTML = `
        <div class="card-top">
          <span class="card-swatch" style="${swatchStyle}">${item.icon ?? ''}</span>
          <span class="card-name">${item.name}</span>
        </div>
        <div class="card-perk">${item.perkLabel}</div>
        ${priceHtml}
      `;
      card.addEventListener('click', () => {
        this.onUiClick();
        this.selectedItemId = item.id;
        this.renderShop(vm);
      });
      this.shopItemsEl.appendChild(card);
    }

    const sel = items.find((i) => i.id === this.selectedItemId) ?? null;
    if (!sel) {
      this.shopCalcFormula.className = 'calc-formula';
      this.shopCalcFormula.textContent = 'ほしい パーツを えらんでね！';
      this.btnBuyItem.disabled = true;
      this.btnBuyItem.textContent = 'かう！';
      return;
    }

    const isOwned = vm.ownedIds.has(sel.id);
    const isEquipped = this.isItemEquipped(sel, vm.customization);

    if (isOwned) {
      this.shopCalcFormula.className = 'calc-formula';
      this.shopCalcFormula.textContent = isEquipped
        ? `「${sel.name}」は いま そうびちゅうだよ！`
        : `もっている「${sel.name}」に つけかえられるよ！`;
      this.btnBuyItem.disabled = isEquipped;
      this.btnBuyItem.textContent = isEquipped ? 'そうびちゅう' : 'そうびする！';
    } else if (vm.coins >= sel.price) {
      const rem = vm.coins - sel.price;
      this.shopCalcFormula.className = 'calc-formula';
      this.shopCalcFormula.textContent = `${vm.coins} − ${sel.price} ＝ のこり ${rem} コイン`;
      this.btnBuyItem.disabled = false;
      this.btnBuyItem.textContent = `🛒 ${sel.price} コインで かう！`;
    } else {
      const need = sel.price - vm.coins;
      this.shopCalcFormula.className = 'calc-formula short';
      this.shopCalcFormula.textContent = `あと ${need} コイン たりないよ！（${sel.price} − ${vm.coins} ＝ ${need}）`;
      this.btnBuyItem.disabled = true;
      this.btnBuyItem.textContent = 'コインが たりないよ';
    }
  }
}
