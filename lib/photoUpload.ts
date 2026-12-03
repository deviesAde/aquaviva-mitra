export interface UploadedPhoto {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sizeLabel: string;
}

const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION_PX = 1600;
const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i;

/** Formats byte count into a human-readable KB/MB label. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("IMAGE_DECODE_FAILED"));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function computeTargetDimensions(width: number, height: number): { width: number; height: number } {
  const longestSide = Math.max(width, height);
  if (longestSide <= MAX_DIMENSION_PX) {
    return { width, height };
  }
  const scale = MAX_DIMENSION_PX / longestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Validates, decodes, and re-encodes an uploaded image file for preview and WhatsApp sharing.
 * Re-encoding via canvas shrinks large camera photos and strips embedded EXIF GPS metadata.
 */
export async function processPhotoUpload(
  rawFile: File,
  outputBaseName: string
): Promise<UploadedPhoto> {
  if (!rawFile || rawFile.size === 0) {
    throw new Error("File foto kosong atau tidak dapat dibaca.");
  }

  const looksLikeImage =
    rawFile.type.startsWith("image/") || ALLOWED_IMAGE_EXTENSIONS.test(rawFile.name);
  if (!looksLikeImage) {
    throw new Error("Format file harus berupa foto (JPG, PNG, atau WebP).");
  }

  if (rawFile.size > MAX_RAW_FILE_BYTES) {
    throw new Error("Ukuran file terlalu besar (maksimal 15 MB per foto).");
  }

  const rawObjectUrl = URL.createObjectURL(rawFile);

  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageElement(rawObjectUrl);
    } catch {
      throw new Error(
        "Foto gagal dimuat. Gunakan format JPG, PNG, atau WebP yang tidak rusak."
      );
    }

    if (!img.naturalWidth || !img.naturalHeight) {
      throw new Error("Dimensi foto tidak valid.");
    }

    const target = computeTargetDimensions(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const ctx = canvas.getContext("2d");
    let finalFile = rawFile;

    if (ctx) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, target.width, target.height);
      ctx.drawImage(img, 0, 0, target.width, target.height);

      const jpegBlob = await canvasToBlob(canvas, "image/jpeg", 0.88);
      if (jpegBlob && jpegBlob.size > 0) {
        finalFile = new File([jpegBlob], `${outputBaseName}.jpg`, {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
      }
    }

    const previewUrl = URL.createObjectURL(finalFile);
    return {
      file: finalFile,
      previewUrl,
      width: target.width,
      height: target.height,
      sizeLabel: formatFileSize(finalFile.size),
    };
  } finally {
    URL.revokeObjectURL(rawObjectUrl);
  }
}

/**
 * Copies an uploaded photo to the system clipboard as PNG so desktop users can paste it
 * directly into WhatsApp Web. Returns "unsupported" if ClipboardItem image write is unavailable.
 */
export async function copyPhotoToClipboard(
  photo: UploadedPhoto
): Promise<"copied" | "unsupported"> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return "unsupported";
  }

  try {
    // ClipboardItem reliably accepts image/png across Chromium and Safari, whereas JPEG is often rejected.
    const img = await loadImageElement(photo.previewUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth || photo.width;
    canvas.height = img.naturalHeight || photo.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "unsupported";

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngBlob = await canvasToBlob(canvas, "image/png");
    if (!pngBlob) return "unsupported";

    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
    return "copied";
  } catch {
    return "unsupported";
  }
}

/** Triggers a local browser download for a processed photo file. */
export function downloadPhotoFile(photo: UploadedPhoto): void {
  const link = document.createElement("a");
  link.href = photo.previewUrl;
  link.download = photo.file.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
