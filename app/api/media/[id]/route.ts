import fs from 'node:fs';
import path from 'node:path';
import {NextRequest, NextResponse} from 'next/server';

const MEDIA_CACHE_DIR = path.join('/tmp', '810-imported-media');

export async function GET(
  req: NextRequest,
  context: {params: Promise<{id: string}>}
) {
  const {id} = await context.params;
  const safeName = id.replace(/[^a-zA-Z0-9._-]/g, '');
  if (!safeName || safeName.includes('..')) {
    return new NextResponse('Not found', {status: 404});
  }

  const baseDir = path.resolve(MEDIA_CACHE_DIR);
  const filePath = path.resolve(baseDir, safeName);
  if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
    return new NextResponse('Not found', {status: 404});
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    return new NextResponse('Not found', {status: 404});
  }
  const contentType = safeName.endsWith('.mp4')
    ? 'video/mp4'
    : safeName.endsWith('.png')
      ? 'image/png'
      : safeName.endsWith('.webp')
        ? 'image/webp'
        : 'image/jpeg';

  const fileSize = stat.size;
  const rangeHeader = req.headers.get('range');

  if (rangeHeader && contentType === 'video/mp4') {
    const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
    if (match) {
      const start = Number.parseInt(match[1], 10);
      const end = match[2]
        ? Math.min(Number.parseInt(match[2], 10), fileSize - 1)
        : fileSize - 1;
      if (start >= 0 && start < fileSize && end >= start) {
        const chunkSize = end - start + 1;
        const fd = fs.openSync(filePath, 'r');
        const chunk = Buffer.alloc(chunkSize);
        fs.readSync(fd, chunk, 0, chunkSize, start);
        fs.closeSync(fd);
        return new NextResponse(chunk, {
          status: 206,
          headers: {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
      }
    }
  }

  const buffer = fs.readFileSync(filePath);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(fileSize),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
