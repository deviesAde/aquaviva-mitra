import { BlobNotFoundError, get } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";

const FILENAME_PATTERN =
  /^(ktp|lokasi)-[a-z0-9-]+-[a-f0-9]{16}\.(jpg|png|webp)$/;

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const SECURITY_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noimageindex",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;

  if (!FILENAME_PATTERN.test(filename)) {
    return new NextResponse("Dokumen tidak ditemukan.", {
      status: 404,
      headers: SECURITY_HEADERS,
    });
  }

  try {
    const blobAccess =
      process.env.BLOB_ACCESS === "private" ? "private" : "public";
    const result = await get(`pendaftaran/${filename}`, {
      access: blobAccess,
      useCache: false,
    });

    if (!result || result.statusCode !== 200 || !result.stream) {
      return new NextResponse("Dokumen tidak ditemukan.", {
        status: 404,
        headers: SECURITY_HEADERS,
      });
    }

    const ext = filename.split(".").pop() || "jpg";
    const contentType =
      result.blob.contentType || EXT_TO_MIME[ext] || "image/jpeg";

    return new NextResponse(result.stream, {
      status: 200,
      headers: {
        ...SECURITY_HEADERS,
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${filename}"`,
        "Content-Length": String(result.blob.size),
      },
    });
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      return new NextResponse("Dokumen tidak ditemukan.", {
        status: 404,
        headers: SECURITY_HEADERS,
      });
    }

    console.error("Gagal mengambil dokumen:", error);
    return new NextResponse("Gagal memuat dokumen.", {
      status: 500,
      headers: SECURITY_HEADERS,
    });
  }
}
