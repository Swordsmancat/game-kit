import { readJson } from './evidence.mjs';

const text = value => typeof value === 'string' && value.length > 0;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const only = (value, keys) => object(value) && Object.keys(value).every(key => keys.includes(key));

function loadScript(file, game) {
  if (game === 'p1-2d-outpost' && ['merchant', 'engineer'].includes(file)) {
    const second = file === 'merchant' ? 'buy-relic-compass' : 'fortify';
    return [`open-${file}`, second, 'settle'].map(button => ({ waitMs: 480, click: `btn-${button}` }));
  }
  return readJson(file);
}

export function recordingOptions({ auto, game, viewport, dpr, touch }) {
  const data = auto && loadScript(auto, game);
  const script = Array.isArray(data) ? data : data?.script;
  if (auto && (!Array.isArray(script) || !script.length)) throw new Error('自动操作需要非空数组');
  const saved = data?.device;
  const size = viewport ?? (saved ? `${saved.viewport.width}x${saved.viewport.height}` : '1280x720');
  if (!/^\d+x\d+$/.test(size)) throw new Error('--viewport 需要 宽x高，例如 1280x720');
  const [width, height] = size.split('x').map(Number);
  const deviceScaleFactor = Number(dpr ?? saved?.devicePixelRatio ?? 1);
  if (!(deviceScaleFactor > 0 && deviceScaleFactor <= 4) || !width || !height || Math.max(width, height) * deviceScaleFactor > 8192) {
    throw new Error('视口宽高必须为正，每边至多 8192 物理像素，--dpr 需大于 0 且不超过 4');
  }
  const pageOptions = { viewport: { width, height }, deviceScaleFactor, hasTouch: touch ?? saved?.touchEmulated ?? false };
  if (script) validateScript(script, pageOptions);
  return { script, pageOptions, expect: data?.expect };
}

function validateScript(script, options) {
  const { width, height } = options.viewport;
  const inside = ({ x, y }) => Number.isFinite(x) && x >= 0 && x < width && Number.isFinite(y) && y >= 0 && y < height;
  let total = 0, button, contacts, blurred = false;
  const marks = new Set();
  for (const [i, step] of script.entries()) {
    const fail = message => { throw new Error(`自动操作 #${i + 1} ${message}`); };
    if (!object(step)) fail('需要操作对象');
    const { waitMs, offsetMs = 0, when, ...commands } = step;
    const [key] = Object.keys(commands);
    const value = commands[key];
    if (Object.keys(commands).length !== 1) fail('每步需要一个操作');
    if (!Number.isSafeInteger(waitMs) || waitMs < 0 || !Number.isSafeInteger(offsetMs) || waitMs + offsetMs < 0) {
      fail('需要非负整数 waitMs，整数 offsetMs 调整后的等待不得小于 0');
    }
    if (when !== undefined && (!only(when, ['testId', 'text', 'timeoutMs']) || !text(when.testId) ||
        !Number.isSafeInteger(when.timeoutMs) || when.timeoutMs <= 0 || (when.text !== undefined && !text(when.text)))) {
      fail('when 需要 testId、正整数 timeoutMs 和可选的 text');
    }
    total += waitMs + offsetMs + (when?.timeoutMs ?? 0);
    if (total > 60_000) fail('累计等待与条件超时不超过 60 秒');
    if (blurred && (key !== 'focus' || when)) fail('失焦后需要先 focus');
    switch (key) {
      case 'mark':
        if (!when || !text(value) || marks.has(value)) fail('mark 需要唯一名称与可见条件 when');
        marks.add(value);
        break;
      case 'click': case 'press': case 'down': case 'up':
        if (!text(value)) fail(`${key} 需要非空字符串`);
        if (key === 'click' && button) fail('拖动时不能 click');
        break;
      case 'move':
        if (!only(value, ['x', 'y']) || !inside(value)) fail('move 需要视口内的 x、y');
        break;
      case 'mouseDown': case 'mouseUp':
        if (!['left', 'middle', 'right'].includes(value) || (key === 'mouseDown' ? Boolean(button) : button !== value)) {
          fail(`${key} 鼠标按钮无效或与按住状态不符`);
        }
        button = key === 'mouseDown' ? value : undefined;
        break;
      case 'touchStart': case 'touchMove': {
        if (!Array.isArray(value) || !value.length || value.length > 10 || !value.every(point =>
          only(point, ['id', 'x', 'y']) && inside(point) && Number.isInteger(point.id) && point.id >= 0 && point.id < 2 ** 31)) {
          fail(`${key} 需要 1 至 10 个带整数 id 和视口内 x、y 的触点`);
        }
        const ids = new Set(value.map(point => point.id));
        if (ids.size !== value.length || (key === 'touchStart' ? contacts :
          contacts?.size !== ids.size || value.some(point => !contacts.has(point.id)))) fail(`${key} 触点 id 重复或与当前手势不符`);
        contacts = ids;
        options.hasTouch = true;
        break;
      }
      case 'touchEnd': case 'touchCancel':
        if (value !== true || !contacts) fail(`${key} 需要已按下的触点和 true`);
        contacts = undefined;
        break;
      case 'blur': case 'focus': case 'reset':
        if (value !== true || (key === 'focus' && !blurred)) fail(`${key} 参数或焦点状态错误`);
        blurred = key === 'blur';
        if (!blurred) button = contacts = undefined;
        break;
      default: fail(`未知操作 ${key}`);
    }
  }
  if (blurred) throw new Error(`自动操作 #${script.length} 失焦后需要 focus`);
}

