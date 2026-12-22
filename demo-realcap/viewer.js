'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const video = $('#rgb'),
  stage = $('#space'),
  canvas = $('#gl');
const add = (x, y) => x.map((a, k) => a + y[k]),
  sub = (x, y) => x.map((a, k) => a - y[k]),
  mul = (x, s) => x.map((a) => a * s),
  norm = (x) => Math.hypot(...x),
  unit = (x) => mul(x, 1 / (norm(x) || 1));
const cross = ([a, b, c], [u, v, w]) => [b * w - c * v, c * u - a * w, a * v - b * u];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const color = [
  [35 / 255, 125 / 255, 1],
  [1, 155 / 255, 35 / 255],
];
const events = [
  [212, 294],
  [1003, 1076],
  [1795, 1926],
  [2514, 2659],
  [2693, 2777],
];
const icon = (paths) => '<svg viewBox="0 0 24 24">' + paths + '</svg>';
const glyph = [icon('<path d="M7 4 20 12 7 20Z"/>'), icon('<path d="M6 5h3v14H6zM15 5h3v14h-3z"/>')];
const gl = canvas.getContext('webgl2', {
  alpha: true,
  antialias: true,
  premultipliedAlpha: false,
  preserveDrawingBuffer: false,
});
let eyeColors, stateText, track;
const look = {
  mode: 'follow',
  zoom: 1,
  angle: 0,
  tilt: 0,
  offset: [0, 0, 0],
  fixed: null,
  env: true,
  volume: true,
  path: true,
};
let force = true,
  frame = 0,
  asked = -1,
  present = -1,
  ready = false,
  wasPlaying = false,
  poses,
  cloud,
  depth,
  windowBox,
  sceneBox,
  cam;

const english = {
  views: 'View modes',
  quality: 'Switch headset video quality',
  fullQuality: 'Full',
  lowQuality: 'Lite',
  follow: 'Follow hands',
  fixed: 'Fixed view',
  all: 'Overview',
  about: 'About',
  fs: 'Full screen',
  canvas: '3D reconstruction and headset video',
  reset: 'Reset view',
  scene: 'Scene',
  frustum: 'Camera',
  paths: 'Wrist trails',
  hint: 'Drag to orbit · Scroll to zoom · Right-drag to pan',
  headset: 'Headset view',
  left: 'Left hand',
  right: 'Right hand',
  chapters: 'Highlights',
  note: 'Pale meshes indicate estimated poses.',
  retry: 'Retry',
  start: 'Load video',
  seek: 'Frame',
  prev: 'Previous frame',
  next: 'Next frame',
  toggle: 'Play or pause',
  speed: 'Playback speed',
  close: 'Close',
  title: '3D hand replay',
  intro:
    'Explore a workspace recorded with a stereo headset. The blue mesh follows the left hand and the orange mesh follows the right. Each hand has 778 MANO vertices.',
  method:
    'Stereo depth and camera tracking place the hands in the room. This replay combines model predictions with manual corrections. During occlusion, pale meshes show estimates based on surrounding frames and scene cues.',
  keys: 'Drag to orbit and pinch or scroll to zoom. Press Space to play or pause, use ← and → to step one frame, and press R to reset the view.',
  frames: 'frames',
  loading: 'Loading 3D view…',
  buffer: 'Loading frames…',
  failed: 'Could not load the capture. Check your connection and try again.',
  support: 'Open this replay in a browser with WebGL 2, hardware acceleration and H.264 playback enabled.',
  states: ['In view', 'Partial occlusion', 'Wide angle', 'Temporal estimate', 'Fully occluded'],
  pins: ['', '', 'Wide angle', 'Estimated', 'Occlusion estimate'],
  moments: [
    'Open the drawer',
    'Lift the tripod',
    'Reach behind the monitor',
    'Twist the bottle cap',
    'Turn away from the mouse',
  ],
};
const chinese = {
  views: '观察视角',
  quality: '切换头环画质 · 原画 / 流畅',
  fullQuality: '原画',
  lowQuality: '流畅',
  follow: '跟随双手',
  fixed: '固定机位',
  all: '全景',
  about: '关于',
  fs: '全屏',
  canvas: '三维重建和头环同步画面',
  reset: '复位视角',
  scene: '场景',
  frustum: '相机视野',
  paths: '手腕轨迹',
  hint: '拖动旋转 · 滚轮缩放 · 右键平移',
  headset: '头环视角',
  left: '左手',
  right: '右手',
  chapters: '关键片段',
  note: '浅色网格表示估计姿态。',
  retry: '重试',
  start: '加载视频',
  seek: '帧序号',
  prev: '上一帧',
  next: '下一帧',
  toggle: '播放或暂停',
  speed: '播放速度',
  close: '关闭',
  title: '三维手部回放',
  intro:
    '用双目头环记录真实工位，在同一个三维场景里观察双手和相机的运动。蓝色代表左手，橙色代表右手，每只手由 778 个顶点的 MANO 网格呈现。',
  method:
    '双目深度与相机定位提供空间坐标。手部融合模型预测与人工校正，遮挡或出画时结合前后帧和场景线索估计姿态。浅色网格表示估计结果，不能当作真值。',
  keys: '拖动旋转，双指或滚轮缩放。空格播放或暂停，左右方向键逐帧查看，按 R 复位视角。',
  frames: '帧',
  loading: '正在加载三维视图…',
  buffer: '正在加载片段…',
  failed: '回放加载失败，请检查网络后重试。',
  support: '请使用支持 WebGL 2 和 H.264 的浏览器，并开启硬件加速。',
  states: ['视野内', '局部遮挡', '广角补充', '时序估计', '完全遮挡 · 估计'],
  pins: ['', '', '广角补充', '时序估计', '遮挡估计'],
  moments: ['拉开抽屉', '举起三脚架', '伸手到显示器后方', '近距离拧瓶盖', '转头时右手留在鼠标上'],
};
let lang = english;
let message = 'loading';
function language() {
  const zh = lang === chinese;
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  $('#zh').setAttribute('aria-pressed', String(zh));
  $('#en').setAttribute('aria-pressed', String(!zh));
  $$('[data-i]').forEach((el) => (el.textContent = lang[el.dataset.i]));
  $$('[data-label]').forEach((el) => el.setAttribute('aria-label', (el.title = lang[el.dataset.label])));
  $$('.moment span').forEach((b, i) => (b.textContent = lang.moments[i]));
  $('#msg').textContent = lang[message];
  eyeColors = [lang.left, lang.right];
  stateText = lang.states;
  if (ready) {
    $('#quality span').textContent = compact ? lang.lowQuality : lang.fullQuality;
    labels(frame);
    resize();
  }
}
const loading = $('#loading');
let fault = false;
function fail(e) {
  if (fault) return;
  console.error(e);
  fault = true;
  video.pause();
  $('#start').hidden = true;
  message = e.message === 'support' || video.error?.code === 4 ? 'support' : 'failed';
  loading.className = 'error';
  loading.hidden = false;
  $('#meter').hidden = true;
  $('#msg').textContent = lang[message];
  $('#retry').hidden = false;
}
$('#retry').onclick = () => location.reload();
$('#zh').onclick = () => {
  lang = chinese;
  language();
};
$('#en').onclick = () => {
  lang = english;
  language();
};
language();
const nFrames = 2778,
  chunkSize = 60,
  chunkCount = Math.ceil(nFrames / chunkSize);
