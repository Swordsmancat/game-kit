import { readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export function render(out, dirs, runs, report) {
  const panels = runs.map(({ game, source, recordedAt, start, replay, timeline, audio, warnings, frames, reconstructed }, i) => {
    const path = join(dirs[i], 'play.webm');
    const local = relative(out, path);
    const src = isAbsolute(local) ? pathToFileURL(path).href : local.split(sep).map(encodeURIComponent).join('/');
    const events = [];
    for (const input of timeline.inputs) {
      const { type, target, code, x, y, ms } = input;
      if ((type === 'focus' || type === 'blur') && !input.window) continue;
      if (type === 'pointermove' && !input.step) continue;
      const xy = x === undefined ? '' : ` (${Math.round(x)}, ${Math.round(y)})`;
      const pointer = input.pointerType && `${input.pointerType} #${input.pointerId} buttons=${input.buttons}`;
      const plan = timeline.schedule?.[input.step - 1];
      const timing = plan ? ` · 脚本 #${plan.step} 计划 ${plan.plannedMs}ms` : '';
      events.push({ ms, text: [type, code, input.repeat && 'repeat', pointer, target].filter(Boolean).join(' ') + xy + timing });
    }
    let index = start.steps.length;
    for (const { ms, throughStep } of timeline.observations) {
      while (index < throughStep) {
        const action = replay.steps[index++].input;
        events.push({ ms, step: index, text: JSON.stringify(action) });
      }
    }
    events.sort((a, b) => a.ms - b.ms);
    return { game, source, recordedAt, src, events, frames, reconstructed, audio, warnings, device: timeline.device,
      peak: timeline.peak, audioPeaks: timeline.audioPeaks, scene: start.sceneId, seed: start.seed,
      version: [start.gameVersion, start.contentVersion, start.configHash].join(' / '), origin: start.origin, prefix: start.steps.length };
  });
  const template = readFileSync(join(import.meta.dirname, 'review.html'), 'utf8');
  const file = join(out, 'index.html');
  const data = JSON.stringify({ panels, report }).replaceAll('<', '\\u003c');
  writeFileSync(file, template.replace('/*PANELS*/', () => data), { flag: 'wx' });
  return file;
}
