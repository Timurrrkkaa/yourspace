/**
 * Reads an image file, downsizes it and returns a compressed JPEG data URL.
 * Images are stored directly in Firestore documents (limit 1 MiB per document),
 * so we keep them small. Switch to Cloud Storage later for larger media.
 */
export function readImage(file: File, max = 800, maxChars = 600_000): Promise<{ data: string; ratio: number } | null> {
  return new Promise(resolve => {
    const fr = new FileReader();
    fr.onerror = () => resolve(null);
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => resolve(null);
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * k));
        c.height = Math.max(1, Math.round(im.height * k));
        c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height);
        let q = 0.82;
        let data = c.toDataURL('image/jpeg', q);
        while (data.length > maxChars && q > 0.4) {
          q -= 0.1;
          data = c.toDataURL('image/jpeg', q);
        }
        resolve({ data, ratio: c.height / c.width });
      };
      im.src = String(fr.result);
    };
    fr.readAsDataURL(file);
  });
}
