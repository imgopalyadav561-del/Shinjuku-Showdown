/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SlicedFrame {
  id: number;
  dataUrl: string;
  width: number;
  height: number;
  localBottomOffset: number;
}

export async function sliceAnimationStrip(
  imageUrl: string,
  tolerance = 22
): Promise<SlicedFrame[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context error'));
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

      const isBg = (r: number, g: number, b: number, a: number) => {
        if (a < 10) return true;
        return (
          Math.abs(r - bgR) <= tolerance &&
          Math.abs(g - bgG) <= tolerance &&
          Math.abs(b - bgB) <= tolerance
        );
      };

      const colHasContent = new Array(width).fill(false);
      for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
          const idx = (y * width + x) * 4;
          if (!isBg(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
            colHasContent[x] = true;
            break;
          }
        }
      }

      const rawBoxes: { minX: number; maxX: number; minY: number; maxY: number }[] = [];
      let inSpan = false;
      let minX = 0;

      for (let x = 0; x < width; x++) {
        if (colHasContent[x]) {
          if (!inSpan) {
            inSpan = true;
            minX = x;
          }
        } else {
          if (inSpan) {
            inSpan = false;
            const maxX = x - 1;
            let minY = height, maxY = 0;
            for (let cx = minX; cx <= maxX; cx++) {
              for (let cy = 0; cy < height; cy++) {
                const idx = (cy * width + cx) * 4;
                if (!isBg(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
                  if (cy < minY) minY = cy;
                  if (cy > maxY) maxY = cy;
                }
              }
            }
            if (minY <= maxY) {
              rawBoxes.push({ minX, maxX, minY, maxY });
            }
          }
        }
      }
      if (inSpan) {
        const maxX = width - 1;
        let minY = height, maxY = 0;
        for (let cx = minX; cx <= maxX; cx++) {
          for (let cy = 0; cy < height; cy++) {
            const idx = (cy * width + cx) * 4;
            if (!isBg(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;
            }
          }
        }
        if (minY <= maxY) {
          rawBoxes.push({ minX, maxX, minY, maxY });
        }
      }

      const filteredBoxes = rawBoxes.filter((box) => {
        const boxWidth = box.maxX - box.minX + 1;
        const boxHeight = box.maxY - box.minY + 1;
        if (boxHeight < 26 || boxWidth < 14) {
          return false;
        }
        if (box.minX < 100 && box.minY < 35 && boxHeight < 25) {
          return false;
        }
        return true;
      });

      const frames: SlicedFrame[] = filteredBoxes.map((box, idx) => {
        const fWidth = box.maxX - box.minX + 1;
        const fHeight = box.maxY - box.minY + 1;
        const fCanvas = document.createElement('canvas');
        fCanvas.width = fWidth;
        fCanvas.height = fHeight;
        const fCtx = fCanvas.getContext('2d');
        if (fCtx) {
          fCtx.imageSmoothingEnabled = false;
          const croppedData = ctx.getImageData(box.minX, box.minY, fWidth, fHeight);
          const cPixels = croppedData.data;
          for (let i = 0; i < cPixels.length; i += 4) {
            if (isBg(cPixels[i], cPixels[i + 1], cPixels[i + 2], cPixels[i + 3])) {
              cPixels[i + 3] = 0;
            }
          }
          fCtx.putImageData(croppedData, 0, 0);
        }
        return {
          id: idx,
          dataUrl: fCanvas.toDataURL(),
          width: fWidth,
          height: fHeight,
          localBottomOffset: fHeight,
        };
      });

      resolve(frames);
    };
    img.onerror = (err) => reject(err);
    img.src = imageUrl;
  });
}

export async function sliceSukunaStrip(
  imageUrl: string
): Promise<SlicedFrame[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context error'));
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

      const isGreenBg = (r: number, g: number, b: number, a: number) => {
        if (a < 10) return true;
        // Green screen condition
        if (g > 130 && g > r * 1.25 && g > b * 1.25) return true;
        // Top-left match tolerance 35
        if (
          Math.abs(r - bgR) <= 35 &&
          Math.abs(g - bgG) <= 35 &&
          Math.abs(b - bgB) <= 35
        ) {
          return true;
        }
        return false;
      };

      const colHasContent = new Array(width).fill(false);
      for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
          const idx = (y * width + x) * 4;
          if (!isGreenBg(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
            colHasContent[x] = true;
            break;
          }
        }
      }

      const rawBoxes: { minX: number; maxX: number; minY: number; maxY: number }[] = [];
      let inSpan = false;
      let minX = 0;

      for (let x = 0; x < width; x++) {
        if (colHasContent[x]) {
          if (!inSpan) {
            inSpan = true;
            minX = x;
          }
        } else {
          if (inSpan) {
            inSpan = false;
            const maxX = x - 1;
            let minY = height, maxY = 0;
            for (let cx = minX; cx <= maxX; cx++) {
              for (let cy = 0; cy < height; cy++) {
                const idx = (cy * width + cx) * 4;
                if (!isGreenBg(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
                  if (cy < minY) minY = cy;
                  if (cy > maxY) maxY = cy;
                }
              }
            }
            if (minY <= maxY) {
              rawBoxes.push({ minX, maxX, minY, maxY });
            }
          }
        }
      }
      if (inSpan) {
        const maxX = width - 1;
        let minY = height, maxY = 0;
        for (let cx = minX; cx <= maxX; cx++) {
          for (let cy = 0; cy < height; cy++) {
            const idx = (cy * width + cx) * 4;
            if (!isGreenBg(data[idx], data[idx + 1], data[idx + 2], data[idx + 3])) {
              if (cy < minY) minY = cy;
              if (cy > maxY) maxY = cy;
            }
          }
        }
        if (minY <= maxY) {
          rawBoxes.push({ minX, maxX, minY, maxY });
        }
      }

      const filteredBoxes = rawBoxes.filter((box) => {
        const boxWidth = box.maxX - box.minX + 1;
        const boxHeight = box.maxY - box.minY + 1;
        if (boxHeight < 26 || boxWidth < 14) {
          return false;
        }
        return true;
      });

      const frames: SlicedFrame[] = filteredBoxes.map((box, idx) => {
        const fWidth = box.maxX - box.minX + 1;
        const fHeight = box.maxY - box.minY + 1;
        const fCanvas = document.createElement('canvas');
        fCanvas.width = fWidth;
        fCanvas.height = fHeight;
        const fCtx = fCanvas.getContext('2d');
        if (fCtx) {
          fCtx.imageSmoothingEnabled = false;
          const croppedData = ctx.getImageData(box.minX, box.minY, fWidth, fHeight);
          const cPixels = croppedData.data;
          for (let i = 0; i < cPixels.length; i += 4) {
            if (isGreenBg(cPixels[i], cPixels[i + 1], cPixels[i + 2], cPixels[i + 3])) {
              cPixels[i + 3] = 0;
            }
          }
          fCtx.putImageData(croppedData, 0, 0);
        }
        return {
          id: idx,
          dataUrl: fCanvas.toDataURL(),
          width: fWidth,
          height: fHeight,
          localBottomOffset: fHeight,
        };
      });

      resolve(frames);
    };
    img.onerror = (err) => reject(err);
    img.src = imageUrl;
  });
}
