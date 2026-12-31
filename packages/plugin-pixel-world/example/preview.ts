import { ember, previewScene } from './previewLook';

const select = document.querySelector<HTMLSelectElement>('#style')!;
const variant = document.querySelector<HTMLButtonElement>('#ember')!;
const pond = previewScene === 'pond';
select.value = previewScene;
select.onchange = () => {
  const url = new URL(location.href);
  url.searchParams.delete('route');
  if (variant.ariaPressed==='true') url.searchParams.set('look','ember');
  else url.searchParams.delete('look');
  if (select.value === 'classic') {
    url.searchParams.delete('style');
    url.searchParams.delete('look');
  } else url.searchParams.set('style', select.value);
  location.assign(url);
};
variant.setAttribute('aria-pressed', String(ember));
if (previewScene==='classic') variant.onclick = () => {
  const url = new URL(location.href);
  url.searchParams.set('look', 'ember');
  url.searchParams.set('style', 'passage');
  location.assign(url);
};
function show(id: string, visible: boolean) {
  document.getElementById(id)!.hidden = !visible;
}
show('meadow', location.protocol !== 'file:');
show('shallows', location.protocol !== 'file:');
show('directed', previewScene === 'passage');
if (pond) {
  document.body.classList.add('pond');
  document.title = '森林池塘 · 高清像素世界';
  document.querySelector('h1')!.textContent='森林池塘';
  document.querySelector('small')!.textContent='PIXEL WORLD';
  for (const id of ['cutout','wideRing','swing','brush','undo']) show(id, false);
  for (const id of ['passage','pondTools','pondRoute','paints','sound','glints']) show(id, true);
  document.getElementById('keys')!.textContent = 'R 换分辨率　拖动转镜　滚轮缩放　点灯芯选灯';
  document.getElementById('hint')!.textContent = 'WASD 接管　Q / E 转向';
  document.getElementById('scene')!.setAttribute('aria-label','森林池塘，拖动旋转，滚轮缩放');
}
void (pond ? import('./bank') : import('./main')).catch(error => {
  document.getElementById('error')!.textContent = `无法打开场景。${error.message}`;
});
