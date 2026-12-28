/**
 * 말랑이 이모티콘 시트 → 배경 제거 → 한 마리씩 분할 → 360×360 PNG
 *
 * Usage:
 *   node scripts/mascot-emoticons.mjs <시트 이미지> --names payday,piggy-bank,... [옵션]
 *
 * 옵션:
 *   --names a,b,c   파일 이름(확장자 없이). 왼쪽 위부터 오른쪽으로, 다음 줄로. 건너뛸 칸은 "-"
 *   --grid 4x2      시트의 칸 수(가로x세로). 기본 4x2, 한 장짜리는 1x1
 *   --out <폴더>    저장 위치. 기본 apps/web/public/brand/emoticons/plain
 *   --size 360      한 변 길이(px)
 *   --preview <png> 검수용 미리보기를 이 경로에 저장(밝은·어두운 배경, 채팅 아바타 크기)
 *   --tolerance 60  배경으로 볼 색 차이. 배경이 남으면 올리고, 그림이 파이면 내린다
 *   --force         같은 이름의 파일을 덮어쓴다
 *
 * 프롬프트와 시트별 명령은 assets/mascot/emoticon-prompts.md 참고.
 * 배경은 단색 마젠타(#FF00FF)를 권한다. Gemini의 "투명" 배경은 회색 체커보드가 그대로 그려진
 * 불투명 그림이라, 지울 수는 있어도 팔 사이처럼 막힌 틈은 자동으로 지우지 못한다.
 */
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = join(ROOT, 'apps/web/public/brand/emoticons/plain');

/** 결과물 가장자리 여백(px, 360 기준). 기존 이모티콘과 같은 값 */
const PADDING_RATIO = 10 / 360;
/** 칸 넓이의 이 비율보다 크면 캐릭터 몸, 작으면 하트·동전 같은 딸린 조각으로 본다 */
const BODY_RATIO = 0.08;
/** 딸린 조각이 몸에서 칸 크기의 이 비율보다 멀면 잡티로 보고 버린다 */
const STRAY_RATIO = 0.25;
/** 이 픽셀 수보다 작은 조각·구멍은 무시한다 */
const MIN_AREA = 12;

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function readOptions() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: {
        names: { type: 'string' },
        grid: { type: 'string', default: '4x2' },
        out: { type: 'string', default: DEFAULT_OUT },
        size: { type: 'string', default: '360' },
        preview: { type: 'string' },
        tolerance: { type: 'string', default: '60' },
        force: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    fail(error.message);
  }
  const { values, positionals } = parsed;
  if (positionals.length !== 1 || !values.names) {
    fail('사용법: node scripts/mascot-emoticons.mjs <시트 이미지> --names a,b,c [--grid 4x2]');
  }

  const grid = /^([1-9]\d*)x([1-9]\d*)$/.exec(values.grid);
  if (!grid) fail(`--grid 는 4x2 처럼 적어 주세요 (받은 값: ${values.grid})`);
  const cols = Number(grid[1]);
  const rows = Number(grid[2]);

  const names = values.names.split(',').map((name) => name.trim());
  if (names.length !== cols * rows) {
    fail(
      `이름은 ${cols * rows}개여야 해요 (받은 개수: ${names.length}). 건너뛸 칸은 "-"로 적어요.`
    );
  }
  const used = names.filter((name) => name !== '-');
  const invalid = used.find((name) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name));
  if (invalid !== undefined) fail(`이름은 영문 소문자·숫자·하이픈만 써요: "${invalid}"`);
  if (new Set(used).size !== used.length) fail('이름이 겹쳐요.');

  const size = Number(values.size);
  if (!Number.isInteger(size) || size < 32) fail('--size 는 32 이상의 정수여야 해요.');
  const tolerance = Number(values.tolerance);
  if (!(tolerance > 0)) fail('--tolerance 는 0보다 커야 해요.');

  return {
    input: resolve(positionals[0]),
    names,
    cols,
    rows,
    size,
    tolerance,
    out: resolve(values.out),
    preview: values.preview && resolve(values.preview),
    force: values.force,
  };
}

const distance = (r, g, b, color) => Math.hypot(r - color[0], g - color[1], b - color[2]);
const saturation = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);

/** 가장자리 픽셀에서 배경색을 찾는다. 단색이면 1개, 체커보드면 2개 */
function findBackground(data, width, height) {
  const buckets = new Map();
  let total = 0;
  const ring = Math.max(2, Math.round(Math.min(width, height) * 0.01));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const isEdge = x < ring || y < ring || x >= width - ring || y >= height - ring;
      if (!isEdge) continue;
      const i = (y * width + x) * 4;
      const key = [data[i] >> 4, data[i + 1] >> 4, data[i + 2] >> 4].join();
      const bucket = buckets.get(key) ?? [0, 0, 0, 0];
      for (let c = 0; c < 3; c++) bucket[c] += data[i + c];
      bucket[3]++;
      buckets.set(key, bucket);
      total++;
    }
  }
  const colors = [];
  for (const [r, g, b, count] of [...buckets.values()].sort((a, z) => z[3] - a[3])) {
    if (count / total < 0.1 || colors.length === 2) break;
    const color = [r / count, g / count, b / count];
    // 같은 색이 양자화 경계에서 둘로 갈린 경우는 하나로 본다
    if (colors.every((other) => distance(...color, other) > 24)) colors.push(color);
  }
  return colors;
}

