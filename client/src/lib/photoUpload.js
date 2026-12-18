"use client";

/**
 * Compress an uploaded image File into a crisp square-bounded JPEG data URL
 * suitable for storing inside HealthORE profiles, doctor cards, and SOS snapshots.
 */
export async function compressProfilePhotoFile(
  file,
  { maxSize = 240, quality = 0.82 } = {}
) {
  if (!file) throw new Error("No file selected");

  let source = null;
  let width = 0;
  let height = 0;
  let closeFn = null;

  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      closeFn = () => bitmap.close?.();
    } catch {
      source = null;
    }
  }

  if (!source) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Could not read image"));
      reader.readAsDataURL(file);
    });
    const img = await new Promise((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Invalid image"));
      el.src = String(dataUrl);
    });
    source = img;
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
  }

  if (!width || !height) {
    closeFn?.();
    throw new Error("Invalid image dimensions");
  }

  const scale = Math.min(maxSize / width, maxSize / height, 1);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    closeFn?.();
    throw new Error("Canvas context unavailable");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  closeFn?.();

  return canvas.toDataURL("image/jpeg", quality);
}
