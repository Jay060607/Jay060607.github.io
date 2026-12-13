const byId = id => document.getElementById(id);
const gallery = byId('gallery');
const loginForm = byId('login-form');
const manageDialog = byId('manage-dialog');
const shareDialog = byId('share-dialog');
const viewer = byId('viewer');
const deleteDialog = byId('delete-dialog');
const uploadButton = byId('upload');
const fileInput = byId('files');
const notice = byId('notice');
const manageButton = byId('manage');
const albumUrl = new URL('./', import.meta.url);
const formatDate = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' });
const maxUpload = 20 * 1024 * 1024;

let photos = [];
let owner = false;
let storage;
let loading = true;
let loadError = false;
let viewerIndex = 0;
let deleteTarget;
let noticeTimer;

async function api(path, options) {
  const response = await fetch(new URL('.' + path, albumUrl), options);
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error || '请求失败，请稍后再试。');
    error.status = response.status;
    throw error;
  }
  if (data === null) throw new Error('相册返回的数据格式有误。');
  return data;
}

function showNotice(message, persistent = false) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  if (!persistent) noticeTimer = setTimeout(() => { notice.hidden = true; }, 6500);
}

function setOwner(value) {
  owner = value;
  uploadButton.hidden = !owner;
  loginForm.hidden = owner;
  byId('owner-panel').hidden = !owner;
  renderGallery();
}

function renderGallery() {
  const count = byId('photo-count');
  count.hidden = loading || loadError;
  count.textContent = photos.length + ' 张';
  byId('empty').hidden = photos.length > 0;
  byId('retry').hidden = !loadError;
  let emptyText = owner ? '上传第一张照片，开始分享这本相册。' : '相册里还没有照片。';
  if (loading) emptyText = '正在打开相册…';
  if (loadError) emptyText = '相册加载失败，请重试。';
  byId('empty-text').textContent = emptyText;
  gallery.hidden = photos.length === 0;
  gallery.replaceChildren(...photos.map(createCard));
}

function createCard(photo, index) {
  const card = document.createElement('li');
  card.className = 'photo-card';
  const open = document.createElement('button');
  open.type = 'button';
  open.className = 'open-photo';
  open.setAttribute('aria-label', '查看第 ' + (index + 1) + ' 张照片');
  open.addEventListener('click', () => {
    showPhoto(index);
    viewer.showModal();
  });
  const image = document.createElement('img');
  image.src = photo.url;
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  open.append(image);

  const meta = document.createElement('div');
  meta.className = 'photo-meta';
  if (photo.addedAt !== undefined) {
    const date = document.createElement('time');
    date.dateTime = new Date(photo.addedAt).toISOString();
    date.textContent = formatDate.format(photo.addedAt);
    date.title = '上传日期';
    meta.append(date);
  }
  if (owner) {
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button quiet';
    remove.textContent = '删除';
    remove.setAttribute('aria-label', '删除第 ' + (index + 1) + ' 张照片');
    remove.addEventListener('click', () => {
      deleteTarget = photo.id;
      byId('delete-error').textContent = '';
      deleteDialog.showModal();
    });
    meta.append(remove);
  }
  card.append(open);
  if (meta.childElementCount) card.append(meta);
  return card;
}

async function loadPhotos() {
  try {
    return await api('/api/photos');
  } catch (error) {
    if (error.status !== 404) throw error;
    const files = await api('/photos.json');
    return files.map(url => ({ url }));
  }
}

async function refreshPhotos() {
  loading = true;
  loadError = false;
  renderGallery();
  try {
    photos = await loadPhotos();
  } catch {
    loadError = true;
  } finally {
    loading = false;
    renderGallery();
  }
}

function showPhoto(index) {
  const photo = photos[index];
  if (!photo) return;
  viewerIndex = index;
  byId('large-photo').src = photo.url;
  byId('viewer-count').textContent = (index + 1) + ' / ' + photos.length;
  byId('prev').disabled = index === 0;
  byId('next').disabled = index === photos.length - 1;
}

