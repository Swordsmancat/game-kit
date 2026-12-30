// A single clock and surface buffer serve every combination. Each feature has
// one bit in the same uniform, so a comparison never needs a shader recompile.
export const mask = { value: 31 };
export const effects = [
  ['clusters','像素簇','归并同一表面的相近颜色，保留细枝和高光'],
  ['water','横向水纹','水波锚定池面，横向打断灯影'],
  ['palette','材质色阶','叶、草、石、铜分别选择受光颜色'],
  ['canopy','叶簇法线','同一枝叶团共享受光方向'],
  ['ink','选择性描边','分开游侠、石岸和水面的前后轮廓'],
] as const;

// Fail loudly if the reference GLSL no longer contains the intended stage.
export function splice(source:string, anchor:string, replacement:string) {
  const start = source.indexOf(anchor);
  if (start < 0 || start !== source.lastIndexOf(anchor)) throw new Error(`找不到唯一的绘制位置 ${anchor}`);
  return source.slice(0,start) + replacement + source.slice(start + anchor.length);
}
