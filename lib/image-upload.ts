export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type UploadPhotoKind = "ktp" | "lokasi";

export interface PhotoAsset {
  file: File;
  previewUrl: string;
  originalSize: number;
  compressedSize: number;
}

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export function validateImageFile(file: File): string | null {
  if (!file || file.size === 0) {
    return "File foto kosong atau tidak valid.";
  }

  const normalizedType = file.type === "image/jpg" ? "image/jpeg" : file.type;
  const hasAllowedType = (ALLOWED_IMAGE_TYPES as readonly string[]).includes(
    normalizedType
  );
  const hasAllowedExt = ALLOWED_EXTENSIONS.test(file.name);

  if (!hasAllowedType && !(normalizedType === "" && hasAllowedExt)) {
    return "Format foto harus JPG, PNG, atau WEBP.";
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return "Ukuran foto maksimal 5 MB.";
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function compressImage(
  file: File,
  maxWidth = 1280,
  quality = 0.8
): Promise<File> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Gagal membaca file gambar. Pastikan file tidak rusak."));
      image.src = objectUrl;
    });

    const needsResize = img.width > maxWidth;
    const targetWidth = needsResize ? maxWidth : img.width;
    const targetHeight = Math.max(
      1,
      Math.round((img.height * targetWidth) / img.width)
    );

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    // Fill white background before drawing so PNG transparency flattens cleanly
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const outputType =
      file.type === "image/webp" ? "image/webp" : "image/jpeg";
    const outputExt = outputType === "image/webp" ? "webp" : "jpg";

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, outputType, quality);
    });

    if (!blob) {
      return file;
    }

    // Keep original if compression did not reduce size and no resize occurred
    if (!needsResize && blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^/.]+$/, "") || "foto";
    return new File([blob], `${baseName}.${outputExt}`, {
      type: outputType,
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadImageToBlob(
  file: File,
  kind: UploadPhotoKind,
  storeName?: string
): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("kind", kind);
  if (storeName && storeName.trim()) {
    formData.append("storeName", storeName.trim());
  }

  const response = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const payload = (await response.json().catch(() => null)) as {
    url?: string;
    error?: string;
  } | null;

  if (!response.ok || !payload?.url) {
    throw new Error(
      payload?.error ||
        `Gagal mengunggah foto ke server (HTTP ${response.status}). Silakan coba lagi.`
    );
  }

  return payload.url;
}
