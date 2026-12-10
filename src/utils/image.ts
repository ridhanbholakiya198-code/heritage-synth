import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
}

/**
 * Lets the user take a photo or choose one from the gallery.
 * Native Android → Capacitor Camera plugin. Browser → <input type="file">.
 * Resolves to null when the user cancels.
 */
export async function pickImage(kind: 'camera' | 'gallery'): Promise<Blob | string | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const photo = await Camera.getPhoto({
        quality: 85,
        width: 1600,
        allowEditing: false,
        correctOrientation: true,
        resultType: CameraResultType.DataUrl,
        source: kind === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      });
      return photo.dataUrl ?? null;
    } catch (e) {
      const msg = String((e as { message?: string })?.message ?? e);
      if (/cancel/i.test(msg)) return null;
      throw e;
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (kind === 'camera') input.setAttribute('capture', 'environment');
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read that image.'));
    img.src = src;
  });
}

/**
 * Downscales and JPEG-compresses an image so the Gemini request stays small and fast
 * (and well inside free-tier limits). The long edge is capped at `maxDim` pixels.
 */
export async function prepareImage(source: Blob | string, maxDim = 1024, quality = 0.82): Promise<PreparedImage> {
  let url: string;
  let revoke = false;
  if (typeof source === 'string') {
    url = source;
  } else {
    url = URL.createObjectURL(source);
    revoke = true;
  }
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Canvas is not available on this device.');
    g.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return { dataUrl, base64: dataUrl.split(',')[1] ?? '', mimeType: 'image/jpeg', width, height };
  } finally {
    if (revoke) URL.revokeObjectURL(url);
  }
}
