import { gallery } from './gallery';
import { cues, fps, frames, openRiver } from './river/scene';

gallery({
  cues, fps, frames, open:openRiver,
  live:{folder:'river',compare:'first',filename:'bridge',tip:'拖动转镜，滚轮缩放。桥灯开关不影响游侠的提灯。'},
  plate:{
    folder:'canal',compare:'first',
    notes:{
      sun:'晴日　看桥脚的深浅水色，石板路没有积水。',
      rain:'阴雨　看落雨留下的水纹和桥身下的暗面。',
      after:'雨后　檐下仍干，露天石板上留下几处碎光。',
      night:'雨夜　对照熄灯或干石板，分开看河里的灯影和路面的反光。',
    },
    spots:{quay:[607,313],bridge:[251,346],glints:[455,378],porch:[461,243]},
  },
});