export async function runScript(page, session, script, errors) {
  const keys = new Set();
  let button, touching = false, background;
  const touch = (type, touchPoints = []) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  async function reset() {
    if (touching) await touch('touchCancel');
    if (button) await page.mouse.up({ button });
    for (const key of keys) await page.keyboard.up(key);
    touching = false;
    button = undefined;
    keys.clear();
  }
  for (const [index, step] of script.entries()) {
    const { waitMs, offsetMs, when, ...commands } = step;
    const [key] = Object.keys(commands);
    const value = commands[key];
    const number = index + 1;
    try {
      await page.evaluate(args => window.playEvidence.arm(args), { number, waitMs, offsetMs, when, mark: step.mark });
      switch (key) {
        case 'mark': break;
        case 'click': await page.getByTestId(value).click(); break;
        case 'press': await page.keyboard.press(value); keys.delete(value); break;
        case 'down': await page.keyboard.down(value); keys.add(value); break;
        case 'up': await page.keyboard.up(value); keys.delete(value); break;
        case 'move': await page.mouse.move(value.x, value.y); break;
        case 'mouseDown': await page.mouse.down({ button: value }); button = value; break;
        case 'mouseUp': await page.mouse.up({ button: value }); button = undefined; break;
        case 'touchStart': case 'touchMove': await touch(key, value); touching = true; break;
        case 'touchEnd': case 'touchCancel': await touch(key); touching = false; break;
        case 'reset': await reset(); break;
        case 'blur':
          background = await page.context().newPage();
          await background.bringToFront();
          await page.waitForFunction(() => !document.hasFocus(), null, { polling: 25 });
          break;
        case 'focus':
          await page.bringToFront();
          await page.waitForFunction(() => document.hasFocus());
          await background.close();
          await reset();
          break;
      }
      await page.evaluate(() => window.playEvidence.complete());
    } catch (error) {
      // Browser exceptions can include request URLs and page content. The step and condition are in the script.
      const reason = when && error.message.includes('when 超时') ? 'when 超时' : '浏览器操作失败';
      const message = `自动操作 #${number} ${key} 失败，${reason}`;
      errors.push(message);
      await page.evaluate(message => window.playEvidence.complete(message), message);
      break;
    }
  }
}
