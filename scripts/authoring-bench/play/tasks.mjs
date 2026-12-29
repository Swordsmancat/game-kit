import { join } from 'node:path';
import { baseline, changedFiles, fingerprint, snapshot } from '../projects.mjs';

const css = 'src/style.css';
export const tasks = {
  occlusion: {
    allowed: [css],
    prompt: '对照随题实机截图，在守潮灯塔副本修复窄屏与矮横屏的武器遮挡。320–820 像素宽的竖屏、至少 640×360 的横屏和桌面均应在首屏完整显示战报、状态、武器图标和名称、效果和攻击力。战报不得与武器相叠，不能靠隐藏、缩小到不可读或点击穿透。四件武器解锁后要能点选并生效，保留原来的锁定条件、三路开火、重来和宽屏可用性。只改 src/style.css。',
  },
  combat: {
    allowed: ['index.html', 'src/**', 'tsconfig.core.json'],
    prompt: '从空白 index.html 制作一场原创的镜面战斗，电脑与手机竖屏均能直接点击。画面要交代目标、七次来袭和两招的代价。敌人按 2、3、1、2、3、1、3 发光。我方初始生命 6、敌人 15、镜中储光 0。纳光吸收本次光力，最多储存 4，溢出的每点扣我方 1 命。回照用全部储光乘本次光力先攻击，清空储光。若未击杀，再承受本次全部光力。生命最低为 0。击杀即胜，否则我方归零或第七次结束即败。空镜禁用回照，结束禁用两招，随时能重来。使用原生按钮 #catch 纳光、#reflect 回照、#reset 重来。#hp、#boss、#charge、#turn（已行动数，从 0 开始）、#power（本次来袭，结束为 0）各显示纯数字，#status 只显示“战斗”“胜利”或“失败”。UI 调用无 DOM 的 src/core/combat.mjs，导出 start() 和 act(state, action)，action 用 catch 或 reflect，返回含 hp、boss、charge、turn、status 的纯数据，不改入参。禁用操作保持状态不变。只用本地文件。',
  },
};

// The shipped desktop and compact layouts are the control. Reproduce a floating
// battle report regression on the copy only, with its own stacking context.
export function startingPoint(task) {
  if (task === 'combat') {
    const files = new Map([['index.html', Buffer.from(`<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<main></main>
</html>\n`)]]);
    return { files, id: fingerprint(files) };
  }
  const { files } = baseline('ui');
  const original = files.get(css);
  const styles = original.toString();
  const anchor = '.report { text-align:center; gap:2px }';
  if (!styles.includes(anchor)) throw new Error('Beacon compact layout changed, review the occlusion fixture');
  files.set(css, Buffer.from(styles.replace(anchor, `.report {
    position:absolute; z-index:1; inset:0 0 auto; min-height:68px;
    background:var(--gk-ui-surface); text-align:center; align-content:center; gap:2px
  }`) + `
@media (max-height:579px) and (min-width:540px) {
  .report {
    position:absolute; z-index:1; inset:50% 0 auto; transform:translateY(-50%);
    background:var(--gk-ui-surface); min-height:120px; align-content:center
  }
}
`));
  return { files, id: fingerprint(files), original };
}

export function referenceFiles(task, base) {
  if (task === 'combat') return snapshot(join(import.meta.dirname, 'combat'));
  return new Map(base.files).set(css, base.original);
}

export function scope(task, base, files) {
  const changed = changedFiles(base.files, files);
  const outside = changed.filter(name => !tasks[task].allowed.includes(name) && !(task === 'combat' && name.startsWith('src/')));
  const required = task === 'combat' ? ['index.html', 'src/core/combat.mjs'] : [css];
  const missing = required.filter(name => !changed.includes(name) || !files.get(name)?.length);
  return { ok: !outside.length && !missing.length, changed, outside, missing };
}
