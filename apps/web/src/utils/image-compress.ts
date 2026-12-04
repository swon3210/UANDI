/** 업로드 전 이미지 압축 (1MB 이하, 최대 1920px). 브라우저에서만 동작. */
export async function compressImage(file: File): Promise<File> {
  const imageCompression = (await import('browser-image-compression')).default;
  return imageCompression(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: 1920,
    initialQuality: 0.85,
    useWebWorker: true,
  });
}

/** 일반 사진·화면 캡처의 긴 변 상한(px). */
const PARSE_MAX_LONG_SIDE = 1920;
/** 세로로 긴 캡처에서 지킬 짧은 변(px). 휴대폰 화면 폭이라 거래 내역 글자가 그대로 읽힌다. */
const PARSE_MIN_SHORT_SIDE = 1080;
/**
 * 긴 변 절대 상한(px). OpenAI 이미지 입력 문서의 detail: 'original' 한도(gpt-5.4·5.5 기준 최대 변 6000px,
 * 32px 패치 10,000개)에 맞춘 보수적인 값이다. 넘기면 모델 쪽에서 다시 줄어들 수 있다.
 * 지금 쓰는 gpt-6-luna도 이 크기 안이면 문제없다고 보고 그대로 둔다.
 * 짧은 변 1080 × 긴 변 6000은 패치 예산 안에 들어간다.
 */
const PARSE_HARD_MAX_LONG_SIDE = 6000;

/**
 * AI 파싱용 이미지의 긴 변 목표(px).
 *
 * "긴 변 1920"만 적용하면 스크롤 캡처(예: 1080×6000)가 346×1920으로 줄어 글자를 읽을 수 없다.
 * 그래서 긴 변이 1920 이하가 되거나 짧은 변이 1080 이하가 되는 지점 중 **덜 줄이는 쪽**에서 멈춘다.
 * - 일반 사진 3000×4000 → 1440×1920 (기존과 같음)
 * - 스크롤 캡처 1080×6000 → 1080×6000 (폭 유지)
 * - 아주 긴 캡처 1080×9000 → 720×6000 (긴 변 절대 상한)
 */
export function parseImageMaxLongSide(width: number, height: number): number {
  const longSide = Math.max(width, height);
  const shortSide = Math.min(width, height);
  if (longSide <= 0 || shortSide <= 0) return PARSE_MAX_LONG_SIDE;
  const scale = Math.min(
    1,
    Math.max(PARSE_MAX_LONG_SIDE / longSide, PARSE_MIN_SHORT_SIDE / shortSide)
  );
  return Math.min(Math.round(longSide * scale), PARSE_HARD_MAX_LONG_SIDE);
}

/** 이미지의 픽셀 크기. 읽지 못하는 형식이면 null. */
async function readImageSize(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/**
 * AI 파싱(OCR)용 압축. 글자가 읽히는 해상도를 지키는 것이 우선이라 용량은 해상도 대신 JPEG 품질로 맞춘다
 * (PNG는 품질을 낮출 수 없어 라이브러리가 해상도를 깎는다 → JPEG로 바꾸고 해상도를 고정).
 */
async function compressImageForParsing(file: File): Promise<File> {
  const imageCompression = (await import('browser-image-compression')).default;
  const size = await readImageSize(file);
  return imageCompression(file, {
    maxSizeMB: 1,
    maxWidthOrHeight: size ? parseImageMaxLongSide(size.width, size.height) : PARSE_MAX_LONG_SIDE,
    initialQuality: 0.85,
    fileType: 'image/jpeg',
    alwaysKeepResolution: true,
    useWebWorker: true,
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** 압축 후 data URL과 압축 파일을 함께 반환한다(AI 파싱 입력용). */
export async function compressAndEncode(file: File): Promise<{ dataUrl: string; file: File }> {
  const compressed = await compressImageForParsing(file);
  return { dataUrl: await readFileAsDataUrl(compressed), file: compressed };
}
