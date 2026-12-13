import { createOwnerAuth } from './owner.js';

export function albumConfig() {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  const password = process.env.OWNER_PASSWORD || '';
  if (!token || password.length < 16 || password.length > 1024) return null;
  // The shared Blob credential keeps sessions valid across function instances.
  return { token, auth: createOwnerAuth(password, Buffer.from(token + '\0' + password), true) };
}

export function json(data, status = 200, headers) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export function failure(message, status) {
  return json({ error: message }, status);
}

export function albumFunction(route) {
  return {
    async fetch(request) {
      try {
        if (request.method !== 'GET' && request.headers.get('sec-fetch-site') === 'cross-site') {
          return failure('请从相册页面操作。', 403);
        }
        const config = albumConfig();
        if (!config) return failure('相册尚未配置。请检查 Vercel Blob 与管理密码。', 503);
        return await route(request, config);
      } catch (error) {
        console.error(error);
        return failure('服务器暂时无法处理，请稍后再试。', 500);
      }
    },
  };
}
