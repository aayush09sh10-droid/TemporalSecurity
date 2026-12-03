import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import { Consumer } from 'kafkajs';
import { WazuhService } from './services/WazuhService';
import { cacheGet, cacheInvalidate, cacheSet, kafka, prisma, topics } from './shared/infra';

dotenv.config();
const app = express();
const server = http.createServer(app);
const corsOrigins: string | string[] = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim())
  : '*';
const io = new Server(server, { cors: { origin: corsOrigins } });
const wazuh = new WazuhService();
const appStartedAt = Date.now();
let incidentEvents = 0;
let kafkaConnected = false;

app.use(cors({ origin: corsOrigins }));
app.use(express.json({ limit: '1mb' }));

function serializeAlert(alert: any) {
  const raw = alert.rawEvent || {};
  return {
    wazuhId: alert.wazuhId,
    severity: alert.severity,
    timestamp: alert.timestamp,
    ruleId: alert.ruleId || raw.rule?.id || 'unknown',
    description: alert.description || raw.rule?.description || 'Unknown event',
    sourceIp: alert.sourceIp || raw.data?.srcip,
    targetIp: alert.targetIp || raw.agent?.ip,
    mitreTechnique: alert.mitreTechnique ? String(alert.mitreTechnique).split(',') : raw.rule?.mitre?.id || [],
    agentId: raw.agent?.id || 'unknown',
    agentName: raw.agent?.name || 'unknown',
    rawEvent: raw,
  };
}

function serializeIncident(incident: any) {
  return { ...incident, alerts: (incident.alerts || []).map(serializeAlert) };
}

async function consumeIncidentEvents(): Promise<void> {
  const consumer: Consumer = kafka.consumer({ groupId: process.env.KAFKA_API_GROUP || 'soc-api-realtime-v1' });
  await consumer.connect();
  await consumer.subscribe({ topic: topics.incidents, fromBeginning: false });
  kafkaConnected = true;
  await consumer.run({ eachMessage: async ({ message }) => {
    if (!message.value) return;
    try {
      const event = JSON.parse(message.value.toString());
      const current = await prisma.incident.findUnique({ where: { id: event.id }, include: { alerts: { orderBy: { timestamp: 'asc' }, take: 500 } } });
      io.emit('incident_update', serializeIncident(current || event));
      incidentEvents++;
      await cacheInvalidate('soc:overview');
      await cacheInvalidate('soc:incidents*');
    } catch (error) {
      console.error('Realtime incident event failed:', error instanceof Error ? error.message : error);
    }
  } });
}

app.get('/metrics', async (_req, res) => {
  const [incidents, alerts] = await Promise.all([
    prisma.incident.count().catch(() => 0),
    prisma.alert.count().catch(() => 0),
  ]);
  res.type('text/plain').send([
    '# HELP soc_api_up API process health', '# TYPE soc_api_up gauge', 'soc_api_up 1',
    '# HELP soc_api_uptime_seconds API uptime', '# TYPE soc_api_uptime_seconds gauge', `soc_api_uptime_seconds ${Math.floor((Date.now() - appStartedAt) / 1000)}`,
    '# HELP soc_incidents_total Persisted incidents', '# TYPE soc_incidents_total gauge', `soc_incidents_total ${incidents}`,
    '# HELP soc_alerts_total Persisted alerts', '# TYPE soc_alerts_total gauge', `soc_alerts_total ${alerts}`,
    '# HELP soc_incident_events_total Realtime incident events consumed', '# TYPE soc_incident_events_total counter', `soc_incident_events_total ${incidentEvents}`,
    '# HELP soc_kafka_consumer_connected Kafka incident consumer connection', '# TYPE soc_kafka_consumer_connected gauge', `soc_kafka_consumer_connected ${kafkaConnected ? 1 : 0}`,
  ].join('\n') + '\n');
});
app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', dependencies: { postgres: 'ok', kafka: kafkaConnected ? 'ok' : 'connecting', redis: process.env.REDIS_URL ? 'configured' : 'disabled' } });
  } catch { res.status(503).json({ status: 'degraded', dependencies: { postgres: 'unavailable', kafka: kafkaConnected ? 'ok' : 'connecting' } }); }
});

