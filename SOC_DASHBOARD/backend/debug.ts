import axios from 'axios';
import https from 'https';
import dotenv from 'dotenv';
dotenv.config();

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

async function debug() {
  const host = process.env.WAZUH_HOST;
  const port = process.env.WAZUH_PORT;
  const username = process.env.WAZUH_USERNAME;
  const password = process.env.WAZUH_PASSWORD;
  const baseUrl = `https://${host}:${port}`;
  const authHeader = Buffer.from(`${username}:${password}`).toString('base64');
  const authRes = await axios.get(`${baseUrl}/security/user/authenticate`, {
    headers: { Authorization: `Basic ${authHeader}` },
    httpsAgent
  });
  const token = authRes.data.data.token;
  
  try {
    const mgrRes = await axios.get(`${baseUrl}/manager/info`, { headers: { Authorization: `Bearer ${token}` }, httpsAgent });
    console.log("Manager Info keys:", Object.keys(mgrRes.data.data));
    console.log("Manager Info:", mgrRes.data.data);
  } catch(e: any) { console.error(e.message); }

  try {
    const agentsRes = await axios.get(`${baseUrl}/agents?agents_list=001`, { headers: { Authorization: `Bearer ${token}` }, httpsAgent });
    console.log("Agent 001 response:", agentsRes.data.data.affected_items);
  } catch(e: any) { console.error(e.message); }
}
debug();
