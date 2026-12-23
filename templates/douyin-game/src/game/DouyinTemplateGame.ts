import { Container, Graphics, Text, type Application } from 'pixi.js';
import { createGameHost, type GameHost } from '@game-kit/core';
import { AUDIO_SERVICE, createAudioPlugin, type AudioEngine } from '@game-kit/plugin-audio';
import {
  DOUYIN_SERVICE,
  createDouyinPlugin,
  createDouyinStorage,
  type DouyinService,
} from '@game-kit/plugin-douyin';
import { applyDouyinAction, type DouyinGameAction } from '../core/actions';
import { createDouyinSaveStore, createInitialDouyinState, type DouyinGameState } from '../core/state';
import { DOUYIN_GAME_CONFIG } from '../gameConfig';

interface StageButton {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bg: Graphics;
  readonly label: Text;
  readonly onTap: () => void;
}

export class DouyinTemplateGame {
  public static readonly DESIGN_W = DOUYIN_GAME_CONFIG.designWidth;
  public static readonly DESIGN_H = DOUYIN_GAME_CONFIG.designHeight;

  private readonly app: Application;
  private readonly root = new Container();
  private readonly buttons: StageButton[] = [];
  private readonly titleText: Text;
  private readonly statsText: Text;
  private readonly statusText: Text;

  private host: GameHost | null = null;
  private douyin: DouyinService | null = null;
  private audio: AudioEngine | null = null;
  private saveStore = createDouyinSaveStore({ key: DOUYIN_GAME_CONFIG.saveKey });
  private state: DouyinGameState = createInitialDouyinState();
  private slotReady = false;
  private unsaved = false;
  private runToken = 'run_1';
  private statusMessage = '点击「出击」开始回合，体验存档、音效与抖音能力。';
  private unsubOnShow: (() => void) | null = null;

  constructor(app: Application) {
    this.app = app;
    this.app.stage.addChild(this.root);

    const panel = new Graphics();
    panel.roundRect(24, 24, DouyinTemplateGame.DESIGN_W - 48, DouyinTemplateGame.DESIGN_H - 48, 24);
    panel.fill({ color: 0x151e30 });
    panel.stroke({ width: 2, color: 0x2c3f63 });
    this.root.addChild(panel);

    this.titleText = new Text({
      text: 'GAME-KIT 抖音小游戏模板',
      style: {
        fill: 0xf0f6ff,
        fontSize: 30,
        fontWeight: 'bold',
        fontFamily: 'sans-serif',
      },
    });
    this.titleText.anchor.set(0.5, 0);
    this.titleText.position.set(DouyinTemplateGame.DESIGN_W / 2, 64);
    this.root.addChild(this.titleText);

    this.statsText = new Text({
      text: '',
      style: {
        fill: 0x8fd3ff,
        fontSize: 22,
        lineHeight: 34,
        align: 'center',
        fontFamily: 'sans-serif',
      },
    });
    this.statsText.anchor.set(0.5, 0);
    this.statsText.position.set(DouyinTemplateGame.DESIGN_W / 2, 136);
    this.root.addChild(this.statsText);

    this.statusText = new Text({
      text: this.statusMessage,
      style: {
        fill: 0xc8d6eb,
        fontSize: 18,
        wordWrap: true,
        wordWrapWidth: 440,
        align: 'center',
        fontFamily: 'sans-serif',
      },
    });
    this.statusText.anchor.set(0.5, 0);
    this.statusText.position.set(DouyinTemplateGame.DESIGN_W / 2, 290);
    this.root.addChild(this.statusText);

    this.addButton('play', 70, 410, 400, 72, 0x2d7ef7, '🎲 出击（消耗 1 体力）', () => {
      this.dispatch({ type: 'play_round' });
    });
    this.addButton('ad', 70, 502, 400, 62, 0x2e8b57, '🎬 激励视频（+3 体力）', () => {
      void this.handleRewardedAd();
    });
    this.addButton('sidebar', 70, 582, 400, 62, 0x6c4ed9, '📌 侧边栏复访领奖', () => {
      void this.handleSidebarAction();
    });
    this.addButton('rank', 70, 662, 190, 62, 0x304769, '🏆 排行榜', () => {
      void this.handleShowRank();
    });
    this.addButton('share', 280, 662, 190, 62, 0x304769, '📹 录屏/分享', () => {
      void this.handleRecordOrShare();
    });
    this.addButton('reset', 70, 744, 400, 56, 0x3b2c3b, '↺ 重开本局', () => {
      this.runToken = `run_${Date.now()}`;
      this.dispatch({ type: 'reset_run', seed: (this.state.seed + 17) >>> 0 });
      this.setStatus('已开启新对局。');
    });

    this.render();
  }

  public async start(): Promise<void> {
    const storage = createDouyinStorage({ prefix: DOUYIN_GAME_CONFIG.storagePrefix });
    this.saveStore = createDouyinSaveStore({
      key: DOUYIN_GAME_CONFIG.saveKey,
      getStorage: () => storage,
    });

    const host = createGameHost({
      appId: DOUYIN_GAME_CONFIG.appId,
      storage,
    })
      .use(
        createDouyinPlugin({
          rewardedAdUnitId: DOUYIN_GAME_CONFIG.rewardedAdUnitId,
          storagePrefix: DOUYIN_GAME_CONFIG.storagePrefix,
          share: DOUYIN_GAME_CONFIG.share,
        }),
      )
      .use(
        createAudioPlugin({
          assets: { click: '', win: '' },
          synthSfx: (key, synth) => {
            if (key === 'win') {
              synth.tone(0, 520, 880, 0.14, 'triangle', 0.14);
            } else {
              synth.tone(0, 420, 560, 0.06, 'sine', 0.1);
            }
          },
        }),
      );

    await host.start();
    this.host = host;
    this.douyin = host.require(DOUYIN_SERVICE);
    this.audio = host.require(AUDIO_SERVICE);

    this.restoreSlot();

    this.unsubOnShow = this.douyin.onShow(() => {
      if (!this.slotReady && !this.restoreSlot()) return;
      if (this.douyin?.isSidebarReturn() && !this.state.sidebarRewardClaimed) {
        this.dispatch({ type: 'claim_sidebar_reward' });
        this.setStatus('侧边栏复访成功：奖励 +200 分、+2 体力！');
      }
    });

    this.render();
  }

