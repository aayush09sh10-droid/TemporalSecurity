import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  const h = process.env.INDEXER_USERNAME;
  const p = process.env.INDEXER_PASSWORD;
  const auth = Buffer.from(`${h}:${p}`).toString('base64');
  
  const query = {
    query: { query_string: { query: "fake_hacker" } }
  };
  
  const res = await axios.post(`https://192.168.252.9:9200/wazuh-alerts-*/_search`, query, {
    headers: { Authorization: `Basic ${auth}` },
    httpsAgent: new https.Agent({ rejectUnauthorized: false })
  });
  
  console.log(`Hits: ${res.data.hits.hits.length}`);
}
run();
