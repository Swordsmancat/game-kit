import fs from 'node:fs';
import vm from 'node:vm';

export const DOUYIN_STRIPPED_OPTIONAL_BUILTINS = [
  'Intl',
  'WebAssembly',
  'SharedArrayBuffer',
  'Atomics',
  'WeakRef',
  'FinalizationRegistry',
  'BigInt',
  'BigInt64Array',
  'BigUint64Array',
];

const REAL_GL_CONSTANTS = {
  TEXTURE_2D: 3553,
  TEXTURE_CUBE_MAP: 34067,
  TEXTURE_2D_ARRAY: 35866,
  TEXTURE_CUBE_MAP_POSITIVE_X: 34069,
  TEXTURE_CUBE_MAP_NEGATIVE_X: 34070,
  TEXTURE_CUBE_MAP_POSITIVE_Y: 34071,
  TEXTURE_CUBE_MAP_NEGATIVE_Y: 34072,
  TEXTURE_CUBE_MAP_POSITIVE_Z: 34073,
  TEXTURE_CUBE_MAP_NEGATIVE_Z: 34074,
  RGBA: 6408,
  RGB: 6407,
  ALPHA: 6406,
  UNSIGNED_BYTE: 5121,
  FLOAT: 5126,
  TEXTURE0: 33984,
  FRAMEBUFFER_COMPLETE: 36053,
  ARRAY_BUFFER: 34962,
  ELEMENT_ARRAY_BUFFER: 34963,
};

