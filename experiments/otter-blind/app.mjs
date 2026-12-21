import { actGame, createGame, ruleText, stageText, stepGame } from './core.mjs';

const $ = selector => document.querySelector(selector);
const canvas = $('#board');
const context = canvas.getContext('2d');
const cellSize = 80;
const stageNames = ['发现段', '已知规则段', '换局段'];
const labels = { up: 'up', down: 'down', left: 'left', right: 'right' };
let config;
let stage = 0;
let state;
let stopped = false;
let retries = 0;
let stageStats = [];

function drawText(text, x, y, size = 16, color = '#edf2f4', align = 'center') {
  context.fillStyle = color;
  context.font = `${size}px system-ui, sans-serif`;
  context.textAlign = align;
  context.textBaseline = 'middle';
  context.fillText(text, x, y);
}

function draw() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#0f1316';
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < 5; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const cell = `${x},${y}`;
      const open = state.open.includes(cell);
      context.fillStyle = open ? '#20292e' : '#141a1e';
      context.fillRect(x * cellSize + 3, y * cellSize + 3, cellSize - 6, cellSize - 6);
      if (open) {
        context.strokeStyle = '#344149';
        context.strokeRect(x * cellSize + 3.5, y * cellSize + 3.5, cellSize - 7, cellSize - 7);
      }
    }
  }

  if (state.kind === 'bridge') {
    context.strokeStyle = '#d6a96b';
    context.lineWidth = 10;
    for (const edge of state.bridge.edges) {
      const [a, b] = edge.split('|').map(value => value.split(',').map(Number));
      context.beginPath();
      context.moveTo(a[0] * cellSize + 40, a[1] * cellSize + 40);
      context.lineTo(b[0] * cellSize + 40, b[1] * cellSize + 40);
      context.stroke();
    }
    for (const wood of state.bridge.wood) {
      const [x, y] = wood.split(',').map(Number);
      context.strokeStyle = '#f2c879';
      context.lineWidth = 3;
      context.strokeRect(x * cellSize + 20, y * cellSize + 20, 40, 40);
      drawText('·', x * cellSize + 40, y * cellSize + 40, 28, '#f2c879');
    }
  }

  if (state.kind === 'wave') {
    for (const [cell, ttl] of Object.entries(state.wave.cells)) {
      const [x, y] = cell.split(',').map(Number);
      context.fillStyle = ttl > 1 ? 'rgba(88, 190, 220, .45)' : 'rgba(88, 190, 220, .2)';
      context.beginPath();
      context.arc(x * cellSize + 40, y * cellSize + 40, 25 + ttl * 3, 0, Math.PI * 2);
      context.fill();
      drawText('≈', x * cellSize + 40, y * cellSize + 40, 22, '#9eeaf5');
    }
  }

  if (state.kind === 'shell') {
    for (const gate of state.shell.gates) {
      const x = gate.x * cellSize + 40;
      context.strokeStyle = gate.open ? '#7ed6c4' : '#ef9a9a';
      context.lineWidth = 7;
      context.beginPath();
      context.moveTo(x, 15);
      context.lineTo(x, canvas.height - 15);
      context.stroke();
      drawText(gate.open ? '开' : '门', x, 22, 12, gate.open ? '#7ed6c4' : '#ef9a9a');
    }
    for (const shell of state.shell.shells) {
      if (shell.placed) continue;
      if (shell.picked) continue;
      const color = shell.type === 'A' ? '#f2c879' : '#b8a4f5';
      context.fillStyle = color;
      context.beginPath();
      context.arc(shell.x * cellSize + 40, 18, 11, 0, Math.PI * 2);
      context.fill();
      drawText(shell.type, shell.x * cellSize + 40, 18, 11, '#141a1e');
    }
    if (state.shell.carry) {
      const color = state.shell.carry === 'A' ? '#f2c879' : '#b8a4f5';
      context.fillStyle = color;
      context.beginPath();
      context.arc(state.player[0] * cellSize + 40, state.player[1] * cellSize + 17, 10, 0, Math.PI * 2);
      context.fill();
      drawText(state.shell.carry, state.player[0] * cellSize + 40, state.player[1] * cellSize + 17, 10, '#141a1e');
    }
  }

  const [gx, gy] = state.goal;
  context.fillStyle = '#7ed6c4';
  context.beginPath();
  context.arc(gx * cellSize + 40, gy * cellSize + 40, 19, 0, Math.PI * 2);
  context.fill();
  drawText('出口', gx * cellSize + 40, gy * cellSize + 40, 12, '#10201e');

  const [hx, hy] = state.helper;
  context.fillStyle = '#9cc7ff';
  context.beginPath();
  context.arc(hx * cellSize + 40, hy * cellSize + 40, 16, 0, Math.PI * 2);
  context.fill();
  drawText('小', hx * cellSize + 40, hy * cellSize + 40, 13, '#10201e');

  const [px, py] = state.player;
  context.fillStyle = '#f2c879';
  context.beginPath();
  context.arc(px * cellSize + 40, py * cellSize + 40, 21, 0, Math.PI * 2);
  context.fill();
  drawText('大', px * cellSize + 40, py * cellSize + 40, 14, '#17130b');
}

