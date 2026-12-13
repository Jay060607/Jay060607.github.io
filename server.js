import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createOwnerAuth } from './lib/owner.js';
import { maxUpload, mediaTypes, newPhotoId, photoInfo, photoPattern } from './lib/photos.js';

const root = dirname(fileURLToPath(import.meta.url));
const dataDir = resolve(process.env.DATA_DIR || join(root, 'data'));
const photoDir = join(dataDir, 'photos');
const host = process.env.HOST || '127.0.0.1';
const production = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);
const pages = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/album.js': ['album.js', 'text/javascript; charset=utf-8'],
};
const loginWindow = 60_000;
let failedAttempts = 0;
let lastFailureWindow = Date.now();

if ((production || host !== '127.0.0.1') && (process.env.OWNER_PASSWORD || '').length < 16) {
  throw new Error('Set OWNER_PASSWORD to at least 16 characters before starting a hosted album.');
}

await mkdir(photoDir, { recursive: true });
const password = process.env.OWNER_PASSWORD || await localPassword();
const auth = createOwnerAuth(password, randomBytes(32), production);

async function localPassword() {
  const keyPath = join(dataDir, 'owner-password.txt');
  try {
    return (await readFile(keyPath, 'utf8')).trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const generated = randomBytes(18).toString('base64url');
  await writeFile(keyPath, generated + '\n', { flag: 'wx', mode: 0o600 });
  console.log('本机管理密码已保存到 ' + keyPath);
  return generated;
}

function json(res, status, data, headers) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(data));
}

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) {
    throw new RequestError(413, '文件太大。每张照片最多 20 MB。');
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > limit) throw new RequestError(413, '文件太大。每张照片最多 20 MB。');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, total);
}

function detectImage(bytes) {
  if (bytes.length < 16) return null;
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return 'gif';
  return null;
}

function localPhoto(id) {
  return photoInfo(id, '/photos/' + id);
}

async function listPhotos() {
  const files = await readdir(photoDir, { withFileTypes: true });
  return files.filter(file => file.isFile() && photoPattern.test(file.name))
    .map(file => file.name).sort().reverse().map(localPhoto);
}

async function upload(req, res) {
  const bytes = await readBody(req, maxUpload);
  const ext = detectImage(bytes);
  if (!ext) throw new RequestError(415, '请选择 JPG、PNG、WebP 或 GIF 图片。');

  const id = newPhotoId(ext);
  const temporary = join(photoDir, id + '.uploading');
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, join(photoDir, id));
  } finally {
    await unlink(temporary).catch(error => {
      if (error.code !== 'ENOENT') console.error(error);
    });
  }
  json(res, 201, localPhoto(id));
}

async function logIn(req, res) {
  if (Date.now() - lastFailureWindow >= loginWindow) {
    failedAttempts = 0;
    lastFailureWindow = Date.now();
  }
  if (failedAttempts >= 12) throw new RequestError(429, '尝试次数过多，请稍后再试。');
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new RequestError(415, '登录请求格式有误。');
  }
  const body = await readBody(req, 4096);
  let submitted;
  try {
    submitted = JSON.parse(body.toString())?.password;
  } catch {
    throw new RequestError(400, '登录请求格式有误。');
  }
  if (!auth.matchesPassword(submitted)) {
    failedAttempts++;
    throw new RequestError(401, '密码不正确。');
  }
  failedAttempts = 0;
  json(res, 200, { owner: true }, { 'Set-Cookie': auth.loginCookie() });
}

async function sendPhoto(res, id) {
  const file = join(photoDir, id);
  const info = await stat(file);
  if (!info.isFile()) throw new RequestError(404, '照片不存在。');
  const stream = createReadStream(file);
  await new Promise((resolve, reject) => stream.once('open', resolve).once('error', reject));
  res.writeHead(200, {
    'Content-Type': mediaTypes[id.split('.').pop()],
    'Content-Length': info.size,
  });
  await pipeline(stream, res);
}

async function route(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const method = req.method;
  if (['POST', 'DELETE'].includes(method) && req.headers['sec-fetch-site'] === 'cross-site') {
    throw new RequestError(403, '请从相册页面操作。');
  }
  if (method === 'GET' && Object.hasOwn(pages, pathname)) {
    const [name, contentType] = pages[pathname];
    const content = await readFile(join(root, 'public', name));
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
    return;
  }
  if (pathname === '/api/session') {
    if (method === 'GET') return json(res, 200, { owner: auth.isOwner(req.headers.cookie) });
    if (method === 'POST') return logIn(req, res);
    if (method === 'DELETE') return json(res, 200, { owner: false }, { 'Set-Cookie': auth.logoutCookie() });
  }
  if (pathname === '/api/photos' && method === 'GET') return json(res, 200, await listPhotos());
  if (pathname === '/api/photos' && method === 'POST') {
    if (!auth.isOwner(req.headers.cookie)) throw new RequestError(401, '请先登录管理相册。');
    return upload(req, res);
  }
  const id = pathname.split('/').pop();
  if (photoPattern.test(id)) {
    if (pathname === '/photos/' + id && method === 'GET') return sendPhoto(res, id);
    if (pathname === '/api/photos/' + id && method === 'DELETE') {
      if (!auth.isOwner(req.headers.cookie)) throw new RequestError(401, '请先登录管理相册。');
      await unlink(join(photoDir, id));
      return json(res, 200, { deleted: true });
    }
  }
  throw new RequestError(404, '页面不存在。');
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noimageindex');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  try {
    await route(req, res);
  } catch (error) {
    if (res.headersSent || res.destroyed) return;
    if (error instanceof RequestError) {
      req.resume();
      return json(res, error.status, { error: error.message });
    }
    if (error.code === 'ENOENT') return json(res, 404, { error: '照片或页面不存在。' });
    console.error(error);
    json(res, 500, { error: '服务器暂时无法处理，请稍后再试。' });
  }
});

server.requestTimeout = 90_000;
server.listen(port, host, () => console.log('相册已启动 http://' + host + ':' + server.address().port));