const chunks = new Map(),
  loaded = new Set();
const network = navigator.connection;
const requested = new URLSearchParams(location.search).get('quality');
let compact =
  requested === 'compact' ||
  (requested !== 'source' && (network?.saveData || network?.downlink < 6 || network?.effectiveType === '3g'));
let softStart = true;
const initial = new Image();
initial.src = 'assets/initial.webp';
const cacheKey = 'dc-ego-realcap-c244576-s2';
async function openCache() {
  try {
    return await window.caches?.open(cacheKey);
  } catch {
    return null;
  }
}
const storage = openCache();
async function unpack(name, priority = 'auto') {
  const url = 'capture/stream/' + name + '.bin';
  const store = name === 'start' ? null : await storage;
  for (let attempt = 0; ; attempt++) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000 + attempt * 15000);
    try {
      const hit = attempt || name === 'start' ? null : await store?.match(url).catch(() => null);
      const res =
        hit || (await fetch(url, { priority, cache: attempt ? 'reload' : 'default', signal: abort.signal }));
      if (!res.ok) throw Error(name + ' ' + res.status);
      const buf = await res.arrayBuffer();
      const data = new Uint8Array(
        await new Response(
          new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate')),
        ).arrayBuffer(),
      );
      if (store && !hit && name !== 'start') store.put(url, new Response(buf)).catch(() => {});
      return data;
    } catch (err) {
      if (attempt >= 2) throw err;
      await new Promise((r) => setTimeout(r, 320 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
}
// Transposed deltas keep the original fixed-point camera precision and the
// exact bit patterns of the two float32 wrist positions.
function bootstrap(b) {
  const cols = 28,
    bytes = cols * 4,
    total = nFrames * bytes;
  const raw = new Uint8Array(total);
  for (let j = 0; j < bytes; j++) for (let i = 0; i < nFrames; i++) raw[i * bytes + j] = b[j * nFrames + i];
  const a = new Int32Array(raw.buffer),
    joints = new Float32Array(raw.buffer);
  for (let i = cols; i < a.length; i++) a[i] += a[i - cols];
  const faces = new Uint16Array(b.buffer, total, 4614);
  track = { t: [], pose: [], aim: [], dist: [], yaw: [], j: [], alpha: [], state: [], faces };
  for (let i = 0; i < a.length; i += cols) {
    const v = (k) => a[i + k] / 1000000;
    track.t.push(a[i]);
    track.pose.push(Array.from({ length: 12 }, (_, k) => v(k + 1)));
    track.aim.push([v(13), v(14), v(15)]);
    track.dist.push(v(16));
    track.yaw.push(v(17));
    track.alpha.push([v(18), v(19)]);
    track.state.push([a[i + 20], a[i + 21]]);
    track.j.push([
      [joints[i + 22], joints[i + 23], joints[i + 24]],
      [joints[i + 25], joints[i + 26], joints[i + 27]],
    ]);
  }
  let from = total + faces.byteLength;
  poses.set(new Int16Array(b.buffer, from, 4668));
  from += 9336;
  decodeDepth(b.subarray(from, from + 27648), 0);
  cloud = b.slice(from + 27648);
  if (cloud.length !== 110000 || track.t[2777] !== 92567102) throw Error('Invalid startup data');
}
function decodeDepth(dep, start) {
  for (let i = 0; i < dep.length; i += 192) for (let k = 1; k < 192; k++) dep[i + k] += dep[i + k - 1];
  depth.set(dep, start * 192 * 144);
}
function chunk(s, priority = 'auto') {
  if (chunks.has(s)) return chunks.get(s);
  const work = unpack('take-' + String(s).padStart(2, '0'), priority)
    .then((b) => {
      const start = s * chunkSize,
        n = Math.min(chunkSize, nFrames - start),
        count = n * 1556;
      if (b.length !== n * (9336 + 27648)) throw Error('Invalid segment ' + s);
      for (let c = 0; c < 3; c++)
        for (let j = 0; j < count; j++) {
          const q = j + c * count,
            idx = start * 4668 + j * 3 + c;
          poses[idx] = (b[q] | (b[q + 3 * count] << 8)) + (j >= 1556 ? poses[idx - 4668] : 0);
        }
      decodeDepth(b.subarray(count * 6), start);
      loaded.add(s);
      buffered();
    })
    .catch((err) => {
      chunks.delete(s);
      throw err;
    });
  chunks.set(s, work);
  return work;
}
function buffered() {
  let s = Math.floor(Math.max(frame, 0) / chunkSize);
  while (loaded.has(s)) s++;
  $('#line em').style.width = Math.min(100, ((s * chunkSize) / 2778) * 100) + '%';
}
async function detail() {
  const full = new Uint8Array(9219260);
  let size = 0;
  for (let i = 0; i < 6; i++) {
    while (wantPlay && !fault) {
      const s = Math.floor(frame / chunkSize),
        margin = compact ? 2 : 1;
      if (waiting < 0 && (!compact || loaded.has(Math.min(chunkCount - 1, s + (i ? margin : 1))))) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    if (fault) return;
    const block = await unpack('cloud-' + i, 'low');
    full.set(block, size);
    size += block.length;
    cloud = full.subarray(0, size);
    gl.bindBuffer(gl.ARRAY_BUFFER, pbuf);
    if (!i) gl.bufferData(gl.ARRAY_BUFFER, full.length, gl.STATIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, size - block.length, block);
    force = true;
  }
}
// Two-second byte ranges limit read-ahead on slow connections. The same
// fragmented MP4 remains playable natively if byte ranges or MSE fail.
const offsets = [
  778, 190751, 345494, 508608, 717504, 909411, 1105967, 1300600, 1484407, 1664851, 1832715, 1963522, 2088345,
  2216369, 2412217, 2629404, 2813646, 3003870, 3194360, 3375895, 3554506, 3716165, 3906581, 4111741, 4300091,
  4487727, 4663443, 4830901, 4954388, 5125126, 5253587, 5446113, 5616783, 5832202, 6014904, 6199891, 6355930,
  6555047, 6739408, 6888923, 7001301, 7194270, 7397607, 7589441, 7780234, 7964703, 8119610, 8157796,
];
const mime = 'video/mp4; codecs="avc1.64001e"';
let stream = null,
  switchedToNative = false;
function attachStream() {
  const media = new MediaSource();
  const controller = new AbortController();
  const url = URL.createObjectURL(media);
  const work = new Map();
  let chain = Promise.resolve();
  let buffer;
  const open = new Promise((resolve, reject) => {
    media.addEventListener(
      'sourceopen',
      () => {
        if (buffer) return;
        try {
          buffer = media.addSourceBuffer(mime);
          resolve();
        } catch (e) {
          reject(e);
        }
      },
      { once: true },
    );
  });
  const stop = () => {
    controller.abort();
    URL.revokeObjectURL(url);
  };
  function ensure(s) {
    if (work.has(s) || s >= chunkCount) return work.get(s);
    const signal = controller.signal;
    const low = s === 0 ? 0 : offsets[s],
      high = offsets[s + 1] - 1;
    const timeout = AbortSignal.timeout?.(20000);
    const request = fetch('capture/compact.mp4', {
      headers: { Range: 'bytes=' + low + '-' + high },
      priority: 'high',
      signal: timeout && AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal,
    }).then(async (r) => {
      if (r.status !== 206) throw Error('Native playback required');
      const buf = await r.arrayBuffer();
      if (buf.byteLength !== high - low + 1) throw Error('Incomplete range');
      return buf;
    });
    request.catch(() => {});
    chain = chain
      .then(async () => {
        const [data] = await Promise.all([request, open]);
        if (signal.aborted) return;
        await new Promise((resolve, reject) => {
          buffer.addEventListener('updateend', resolve, { once: true });
          buffer.addEventListener('error', reject, { once: true });
          buffer.appendBuffer(data);
        });
        if (!s && media.readyState === 'open') media.duration = 92.60044;
      })
      .catch(() => {
        if (!signal.aborted) fallbackMedia();
      });
    work.set(s, chain);
    return chain;
  }
  video.src = url;
  stream = { ensure, stop };
  ensure(0);
}
function fallbackMedia() {
  if (!stream || fault) return;
  switchedToNative = true;
  const k = asked >= 0 ? asked : frame;
  if (ready && !softStart && !switching) {
    switching = true;
    video.addEventListener(
      'loadedmetadata',
      () => {
        switching = false;
        jump(k, wantPlay);
      },
      { once: true },
    );
  }
  source();
}
function source() {
  stream?.stop();
  stream = null;
  lastPrefetch = -1;
  const name = compact ? 'compact' : 'headset';
  $('#quality span').textContent = compact ? lang.lowQuality : lang.fullQuality;
  $('#quality').setAttribute('aria-pressed', String(!compact));
  if (compact && !switchedToNative && window.MediaSource?.isTypeSupported(mime)) {
    attachStream();
  } else {
    video.src = 'capture/' + name + '.mp4';
    video.load();
  }
}

let switching = false;
function changeQuality() {
  if (!ready || switching || fault || softStart) return;
  switching = true;
  const prev = asked >= 0 ? asked : frame,
    playing = wantPlay;
  video.pause();
  compact = !compact;
  video.addEventListener(
    'loadedmetadata',
    () => {
      switching = false;
      jump(prev, playing);
    },
    { once: true },
  );
  source();
}
async function init() {
  if (!gl || !window.DecompressionStream || !video.canPlayType('video/mp4')) throw Error('support');
  video.muted = true;
  video.playsInline = true;
  const offer = setTimeout(() => {
    if (video.readyState < 2 && !fault) {
      $('#start').hidden = false;
      loading.hidden = false;
    }
  }, 6000);
  $('#start').onclick = () =>
    video
      .play()
      .then(() => {
        if (!wantPlay) {
          video.pause();
        }
      })
      .catch(fail);
  const movie = new Promise((ok, no) => {
    video.onloadeddata = ok;
    video.onerror = () => (stream ? fallbackMedia() : no(Error('Video unavailable')));
  });
  poses = new Int16Array(nFrames * 4668);
  depth = new Uint8Array(nFrames * 192 * 144);
  const start = unpack('start', 'high').then(bootstrap);
  source();
  const first = chunk(0, 'high');
  first.catch(() => {});
  movie.catch(() => {});
  await Promise.all([start, Promise.any([initial.decode(), movie])]);
  movie
    .then(() => {
      clearTimeout(offer);
      $('#start').hidden = true;
    })
    .catch(fail);
  video.onerror = () => (stream ? fallbackMedia() : fail(Error('Video unavailable')));
  setup();
  controls();
  resize();
  ready = true;
  draw(0);
  $('#cover').hidden = true;
  $('#inset img').hidden = true;
  loading.hidden = true;
  performance.mark('interactive');
  if ('requestVideoFrameCallback' in video) {
    const step = (now, m) => {
      if (!switching && !video.seeking && asked < 0) present = nearest(m.mediaTime);
      video.requestVideoFrameCallback(step);
    };
    video.requestVideoFrameCallback(step);
  }
  $('#quality').onclick = changeQuality;
  requestAnimationFrame(tick);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !$('#info').open) setPlaying(true);
  await Promise.all([first, movie]);
  softStart = false;
  force = true;
  if (asked < 0 && frame === 0) prefetch(0);
  detail().catch((err) => console.warn('Scene detail unavailable', err));
}

function program(vertex, fragment) {
  let pr = gl.createProgram();
  for (let [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
  const loc = {};
  return { pr, loc: (n) => loc[n] ?? (loc[n] = gl.getUniformLocation(pr, n)) };
}
const raw = (data, dynamic = false) => {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  return b;
};
function attr(id, buf, n, stride = 0, off = 0, type = gl.FLOAT, normalize = false) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.enableVertexAttribArray(id);
  gl.vertexAttribPointer(id, n, type, normalize, stride, off);
}
function tex(i, linear) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + i);
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (let k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, k, linear ? gl.LINEAR : gl.NEAREST);
  for (let k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
}
let pointProg, liveProg, triProg, lineProg, rgbProg, pbuf, mbuf, lbuf, tri, lines;
const projection = `
 uniform vec3 eye,rt,up,fw,target;
 uniform vec2 lens;
 uniform float pixels,radius;
 vec4 project(vec3 p){
   vec3 v=p-eye;float d=dot(fw,v);
   return vec4(dot(rt,v)*lens.x,dot(up,v)*lens.y,d*1.0024-.024,d);
 }`;
const circle = `
 in vec4 tint;out vec4 fc;
 void main(){vec2 q=gl_PointCoord-.5;if(dot(q,q)>.25)discard;fc=tint;}`;
function setup() {
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  pbuf = raw(cloud);
  mbuf = raw(1538 * 3 * 9 * 4, true);
  lbuf = raw(50000 * 4, true);
  tex(0, true);
  tex(1, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 192, 144, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  pointProg = program(
    projection +
      `
 uniform float coverage;
 layout(location=0)in vec3 xyz;layout(location=1)in vec4 rgb;
 out vec4 tint;
 void main(){
 vec3 p=xyz/8000.;vec4 clip=project(p);float z=clip.w;
 float r=length(p-target)/radius;
 float fade=(1.-smoothstep(.47,1.22,r))*smoothstep(.63,.88,z/radius);
 if(fade<.015||z<.05){gl_Position=vec4(-5.,0.,0.,1.);gl_PointSize=1.;return;}
 vec3 col=rgb.xyz;
 float gray=dot(col,vec3(.25,.65,.1));
 col=mix(vec3(gray),col,.73)*.82+vec3(.024,.024,.026);
 tint=vec4(mix(vec3(.062,.062,.066),col,fade*.94),1.);
 gl_Position=clip;gl_PointSize=clamp(pixels*(rgb.w*.0255)*1.38*coverage/z,1.,23.);
 }`,
    circle,
  );
  liveProg = program(
    projection +
      `
 uniform mat4 T;uniform sampler2D src;uniform sampler2D dep;
 out vec4 tint;
 void main(){
 int i=gl_VertexID;ivec2 c=ivec2(i%192,i/192);vec2 uv=(vec2(c)+vec2(.5))/vec2(192,144);
 float z=texelFetch(dep,c,0).r*(255./4.9);z*=z*.001;
 vec3 p=(T*vec4((uv-.5)*vec2(2.4,1.8)*z,z,1.)).xyz;
 vec4 clip=project(p);float d=clip.w;
 float r=length(p-target)/radius;
 float f=(1.-smoothstep(.31,.82,r))*smoothstep(.39,.78,d/radius);
 if(z<.055||z>2.7||f<.07){gl_Position=vec4(5.,0.,0.,1.);gl_PointSize=1.;return;}
 vec3 rgb=texture(src,uv).rgb;
 tint=vec4(rgb*.90+vec3(.012,.018,.025),.86*f);
 gl_Position=clip;gl_PointSize=clamp(pixels*z*.0167/d,1.3,22.);
 }`,
    circle,
  );
  triProg = program(
    projection +
      `
 layout(location=0)in vec3 v;layout(location=1)in vec3 normal;layout(location=2)in vec3 bary;
 uniform bool inset;uniform mat4 T;
 out vec3 b;out vec3 n;out vec3 e;out float zCam;
 void main(){
  e=normalize(eye-v);b=bary;n=normal;vec3 p=transpose(mat3(T))*(v-T[3].xyz);zCam=p.z;
  gl_Position=inset?vec4(p.x/1.2,-p.y/.9,p.z*1.0024-.024,p.z):project(v);
 }`,
    `
 uniform vec3 col;uniform float opacity;uniform bool inset,estimate;
 uniform vec4 crop;uniform sampler2D src;uniform sampler2D dep;
 in vec3 b;in vec3 n;in vec3 e;in float zCam;out vec4 fc;
 void main(){
 vec3 nor=normalize(n);if(dot(nor,e)<0.)nor*=-1.;
 float d=max(0.,dot(nor,normalize(vec3(-.38,.82,.55))));
 float edge=pow(1.-clamp(dot(e,nor),0.,1.),2.8);
 float spec=pow(max(0.,dot(nor,normalize(e+vec3(-.35,.78,.34)))),20.);
 vec3 s=smoothstep(vec3(0.),fwidth(b)*(inset?.64:.82),b);
 float wire=1.-min(s.x,min(s.y,s.z));float a=opacity;
 vec3 base=col*(.58+.49*d)+.26*edge+.22*spec;
 base=mix(base,vec3(.90,.97,1.),wire*(estimate?.49:.19));
 if(estimate){base=mix(base,vec3(.82,.88,.95),.36);a*=.56+.40*wire+.17*edge;}
 if(inset){
 vec2 uv=(gl_FragCoord.xy-crop.xy)/crop.zw;uv.y=1.-uv.y;
 float z=texture(dep,uv).r*255./4.9;z*=z*.001;
 vec3 rgb=texture(src,uv).rgb;
 if(z>.05)a*=1.-.79*smoothstep(.031,.068,zCam-z);
 a*=.71+.29*smoothstep(.015,.105,rgb.r-rgb.b);
 }
 fc=vec4(base,a);
 }`,
  );
  lineProg = program(
    projection +
      `
 layout(location=0)in vec3 v;layout(location=1)in vec4 color;out vec4 tint;
 void main(){gl_Position=project(v);tint=color;}`,
    `in vec4 tint;out vec4 fc;void main(){fc=tint;}`,
  );
  rgbProg = program(
    `out vec2 uv;void main(){vec2 s=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(s.x,1.-s.y);gl_Position=vec4(2.*s-1.,.999,1.);}`,
    `in vec2 uv;uniform sampler2D src;out vec4 fc;void main(){fc=vec4(texture(src,uv).rgb,1.);}`,
  );
  tri = new Float32Array(1538 * 3 * 9);
  lines = new Float32Array(50000);
}
function resize() {
  let b = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 1.8, 2400 / b.width);
  canvas.width = Math.round(b.width * ratio);
  canvas.height = Math.round(b.height * ratio);
  function box(div) {
    let a = div.getBoundingClientRect();
    return [
      Math.round((a.left - b.left) * ratio),
      Math.round((b.bottom - a.bottom) * ratio),
      Math.round(a.width * ratio),
      Math.round(a.height * ratio),
    ];
  }
  sceneBox = box(stage);
  windowBox = box($('#inset'));
  force = true;
}
function nearest(time) {
  let k = clamp(Math.round(time * 30), 0, 2777),
    t = time * 1e6;
  while (k < 2777 && 0.5 * track.t[k] + 0.5 * track.t[k + 1] <= t) k++;
  while (k > 0 && 0.5 * track.t[k - 1] + 0.5 * track.t[k] > t) k--;
  return k;
}
function camera(k) {
  let obj =
    look.mode == 'all'
      ? { a: [1.01, 0.075, 0.13], d: 4.3, yaw: -12, el: 51 }
      : look.mode == 'fixed'
        ? look.fixed
        : { a: track.aim[k], d: track.dist[k], yaw: track.yaw[k], el: 31 };
  const az = (obj.yaw * Math.PI) / 180 + look.angle,
    el = clamp((obj.el * Math.PI) / 180 + look.tilt, -1.42, 1.52);
  const a = add(obj.a, look.offset),
    d = obj.d * look.zoom;
  const eye = add(a, mul([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)], d));
  const fw = unit(sub(a, eye)),
    rt = unit(cross(fw, [0, 1, 0])),
    up = cross(rt, fw);
  const aspect = sceneBox[2] / sceneBox[3],
    f = (look.mode === 'follow' ? 2.54 : 2.3) * Math.min(1, aspect / 0.98);
  return { eye, fw, rt, up, a, d, lens: [f / aspect, f], pixels: f * sceneBox[3] * 0.5 };
}
function use(shader, inset = false) {
  let u = shader.loc;
  gl.useProgram(shader.pr);
  gl.uniform3fv(u('eye'), inset ? Teye : cam.eye);
  gl.uniform3fv(u('rt'), cam.rt);
  gl.uniform3fv(u('fw'), cam.fw);
  gl.uniform3fv(u('up'), cam.up);
  gl.uniform3fv(u('target'), cam.a);
  gl.uniform2fv(u('lens'), cam.lens);
  gl.uniform1f(u('pixels'), cam.pixels);
  gl.uniform1f(u('radius'), cam.d);
  gl.uniformMatrix4fv(u('T'), false, matrix);
  gl.uniform1i(u('dep'), 1);
  gl.uniform1i(u('src'), 0);
  gl.uniform1i(u('inset'), +inset);
  return u;
}
let matrix,
  Teye,
  lineno = 0,
  lastTex = -1;
function line(a, b, c, op = 1, end = op) {
  lines.set(a, lineno);
  lines.set(c, lineno + 3);
  lines[lineno + 6] = op;
  lines.set(b, lineno + 7);
  lines.set(c, lineno + 10);
  lines[lineno + 13] = end;
  lineno += 14;
}
function flush() {
  if (!lineno) return;
  use(lineProg);
  attr(0, lbuf, 3, 28);
  attr(1, lbuf, 4, 28, 12);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, lines.subarray(0, lineno));
  gl.drawArrays(gl.LINES, 0, lineno / 7);
  lineno = 0;
}
function drawLines(k) {
  const T = track.pose[k],
    wc = (x, y, z) => [0, 4, 8].map((i) => T[i] * x + T[i + 1] * y + T[i + 2] * z + T[i + 3]);
  if (look.volume) {
    const fc = [0.86, 0.92, 1],
      teal = [0.55, 0.75, 1],
      corners = [];
    for (let n = 0; n < 2; n++) {
      let s = n ? 0.032 : 0.026;
      corners.push(
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([x, y]) => wc(0.06 + x * 0.082, y * s, n ? 0.016 : -0.022)),
      );
      for (let i = 0; i < 4; i++) line(corners[n][i], corners[n][(i + 1) % 4], fc, n ? 0.86 : 0.56);
    }
    for (let i = 0; i < 4; i++) line(corners[0][i], corners[1][i], teal, 0.82);
    for (let x of [0, 0.12025])
      for (let l = 0; l < 3; l++) {
        const p = (i) =>
          wc(
            x + (0.013 - 0.002 * l) * Math.cos((Math.PI * i) / 10),
            (0.013 - 0.002 * l) * Math.sin((Math.PI * i) / 10),
            0.017,
          );
        for (let i = 0; i < 20; i++) line(p(i), p(i + 1), teal, 0.88);
      }
    const span = 0.218;
    let ext = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([x, y]) => wc(span * x * 1.2, span * y * 0.9, span));
    for (let i = 0; i < 4; i++) {
      line(Teye, ext[i], fc, 0.64, 0.32);
      line(ext[i], ext[(i + 1) % 4], fc, 0.32);
    }
    let a = wc(0.013, -0.036, 0.017),
      b = wc(0.06, -0.06, 0.017),
      c = wc(0.107, -0.036, 0.017);
    line(a, b, teal, 0.85);
    line(b, c, teal, 0.85);
    if (look.mode == 'all') {
      for (let i = 3; i <= 2777; i += 3) {
        let p = (i) => [track.pose[i][3], track.pose[i][7], track.pose[i][11]];
        line(p(i - 3), p(i), teal, i < k ? 0.66 : 0.15);
      }
    }
  }
  if (look.path) {
    for (let h = 0; h < 2; h++) {
      const length = look.mode == 'all' ? 108 : 24;
      for (let t = Math.max(1, k - length); t <= k; t++) {
        let op = 1 - (k - t) / length;
        const a = track.j[t - 1][h],
          b = track.j[t][h];
        for (let i = -1; i <= 1; i++) {
          const v = mul(cam.rt, i * 0.0013 * cam.d);
          line(add(a, v), add(b, v), color[h], op * 0.85);
        }
      }
    }
  }
  gl.disable(gl.DEPTH_TEST);
  flush();
  gl.enable(gl.DEPTH_TEST);
}
const coords = new Float32Array(2334),
  normals = new Float32Array(2334);
