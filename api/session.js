import { albumFunction, failure, json } from '../lib/vercel-album.js';

export default albumFunction(async (request, { auth }) => {
  if (request.method === 'GET') {
    return json({ owner: auth.isOwner(request.headers.get('cookie') || ''), storage: 'blob' });
  }
  if (request.method === 'DELETE') {
    return json({ owner: false }, 200, { 'Set-Cookie': auth.logoutCookie() });
  }
  if (request.method !== 'POST') return failure('请求方法有误。', 405);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return failure('登录请求格式有误。', 415);
  }
  const data = await request.json().catch(() => null);
  if (!data || typeof data.password !== 'string' || data.password.length > 1024) {
    return failure('登录请求格式有误。', 400);
  }
  if (!auth.matchesPassword(data.password)) return failure('密码不正确。', 401);
  return json({ owner: true }, 200, { 'Set-Cookie': auth.loginCookie() });
});
