import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  const h = process.env.INDEXER_USERNAME;
  const p = process.env.INDEXER_PASSWORD;
  const auth = Buffer.from(`${h}:${p}`).toString('base64');
  
  const query = {
    query: { query_string: { query: "whoami" } },
    sort: [ { "@timestamp": { order: "desc" } } ],
    size: 5
  };
  
  const res = await axios.post(`https://192.168.252.9:9200/wazuh-alerts-*/_search`, query, {
    headers: { Authorization: `Basic ${auth}` },
    httpsAgent: new https.Agent({ rejectUnauthorized: false })
  });
  
  console.log(`Hits for 'whoami': ${res.data.hits.hits.length}`);
  res.data.hits.hits.forEach((h: any) => {
    console.log(`[${h._source['@timestamp']}] ${h._source.rule.description} | ${h._source.full_log}`);
  });
}
run();