  private restoreSlot(): boolean {
    const loaded = this.saveStore.load();
    if (loaded.state) {
      this.state = loaded.state;
      this.setStatus('已恢复上次存档。');
    } else if (loaded.status === 'empty') {
      this.unsaved = !this.saveStore.save(this.state);
      this.setStatus('点击「出击」开始回合。');
    } else {
      this.setStatus('无法读取存档，已暂停写入。点击重试。');
      return false;
    }
    this.slotReady = true;
    return true;
  }

  public handlePointerDown(x: number, y: number): void {
    if (!this.slotReady) {
      this.restoreSlot();
      return;
    }
    this.audio?.unlockFromGesture();
    for (const btn of this.buttons) {
      if (x >= btn.x && x <= btn.x + btn.w && y >= btn.y && y <= btn.y + btn.h) {
        this.audio?.playSfx('click');
        this.douyin?.vibrate('light');
        btn.onTap();
        return;
      }
    }
  }

  public handlePointerMove(_x: number, _y: number): void {
    // Reserved for drag interactions
  }

  public handlePointerUp(): void {
    // Reserved for release interactions
  }

  public getState(): DouyinGameState {
    return this.state;
  }

  public async dispose(): Promise<void> {
    this.unsubOnShow?.();
    this.unsubOnShow = null;
    await this.host?.dispose();
    this.host = null;
  }

  private addButton(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    text: string,
    onTap: () => void,
  ): void {
    const bg = new Graphics();
    bg.roundRect(x, y, w, h, 14);
    bg.fill({ color });
    bg.stroke({ width: 2, color: 0xffffff, alpha: 0.16 });
    this.root.addChild(bg);

    const label = new Text({
      text,
      style: {
        fill: 0xffffff,
        fontSize: 22,
        fontWeight: 'bold',
        fontFamily: 'sans-serif',
      },
    });
    label.anchor.set(0.5, 0.5);
    label.position.set(x + w / 2, y + h / 2);
    this.root.addChild(label);

    this.buttons.push({ id, x, y, w, h, bg, label, onTap });
  }

  private dispatch(action: DouyinGameAction): void {
    const outcome = applyDouyinAction(this.state, action);
    if (!outcome.changed) {
      if (action.type === 'play_round') {
        this.setStatus('体力不足，可点击「激励视频」或「侧边栏复访」补充。');
      }
      return;
    }
    this.state = outcome.state;
    this.unsaved = !this.saveStore.save(this.state);
    if (outcome.deltaScore > 0) {
      this.audio?.playSfx('win');
      this.setStatus(`掷出 ${this.state.lastRoll ?? '-'} 点，获得 +${outcome.deltaScore} 分！`);
      void this.douyin?.reportRankScore(DOUYIN_GAME_CONFIG.rankZoneId, this.state.bestScore, this.runToken);
    }
    this.render();
  }

  private async handleRewardedAd(): Promise<void> {
    if (!this.douyin) return;
    const res = await this.douyin.showRewardedVideoAd('energy');
    if (res.rewarded) {
      this.dispatch({ type: 'grant_ad_energy', amount: 3 });
      this.setStatus('激励奖励已到账：+3 体力！');
    } else {
      this.setStatus(res.message);
    }
  }

  private async handleSidebarAction(): Promise<void> {
    if (!this.douyin) return;
    if (this.douyin.isSidebarReturn()) {
      this.dispatch({ type: 'claim_sidebar_reward' });
      this.setStatus('侧边栏复访奖励已领取！');
      return;
    }
    const available = await this.douyin.checkSidebarAvailable();
    if (!available) {
      this.setStatus('当前宿主暂不支持侧边栏复访。');
      return;
    }
    const nav = await this.douyin.navigateToSidebar();
    this.setStatus(nav.message);
  }

  private async handleShowRank(): Promise<void> {
    if (!this.douyin) return;
    const res = await this.douyin.showImRankList({
      zoneId: DOUYIN_GAME_CONFIG.rankZoneId,
      rankTitle: '最高分排行',
      suffix: '分',
    });
    this.setStatus(res.message);
  }

  private async handleRecordOrShare(): Promise<void> {
    if (!this.douyin) return;
    const res = await this.douyin.toggleRecordOrShare();
    this.setStatus(res.message);
  }

  private setStatus(msg: string): void {
    this.statusMessage = msg;
    this.render();
  }

  private render(): void {
    this.statsText.text = [
      `回合：${this.state.round}    体力：${this.state.energy}`,
      `当前分：${this.state.score}    最高分：${this.state.bestScore}`,
      `上次点数：${this.state.lastRoll ?? '-'}`,
    ].join('\n');
    this.statusText.text = this.unsaved ? '保存失败，进度仅保留在本次运行中。' : this.statusMessage;
  }
}
