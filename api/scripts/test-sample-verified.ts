import * as fs from 'fs';
import axios from 'axios';

async function testFetch() {
  const data = JSON.parse(fs.readFileSync('wego-places-verified-photos.json', 'utf-8'));
  const verified = data.places.filter((p: any) => p.status === 'VERIFIED' && p.imageUrl);
  
  console.log(`Total VERIFIED: ${verified.length}`);
  const sample = verified.slice(0, 15);
  for (const item of sample) {
    try {
      const res = await axios.get(item.imageUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': item.sourceUrl || item.imageUrl,
        },
        timeout: 6000,
        responseType: 'arraybuffer',
      });
      console.log(`[OK ${res.status}] (${res.data.length} bytes) [${item.sourceDomain}] ${item.name}`);
    } catch (err: any) {
      console.log(`[FAIL ${err?.response?.status || err?.code || err?.message}] [${item.sourceDomain}] ${item.name}`);
    }
  }
}

testFetch();
