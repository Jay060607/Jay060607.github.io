# 拾光相册

上传照片后，照片保存在相册服务器。朋友打开发布后的网址即可浏览。管理者使用密码登录后，可以批量上传或删除照片。支持 JPG、PNG、WebP、GIF，每张照片最多 20 MB。

## 本机试用

在此目录打开终端，运行 `npm start`（需要 Node.js 22 或更新版本），然后打开 [本机相册](http://127.0.0.1:3000/)。

第一次启动时生成的管理密码位于 `data/owner-password.txt`。如果需要自定密码，可以在启动前提供环境变量 `OWNER_PASSWORD`。点击网页右上角的「管理相册」，登录后即可上传。照片存于 `data/photos`，重启服务后仍可查看。

## 用 GitHub Pages 展示照片

将 `public` 内的文件放在 Pages 配置的发布目录里，例如发布分支的根目录或 `docs`。`index.html`、`style.css`、`album.js` 和 `photos.json` 要放在同一目录。Pages 部署成功后，打开 **Settings → Pages** 显示的站点网址。

将要分享的图片放到发布目录下的 `photos` 文件夹，再在 `photos.json` 中写上这些图片的相对路径。例如 `["photos/beach.jpg", "photos/garden.png"]`。提交后等 Pages 完成部署，朋友刷新网址即可看到照片。

GitHub Pages 只能提供静态页面，因此在仓库里更新照片。如果需要在相册网页里用密码登录、上传或删除照片，请部署下方的服务器版本。

## 发布服务器版本到网上

### Vercel + Blob

1. 将此项目提交到 GitHub，在 Vercel 导入仓库。**Root Directory** 选包含 `package.json` 和 `vercel.json` 的目录。如果这两个文件就在仓库根目录，保持默认即可。如果项目在仓库的 `photo-album` 子目录，就选 `photo-album`。构建和输出目录由 `vercel.json` 设置。
2. 在 Vercel 的 **Storage** 中创建 **Public Blob** 存储，连接到该项目的 **Production** 环境。若创建时可以选择身份验证方式，选择使用读写令牌。确认项目环境变量中已有 `BLOB_READ_WRITE_TOKEN`。使用单独的 Blob 存储可让这本相册独立管理照片。
3. 在项目的 **Settings → Environment Variables** 添加 `OWNER_PASSWORD`，设为至少 16 个字符的随机密码，仅用于你登录公网相册。把密码和 Blob 令牌留在 Vercel 的环境变量里。
4. 部署或重新部署后，打开 Vercel 分配的 `.vercel.app` 网址。点「管理相册」登录并上传试拍照片，再用无痕窗口验证访客能看见。确认后点「分享相册」复制链接。

Vercel 版本继续支持 JPG、PNG、WebP、GIF，每张最多 20 MB。浏览器将照片直接上传到 Blob，照片在重新部署后仍可查看。发布给朋友的是相册链接，访客不必登录。本机已上传的照片要在 Vercel 相册里重新上传，`data/` 里的本机照片和密码文件应留在本机。

### Railway 或其他容器主机

任选支持容器、公开 HTTPS 域名和持久化卷的主机。例如，使用 Railway 时，可以将此目录的源文件放在独立的仓库中，用自带的 Dockerfile 构建，按以下设置发布。

1. 给服务挂载持久化卷，挂载目录设为 `/data`。保留这个卷可让后续部署继续使用已上传的照片。
2. 在主机的私密环境变量中设置 `OWNER_PASSWORD`，使用至少 16 个字符的随机密码。容器默认监听 3000 端口，也会读取主机提供的 `PORT`。
3. 保持单实例运行。在主机的网络设置中生成公开 HTTPS 域名，用该域名访问相册。
4. 登录并上传照片。再用无痕窗口打开相册网址，确认访客能看见照片。通过页面上的「分享相册」复制链接。

主机的用量和存储价格以所选套餐为准。任何拿到链接的人都可以查看照片。分享网站时只需发送相册网址，管理密码请自己保管。要迁移本机试用的照片，可将 `data/photos` 的内容复制到云端卷的 `/data/photos`，或用网页重新上传。
