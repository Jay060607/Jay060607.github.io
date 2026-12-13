import { del, list } from '@vercel/blob';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { maxUpload, mediaTypes, newPhotoId, photoInfo, photoPattern } from '../lib/photos.js';
import { albumFunction, failure, json } from '../lib/vercel-album.js';

const prefix = 'album/photos/';

export default albumFunction(async (request, { auth, token }) => {
  if (request.method === 'GET') {
    const photos = [];
    let cursor;
    do {
      const page = await list({ token, prefix, cursor });
      for (const blob of page.blobs) {
        if (!blob.pathname.startsWith(prefix)) continue;
        const id = blob.pathname.slice(prefix.length);
        if (photoPattern.test(id)) photos.push(photoInfo(id, blob.url));
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return json(photos.sort((a, b) => b.addedAt - a.addedAt || b.id.localeCompare(a.id)));
  }
  if (request.method !== 'POST' && request.method !== 'DELETE') return failure('请求方法有误。', 405);
  if (!auth.isOwner(request.headers.get('cookie') || '')) return failure('请先登录管理相册。', 401);

  if (request.method === 'DELETE') {
    const id = new URL(request.url).searchParams.get('id') || '';
    if (!photoPattern.test(id)) return failure('照片编号有误。', 400);
    await del(prefix + id, { token });
    return json({ deleted: true });
  }

  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return failure('上传请求格式有误。', 415);
  }
  const data = await request.json().catch(() => null);
  const contentType = data?.contentType;
  const ext = Object.keys(mediaTypes).find(key => mediaTypes[key] === contentType);
  if (!ext) return failure('请选择 JPG、PNG、WebP 或 GIF 图片。', 415);
  const pathname = prefix + newPhotoId(ext);
  const uploadToken = await generateClientTokenFromReadWriteToken({
    token,
    pathname,
    allowedContentTypes: [contentType],
    maximumSizeInBytes: maxUpload,
    validUntil: Date.now() + 5 * 60 * 1000,
    addRandomSuffix: false,
    allowOverwrite: false,
    cacheControlMaxAge: 60,
  });
  return json({ pathname, uploadToken });
});
