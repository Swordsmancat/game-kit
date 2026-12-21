const paths = {
  sound: '<path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9v6h4l5 4V5L7 9H3z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  undo: '<path d="m9 4-6 6 6 6M4 10h10q7 0 7 9"/>',
  retry: '<path d="M4 11a8 8 0 1 1 2 6M4 4v7h7"/>',
  clue: '<path d="M8 16c0-3-3-3-3-7a7 7 0 1 1 14 0c0 4-3 4-3 7H8Zm1 4h6m-4 2h2M9 9q0-3 3-3"/>',
  next: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  help: '<path d="M7 8a5 5 0 1 1 7 4.5q-2 1-2 3"/><circle cx="12" cy="20" r=".65"/>',
  list: '<path d="M4 6h1m5 0h10M4 12h1m5 0h10M4 18h1m5 0h10"/>',
  paw: '<g fill="currentColor" stroke="none"><ellipse cx="4" cy="10" rx="2.4" ry="3.3" transform="rotate(-25 4 10)"/><ellipse cx="9" cy="5.7" rx="2.6" ry="3.6"/><ellipse cx="15.5" cy="6" rx="2.6" ry="3.6"/><ellipse cx="20.4" cy="11" rx="2.3" ry="3.1" transform="rotate(24 20 11)"/><path d="M5 17Q12 4 19 17Q22 23 14 21Q12 20 10 21Q2 23 5 17"/></g>',
};
export function icon(name: keyof typeof paths) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

const style = `
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:root{--ink:#234a41;--pale:#fff4cc;--edge:#b8874b;--dark:#163f39;--pad:clamp(14px,3.5vmin,42px);--b:clamp(42px,6.6vmin,62px);font:600 clamp(14px,2.1vmin,22px)/1.5 'Microsoft YaHei UI','PingFang SC',system-ui,sans-serif;color:var(--ink)}
body,#app,canvas,#targets{background:none;margin:0;position:absolute;inset:0;width:100%;height:100%;overflow:hidden;user-select:none;touch-action:manipulation}
body{background:#247e78}canvas{display:block;pointer-events:none}#targets{pointer-events:none}button{font:inherit;color:inherit;cursor:pointer;padding:0;display:inline-flex;align-items:center;justify-content:center;gap:.32em;white-space:nowrap;transition:transform .14s,filter .14s;background:linear-gradient(#fffbdc,#ffe6a7);border:2px solid #fff6d7;box-shadow:0 3px var(--edge),0 6px 0 #26453955,0 8px 18px #15382833;border-radius:16px;min-width:var(--b);height:var(--b);font-weight:800}
button:focus-visible{outline:4px solid #ffe451;outline-offset:4px}button:disabled{cursor:default;filter:grayscale(.3) brightness(.87);color:#808063}button:not(:disabled):hover{filter:brightness(1.08);transform:translateY(-2px)}button:not(:disabled):active{transform:translateY(2px) scale(.96)}
svg{width:1.35em;height:1.35em;flex-shrink:0}header,footer{position:absolute;left:var(--pad);right:var(--pad);display:flex;align-items:center;justify-content:space-between;gap:14px;pointer-events:none}header{top:var(--pad)}header>*,footer>*{pointer-events:auto}
h1{margin:0;display:flex;align-items:center;gap:.25em;color:#fff6cc;font-family:STKaiti,KaiTi,'Microsoft YaHei',sans-serif;letter-spacing:.045em;font-size:clamp(25px,4.6vmin,56px);font-weight:1000;transform:rotate(-3deg);paint-order:stroke fill;-webkit-text-stroke:.15em #225442;text-shadow:0 .15em #1b4938,0 .18em .2em #174a3a80;white-space:nowrap}
h1 svg{color:#ffcc63;filter:drop-shadow(0 3px 0 #214c40);width:1em;height:1em;transform:rotate(-18deg)}
section{display:flex;gap:clamp(7px,1.35vmin,18px)}header section button{border-radius:50%;font-size:1.1em}
#chapter{position:absolute;left:50%;translate:-50% 0;border-radius:999px;padding:0 1.2em 0 .5em;gap:.65em}#chapter svg{width:1.08em;opacity:.73;margin-left:.2em}#number{color:#fff9d3;background:#236654;height:calc(var(--b) - 12px);aspect-ratio:1;display:grid;place-items:center;border-radius:50%;font:900 1.25em Georgia,serif;box-shadow:inset 0 2px 0 #194f43}#chapter span:last-of-type{letter-spacing:.08em;font-size:1.08em}
footer{bottom:var(--pad);align-items:end;justify-content:center}footer button{padding:0 .86em;gap:.42em;font-size:.96em}#info{background:linear-gradient(155deg,#194f44f5,#113f3bf5);color:#fff6cd;display:flex;align-items:center;justify-content:center;gap:.85em;border:2px solid #93cec083;box-shadow:0 4px 0 #183e3966,0 9px 24px #17413b33;border-radius:21px;min-height:calc(var(--b) + 12px);padding:.66em 1.6em;align-self:center;text-align:left;text-wrap:balance}
#info b{color:#ffd877;font-weight:900;white-space:nowrap}#info span{font-size:1em}#info:has(span:empty) span{display:none}#info[data-phase=stranded]{background:#833e2e}#info[data-phase=home]{background:#144538}footer section,footer>button{margin-bottom:6px}#primary{background:linear-gradient(#fff4a2,#ffb649);border-color:#ffefb1;box-shadow:0 3px #be632d,0 7px #1b473b66;color:#603d20}button[hidden]{display:none}
#targets button{pointer-events:auto;position:absolute;translate:-50% -50%;height:var(--hit);width:var(--hit);border-radius:45%;min-width:42px;min-height:42px;background:none;box-shadow:none;border:none;transition:none;transform:none}
#targets button.entrance{height:calc(var(--hit)*1.5);translate:-50% -70%}
#targets button:focus-visible{outline:3px dashed #fffad2}
dialog{width:min(430px,92vw);max-height:92dvh;overflow:auto;color:var(--ink);background:#fff4d0;border:4px solid #fff9e8;box-shadow:0 6px #c58b50,0 20px 80px #13382b66;padding:clamp(16px,4vmin,35px);border-radius:30px;text-align:center}dialog::backdrop{background:#0c403b9c;backdrop-filter:blur(3px)}dialog h2{font:900 1.65em STKaiti,KaiTi,sans-serif;margin:0 0 .65em}dialog p{margin:.8em 0;text-align:left;font-weight:500}dialog p b{color:#b54a27}dialog small{display:block;color:#427965;margin-top:1em}dialog form{margin-top:1.4em}dialog form button{padding:0 2em;background:#266652;color:var(--pale);border-color:#3c8262;box-shadow:0 3px #144133}#levels{display:grid;grid-template-columns:1fr 1fr;gap:13px}#levels button{font-size:.92em}#levels button[aria-current=true]{border-color:#ea8339}#levels button i{font:800 1em Georgia,serif}
@media(max-width:850px),(max-aspect-ratio:11/10){footer{display:grid;grid-template-columns:auto auto;row-gap:12px;align-items:center}#info{grid-row:1;grid-column:1/-1;justify-self:center;min-height:0;max-width:95vw;padding:.6em 1em;gap:.6em}footer section{justify-self:end}footer>button{justify-self:start}footer section,footer>button{margin-bottom:1px}}
@media(max-width:620px){:root{--pad:12px;--b:42px}header section{gap:6px}h1{font-size:clamp(17px,5vw,26px)}h1 svg{display:none}#chapter{padding:0 .65em 0 .28em;gap:.36em}#chapter span:last-of-type{font-size:.96em}#chapter svg{display:none}#info{font-size:13px;line-height:1.5;max-width:calc(100vw - 22px)}footer{gap:10px 8px}footer button{padding:0 .72em}footer section{gap:8px}}
@media(max-width:355px){h1{display:none}#chapter{position:static;translate:none}footer button{font-size:12px}}
@media(max-height:510px) and (orientation:landscape){:root{--pad:7px;--b:36px;font-size:12px}footer{display:flex;gap:8px;align-items:center}footer button{padding:0 .55em}#info{min-height:36px;padding:.44em .8em;font-size:12px;border-radius:14px}h1{font-size:21px}footer button svg{display:none}}
`;

