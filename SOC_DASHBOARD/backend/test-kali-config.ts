import { WazuhService } from './src/services/WazuhService';
import axios from 'axios';
async function run() {
  const w = new WazuhService();
  const token = await w.authenticate();
  
  const res = await axios.get(`https://192.168.252.9:55000/agents/001/config/logcollector/localfile`, {
    headers: { Authorization: `Bearer ${token}` },
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  }).catch(e => e.response);
  
  console.log(JSON.stringify(res?.data, null, 2));
}
run();
