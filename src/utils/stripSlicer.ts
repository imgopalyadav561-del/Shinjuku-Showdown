/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface StripFrame {
  dataUrl: string;
  width: number;
  height: number;
  bottomOffset: number;
}

export async function sliceAnimationStrip(
  imageUrl: string,
  tolerance = 20,
  minHeightThreshold = 22
): Promise<StripFrame[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context failed'));
        return;
      }
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, img.width, img.height);
      const data = imgData.data;

      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];

      const width = img.width;
      const height = img.height;

      // 1. Remove background
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a > 10) {
          if (
            Math.abs(r - bgR) <= tolerance &&
            Math.abs(g - bgG) <= tolerance &&
            Math.abs(b - bgB) <= tolerance
          ) {
            data[i + 3] = 0;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);

      // 2. Scan columns left-to-right to find frame bounding boxes
      const colHasContent = new Uint8Array(width);
      for (let x = 0; x < width; x++) {
        let hasPixel = false;
        for (let y = 0; y < height; y++) {
          const idx = (y * width + x) * 4;
          if (data[idx + 3] > 10) {
            hasPixel = true;
            break;
          }
        }
        colHasContent[x] = hasPixel ? 1 : 0;
      }

      const rawFrames: { minX: number; maxX: number; minY: number; maxY: number }[] = [];
      let inFrame = false;
      let startX = 0;

      for (let x = 0; x < width; x++) {
        if (colHasContent[x] === 1) {
          if (!inFrame) {
            inFrame = true;
            startX = x;
          }
        } else {
          if (inFrame) {
            inFrame = false;
            const endX = x - 1;
            let minY = height, maxY = 0;
            for (let fx = startX; fx <= endX; fx++) {
              for (let fy = 0; fy < height; fy++) {
                const idx = (fy * width + fx) * 4;
                if (data[idx + 3] > 10) {
                  if (fy < minY) minY = fy;
                  if (fy > maxY) maxY = fy;
                }
              }
            }
            if (minY <= maxY) {
              rawFrames.push({ minX: startX, maxX: endX, minY, maxY });
            }
          }
        }
      }
      if (inFrame) {
        const endX = width - 1;
        let minY = height, maxY = 0;
        for (let fx = startX; fx <= endX; fx++) {
          for (let fy = 0; fy < height; fy++) {
            const idx = (fy * width + fx) * 4;
            if (data[idx + 3] > 10) {
              if (fy < minY) minY = fy;
              if (fy > maxY) maxY = fy;
            }
          }
        }
        if (minY <= maxY) {
          rawFrames.push({ minX: startX, maxX: endX, minY, maxY });
        }
      }

      // 3. Filter out text labels (< 22px tall)
      const validFrames = rawFrames.filter((f) => {
        const fHeight = f.maxY - f.minY + 1;
        return fHeight >= minHeightThreshold;
      });

      if (validFrames.length === 0 && rawFrames.length > 0) {
        validFrames.push(...rawFrames);
      }

      let maxBottomY = 0;
      validFrames.forEach((f) => {
        if (f.maxY > maxBottomY) maxBottomY = f.maxY;
      });

      const frames: StripFrame[] = validFrames.map((f) => {
        const fw = f.maxX - f.minX + 1;
        const fh = f.maxY - f.minY + 1;
        const fCanvas = document.createElement('canvas');
        fCanvas.width = fw;
        fCanvas.height = fh;
        const fCtx = fCanvas.getContext('2d');
        if (fCtx) {
          fCtx.imageSmoothingEnabled = false;
          fCtx.drawImage(
            canvas,
            f.minX, f.minY, fw, fh,
            0, 0, fw, fh
          );
        }
        return {
          dataUrl: fCanvas.toDataURL(),
          width: fw,
          height: fh,
          bottomOffset: maxBottomY - f.minY,
        };
      });

      resolve(frames);
    };
    img.onerror = (err) => reject(err);
    img.src = imageUrl;
  });
}
