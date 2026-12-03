import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

async function run() {
  const h = process.env.INDEXER_USERNAME;
  const p = process.env.INDEXER_PASSWORD;
  const auth = Buffer.from(`${h}:${p}`).toString('base64');
  const indexerUrl = `https://192.168.252.9:9200/wazuh-alerts-*/_search`;
  
  // The watermark we are currently using in backend (e.g., exactly the timestamp of the latest alert)
  const watermarkStr = "2026-08-31T12:43:52.537Z";
  console.log("Watermark (UTC):", watermarkStr);
  
  // Test query using 'timestamp' field
  const queryTimestamp = {
    query: { range: { timestamp: { gt: watermarkStr } } },
    sort: [ { timestamp: { order: "asc" } } ]
  };
  
  // Test query using '@timestamp' field
  const queryAtTimestamp = {
    query: { range: { "@timestamp": { gt: watermarkStr } } },
    sort: [ { "@timestamp": { order: "asc" } } ]
  };
  
  const req = (q: any) => axios.post(indexerUrl, q, {
    headers: { Authorization: `Basic ${auth}` },
    httpsAgent: new https.Agent({ rejectUnauthorized: false })
  }).catch(e => e.response);
  
  const res1 = await req(queryTimestamp);
  console.log(`Hits using 'timestamp': ${res1.data.hits?.hits?.length}`);
  
  const res2 = await req(queryAtTimestamp);
  console.log(`Hits using '@timestamp': ${res2.data.hits?.hits?.length}`);
}
run();