function mesh(k, h) {
  const start = (k * 2 + h) * 2334;
  for (let i = 0; i < 2334; i++) coords[i] = poses[start + i] / 8000;
  normals.fill(0);
  const F = track.faces,
    p = coords;
  for (let i = 0; i < F.length; i += 3) {
    let a = F[i] * 3,
      b = F[i + 1] * 3,
      c = F[i + 2] * 3;
    let ax = p[b] - p[a],
      ay = p[b + 1] - p[a + 1],
      az = p[b + 2] - p[a + 2],
      bx = p[c] - p[a],
      by = p[c + 1] - p[a + 1],
      bz = p[c + 2] - p[a + 2];
    let x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx;
    for (let k = i; k < i + 3; k++) {
      let d = F[k] * 3;
      normals[d] += x;
      normals[d + 1] += y;
      normals[d + 2] += z;
    }
  }
  for (let i = 0; i < F.length; i++) {
    let v = F[i] * 3,
      t = i * 9;
    let l = 1 / (Math.hypot(normals[v], normals[v + 1], normals[v + 2]) || 1);
    for (let c = 0; c < 3; c++) {
      tri[t + c] = p[v + c];
      tri[t + c + 3] = normals[v + c] * l;
      tri[t + c + 6] = +(c === i % 3);
    }
  }
  attr(0, mbuf, 3, 36);
  attr(1, mbuf, 3, 36, 12);
  attr(2, mbuf, 3, 36, 24);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, tri);
}
function hand(k, h, inset) {
  const uv = use(triProg, inset);
  let a = inset ? track.alpha[k][h] : 1;
  if (a <= 0.008) return;
  gl.viewport(...(inset ? windowBox : sceneBox));
  gl.uniform3fv(uv('col'), color[h]);
  gl.uniform1f(uv('opacity'), a);
  gl.uniform1i(uv('estimate'), +(track.state[k][h] >= 3));
  gl.uniform4fv(uv('crop'), windowBox);
  gl.colorMask(false, false, false, false);
  gl.drawArrays(gl.TRIANGLES, 0, track.faces.length);
  gl.colorMask(true, true, true, true);
  gl.drawArrays(gl.TRIANGLES, 0, track.faces.length);
}
function draw(k) {
  let T = track.pose[k];
  matrix = [T[0], T[4], T[8], 0, T[1], T[5], T[9], 0, T[2], T[6], T[10], 0, T[3], T[7], T[11], 1];
  Teye = matrix.slice(12, 15);
  cam = camera(k);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (k !== lastTex || force) {
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      k === 0 && video.readyState < 2 ? initial : video,
    );
    gl.activeTexture(gl.TEXTURE1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 192, 144, gl.RED, gl.UNSIGNED_BYTE, depth, k * 192 * 144);
    lastTex = k;
  }
  gl.viewport(...sceneBox);
  if (look.env) {
    const pointUniform = use(pointProg);
    gl.uniform1f(pointUniform('coverage'), Math.min(2.05, (9219260 / cloud.length) ** 0.3));
    attr(0, pbuf, 3, 10, 0, gl.SHORT);
    attr(1, pbuf, 4, 10, 6, gl.UNSIGNED_BYTE, true);
    gl.drawArrays(gl.POINTS, 0, cloud.length / 10);
    gl.disableVertexAttribArray(0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    use(liveProg);
    gl.drawArrays(gl.POINTS, 0, 192 * 144);
  } else {
    for (let i = -18; i <= 18; i++) {
      for (let ax = 0; ax < 2; ax++) {
        let p = (t) => [
          Math.floor(cam.a[0] * 10) * 0.1 + 0.1 * (ax ? i : t),
          0,
          Math.floor(cam.a[2] * 10) * 0.1 + 0.1 * (ax ? t : i),
        ];
        line(p(-18), p(18), [0.5, 0.74, 0.81], i % 5 ? 0.11 : 0.22);
      }
    }
    flush();
  }
  drawLines(k);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  for (let h = 0; h < 2; h++) {
    mesh(k, h);
    hand(k, h, false);
  }
  gl.viewport(...windowBox);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(...windowBox);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  use(rgbProg);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.SCISSOR_TEST);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  for (let h = 0; h < 2; h++) {
    mesh(k, h);
    hand(k, h, true);
  }
  frame = k;
  force = false;
  labels(k);
}
function format(t) {
  let ms = Math.floor(t / 1e3);
  return (
    [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map((x) => String(x).padStart(2, '0')).join(':') +
    '.' +
    String(ms % 1000).padStart(3, '0')
  );
}
const dot = (v, w) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2];
function pin(k, h) {
  const el = $('#pin' + h),
    st = track.state[k][h],
    r = sub(track.j[k][h], cam.eye),
    d = dot(r, cam.fw);
  let show =
    st >= 2 &&
    (st === 2 || st === 4 || (k >= 235 && k <= 274 && h === 0) || (k >= 1818 && k < 1909 && h === 1));
  let x = (0.5 + (0.5 * dot(r, cam.rt) * cam.lens[0]) / d) * stage.clientWidth;
  let y = (0.5 - (0.5 * dot(r, cam.up) * cam.lens[1]) / d) * stage.clientHeight;
  const right = (h === 1 && x < stage.clientWidth - 156) || x < 154;

  if (
    !show ||
    d < 0.02 ||
    look.mode === 'all' ||
    x < 12 ||
    x > stage.clientWidth - 12 ||
    y < 65 ||
    y > stage.clientHeight - 10
  ) {
    el.style.display = 'none';
    return;
  }
  el.className = 'pin' + (right ? ' r' : '') + (st >= 3 ? ' est' : '');
  el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
  el.style.display = 'block';
  el.lastElementChild.textContent = eyeColors[h] + ' · ' + lang.pins[st];
  if (stage.clientWidth < 550) {
    el.lastElementChild.style.marginLeft = clamp(x, 76, stage.clientWidth - 76) - x + 'px';
  } else el.lastElementChild.style.marginLeft = '';
}
function labels(k) {
  pin(k, 0);
  pin(k, 1);
  $('#frames').textContent = String(k + 1).padStart(4, '0') + ' / 2778';
  $('#now').textContent = format(track.t[k]);
  $('#seek').value = k;
  let progress = (k / 2777) * 100 + '%';
  $('#line i').style.width = progress;
  $('#line b').style.left = progress;
  for (let h = 0; h < 2; h++) {
    let el = $(h ? '#right' : '#left'),
      st = track.state[k][h];
    el.textContent = stateText[st];
    el.className = st === 2 ? 'new' : st >= 3 ? 'dim' : '';
  }
  $$('.moment').forEach((b, i) => b.classList.toggle('on', k >= events[i][0] && k <= events[i][1]));
}