/** 색 c와 배경(단색이면 점, 체커보드면 두 색을 잇는 선분) 사이의 거리 */
function backgroundDistance(r, g, b, [a, z]) {
  if (!z) return distance(r, g, b, a);
  const axis = [z[0] - a[0], z[1] - a[1], z[2] - a[2]];
  const length = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2;
  const dot = (r - a[0]) * axis[0] + (g - a[1]) * axis[1] + (b - a[2]) * axis[2];
  const t = Math.min(1, Math.max(0, dot / length));
  return distance(r, g, b, [a[0] + axis[0] * t, a[1] + axis[1] * t, a[2] + axis[2] * t]);
}

/** 조건에 맞는 픽셀을 이어진 덩어리로 묶는다 */
function findComponents(width, height, matches, diagonal) {
  const labels = new Int32Array(width * height).fill(-1);
  const components = [];
  const stack = [];
  for (let start = 0; start < labels.length; start++) {
    if (labels[start] !== -1 || !matches(start)) continue;
    const id = components.length;
    const item = { id, area: 0, x0: width, y0: height, x1: 0, y1: 0, sumX: 0, sumY: 0 };
    item.touchesEdge = false;
    components.push(item);
    labels[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const p = stack.pop();
      const x = p % width;
      const y = (p - x) / width;
      item.area++;
      item.sumX += x;
      item.sumY += y;
      item.x0 = Math.min(item.x0, x);
      item.x1 = Math.max(item.x1, x);
      item.y0 = Math.min(item.y0, y);
      item.y1 = Math.max(item.y1, y);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) item.touchesEdge = true;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx === 0 && dy === 0) || (!diagonal && dx !== 0 && dy !== 0)) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const next = ny * width + nx;
          if (labels[next] !== -1 || !matches(next)) continue;
          labels[next] = id;
          stack.push(next);
        }
      }
    }
  }
  return { labels, components };
}

/**
 * 배경을 지운 자리와 맞닿은 테두리에는 배경색이 섞여 있다. 주변의 배경색·그림색으로 섞인 비율을
 * 되짚어 투명도로 바꾸고 색은 그림색으로 돌린다. 이걸 안 하면 마젠타 테가 남는다.
 */
function cleanEdges(data, width, height, removed) {
  const EDGE = 2;
  const isEdge = new Uint8Array(removed.length);
  for (let p = 0; p < removed.length; p++) {
    if (!removed[p]) continue;
    const x = p % width;
    const y = (p - x) / width;
    for (let ny = Math.max(0, y - EDGE); ny <= Math.min(height - 1, y + EDGE); ny++) {
      for (let nx = Math.max(0, x - EDGE); nx <= Math.min(width - 1, x + EDGE); nx++) {
        const q = ny * width + nx;
        if (!removed[q]) isEdge[q] = 1;
      }
    }
  }

  const source = Buffer.from(data);
  const average = (x, y, radius, accepts) => {
    const sum = [0, 0, 0];
    let count = 0;
    for (let ny = Math.max(0, y - radius); ny <= Math.min(height - 1, y + radius); ny++) {
      for (let nx = Math.max(0, x - radius); nx <= Math.min(width - 1, x + radius); nx++) {
        const q = ny * width + nx;
        if (!accepts(q)) continue;
        for (let c = 0; c < 3; c++) sum[c] += source[q * 4 + c];
        count++;
      }
    }
    return count > 0 ? sum.map((value) => value / count) : null;
  };

  for (let p = 0; p < removed.length; p++) {
    if (!isEdge[p]) continue;
    const x = p % width;
    const y = (p - x) / width;
    const back = average(x, y, 3, (q) => removed[q] === 1);
    // 얇은 선처럼 안쪽 픽셀이 없으면 흰 테두리로 본다
    const front = average(x, y, 3, (q) => !removed[q] && !isEdge[q]) ?? [255, 255, 255];
    const axis = front.map((value, c) => value - back[c]);
    const length = axis.reduce((sum, value) => sum + value * value, 0);
    if (length < 400) continue;
    const i = p * 4;
    const dot = axis.reduce((sum, value, c) => sum + (source[i + c] - back[c]) * value, 0);
    const alpha = Math.min(1, Math.max(0, dot / length));
    if (alpha > 0.97) continue;
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(front[c]);
    data[i + 3] = Math.round(alpha * 255);
  }
}

