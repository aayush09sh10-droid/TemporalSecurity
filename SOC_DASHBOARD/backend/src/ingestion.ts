import dotenv from 'dotenv';
import express from 'express';
import { Producer } from 'kafkajs';
import { WazuhService } from './services/WazuhService';
import { kafka, prisma, topics } from './shared/infra';

dotenv.config();
const wazuh = new WazuhService();
const producer: Producer = kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
let running = false;
let publishedTotal = 0;
let pollFailures = 0;
const pollIntervalMs = Math.max(1000, Number(process.env.INGESTION_INTERVAL_MS || 5000));
const metrics = express();
metrics.get('/metrics', (_req, res) => res.type('text/plain').send(
  `# HELP soc_ingestion_published_total Raw alerts published to Kafka\n# TYPE soc_ingestion_published_total counter\nsoc_ingestion_published_total ${publishedTotal}\n# HELP soc_ingestion_poll_failures_total Wazuh poll failures\n# TYPE soc_ingestion_poll_failures_total counter\nsoc_ingestion_poll_failures_total ${pollFailures}\n`,
));
metrics.listen(Number(process.env.INGESTION_METRICS_PORT || 9102), '0.0.0.0');

async function poll(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const cursorRows = await prisma.$queryRaw<Array<{ watermark: Date }>>`SELECT watermark FROM "IngestionCursor" WHERE id = 'wazuh-indexer'`;
    const watermark = cursorRows[0]?.watermark || new Date(Date.now() - 60_000);
    // A small overlap catches delayed Indexer writes; downstream unique wazuhId keeps this safe.
    const hits = await wazuh.fetchRecentAlerts(new Date(watermark.getTime() - 30_000));
    const messages = hits.filter((hit) => hit?._id && hit?._source).map((hit) => ({
      key: String(hit._id),
      value: JSON.stringify({ wazuhId: String(hit._id), rawEvent: hit._source, observedAt: new Date().toISOString() }),
    }));
    if (messages.length) await producer.send({ topic: topics.rawAlerts, acks: -1, messages });
    publishedTotal += messages.length;
    const newest = hits.reduce<Date | null>((value, hit) => {
      const timestamp = new Date(hit._source?.['@timestamp']);
      return Number.isFinite(timestamp.getTime()) && (!value || timestamp > value) ? timestamp : value;
    }, null);
    if (newest && newest > watermark) {
      await prisma.$executeRaw`INSERT INTO "IngestionCursor" (id, watermark, "updatedAt") VALUES ('wazuh-indexer', ${newest}, NOW()) ON CONFLICT (id) DO UPDATE SET watermark = EXCLUDED.watermark, "updatedAt" = NOW()`;
    }
    console.info(JSON.stringify({ service: 'ingestion', hits: hits.length, published: messages.length, watermark: newest || watermark }));
  } catch (error) {
    pollFailures++;
    console.error('Wazuh ingestion poll failed:', error instanceof Error ? error.message : error);
  } finally {
    running = false;
  }
}

async function main(): Promise<void> {
  await producer.connect();
  console.info(`Wazuh ingestion service started; polling every ${pollIntervalMs}ms`);
  await poll();
  setInterval(() => void poll(), pollIntervalMs);
}

main().catch((error) => { console.error('Ingestion service failed to start:', error); process.exit(1); });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => {
  await Promise.allSettled([producer.disconnect(), prisma.$disconnect()]);
  process.exit(0);
});
