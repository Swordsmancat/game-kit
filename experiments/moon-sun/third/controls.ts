export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export function pressed(item: HTMLElement, state: boolean) {
  item.setAttribute('aria-pressed', String(state));
}

export function choices(name: string, change: (value: string) => void) {
  const buttons = document.querySelectorAll<HTMLButtonElement>(`[data-${name}]`);
  for (const button of buttons) button.onclick = () => change(button.dataset[name]!);
  return (current: string) => {
    for (const button of buttons) pressed(button, button.dataset[name] === current);
  };
}

export function divider(stage: HTMLElement) {
  const control = stage.querySelector<HTMLInputElement>('.wipe')!;
  stage.querySelector('.seam')!.append(el<HTMLTemplateElement>('grip').content.cloneNode(true));
  function set(value: number) {
    control.value = String(value);
    stage.style.setProperty('--cut', `${control.value}%`);
  }
  control.oninput = () => set(control.valueAsNumber);
  return {
    show(on: boolean) { stage.classList.toggle('split', on); },
    at(x: number) {
      const box = stage.getBoundingClientRect();
      set((x - box.left) / box.width * 100);
    },
    set,
  };
}
