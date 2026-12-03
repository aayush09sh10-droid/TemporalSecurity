import { WazuhService } from './src/services/WazuhService';
async function run() {
  const w = new WazuhService();
  const since = new Date(Date.now() - 5 * 60 * 1000);
  const hits = await w.fetchRecentAlerts(since);
  console.log(`Alerts in last 5 min: ${hits.length}`);
}
run();