let wantPlay = false,
  waiting = -1,
  waitingSince = 0,
  lastPrefetch = -1;
function prefetch(s) {
  if (s === lastPrefetch) return;
  lastPrefetch = s;
  buffered();
  const ahead = compact ? 4 : 3;
  (async () => {
    for (let next = s + 1; next <= s + ahead && next < chunkCount; next++) {
      if (s !== lastPrefetch) return;
      await Promise.all([chunk(next, next === s + 1 ? 'high' : 'auto'), stream?.ensure(next)]);
    }
  })().catch(() => {});
}
function setPlaying(play) {
  wantPlay = play;
  $('#play').innerHTML = glyph[+play];
  $('#play').setAttribute('aria-pressed', String(play));
}
function resume() {
  setPlaying(true);
  if (asked >= 0 || video.seeking || waiting >= 0) return;
  if (softStart || switching) return;
  video.play().catch((err) => {
    if (err.name !== 'AbortError') setPlaying(false);
  });
}
function tick(now) {
  if (fault) return;
  if (switching) {
    loading.hidden = false;
    loading.className = 'compact';
    message = 'buffer';
    $('#msg').textContent = lang[message];
    requestAnimationFrame(tick);
    return;
  }
  const k = asked >= 0 ? asked : present >= 0 ? present : nearest(video.currentTime);
  const s = Math.floor(k / chunkSize);
  if (softStart && k === 0 && !video.seeking) {
    if (!wantPlay && $('#start').hidden) loading.hidden = true;
    if (force) draw(0);
    if (wantPlay && now > 950) {
      loading.hidden = false;
      loading.className = 'compact';
      message = 'buffer';
      $('#msg').textContent = lang[message];
    }
    requestAnimationFrame(tick);
    return;
  }
  if (!loaded.has(s) || video.seeking || video.readyState < 2) {
    if (waiting < 0) waitingSince = now;
    if (waiting !== s) {
      waiting = s;
      stream?.ensure(s);
      if (!loaded.has(s)) {
        video.pause();
        chunk(s).catch((err) => {
          if (waiting === s) fail(err);
        });
      }
    }
    if (now - waitingSince > 180) {
      message = 'buffer';
      $('#msg').textContent = lang[message];
      loading.className = 'compact';
      loading.hidden = false;
    }
  } else {
    if (waiting >= 0 || !loading.hidden) {
      waiting = -1;
      loading.hidden = true;
    }
    if (k !== frame || force) draw(k);
    prefetch(s);
    if (asked >= 0) {
      present = k;
      asked = -1;
    }
    if (k === 2777 && video.currentTime >= 92.566 && stream && wantPlay) {
      video.pause();
      setPlaying(false);
    } else if (wantPlay && video.paused && !video.ended) resume();
  }
  requestAnimationFrame(tick);
}
function jump(i, play = false) {
  if (switching) return;
  i = clamp(i, 0, 2777);
  video.pause();
  setPlaying(play);
  present = -1;
  asked = i;
  stream?.ensure(Math.floor(i / chunkSize));
  video.currentTime = (track.t[i] + 2500) * 1e-6;
  force = true;
  $('#seek').value = i;
  $('#line i').style.width = $('#line b').style.left = (i / 2777) * 100 + '%';
  $('#now').textContent = format(track.t[i]);
}
function toggle() {
  if (wantPlay) {
    jump(asked >= 0 ? asked : frame);
  } else if (video.ended || frame === 2777) jump(0, true);
  else resume();
}
function mode(key) {
  look.mode = key;
  look.zoom = 1;
  look.angle = 0;
  look.tilt = 0;
  look.offset = [0, 0, 0];
  if (key === 'fixed')
    look.fixed = {
      a: cam.a.slice(),
      d: cam.d,
      yaw: (Math.atan2(-cam.fw[0], -cam.fw[2]) * 180) / Math.PI,
      el: (Math.asin(-cam.fw[1]) * 180) / Math.PI,
    };
  $$('.modes button').forEach((x) => {
    x.classList.toggle('sel', x.dataset.view === key);
    x.setAttribute('aria-pressed', String(x.dataset.view === key));
  });
  force = true;
}
function highlights(open) {
  $('#events').classList.toggle('open', open);
  $('#jump').setAttribute('aria-expanded', String(open));
}
function controls() {
  const seek = $('#seek'),
    info = $('#info'),
    step = (d) => jump((asked >= 0 ? asked : frame) + d);
  $('#play').onclick = toggle;
  $('#prev').onclick = () => step(-1);
  $('#next').onclick = () => step(1);
  video.onended = () => {
    setPlaying(false);
    present = 2777;
    force = true;
  };
  video.onseeked = () => {
    present = asked >= 0 ? asked : nearest(video.currentTime);
    force = true;
  };
  seek.onpointerdown = () => {
    wasPlaying = wantPlay;
  };
  let seekTimer;
  seek.oninput = () => {
    const target = +seek.value;
    clearTimeout(seekTimer);
    if (loaded.has(Math.floor(target / chunkSize))) jump(target);
    else {
      video.pause();
      setPlaying(false);
      $('#line i').style.width = $('#line b').style.left = (target / 2777) * 100 + '%';
      $('#now').textContent = format(track.t[target]);
      seekTimer = setTimeout(() => jump(target), 100);
    }
  };
  seek.onchange = () => {
    clearTimeout(seekTimer);
    jump(+seek.value, wasPlaying);
    wasPlaying = false;
  };
  seek.onpointercancel = () => {
    wasPlaying = false;
  };
  seek.onpointermove = (e) => {
    if (e.pointerType === 'touch') return;
    const rect = $('#scrub').getBoundingClientRect(),
      x = clamp(e.clientX - rect.left, 0, rect.width);
    $('#tip').textContent = format(track.t[Math.round((x / rect.width) * 2777)]);
    $('#tip').style.left = clamp(x, 48, rect.width - 48) + 'px';
    $('#tip').style.display = 'block';
  };
  seek.onpointerleave = () => ($('#tip').style.display = 'none');
  $('#speed').onclick = () => {
    let rates = [1, 1.5, 2, 0.25, 0.5, 0.75];
    video.playbackRate = rates[(rates.indexOf(video.playbackRate) + 1) % rates.length];
    video.defaultPlaybackRate = video.playbackRate;
    $('#speed').textContent = video.playbackRate + '×';
  };
  $('#dismiss').onclick = () => highlights(false);
  for (const [i, [start]] of events.entries()) {
    const b = $$('.moment')[i];
    b.querySelector('time').textContent = format(track.t[start]).slice(0, 5);
    b.onclick = () => {
      highlights(false);
      mode('follow');
      jump(start, true);
    };

    const bar = document.createElement('span');
    bar.style.left = (start / 2777) * 100 + '%';
    $('#line').prepend(bar);
  }
  language();
  $('#jump').onclick = () => highlights(!$('#events').classList.contains('open'));
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#jump,#events')) highlights(false);
  });
  for (const name of ['env', 'path', 'volume'])
    $('#' + name).onclick = (e) => {
      look[name] = !look[name];
      e.currentTarget.setAttribute('aria-pressed', String(look[name]));
      force = true;
    };
  $$('.modes button').forEach((x) => (x.onclick = () => mode(x.dataset.view)));
  $('#reset').onclick = () => mode('follow');
  const pts = new Map();
  stage.oncontextmenu = (e) => e.preventDefault();
  stage.onpointerdown = (e) => {
    if (e.target !== stage) return;
    pts.set(e.pointerId, [e.clientX, e.clientY, e.button === 2 || e.shiftKey]);
    stage.setPointerCapture(e.pointerId);
  };
  stage.onpointermove = (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1];
    if (pts.size === 2) {
      const other = [...pts.values()].find((v) => v !== p);
      const ratio =
        Math.hypot(p[0] - other[0], p[1] - other[1]) /
        Math.max(1, Math.hypot(e.clientX - other[0], e.clientY - other[1]));
      look.zoom = clamp(look.zoom * ratio, 0.13, 5);
    } else if (p[2])
      look.offset = add(
        look.offset,
        mul(sub(mul(cam.up, dy), mul(cam.rt, dx)), (cam.d * 0.86) / stage.clientHeight),
      );
    else {
      look.angle -= dx * 0.006;
      look.tilt += dy * 0.006;
    }
    p[0] = e.clientX;
    p[1] = e.clientY;
    force = true;
  };
  stage.onlostpointercapture = stage.onpointerup = stage.onpointercancel = (e) => pts.delete(e.pointerId);
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      look.zoom = clamp(look.zoom * Math.exp(e.deltaY * 0.0016), 0.13, 5);
      force = true;
    },
    { passive: false },
  );
  window.addEventListener('keydown', (e) => {
    if (info.open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ') {
      toggle();
    } else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key.toLowerCase() === 'r') mode('follow');
    else if (e.key === 'Escape') highlights(false);
    else return;
    e.preventDefault();
  });
  window.addEventListener('resize', resize);
  new ResizeObserver(resize).observe($('#inset'));
}
if (!document.fullscreenEnabled) $('#full').hidden = true;
$('#full').onclick = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
  else document.exitFullscreen?.();
};
$('#about').onclick = () => {
  const again = wantPlay;
  if (again) toggle();
  $('#info').showModal();
  $('#info').onclose = () => {
    if (again) resume();
  };
};
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fail(Error('support'));
});
init().catch(fail);