function removeBackground(data, width, height, tolerance) {
  let transparent = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 16) transparent++;
  if (transparent / (width * height) > 0.05) {
    console.log('· 이미 투명한 배경이라 배경 제거는 건너뛰어요.');
    return;
  }

  const colors = findBackground(data, width, height);
  if (colors.length === 0) fail('배경색을 찾지 못했어요. 단색 배경으로 다시 뽑아 주세요.');
  const hex = colors.map(
    (color) => `#${color.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
  );
  console.log(`· 배경색: ${hex.join(' / ')}${colors.length === 2 ? ' (체커보드)' : ''}`);
  if (colors.some((color) => Math.min(...color) > 215)) {
    fail(
      '배경이 흰색에 가까워 스티커의 흰 테두리와 구분할 수 없어요. 마젠타 배경으로 다시 뽑아 주세요.'
    );
  }

  const isVivid = colors.every((color) => saturation(color) > 120);
  // 무채색 배경은 갈색 외곽선·회색 소품과 가까우니 더 좁게 잡는다
  const limit = isVivid ? tolerance : Math.min(tolerance, 26);
  const isBackground = (p) =>
    backgroundDistance(data[p * 4], data[p * 4 + 1], data[p * 4 + 2], colors) < limit;

  const { labels, components } = findComponents(width, height, isBackground, false);
  // 무채색 배경에서는 눈·외곽선의 자잘한 회색 점까지 걸리므로 눈에 띄는 크기만 센다
  const minHole = isVivid ? MIN_AREA : Math.max(MIN_AREA, (width * height) / 20000);
  let holes = 0;
  const shouldRemove = components.map((item) => {
    if (item.touchesEdge) return true;
    if (item.area < minHole) return false;
    holes++;
    return isVivid;
  });
  if (holes > 0) {
    console.log(
      isVivid
        ? `· 그림 안쪽에 막힌 배경 ${holes}곳도 지웠어요.`
        : `⚠ 그림 안쪽에 배경처럼 보이는 곳이 ${holes}곳 있어요. 그림일 수도 있어 지우지 않았으니 확인해 주세요.`
    );
  }

  const removed = new Uint8Array(width * height);
  for (let p = 0; p < removed.length; p++) {
    if (labels[p] === -1 || !shouldRemove[labels[p]]) continue;
    removed[p] = 1;
    data[p * 4 + 3] = 0;
  }
  cleanEdges(data, width, height, removed);
}

/** 두 상자 사이의 빈틈(px). 겹치면 0 */
function boxGap(a, b) {
  const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
  const dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1);
  return Math.hypot(dx, dy);
}

/** 덩어리마다 몇 번째 칸인지 정한다. 하트·동전 같은 조각은 가장 가까운 몸을 따라간다 */
function assignCells(components, width, height, cols, rows, names) {
  const cellW = width / cols;
  const cellH = height / rows;
  const label = (cell) => `${cell + 1}번째 칸(${names[cell]})`;
  const cells = new Map();
  const bodies = components.filter((item) => item.area > cellW * cellH * BODY_RATIO);

  for (const body of bodies) {
    const col = Math.min(cols - 1, Math.floor(body.sumX / body.area / cellW));
    const row = Math.min(rows - 1, Math.floor(body.sumY / body.area / cellH));
    const cell = row * cols + col;
    if (body.x1 - body.x0 > cellW * 1.35 || body.y1 - body.y0 > cellH * 1.35) {
      fail(
        `${label(cell)} 그림이 옆 칸과 붙어 있어요. 간격을 넓혀 다시 뽑거나 --grid 를 확인해 주세요.`
      );
    }
    cells.set(body.id, cell);
  }

  // 칸 수를 잘못 적으면 두 마리가 한 장에 합쳐진다. 커플 그림일 수도 있어 막지는 않고 알린다
  for (const cell of new Set(cells.values())) {
    const count = bodies.filter((body) => cells.get(body.id) === cell).length;
    if (count > 1 && names[cell] !== '-') {
      console.log(
        `⚠ ${label(cell)}에 떨어진 그림이 ${count}개 있어 한 장으로 합쳤어요. 의도한 게 아니면 --grid 를 확인해 주세요.`
      );
    }
  }

  const found = new Set(cells.values());
  const missing = names.map((_, cell) => cell).filter((c) => names[c] !== '-' && !found.has(c));
  if (missing.length > 0) {
    fail(
      `그림을 찾지 못한 칸이 있어요: ${missing.map(label).join(', ')}. --grid 를 확인해 주세요.`
    );
  }

  let strays = 0;
  for (const item of components) {
    if (cells.has(item.id) || item.area < MIN_AREA) continue;
    let nearest = null;
    let nearestGap = Infinity;
    for (const body of bodies) {
      const gap = boxGap(item, body);
      if (gap < nearestGap) [nearest, nearestGap] = [body, gap];
    }
    if (nearestGap > Math.min(cellW, cellH) * STRAY_RATIO) strays++;
    else cells.set(item.id, cells.get(nearest.id));
  }
  if (strays > 0) console.log(`· 그림에서 멀리 떨어진 조각 ${strays}개는 버렸어요.`);
  return cells;
}

async function cropCell({ data, width, labels, components, cells, cell, size, name }) {
  const own = components.filter((item) => cells.get(item.id) === cell);
  const x0 = Math.min(...own.map((item) => item.x0));
  const y0 = Math.min(...own.map((item) => item.y0));
  const w = Math.max(...own.map((item) => item.x1)) - x0 + 1;
  const h = Math.max(...own.map((item) => item.y1)) - y0 + 1;
  const crop = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y + y0) * width + x + x0;
      if (labels[p] === -1 || cells.get(labels[p]) !== cell) continue;
      data.copy(crop, (y * w + x) * 4, p * 4, p * 4 + 4);
    }
  }

  const inner = Math.round(size * (1 - PADDING_RATIO * 2));
  if (Math.max(w, h) < inner * 0.9) {
    console.log(`⚠ ${name}: 원본이 ${w}×${h}px라 늘려서 흐릴 수 있어요. 더 큰 시트로 뽑아 주세요.`);
  }
  const resized = await sharp(crop, { raw: { width: w, height: h, channels: 4 } })
    .resize(inner, inner, { fit: 'inside' })
    .png()
    .toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: resized, gravity: 'centre' }])
    .png({ palette: true, quality: 90, effort: 10 })
    .toBuffer();
}

/** 밝은 배경·어두운 배경·채팅 아바타 크기(36px, 2배율)로 나란히 놓은 검수용 그림 */
async function writePreview(path, results) {
  const TILE = 200;
  const AVATAR = 72;
  const cols = Math.min(4, results.length);
  const rows = Math.ceil(results.length / cols);
  const blockH = TILE * 2 + AVATAR + 16;
  const layers = [];
  for (const [index, { image }] of results.entries()) {
    const left = (index % cols) * TILE;
    const top = Math.floor(index / cols) * blockH;
    const tile = await sharp(image).resize(TILE, TILE).png().toBuffer();
    const avatar = await sharp(image).resize(AVATAR, AVATAR).png().toBuffer();
    const dark = { width: TILE, height: TILE, channels: 4, background: '#302D2A' };
    layers.push(
      { input: tile, left, top },
      { input: await sharp({ create: dark }).png().toBuffer(), left, top: top + TILE },
      { input: tile, left, top: top + TILE },
      { input: avatar, left: left + (TILE - AVATAR) / 2, top: top + TILE * 2 + 8 }
    );
  }
  await mkdir(dirname(path), { recursive: true });
  await sharp({
    create: { width: cols * TILE, height: rows * blockH, channels: 4, background: '#F3F1ED' },
  })
    .composite(layers)
    .png()
    .toFile(path);
}

async function exists(path) {
  return access(path).then(
    () => true,
    () => false
  );
}

async function main() {
  const { input, names, cols, rows, size, tolerance, out, preview, force } = readOptions();
  if (!(await exists(input))) fail(`시트 이미지를 찾을 수 없어요: ${input}`);
  if (!force) {
    for (const name of names) {
      if (name !== '-' && (await exists(join(out, `${name}.png`)))) {
        fail(`${name}.png 가 이미 있어요. 덮어쓰려면 --force 를 붙여 주세요.`);
      }
    }
  }

  const { data, info } = await sharp(input)
    .rotate()
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  console.log(`· 시트 ${width}×${height}px, ${cols}×${rows}칸`);

  removeBackground(data, width, height, tolerance);
  const { labels, components } = findComponents(width, height, (p) => data[p * 4 + 3] >= 16, true);
  const cells = assignCells(components, width, height, cols, rows, names);

  // 전부 만들어진 뒤에 저장한다. 중간에 실패해 반만 바뀌는 일을 막는다
  const results = [];
  for (const [cell, name] of names.entries()) {
    if (name === '-') continue;
    const image = await cropCell({ data, width, labels, components, cells, cell, size, name });
    results.push({ name, image });
  }
  if (results.length === 0) fail('저장할 그림이 없어요.');

  await mkdir(out, { recursive: true });
  for (const { name, image } of results) {
    const path = join(out, `${name}.png`);
    await writeFile(path, image);
    console.log(`✓ ${path} (${Math.round(image.length / 1024)}KB)`);
  }
  if (preview) {
    await writePreview(preview, results);
    console.log(`✓ 미리보기 ${preview}`);
  }
}

await main();
