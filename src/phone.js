// 휴대폰 업로드 서버: 같은 네트워크의 휴대폰이 QR 주소(실행마다 새 토큰)로 사진을 올리는 것만 받는다. 읽어 가는 길은 없다.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { MAX } = require('./files');

const PAGE = path.join(__dirname, 'phone.html');
// Wi-Fi·핫스팟·유선(en*)의 IPv4. VPN 등 다른 인터페이스 주소는 휴대폰이 닿지 않는다
const address = () => Object.entries(os.networkInterfaces()).filter(([name]) => name.startsWith('en'))
  .flatMap(([, list]) => list).find((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))?.address;

// 서버를 켜고, 지금 주소를 돌려주는 함수를 준다(네트워크가 없으면 undefined). receive(name, bytes) → { error? }
function open(receive) {
  const token = randomBytes(16).toString('hex');
  const server = http.createServer(async (req, res) => {
    const reply = (code, text = '', type = 'text/plain') => res.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }).end(text);
    try {
      const url = new URL(req.url, 'http://phone');
      if (url.pathname !== `/${token}`) return reply(404);
      if (req.method === 'GET') return reply(200, fs.readFileSync(PAGE), 'text/html');
      if (req.method !== 'POST') return reply(405);
      const parts = [];
      let size = 0;
      // 넘친 부분은 담지 않고 끝까지 읽어야 휴대폰이 안내를 받는다
      for await (const chunk of req) { size += chunk.length; if (size <= MAX) parts.push(chunk); }
      if (size > MAX) return reply(413, '파일 하나는 20MB까지예요.');
      const r = await receive(url.searchParams.get('name') || '사진.jpg', Buffer.concat(parts));
      return reply(r.error ? 409 : 200, r.error);
    } catch { return reply(500, '보내지 못했어요. 다시 시도해 주세요.'); }
  });
  const ready = new Promise((resolve, reject) => server.once('error', reject).listen(0, '0.0.0.0', resolve));
  ready.catch(() => {}); // 실패는 주소를 물을 때 알린다
  return async () => {
    await ready;
    const ip = address();
    return ip && `http://${ip}:${server.address().port}/${token}`;
  };
}

module.exports = { open };
