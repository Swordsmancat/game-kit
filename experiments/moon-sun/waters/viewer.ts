import { gallery } from '../fourth/gallery';
import { cues, fps, frames, openPond } from './pond/scene';

gallery({
  cues, fps, frames, open:openPond,
  live:{folder:'pond', compare:'low', filename:'pond',tip:'拖动转镜，滚轮缩放。关掉岸灯，游侠手中的灯仍亮着。'},
  plate:{
    folder:'court',compare:'moved',
    notes:{
      sun:'晴日　水浅处能看见池底。点图放大，拖动看回廊投影。',
      rain:'阴雨　雨圈打散倒影，沿池边看明暗变化。',
      after:'雨后　看窗影与石板上的积水，再看檐下的干石。',
      night:'雨夜　点「移灯到墙后」，看左庭的灯影。右边的灯留在原位。',
    },
    spots:{window:[402,407],lamp:[148,277],eaves:[599,211],stone:[463,320]},
  },
});
