import dotenv from 'dotenv';
import express from 'express';
import { prisma } from './shared/infra';

dotenv.config();
const app = express();
const port = Number(process.env.ANALYSIS_PORT || 3002);
let requests = 0;
let failures = 0;

app.get('/health', async (_req, res) => {
  try { await prisma.$queryRaw`SELECT 1`; res.json({ status: 'ok' }); }
  catch { res.status(503).json({ status: 'unavailable' }); }
});
app.get('/metrics', (_req, res) => res.type('text/plain').send(
  `# HELP soc_analysis_requests_total Evidence analyses served\n# TYPE soc_analysis_requests_total counter\nsoc_analysis_requests_total ${requests}\n# HELP soc_analysis_failures_total Analysis failures\n# TYPE soc_analysis_failures_total counter\nsoc_analysis_failures_total ${failures}\n`,
));
app.get('/incidents/:id/analysis', async (req, res) => {
  requests++;
  try {
    const incident = await prisma.incident.findUnique({ where: { id: req.params.id }, include: { alerts: true } });
    if (!incident) return res.status(404).json({ error: 'Incident not found' });
    const alerts = incident.alerts;
    const severityCounts: Record<string, number> = {};
    const endpoints = new Set<string>();
    const timestamps: number[] = [];
    for (const alert of alerts) {
      severityCounts[alert.severity] = (severityCounts[alert.severity] || 0) + 1;
      const raw = alert.rawEvent as any;
      const endpoint = raw?.agent?.name;
      if (endpoint && endpoint !== 'unknown') endpoints.add(endpoint);
      const timestamp = new Date(alert.timestamp).getTime();
      if (Number.isFinite(timestamp)) timestamps.push(timestamp);
    }
    timestamps.sort((a, b) => a - b);
    const recommendations = [
      'Review the highest severity alert evidence and associated raw event details.',
      'Verify affected endpoint and account activity with the response team.',
    ];
    if (incident.riskScore >= 70) recommendations.push('Follow your incident response process to contain the endpoint if the activity is confirmed malicious.');
    res.json({
      incidentId: incident.id,
      generatedAt: new Date().toISOString(),
      method: 'evidence-based rules',
      summary: incident.description,
      assessment: `Correlated incident rated ${incident.severity}, risk ${incident.riskScore}/100. This assessment summarizes stored event evidence.`,
      evidence: {
        alertCount: alerts.length,
        severityCounts,
        affectedEndpoints: Array.from(endpoints),
        mitreTechniques: incident.mitreTechniques,
        firstSeen: timestamps.length ? new Date(timestamps[0]).toISOString() : null,
        lastSeen: timestamps.length ? new Date(timestamps[timestamps.length - 1]).toISOString() : null,
      },
      recommendations,
    });
  } catch (error) {
    failures++;
    console.error('Incident evidence analysis failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'Analysis service is temporarily unavailable' });
  }
});

app.listen(port, '0.0.0.0', () => console.info(`Evidence analysis service listening on ${port}`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => {
  await prisma.$disconnect();
  process.exit(0);
});
