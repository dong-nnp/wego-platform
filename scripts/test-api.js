const http = require('https');

const BASE = 'https://wego-platform-deploy.onrender.com';

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const options = {
      method,
      hostname: url.hostname,
      path: url.pathname,
      headers: { 'Content-Type': 'application/json' },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        console.log(`\n=== ${method} ${path} ===`);
        console.log(`Status: ${res.statusCode}`);
        try {
          const json = JSON.parse(data);
          console.log(JSON.stringify(json, null, 2));
        } catch {
          console.log(data);
        }
        resolve({ status: res.statusCode, data });
      });
    });
    req.on('error', (e) => { console.error('Error:', e.message); reject(e); });
    req.setTimeout(30000, () => { req.destroy(); reject(new Error('timeout')); });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function main() {
  // 1. Health check
  await request('GET', '/health');

  // 2. Thử tạo conversation
  const convRes = await request('POST', '/api/v1/ai/conversations', {});
  
  // 3. Thử gửi message vào conversation 1 (nếu tồn tại)
  await request('POST', '/api/v1/ai/conversations/1/messages', {
    content: 'Hà Nội có quán phở nào ngon?'
  });
}

main().catch(console.error);
