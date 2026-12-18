/**
 * 휴대폰 카메라 사진은 업로드 한도(4MB)를 자주 넘으므로 올리기 전에 브라우저에서 줄인다
 */

export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

// 긴 변 기준. 첫 시도로도 한도를 넘으면 더 작게 다시 만든다
const ATTEMPTS = [
  { maxSide: 2400, quality: 0.85 },
  { maxSide: 1600, quality: 0.8 },
];

function toJpegBlob(bitmap: ImageBitmap, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/** 한도 이하의 JPEG로 줄인다. 브라우저가 읽지 못하는 형식이거나 줄여도 한도를 넘으면 null */
export async function shrinkPhoto(file: File): Promise<File | null> {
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
        return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
      }
    }
    return null;
  } finally {
    bitmap.close();
  }
}