document.querySelectorAll('[data-close]').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});
byId('retry').addEventListener('click', refreshPhotos);
byId('prev').addEventListener('click', () => showPhoto(viewerIndex - 1));
byId('next').addEventListener('click', () => showPhoto(viewerIndex + 1));
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') showPhoto(viewerIndex - 1);
  if (event.key === 'ArrowRight') showPhoto(viewerIndex + 1);
});
viewer.addEventListener('close', () => byId('large-photo').removeAttribute('src'));

manageButton.addEventListener('click', () => {
  byId('login-error').textContent = '';
  manageDialog.showModal();
  if (!owner) byId('password').focus();
});

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const login = byId('login');
  const input = byId('password');
  login.disabled = true;
  byId('login-error').textContent = '';
  try {
    await api('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: input.value }),
    });
    input.value = '';
    setOwner(true);
    manageDialog.close();
  } catch (error) {
    byId('login-error').textContent = error.message;
  } finally {
    login.disabled = false;
  }
});

byId('logout').addEventListener('click', async () => {
  try {
    await api('/api/session', { method: 'DELETE' });
    setOwner(false);
    manageDialog.close();
    showNotice('已退出管理。');
  } catch (error) {
    byId('logout-error').textContent = error.message;
  }
});

byId('share').addEventListener('click', () => {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  byId('share-description').textContent = local
    ? '这是本机预览。把相册发布到网上后，就可以把访问链接发给朋友。'
    : '拿到这个链接的人可以查看相册里的照片。';
  byId('share-field').hidden = local;
  byId('share-url').value = albumUrl.href;
  byId('copy').textContent = '复制链接';
  shareDialog.showModal();
});

byId('copy').addEventListener('click', async () => {
  const input = byId('share-url');
  try {
    await navigator.clipboard.writeText(input.value);
    byId('copy').textContent = '已复制';
  } catch {
    input.focus();
    input.select();
    byId('copy').textContent = '请手动复制';
  }
});

const photoTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

async function uploadFile(file) {
  if (storage !== 'blob') {
    return api('/api/photos', { method: 'POST', body: file });
  }
  const ext = file.name.split('.').pop().toLowerCase();
  const contentType = file.type || (Object.hasOwn(photoTypes, ext) ? photoTypes[ext] : '');
  const { pathname, uploadToken } = await api('/api/photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType }),
  });
  const { put } = await import(new URL('./blob-upload.js', albumUrl).href);
  try {
    return await put(pathname, file, { token: uploadToken, access: 'public', contentType });
  } catch {
    throw new Error('照片上传失败，请重试。');
  }
}

uploadButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const files = Array.from(fileInput.files);
  if (!files.length) return;
  fileInput.value = '';
  uploadButton.disabled = true;
  let uploaded = 0;
  const failures = [];
  try {
    for (const [index, file] of files.entries()) {
      uploadButton.textContent = '上传中 ' + (index + 1) + '/' + files.length;
      if (file.size > maxUpload) {
        failures.push('每张照片最多 20 MB。');
        continue;
      }
      try {
        await uploadFile(file);
        uploaded++;
      } catch (error) {
        if (error.status === 401) {
          setOwner(false);
          failures.push('登录已过期，请重新登录后再上传。');
          break;
        }
        failures.push(error.message);
      }
    }
    if (uploaded) await refreshPhotos();
    const result = uploaded ? '已上传 ' + uploaded + ' 张。' : '';
    const remaining = files.length - uploaded;
    showNotice(result + (failures.length ? remaining + ' 张未上传。' + failures[0] : ''));
  } finally {
    uploadButton.textContent = '＋ 上传照片';
    uploadButton.disabled = false;
  }
});

byId('delete').addEventListener('click', async event => {
  const button = event.currentTarget;
  button.disabled = true;
  byId('delete-error').textContent = '';
  const id = deleteTarget;
  try {
    const path = storage === 'blob' ? '/api/photos?id=' + encodeURIComponent(id) : '/api/photos/' + id;
    await api(path, { method: 'DELETE' });
    deleteDialog.close();
    photos = photos.filter(photo => photo.id !== id);
    renderGallery();
    showNotice('已删除照片。');
  } catch (error) {
    if (error.status === 401) setOwner(false);
    byId('delete-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

refreshPhotos();
api('/api/session').then(session => {
  storage = session.storage;
  manageButton.hidden = false;
  setOwner(session.owner);
}).catch(() => {});