app.get('/api/incidents', async (_req, res) => {
  try {
    const cached = await cacheGet<any[]>('soc:incidents:latest');
    if (cached) return res.json(cached);
    const incidents = await prisma.incident.findMany({ include: { alerts: { orderBy: { timestamp: 'asc' }, take: 500 } }, orderBy: { updatedAt: 'desc' }, take: 500 });
    const result = incidents.map(serializeIncident);
    await cacheSet('soc:incidents:latest', result);
    res.json(result);
  } catch (error) { res.status(503).json({ error: 'Incident data is temporarily unavailable' }); }
});
app.get('/api/incidents/:id', async (req, res) => {
  const incident = await prisma.incident.findUnique({ where: { id: req.params.id }, include: { alerts: { orderBy: { timestamp: 'asc' }, take: 500 } } });
  if (!incident) return res.status(404).json({ error: 'Incident not found' });
  res.json(serializeIncident(incident));
});
app.patch('/api/incidents/:id', async (req, res) => {
  const status = typeof req.body?.status === 'string' ? req.body.status.toUpperCase() : undefined;
  const validStatuses = ['NEW', 'OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED'];
  if (status && !validStatuses.includes(status)) return res.status(400).json({ error: `status must be one of ${validStatuses.join(', ')}` });
  if (req.body?.analystNotes !== undefined && (typeof req.body.analystNotes !== 'string' || req.body.analystNotes.length > 10000)) return res.status(400).json({ error: 'analystNotes must be text up to 10000 characters' });
  if (!status && req.body?.analystNotes === undefined) return res.status(400).json({ error: 'Provide status or analystNotes' });
  try {
    const data: { status?: string; analystNotes?: string } = {};
    if (status) data.status = status;
    if (req.body?.analystNotes !== undefined) data.analystNotes = req.body.analystNotes;
    const incident = await prisma.incident.update({ where: { id: req.params.id }, data, include: { alerts: { orderBy: { timestamp: 'asc' }, take: 500 } } });
    await Promise.all([cacheInvalidate('soc:incidents*'), cacheInvalidate('soc:overview')]);
    const result = serializeIncident(incident);
    io.emit('incident_update', result);
    res.json(result);
  } catch { res.status(404).json({ error: 'Incident not found' }); }
});
app.get('/api/incidents/:id/analysis', async (req, res) => {
  const analysisUrl = process.env.ANALYSIS_SERVICE_URL || 'http://localhost:3002';
  try {
    const response = await fetch(`${analysisUrl}/incidents/${encodeURIComponent(req.params.id)}/analysis`);
    const body = await response.json();
    res.status(response.status).json(body);
  } catch {
    res.status(503).json({ error: 'Analysis service is temporarily unavailable' });
  }
});
app.get('/api/alerts', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 1000);
  const alerts = await prisma.alert.findMany({ orderBy: { timestamp: 'desc' }, take: limit });
  res.json(alerts.map(serializeAlert));
});
app.get('/api/overview', async (_req, res) => {
  try {
    const cached = await cacheGet<any>('soc:overview');
    if (cached) return res.json(cached);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [totalAlerts24h, incidents, activeIncidents, riskyIncidents, alertEntities] = await Promise.all([
      prisma.alert.count({ where: { timestamp: { gte: since } } }),
      prisma.incident.count(),
      prisma.incident.findMany({ where: { status: { not: 'CLOSED' } }, select: { id: true, severity: true, riskScore: true, target: true, mitreTechniques: true } }),
      prisma.incident.findMany({ where: { status: { not: 'CLOSED' }, riskScore: { gte: 70 } }, select: { target: true } }),
      prisma.alert.findMany({ where: { timestamp: { gte: since } }, select: { timestamp: true } }),
    ]);
    const techs = new Map<string, number>();
    activeIncidents.forEach((incident) => incident.mitreTechniques.forEach((technique) => techs.set(technique, (techs.get(technique) || 0) + 1)));
    const lastAlert = alertEntities.reduce<Date | null>((last, alert) => !last || alert.timestamp > last ? alert.timestamp : last, null);
    const cursorRows = await prisma.$queryRaw<Array<{ watermark: Date }>>`SELECT watermark FROM "IngestionCursor" WHERE id = 'wazuh-indexer'`;
    const result = {
      totalAlerts24h, correlatedIncidents: incidents,
      activeAttacks: activeIncidents.filter((incident) => ['HIGH', 'CRITICAL'].includes(incident.severity)).length,
      highRiskEndpoints: new Set(riskyIncidents.map((incident) => incident.target).filter(Boolean)).size,
      topMitreTechniques: Array.from(techs, ([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count).slice(0, 10),
      lastPollTime: cursorRows[0]?.watermark?.toISOString() || lastAlert?.toISOString() || null,
    };
    await cacheSet('soc:overview', result);
    res.json(result);
  } catch { res.status(503).json({ error: 'Overview data is temporarily unavailable' }); }
});
app.get('/api/agents', async (_req, res) => { try { res.json(await wazuh.getAgents()); } catch (error: any) { res.status(502).json({ error: error.message }); } });
app.get('/api/manager', async (_req, res) => { try { res.json(await wazuh.getManagerInfo()); } catch (error: any) { res.status(502).json({ error: error.message }); } });
app.get('/api/mitre', async (_req, res) => {
  const incidents = await prisma.incident.findMany({ select: { mitreTechniques: true } });
  const techniques = new Map<string, number>();
  incidents.forEach((incident) => incident.mitreTechniques.forEach((id) => techniques.set(id, (techniques.get(id) || 0) + 1)));
  res.json(Array.from(techniques, ([id, count]) => ({ id, incidents: count })).sort((a, b) => b.incidents - a.incidents));
});
app.get('/api/threat-intel/:ip', async (req, res) => {
  const ip = req.params.ip;
  if (!/^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(ip)) return res.status(400).json({ error: 'A valid IPv4 address is required' });
  const key = process.env.ABUSEIPDB_API_KEY;
  if (!key) return res.status(503).json({ error: 'Threat intelligence provider is not configured' });
  try {
    const cacheKey = `soc:threat-intel:${ip}`;
    const cached = await cacheGet<any>(cacheKey);
    if (cached) return res.json(cached);
    const response = await fetch(`https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`, { headers: { Key: key, Accept: 'application/json' } });
    if (!response.ok) return res.status(502).json({ error: 'Threat intelligence provider request failed' });
    const data = (await response.json() as any).data;
    await cacheSet(cacheKey, data, 3600);
    res.json(data);
  } catch { res.status(502).json({ error: 'Threat intelligence provider is unavailable' }); }
});
app.post('/api/webhook/wazuh', (_req, res) => res.status(410).json({ error: 'Webhook ingestion is disabled; alerts are read from the Wazuh Indexer service.' }));

io.on('connection', async (socket) => {
  const incidents = await prisma.incident.findMany({ include: { alerts: { orderBy: { timestamp: 'asc' }, take: 500 } }, orderBy: { updatedAt: 'desc' }, take: 500 }).catch(() => []);
  socket.emit('initial_data', incidents.map(serializeIncident));
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '0.0.0.0', () => console.info(`SOC API service listening on ${port}`));
consumeIncidentEvents().catch((error) => console.error('Kafka realtime consumer failed:', error));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => {
  server.close();
  await Promise.allSettled([prisma.$disconnect()]);
  process.exit(0);
});
