import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

async function testIndexer() {
  const host = process.env.WAZUH_HOST || '192.168.252.9';
  
  // By default, the Indexer uses the 'admin' user, which is different from the Wazuh API user
  const indexerUsername = process.env.INDEXER_USERNAME || 'admin';
  const indexerPassword = process.env.INDEXER_PASSWORD || process.env.WAZUH_PASSWORD;
  
  console.log(`Testing Indexer connection to https://${host}:9200 as user '${indexerUsername}'...`);
  
  const authHeader = Buffer.from(`${indexerUsername}:${indexerPassword}`).toString('base64');
  
  try {
    const res = await axios.get(`https://${host}:9200`, {
      headers: { Authorization: `Basic ${authHeader}` },
      httpsAgent,
      timeout: 5000
    });
    console.log('✅ Indexer Authentication SUCCESS!');
    console.log('Indexer Cluster Name:', res.data.cluster_name);
    console.log('Indexer Version:', res.data.version.number);
  } catch (error: any) {
    console.log('❌ Indexer Authentication FAIL!');
    if (error.response) {
      console.log('HTTP Status:', error.response.status);
    } else {
      console.log('Error:', error.message);
    }
  }
}

testIndexer();
