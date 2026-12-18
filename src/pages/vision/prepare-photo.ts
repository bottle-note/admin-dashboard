/**
 * 업로드 전 사진 준비
 * - 서버는 JPEG와 HEIC만 받고 4MB를 넘는 사진은 거절한다
 * - PNG·WebP처럼 브라우저가 읽을 수 있는 다른 형식과 4MB를 넘는 사진은 브라우저에서 JPEG로 바꿔 올린다
 */

export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

const SERVER_TYPES = ['image/jpeg', 'image/heic', 'image/heif'];
const SERVER_EXTENSIONS = /\.(jpe?g|heic|heif)$/i;
const IMAGE_EXTENSIONS = /\.(jpe?g|heic|heif|png|webp|gif|bmp|avif)$/i;

// 긴 변 기준. 첫 시도로도 한도를 넘으면 더 작게 다시 만든다
const ATTEMPTS = [
  { maxSide: 2400, quality: 0.85 },
  { maxSide: 1600, quality: 0.8 },
];

export type PreparedPhoto = { file: File; notice: string | null } | { error: string };

function isServerFormat(file: File) {
  // HEIC는 브라우저가 type을 비워 줄 수 있어 확장자도 함께 본다
  return (
    SERVER_TYPES.includes(file.type) || (file.type === '' && SERVER_EXTENSIONS.test(file.name))
  );
}

function isImage(file: File) {
  return file.type.startsWith('image/') || (file.type === '' && IMAGE_EXTENSIONS.test(file.name));
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))}KB`
    : `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

function toJpegBlob(bitmap: ImageBitmap, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);
  // 투명한 배경은 JPEG에서 검게 바뀌므로 흰색으로 채운다
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** 한도 이하의 JPEG로 바꾼다. 브라우저가 읽지 못하거나 줄여도 한도를 넘으면 null */
async function convertToJpeg(file: File): Promise<File | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }

  try {
    for (const { maxSide, quality } of ATTEMPTS) {
      const blob = await toJpegBlob(bitmap, maxSide, quality);
      if (blob && blob.size <= MAX_PHOTO_BYTES) {
        return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', {
          type: 'image/jpeg',
        });
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}

/** 서버가 받는 형식과 크기로 사진을 준비한다 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!isImage(file)) return { error: '이미지 파일만 올릴 수 있습니다.' };
  if (isServerFormat(file) && file.size <= MAX_PHOTO_BYTES) return { file, notice: null };

  const converted = await convertToJpeg(file);
  if (!converted) {
    return {
      error: isServerFormat(file)
        ? '사진이 4MB를 넘고 이 브라우저에서 줄일 수 없습니다. 더 작은 사진을 올려 주세요.'
        : '이 브라우저에서 읽을 수 없는 형식입니다. JPEG로 바꿔서 올려 주세요.',
    };
  }

  const reasons = [
    isServerFormat(file) ? null : 'JPEG로 바꿨습니다',
    file.size > MAX_PHOTO_BYTES ? '4MB 이하로 줄였습니다' : null,
  ].filter(Boolean);
  return {
    file: converted,
    notice: `${reasons.join(' · ')} (${formatSize(file.size)} → ${formatSize(converted.size)})`,
  };
}
