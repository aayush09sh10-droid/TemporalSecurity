import dotenv from 'dotenv';
import axios from 'axios';
import https from 'https';
dotenv.config();

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

async function runTest() {
  const host = process.env.WAZUH_HOST;
  const port = process.env.WAZUH_PORT;
  const username = process.env.WAZUH_USERNAME;
  const password = process.env.WAZUH_PASSWORD;
  const indexerUsername = process.env.INDEXER_USERNAME || 'admin';
  const indexerPassword = process.env.INDEXER_PASSWORD;
  
  const baseUrl = `https://${host}:${port}`;
  
  console.log('================================================');
  console.log(`Connecting to Wazuh at ${baseUrl}...`);
  console.log('================================================\n');

  let token = '';

  // 1. Authenticate to Wazuh API
  try {
    const authHeader = Buffer.from(`${username}:${password}`).toString('base64');
    const authRes = await axios.get(`${baseUrl}/security/user/authenticate`, {
      headers: { Authorization: `Basic ${authHeader}` },
      httpsAgent
    });
    token = authRes.data.data.token;
    console.log('1. Authentication: SUCCESS');
  } catch (error: any) {
    console.log('1. Authentication: FAIL');
    console.error(error.message);
    process.exit(1);
  }

  // 2. Get Wazuh manager information
  try {
    const mgrRes = await axios.get(`${baseUrl}/manager/info`, {
      headers: { Authorization: `Bearer ${token}` },
      httpsAgent
    });
    const manager = mgrRes.data.data.affected_items[0];
    console.log(`2. Manager: SUCCESS (Version: ${manager.version}, Name: ${mgrRes.data.data.hostname || manager.name || 'Wazuh'})`);
  } catch (error: any) {
    console.log('2. Manager: FAIL');
  }

  // 3. Get the list of agents
  let agentsList: any[] = [];
  try {
    const agentsRes = await axios.get(`${baseUrl}/agents`, {
      headers: { Authorization: `Bearer ${token}` },
      httpsAgent
    });
    agentsList = agentsRes.data.data.affected_items;
    console.log(`3. Agents: SUCCESS (Count: ${agentsList.length})`);
  } catch (error: any) {
    console.log('3. Agents: FAIL');
  }

  // 4. Retrieve agent 001 (kali)
  try {
    const agent001Res = await axios.get(`${baseUrl}/agents?agents_list=001`, {
      headers: { Authorization: `Bearer ${token}` },
      httpsAgent
    });
    const agent = agent001Res.data.data.affected_items[0];
    if (agent) {
      console.log(`4. Kali agent 001: SUCCESS (Status: ${agent.status}, IP: ${agent.ip}, OS: ${agent.os.name})`);
    } else {
      console.log('4. Kali agent 001: FAIL (Not found in affected_items)');
    }
  } catch (error: any) {
    console.log('4. Kali agent 001: FAIL');
    console.error(error.message);
  }

  // 5. Retrieve recent Wazuh alerts from Indexer
  try {
    if (!indexerPassword) {
      throw new Error("INDEXER_PASSWORD is not set in .env");
    }
    
    const indexerUrl = `https://${host}:9200/wazuh-alerts-*/_search`;
    const indexerAuthHeader = Buffer.from(`${indexerUsername}:${indexerPassword}`).toString('base64');
    
    const alertsRes = await axios.post(
      indexerUrl,
      { query: { match_all: {} }, size: 5 },
      { headers: { Authorization: `Basic ${indexerAuthHeader}` }, httpsAgent, timeout: 5000 }
    );
    
    const hits = alertsRes.data.hits.hits;
    console.log(`5. Alerts: SUCCESS (Retrieved ${hits.length} alerts from Indexer)`);
    
    // Print a quick summary of the first alert to prove we actually have real data
    if (hits.length > 0) {
      const sample = hits[0]._source;
      console.log(`   -> Sample Alert: [Level ${sample.rule?.level}] ${sample.rule?.description}`);
    }
  } catch (error: any) {
    console.log('5. Alerts: FAIL');
    console.error(`   -> Reason: ${error.message}`);
    if (error.response) {
      console.error(`   -> Status: ${error.response.status}`);
    }
  }

  console.log('\n================================================');
  console.log('TEST COMPLETE');
  console.log('================================================\n');
}

runTest();
