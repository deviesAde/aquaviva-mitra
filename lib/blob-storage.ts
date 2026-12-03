import {
  type BlobAccessType,
  BlobError,
  type GetBlobResult,
  BlobNotFoundError,
  type PutBlobResult,
  get,
  put,
} from "@vercel/blob";

export function getPreferredBlobAccess(): BlobAccessType {
  return process.env.BLOB_ACCESS?.trim().toLowerCase() === "private"
    ? "private"
    : "public";
}

function getOppositeAccess(access: BlobAccessType): BlobAccessType {
  return access === "private" ? "public" : "private";
}

function isAccessMismatchError(error: unknown): boolean {
  if (!(error instanceof BlobError)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("private store") ||
    msg.includes("public store") ||
    msg.includes("cannot use public access") ||
    msg.includes("cannot use private access") ||
    msg.includes("access must be")
  );
}

function isTtlUnsupportedError(error: unknown): boolean {
  if (!(error instanceof BlobError)) return false;
  return error.message.toLowerCase().includes("ttl");
}

export async function putBlobWithFallback(
  pathname: string,
  body: Buffer,
  contentType: string
): Promise<PutBlobResult> {
  const preferredAccess = getPreferredBlobAccess();
  const baseOptions = {
    addRandomSuffix: false,
    contentType,
  } as const;

  try {
    return await put(pathname, body, {
      ...baseOptions,
      access: preferredAccess,
      ttlDays: 30,
    });
  } catch (firstError) {
    if (isAccessMismatchError(firstError)) {
      const fallbackAccess = getOppositeAccess(preferredAccess);
      try {
        return await put(pathname, body, {
          ...baseOptions,
          access: fallbackAccess,
          ttlDays: 30,
        });
      } catch (secondError) {
        if (isTtlUnsupportedError(secondError)) {
          return put(pathname, body, {
            ...baseOptions,
            access: fallbackAccess,
          });
        }
        throw secondError;
      }
    }

    if (isTtlUnsupportedError(firstError)) {
      return put(pathname, body, {
        ...baseOptions,
        access: preferredAccess,
      });
    }

    throw firstError;
  }
}

export async function getBlobWithFallback(
  pathname: string
): Promise<GetBlobResult | null> {
  const preferredAccess = getPreferredBlobAccess();
  const fallbackAccess = getOppositeAccess(preferredAccess);

  try {
    const result = await get(pathname, {
      access: preferredAccess,
      useCache: false,
    });
    if (result) {
      return result;
    }
  } catch (error) {
    if (!(error instanceof BlobNotFoundError) && !(error instanceof BlobError)) {
      throw error;
    }
  }

  try {
    return await get(pathname, {
      access: fallbackAccess,
      useCache: false,
    });
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      return null;
    }
    throw error;
  }
}
