import { randomBytes } from "node:crypto";
import { put } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);

  return cleaned || "mitra";
}

function hasValidImageSignature(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 12) return false;

  if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    );
  }

  if (mimeType === "image/webp") {
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    return riff === "RIFF" && webp === "WEBP";
  }

  return false;
}

function resolveOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host");
  if (host) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    const protocol =
      forwardedProto ||
      (host.startsWith("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https");
    return `${protocol}://${host}`;
  }
  return request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        {
          error:
            "Penyimpanan dokumen belum dikonfigurasi (BLOB_READ_WRITE_TOKEN tidak ditemukan).",
        },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const kindRaw = formData.get("kind");
    const storeNameRaw = formData.get("storeName");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File foto tidak ditemukan." },
        { status: 400 }
      );
    }

    const kind = kindRaw === "ktp" || kindRaw === "lokasi" ? kindRaw : null;
    if (!kind) {
      return NextResponse.json(
        { error: "Jenis dokumen tidak valid." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Ukuran foto harus antara 1 byte hingga 5 MB." },
        { status: 400 }
      );
    }

    const mimeType =
      file.type === "image/jpg" ? "image/jpeg" : file.type.toLowerCase();
    const ext = MIME_TO_EXT[mimeType];
    if (!ext) {
      return NextResponse.json(
        { error: "Format foto harus JPG, PNG, atau WEBP." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasValidImageSignature(buffer, mimeType)) {
      return NextResponse.json(
        { error: "Isi file bukan gambar JPG, PNG, atau WEBP yang valid." },
        { status: 400 }
      );
    }

    const slug = slugify(
      typeof storeNameRaw === "string" ? storeNameRaw : "mitra"
    );
    const randomHex = randomBytes(8).toString("hex");
    const filename = `${kind}-${slug}-${randomHex}.${ext}`;
    const pathname = `pendaftaran/${filename}`;
    const blobAccess =
      process.env.BLOB_ACCESS === "private" ? "private" : "public";

    await put(pathname, buffer, {
      access: blobAccess,
      addRandomSuffix: false,
      contentType: mimeType,
      ttlDays: 30,
    });

    const origin = resolveOrigin(request);
    const customUrl = `${origin}/dokumen/${filename}`;

    return NextResponse.json({
      url: customUrl,
      filename,
    });
  } catch (error) {
    console.error("Upload foto gagal:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mengunggah foto. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
