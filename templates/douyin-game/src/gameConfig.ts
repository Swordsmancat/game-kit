export const DOUYIN_GAME_CONFIG = {
  appId: 'com.gamekit.douyin-template',
  designWidth: 540,
  designHeight: 960,
  backgroundColor: 0x0d1320,
  storagePrefix: 'gk_douyin_',
  saveKey: 'run_state_v1',
  rankZoneId: 'default',
  /** Fill with your Douyin Traffic Master rewarded video adUnitId when enabled. */
  rewardedAdUnitId: '',
  share: {
    menuTitle: '一起来挑战最高分！',
    menuQuery: 'source=menu_share',
    activeTitle: '我刚刷新了最高分，来试试！',
    activeQuery: 'source=active_share',
    videoTitle: '高光操作录屏分享！',
    templateId: '',
  },
} as const;
