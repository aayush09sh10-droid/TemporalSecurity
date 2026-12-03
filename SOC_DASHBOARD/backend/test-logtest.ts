import { WazuhService } from './src/services/WazuhService';
import axios from 'axios';
async function run() {
  const w = new WazuhService();
  const token = await w.authenticate();
  
  const payload = {
    log: "sshd[12345]: Failed password for invalid user fake_hacker from 10.0.0.1 port 22 ssh2",
    location: "journald"
  };
  
  const res = await axios.put(`https://192.168.252.9:55000/logtest`, payload, {
    headers: { Authorization: `Bearer ${token}` },
    httpsAgent: new (require('https').Agent)({ rejectUnauthorized: false })
  });
  
  console.log(JSON.stringify(res.data, null, 2));
}
run();
