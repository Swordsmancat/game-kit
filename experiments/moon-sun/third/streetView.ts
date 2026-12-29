import { choices, divider, el, pressed } from './controls';

const captions = {
  day: '白天　沿着石板路，左边是书店，右边是钟表铺。',
  dusk: '黄昏　看屋檐下和门廊外的明暗交界。',
  open: '两店营业　顺着灯光找两家店的入口。',
  closed: '钟表铺打烊　左边的书店还亮着灯。',
  pane: '橱窗改色　只把中间一扇换成薄荷青。',
  diff: '改动范围　标出与营业夜景不同的像素。',
  receivers: '门廊受光　看柱子与招牌如何遮住部分灯光。',
};
type State = keyof typeof captions;

export function street() {
  const stage = el('art');
  const original = el<HTMLImageElement>('original');
  const image = el<HTMLImageElement>('streetPic');
  const marks = el<HTMLImageElement>('marks');
  const compare = el<HTMLButtonElement>('compare');
  const split = divider(stage);
  let state: State = 'closed', ppm = 16, comparing = false, native = false;
  let scale = 1, x = .5, y = .5;
  let off = 0;
  const switches = document.querySelectorAll<HTMLButtonElement>('[data-bay]');
  const unlit = () => state === 'open' ? off : state === 'day' || state === 'closed' ? 7 : 0;
  for (const button of switches) button.onclick = () => {
    off = unlit();
    state = 'open';
    off ^= Number(button.dataset.bay);
    if (!off) comparing = false;
    update();
  };
  const pickState = choices('state', value => {
    state = value as State;
    off = 0;
    comparing = false;
    update();
  });
  const density = choices('ppm', value => { ppm = Number(value); update(); });
  let last: State = state;
  el('receivers').onclick = () => {
    if (state === 'receivers') state = last;
    else { last = state; state = 'receivers'; }
    comparing = false;
    update();
  };
  function viewport(zoom: number, cx = .5, cy = .5) {
    scale = zoom;
    const edge = .5 / scale;
    x = Math.max(edge, Math.min(1 - edge, cx));
    y = Math.max(edge, Math.min(1 - edge, cy));
    stage.style.setProperty('--scale', String(scale));
    stage.style.setProperty('--dx', `${(.5 - x*scale)*100}%`);
    stage.style.setProperty('--dy', `${(.5 - y*scale)*100}%`);
    stage.classList.toggle('zoom', scale > 1);
    pressed(el('detail'), scale > 1);
    el('detail').textContent = scale > 1 ? '返回全图' : '放大橱窗';
  }
  function update() {
    const path = (name: State) => `street/${name}-${ppm}.png`;
    const overlay = state === 'receivers';
    const diff = state === 'diff' || overlay;
    pressed(el('receivers'),overlay);
    el('legend').hidden = !overlay;
    const custom = state === 'open' && off !== 0;
    const url = custom ? `street/windows-${off}-${ppm}.png` : path(diff ? 'open' : state);
    for (const button of switches) {
      pressed(button,!(unlit() & Number(button.dataset.bay)));
    }
    el('lampHint').textContent = state==='open' ? '逐扇开关，门灯保持亮起。' : '点选橱窗进入营业夜景，门灯亮起。';
    if (image.getAttribute('src') !== url) image.src = url;
    if (original.getAttribute('src') !== path('open')) original.src = path('open');
    if (diff) marks.src = path(state);
    marks.hidden = !diff;
    stage.classList.toggle('changes', diff);
    stage.style.setProperty('--native', `${44*ppm}px`);
    stage.classList.toggle('native', native);
    pickState(state);
    density(String(ppm));
    pressed(el('fit'), native);
    el('fit').textContent = native ? '适应画幅' : '原尺寸';
    el('caption').textContent = custom ? '钟表铺还在营业　仅关闭选定橱窗的灯。' : captions[state];
    compare.hidden = state === 'open' && !custom;
    pressed(compare, comparing);
    compare.textContent = comparing ? '结束对照' : '与营业时对照';
    split.show(comparing);
    el('streetHint').textContent = comparing ? '左侧为两店营业，右侧为当前画面。拖动分界线对照。' :
      '点图放大，再点还原。放大后可拖动，换稿时保留同一位置。';
    el('size').textContent = `B　/　${44*ppm} × ${24.75*ppm} px`;
    el<HTMLAnchorElement>('raw').href = diff ? path(state) : url;
    el('raw').textContent = overlay ? '透明受光图' : diff ? '透明差分图' : '当前原图';
  }
  compare.onclick = () => {
    comparing = !comparing;
    if (comparing) split.set(50);
    update();
  };
  el('fit').onclick = () => { native = !native; viewport(1); update(); };
  el('detail').onclick = () => viewport(scale > 1 ? 1 : 3, 450/704, 212/396);
  let fromX = 0, fromY = 0, initialX = 0, initialY = 0;
  stage.onpointerdown = e => {
    if (!e.isPrimary) return;
    stage.setPointerCapture(e.pointerId);
    fromX = e.clientX; fromY = e.clientY;
    initialX = x; initialY = y;
    if (comparing) split.at(e.clientX);
  };
  stage.onpointermove = e => {
    if (!stage.hasPointerCapture(e.pointerId)) return;
    if (comparing) split.at(e.clientX);
    else if (scale > 1) viewport(scale, initialX + (fromX-e.clientX)/stage.clientWidth/scale,
      initialY + (fromY-e.clientY)/stage.clientHeight/scale);
  };
  stage.onpointerup = e => {
    if (comparing || !stage.hasPointerCapture(e.pointerId) || Math.hypot(fromX-e.clientX, fromY-e.clientY)>5) return;
    const box = stage.getBoundingClientRect();
    viewport(scale > 1 ? 1 : 3, (fromX-box.left)/box.width, (fromY-box.top)/box.height);
  };
  stage.onkeydown = e => {
    if (e.target !== stage) return;
    if (e.key === 'Enter') el('detail').click();
    else if (e.key === 'Escape') { if (comparing) compare.click(); else viewport(1); }
    else if (scale > 1 && e.key.startsWith('Arrow')) {
      e.preventDefault();
      viewport(scale, x+.06*(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')),
        y+.06*(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')));
    }
  };
  viewport(1);
  update();
}
