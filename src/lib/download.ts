import type { Settings } from '../types';
import type { Sheet } from './composeSheet';

export function sheetFileName(sheet: Sheet, settings: Settings): string {
  return `sprite_${sheet.frameCount}f_${settings.frameWidth}x${settings.frameHeight}_gap${settings.gap}.png`;
}

/** Sheet canvas → PNG blob → hidden <a download> → revoke. */
export function downloadSheetPng(sheet: Sheet, settings: Settings): Promise<void> {
  return new Promise((resolve, reject) => {
    sheet.canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('export failed'));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sheetFileName(sheet, settings);
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      resolve();
    }, 'image/png');
  });
}
