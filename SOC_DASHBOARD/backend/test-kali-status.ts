import { WazuhService } from './src/services/WazuhService';
async function run() {
  const w = new WazuhService();
  const agents = await w.getAgents();
  console.log(agents.map((a: any) => `${a.name} (${a.ip}): ${a.status}`));
}
run();
