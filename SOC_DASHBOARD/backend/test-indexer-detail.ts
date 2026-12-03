import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  const h = process.env.INDEXER_USERNAME;
  const p = process.env.INDEXER_PASSWORD;
  const auth = Buffer.from(`${h}:${p}`).toString('base64');
  const indexerUrl = `https://192.168.252.9:9200/wazuh-alerts-*/_search`;
  
  const query = {
    query: { match_all: {} },
    sort: [ { timestamp: { order: "desc" } } ],
    size: 1
  };
  
  const res = await axios.post(indexerUrl, query, {
    headers: { Authorization: `Basic ${auth}` },
    httpsAgent: new https.Agent({ rejectUnauthorized: false })
  });
  
  console.log(JSON.stringify(res.data.hits.hits[0], null, 2));
}
run();