function formatConsoleArg(arg) {
  if (arg && typeof arg === 'object' && typeof arg.message === 'string' && typeof arg.name === 'string') {
    return `${arg.name}: ${arg.message}`;
  }
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function briefError(err) {
  if (err && typeof err === 'object' && typeof err.name === 'string') {
    return `${err.name}: ${String(err.message ?? '')}`.slice(0, 300);
  }
  return String(err).slice(0, 300);
}

/**
 * Executes a Douyin `game.js` bundle inside a bare `node:vm` sandbox without
 * `window`/`document`/`navigator`/`performance`/`Image`/`HTML*` (and optionally
 * without `Intl`, `WebAssembly`, etc.) to catch real-device 100%-loading crashes.
 */
export async function runDouyinBootSmoke(options) {
  const src = options.code ?? (options.bundlePath ? fs.readFileSync(options.bundlePath, 'utf8') : '');
  if (!src) {
    throw new Error('runDouyinBootSmoke requires either `code` or `bundlePath`');
  }

  const audioMode = options.audioMode ?? 'buffer';
  const bootWaitMs = options.bootWaitMs ?? 120;
  const settleWaitMs = options.settleWaitMs ?? 80;
  const stripBuiltins = options.stripOptionalBuiltins ?? true;

  const problems = [];
  const logs = [];
  const activeTimers = new Set();
  const activeIntervals = new Set();

  const trackedSetTimeout = (fn, ms, ...args) => {
    const handle = setTimeout(() => {
      activeTimers.delete(handle);
      fn(...args);
    }, ms);
    activeTimers.add(handle);
    return handle;
  };
  const trackedClearTimeout = (handle) => {
    activeTimers.delete(handle);
    clearTimeout(handle);
  };
  const trackedSetInterval = (fn, ms, ...args) => {
    const handle = setInterval(() => fn(...args), ms);
    activeIntervals.add(handle);
    return handle;
  };
  const trackedClearInterval = (handle) => {
    activeIntervals.delete(handle);
    clearInterval(handle);
  };

  const note = (kind, args) => {
    const text = args.map(formatConsoleArg).join(' ');
    logs.push(`[${kind}] ${text}`);
    if (kind === 'error' || kind === 'warn') {
      problems.push(`[console.${kind}] ${text.slice(0, 600)}`);
    }
  };

  let constSeq = 100000;
  const constMap = new Map(Object.entries(REAL_GL_CONSTANTS));
  const glConst = (name) => {
    let val = constMap.get(name);
    if (val === undefined) {
      val = constSeq++;
      constMap.set(name, val);
    }
    return val;
  };

  const glStats = {
    contexts: 0,
    onScreenContexts: 0,
    drawCalls: 0,
    imageUploads: 0,
    canvasUploads: 0,
    lostContext: 0,
  };

  const makeGL = (canvas) => {
    glStats.contexts++;
    if (canvas.id === 1) glStats.onScreenContexts++;
    const trackUpload = (...args) => {
      const source = args[args.length - 1];
      if (source && typeof source === 'object') {
        if (source.__isMockImage) glStats.imageUploads++;
        else if (source.__isMockCanvas) glStats.canvasUploads++;
      }
    };
    const impl = {
      canvas,
      drawElements: () => {
        if (canvas.id === 1) glStats.drawCalls++;
      },
      drawArrays: () => {
        if (canvas.id === 1) glStats.drawCalls++;
      },
      texImage2D: trackUpload,
      texSubImage2D: trackUpload,
      drawingBufferWidth: canvas.width,
      drawingBufferHeight: canvas.height,
      getContextAttributes: () => ({
        stencil: true,
        alpha: true,
        antialias: true,
        depth: true,
        premultipliedAlpha: true,
      }),
      getExtension: (name) => {
        if (name === 'WEBGL_lose_context') {
          return {
            loseContext: () => {
              glStats.lostContext++;
            },
          };
        }
        if (name === 'OES_element_index_uint') return {};
        return null;
      },
      getSupportedExtensions: () => [],
      getParameter: (p) => {
        if (p === glConst('MAX_TEXTURE_SIZE')) return 4096;
        if (p === glConst('VERSION')) return 'WebGL 1.0 (mock)';
        return 16;
      },
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
      createShader: () => ({}),
      createProgram: () => ({}),
      createBuffer: () => ({}),
      createTexture: () => ({}),
      createFramebuffer: () => ({}),
      createRenderbuffer: () => ({}),
      createVertexArray: () => ({}),
      getShaderParameter: () => true,
      getProgramParameter: (_prog, p) =>
        p === glConst('ACTIVE_UNIFORMS') || p === glConst('ACTIVE_ATTRIBUTES') ? 0 : true,
      getShaderInfoLog: () => '',
      getProgramInfoLog: () => '',
      getUniformLocation: () => ({}),
      getAttribLocation: () => 0,
      getActiveUniform: () => null,
      getActiveAttrib: () => null,
      checkFramebufferStatus: () => glConst('FRAMEBUFFER_COMPLETE'),
      isContextLost: () => false,
      getError: () => 0,
    };
    return new Proxy(impl, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (typeof prop === 'string' && /^[A-Z][A-Z0-9_]*$/.test(prop)) return glConst(prop);
        if (typeof prop === 'symbol') return undefined;
        return () => undefined;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    });
  };

  const make2D = (canvas) => {
    const impl = {
      canvas,
      measureText: (s) => ({
        width: String(s).length * 12,
        actualBoundingBoxAscent: 14,
        actualBoundingBoxDescent: 4,
        fontBoundingBoxAscent: 14,
        fontBoundingBoxDescent: 4,
      }),
      getImageData: (_x, _y, w, h) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(Math.max(1, w * h * 4)).fill(255),
      }),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createPattern: () => ({}),
      getLineDash: () => [],
    };
    return new Proxy(impl, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (typeof prop === 'symbol') return undefined;
        return () => undefined;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    });
  };

  let canvasCount = 0;
  const createCanvas = () => {
    const ctxMap = {};
    const c = {
      __isMockCanvas: true,
      id: ++canvasCount,
      width: 300,
      height: 150,
      getContext: (type) => {
        if (ctxMap[type]) return ctxMap[type];
        if (type === '2d') {
          ctxMap[type] = make2D(c);
          return ctxMap[type];
        }
        if (type === 'webgl' || type === 'experimental-webgl') {
          ctxMap[type] = makeGL(c);
          return ctxMap[type];
        }
        return null;
      },
      toDataURL: () => 'data:image/png;base64,',
    };
    return c;
  };

  const createImage = () => {
    const img = {
      __isMockImage: true,
      width: 0,
      height: 0,
      onload: null,
      onerror: null,
    };
    let srcVal = '';
    Object.defineProperty(img, 'src', {
      get: () => srcVal,
      set: (v) => {
        srcVal = v;
        trackedSetTimeout(() => {
          const size = options.imageSizeForSrc ? options.imageSizeForSrc(v) : { width: 256, height: 256 };
          img.width = size.width;
          img.height = size.height;
          if (typeof img.onload === 'function') {
            img.onload({ target: img });
          }
        }, 5);
      },
      enumerable: true,
    });
    return img;
  };

  const audioStats = {
    contexts: 0,
    resumes: 0,
    oscillatorStarts: 0,
    bufferStarts: 0,
    silentBuffers: 0,
    loopStarts: 0,
    loopSeconds: [],
  };

  const createAudioContext = () => {
    audioStats.contexts++;
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} });
    const ctx = {
      state: 'suspended',
      sampleRate: 44100,
      currentTime: 0,
      destination: {},
      resume() {
        audioStats.resumes++;
        ctx.state = 'running';
      },
      createGain: () => ({ gain: param(), connect() {} }),
      createOscillator: () => ({
        type: 'sine',
        frequency: param(),
        connect() {},
        start() {
          audioStats.oscillatorStarts++;
        },
        stop() {},
      }),
    };
    if (audioMode === 'buffer') {
      ctx.createBuffer = (_channels, length, rate) => {
        const data = new Float32Array(length);
        return { length, duration: length / rate, getChannelData: () => data };
      };
      ctx.createBufferSource = () => {
        const node = {
          buffer: null,
          loop: false,
          onended: null,
          connect() {},
          stop() {},
          start() {
            const data = node.buffer ? node.buffer.getChannelData(0) : new Float32Array(0);
            if (!data.some((v) => v !== 0)) audioStats.silentBuffers++;
            if (node.loop && node.buffer) {
              audioStats.loopStarts++;
              audioStats.loopSeconds.push(Number(node.buffer.duration.toFixed(2)));
            } else {
              audioStats.bufferStarts++;
            }
          },
        };
        return node;
      };
    }
    return ctx;
  };

  let sharedAudioContext = null;
  const storage = new Map();
  const touch = {};

  const tt = {
    getSystemInfoSync: () => ({
      model: 'iPhone 15 Pro',
      platform: 'ios',
      windowWidth: 393,
      windowHeight: 852,
      screenWidth: 393,
      screenHeight: 852,
      pixelRatio: 3,
      statusBarHeight: 54,
      safeArea: { left: 0, right: 393, top: 59, bottom: 818, width: 393, height: 759 },
    }),
    getMenuButtonBoundingClientRect: () => ({ width: 80, height: 32, top: 69, right: 385, bottom: 101, left: 305 }),
    getLaunchOptionsSync: () => ({ scene: '021001', query: {} }),
    onShow: () => {},
    onHide: () => {},
    createCanvas,
    createImage,
    canIUse: () => true,
    showShareMenu: () => {},
    onShareAppMessage: () => {},
    getGameRecorderManager: () => ({ onStart() {}, onStop() {}, onError() {}, start() {}, stop() {} }),
    getStorageSync: (k) => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => {
      storage.set(k, v);
    },
    removeStorageSync: (k) => {
      storage.delete(k);
    },
    getAudioContext: () => (sharedAudioContext ?? (sharedAudioContext = createAudioContext())),
    checkScene: (o) => {
      trackedSetTimeout(() => o.success?.({ isExist: false }), 5);
    },
    login: (o) => {
      trackedSetTimeout(() => {
        if (o?.force) o.fail?.({ errMsg: 'login:fail mock' });
        else o?.success?.({ isLogin: false });
      }, 10);
    },
    onTouchStart: (cb) => {
      touch.start = cb;
    },
    onTouchMove: (cb) => {
      touch.move = cb;
    },
    onTouchEnd: (cb) => {
      touch.end = cb;
    },
    onTouchCancel: (cb) => {
      touch.cancel = cb;
    },
    showModal: (o) => {
      problems.push(`[tt.showModal] ${o.title ?? ''} :: ${String(o.content ?? '').slice(0, 700)}`);
    },
    showToast: () => {},
    onError: () => {},
    onUnhandledRejection: () => {},
  };

  let rafId = 0;
  const sandbox = {
    console: {
      log: (...a) => note('log', a),
      info: (...a) => note('info', a),
      debug: (...a) => note('debug', a),
      warn: (...a) => note('warn', a),
      error: (...a) => note('error', a),
    },
    setTimeout: trackedSetTimeout,
    setInterval: trackedSetInterval,
    clearTimeout: trackedClearTimeout,
    clearInterval: trackedClearInterval,
    requestAnimationFrame: (cb) => {
      const id = ++rafId;
      trackedSetTimeout(() => cb(Date.now()), 16);
      return id;
    },
    cancelAnimationFrame: () => {},
    tt,
  };

  const context = vm.createContext(sandbox);
  if (stripBuiltins) {
    vm.runInContext(DOUYIN_STRIPPED_OPTIONAL_BUILTINS.map((n) => `delete globalThis.${n};`).join(''), context);
  }

  const sleep = (ms) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms);
    });

  let bootOk = true;
  try {
    vm.runInContext(src, context, { filename: 'game.js' });
    if (bootWaitMs > 0) await sleep(bootWaitMs);

    for (const tap of options.taps ?? []) {
      const ev = {
        touches: [{ clientX: tap.x, clientY: tap.y }],
        changedTouches: [{ clientX: tap.x, clientY: tap.y }],
      };
      try {
        touch.start?.(ev);
        touch.end?.({ touches: [], changedTouches: ev.changedTouches });
      } catch (err) {
        problems.push(`[tap ${tap.x},${tap.y} threw] ${briefError(err)}`);
      }
      await sleep(tap.waitMs ?? 100);
    }

    if (settleWaitMs > 0) await sleep(settleWaitMs);
  } catch (err) {
    bootOk = false;
    problems.push(`[boot threw] ${briefError(err)}`);
  } finally {
    for (const handle of activeTimers) clearTimeout(handle);
    for (const handle of activeIntervals) clearInterval(handle);
    activeTimers.clear();
    activeIntervals.clear();
  }

  return {
    bootOk,
    touchHandlersRegistered: Boolean(touch.start && touch.end),
    canvasesCreated: canvasCount,
    gl: glStats,
    audio: { mode: audioMode, ...audioStats },
    storageKeysWritten: storage.size,
    logs,
    problems: [...new Set(problems)],
  };
}
