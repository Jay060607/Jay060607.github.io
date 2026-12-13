import { randomUUID } from 'node:crypto';

export const maxUpload = 20 * 1024 * 1024;
export const photoPattern = /^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|gif)$/;
export const mediaTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

export function newPhotoId(ext) {
  return Date.now() + '-' + randomUUID() + '.' + ext;
}

export function photoInfo(id, url) {
  return { id, url, addedAt: Number(id.slice(0, 13)) };
}