export function mount() {
  document.title = '等等小獭';
  const app = document.querySelector('#app')!;
  app.innerHTML = `<style>${style}</style>
    <canvas aria-label="河湾里的大獭和小獭"></canvas>
    <div id="targets" role="group" aria-label="可跳到的石头"></div>
    <header><h1>${icon('paw')}等等小獭</h1>
      <button id="chapter" aria-label="选择河湾" title="选择河湾"><span id="number"></span><span id="name"></span>${icon('list')}</button>
      <section><button id="sound" aria-label="关闭声音" title="声音">${icon('sound')}</button><button id="help" aria-label="玩法" title="玩法">${icon('help')}</button></section>
    </header>
    <footer><section><button id="undo" title="撤回一步 (Z)">${icon('undo')}撤回</button><button id="retry" title="重新开始 (R)">${icon('retry')}重来</button></section>
      <div id="info" role="status"><b></b><span></span></div>
      <button id="hint">${icon('clue')}提示</button><button id="primary" hidden></button>
    </footer>
    <dialog aria-labelledby="heading"><h2 id="heading"></h2><div id="body"></div><form method="dialog"><button>回到河边</button></form></dialog>`;
}

export const instructions = `<p>带两只水獭一起回到亮灯的小屋。</p>
  <p><b>大獭会跳。</b>点有亮圈的相邻石头，就能跳过去。小獭只能沿着桥追上来。</p>
  <p><b>木卷往身后铺。</b>想铺左边的桥，就站在木卷上向右跳。身后没有石头，或已有桥，木卷会留下。</p>
  <p>每卷只能铺一次。试错了就撤回，或点提示看下一跳。</p>
  <small>方向键移动　Z 撤回　R 重来</small>`;
