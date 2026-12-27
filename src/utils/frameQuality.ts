export interface CapturedFrame {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  brightness: number;
  sharpness: number;
  isTooDark: boolean;
  isTooBlurry: boolean;
  hint: string | null;
}

const MAX_DIM = 640;

/**
 * Captures a resized JPEG frame from a live <video> element and estimates
 * center brightness and edge sharpness so clearly unusable frames aren't guessed.
 */
export function captureAndAssessFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement
): CapturedFrame | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const scale = Math.min(1, MAX_DIM / Math.max(vw, vh));
  const width = Math.max(64, Math.round(vw * scale));
  const height = Math.max(64, Math.round(vh * scale));

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, width, height);

  // Measure brightness + simple edge variance on a compact sample grid
  const sampleW = 96;
  const sampleH = 96;
  const startX = Math.floor(width * 0.15);
  const startY = Math.floor(height * 0.15);
  const cropW = Math.max(16, Math.floor(width * 0.7));
  const cropH = Math.max(16, Math.floor(height * 0.7));

  const imgData = ctx.getImageData(startX, startY, cropW, cropH);
  const data = imgData.data;

  // Subsample evenly into grayscale array
  const gray = new Float32Array(sampleW * sampleH);
  let brightnessSum = 0;

  for (let sy = 0; sy < sampleH; sy++) {
    const py = Math.min(cropH - 1, Math.floor((sy / sampleH) * cropH));
    for (let sx = 0; sx < sampleW; sx++) {
      const px = Math.min(cropW - 1, Math.floor((sx / sampleW) * cropW));
      const idx = (py * cropW + px) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[sy * sampleW + sx] = lum;
      brightnessSum += lum;
    }
  }

  const brightness = brightnessSum / (sampleW * sampleH);

  // Gradient energy sharpness proxy
  let edgeEnergy = 0;
  let edgeCount = 0;
  for (let sy = 1; sy < sampleH - 1; sy++) {
    for (let sx = 1; sx < sampleW - 1; sx++) {
      const c = gray[sy * sampleW + sx];
      const gx = gray[sy * sampleW + sx + 1] - c;
      const gy = gray[(sy + 1) * sampleW + sx] - c;
      edgeEnergy += gx * gx + gy * gy;
      edgeCount++;
    }
  }
  const sharpness = edgeCount > 0 ? Math.sqrt(edgeEnergy / edgeCount) : 0;

  const isTooDark = brightness < 26;
  const isTooBlurry = sharpness < 5.2;

  let hint: string | null = null;
  if (isTooDark) {
    hint = 'Too dark — move food into brighter light';
  } else if (isTooBlurry) {
    hint = 'Hold steady and move closer to the food';
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const comma = dataUrl.indexOf(',');
  const base64 = comma !== -1 ? dataUrl.slice(comma + 1) : dataUrl;

  return {
    dataUrl,
    base64,
    mimeType: 'image/jpeg',
    brightness,
    sharpness,
    isTooDark,
    isTooBlurry,
    hint,
  };
}

/**
 * Resizes a user-selected image file (fallback when webcam is unavailable or denied).
 */
export function resizeImageFile(file: File): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That file could not be opened as an image.'));
      img.onload = () => {
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const width = Math.max(64, Math.round(img.width * scale));
        const height = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const comma = dataUrl.indexOf(',');
        const base64 = comma !== -1 ? dataUrl.slice(comma + 1) : dataUrl;
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
