import {del, put} from '@vercel/blob';

/**
 * Pulled-post media (image/video) lives in Vercel Blob so it survives across
 * serverless instances. Without a Blob token (local dev) callers fall back to
 * the temporary disk cache.
 */
export function blobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function saveMedia(
  fileName: string,
  data: Buffer,
  contentType: string
): Promise<string | null> {
  if (!blobEnabled()) return null;
  try {
    const res = await put(`pulled/${fileName}`, data, {
      access: 'public',
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return res.url;
  } catch {
    return null;
  }
}

/** Remove stored media for markets that have ended (Blob URLs only). */
export async function deleteMedia(urls: (string | undefined)[]): Promise<void> {
  const blobUrls = urls.filter(
    (u): u is string => !!u && /\.blob\.vercel-storage\.com\//.test(u)
  );
  if (!blobEnabled() || blobUrls.length === 0) return;
  try {
    await del(blobUrls);
  } catch {
    // Best effort: an orphaned file only costs storage.
  }
}