function updatePanel() {
  $('#slot-label').textContent = config.label;
  $('#stage-label').textContent = stageNames[stage];
  $('#move-label').textContent = `行动 ${state.moves}`;
  $('#instruction').textContent = stageText(stage) + (stage === 1 ? ` ${ruleText(config.kind)}` : '');
  $('#event').textContent = state.events.at(-1) ?? '';
  $('#act').disabled = config.kind !== 'shell' || state.done;
  draw();
}

function recordStage() {
  stageStats[stage] = { moves: state.moves, retries, events: state.events.slice() };
}

function showTransition() {
  recordStage();
  $('#transition').hidden = false;
  $('#transition-title').textContent = stage === 0 ? '发现段完成' : '这一段完成';
  $('#transition-text').textContent = stage === 0
    ? '下一段会直接显示刚才的规则。请观察你是否会因此改变行动。'
    : '下一段会保留规则并改变处境。请留意你是否自然产生了新的计划。';
  $('#advance').textContent = stage === 1 ? '进入换局段' : '进入规则段';
}

function finishFragment() {
  recordStage();
  $('#finish').hidden = false;
  $('#response').hidden = false;
  $('#transition').hidden = true;
  $('#stop').disabled = true;
}

function makeMove(direction) {
  if (state.done || $('#response').hidden === false) return;
  state = stepGame(state, direction);
  updatePanel();
  if (state.done) {
    if (stage < 2) showTransition();
    else finishFragment();
  }
}

function resetStage() {
  if (state.done) return;
  retries += 1;
  state = createGame(config.kind, stage);
  updatePanel();
}

function openResponse(wasStopped) {
  stopped = wasStopped;
  $('#response').hidden = false;
  $('#finish').hidden = false;
  $('#finish h2').textContent = wasStopped ? '记录提前结束' : '这个片段已完成';
  $('#finish p').textContent = wasStopped ? '请写下停止位置和原因。提交后会进入下一个匿名片段。' : '请保存你的印象。提交后会进入下一个匿名片段。';
  $('#stop').disabled = true;
  $('#response').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function download(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'otter-blind-answers.json';
  link.click();
  URL.revokeObjectURL(url);
}

async function saveResponse(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget));
  const result = await fetch('/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ values, stopped, stageStats, finalState: { done: state.done, moves: state.moves } }),
  }).then(response => response.json());
  if (!result.ok) {
    $('#event').textContent = result.error ?? '保存失败。';
    return;
  }
  if (result.complete) {
    $('#response').hidden = true;
    $('#finish h2').textContent = '三个片段已完成';
    $('#finish p').textContent = '可以导出答卷，或者关闭页面。';
    const button = document.createElement('button');
    button.className = 'primary';
    button.textContent = '导出答卷';
    button.addEventListener('click', async () => download(await fetch('/export').then(response => response.json())));
    $('#finish').append(button);
    return;
  }
  window.location.href = '/fragment';
}

async function initialize() {
  config = await fetch('/fragment-config').then(response => response.json());
  if (!config.ok) {
    document.body.textContent = config.error ?? '无法打开片段';
    return;
  }
  state = createGame(config.kind, 0);
  $('#stop').addEventListener('click', () => openResponse(true));
  $('#reset').addEventListener('click', resetStage);
  $('#act').addEventListener('click', () => { state = actGame(state); updatePanel(); if (state.done) finishFragment(); });
  $('#advance').addEventListener('click', () => {
    stage += 1;
    state = createGame(config.kind, stage);
    $('#transition').hidden = true;
    updatePanel();
  });
  $('#response').addEventListener('submit', saveResponse);
  document.querySelectorAll('[data-dir]').forEach(button => button.addEventListener('click', () => makeMove(labels[button.dataset.dir])));
  window.addEventListener('keydown', event => {
    const map = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
    const direction = map[event.key];
    if (!direction) return;
    event.preventDefault();
    makeMove(direction);
  });
  canvas.addEventListener('click', event => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) / (rect.width / 8));
    const y = Math.floor((event.clientY - rect.top) / (rect.height / 5));
    const dx = x - state.player[0];
    const dy = y - state.player[1];
    if (dx === 0 && dy === 0) {
      state = actGame(state);
      updatePanel();
      return;
    }
    const direction = Math.abs(dx) + Math.abs(dy) === 1
      ? (dx === 1 ? 'right' : dx === -1 ? 'left' : dy === 1 ? 'down' : 'up')
      : null;
    if (direction) makeMove(direction);
  });
  updatePanel();
}

initialize();
