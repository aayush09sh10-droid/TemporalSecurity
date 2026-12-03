import dotenv from 'dotenv';
import express from 'express';
import { Consumer, Producer } from 'kafkajs';
import { CorrelationEngine } from './services/CorrelationEngine';
import { NormalizationService } from './services/NormalizationService';
import { kafka, prisma, topics } from './shared/infra';

dotenv.config();
const consumer: Consumer = kafka.consumer({ groupId: process.env.KAFKA_PROCESSOR_GROUP || 'soc-alert-processor-v1' });
const producer: Producer = kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
const normalizer = new NormalizationService();
const correlator = new CorrelationEngine();
let processed = 0;
let failed = 0;
const metrics = express();
metrics.get('/metrics', (_req, res) => res.type('text/plain').send(
  `# HELP soc_alerts_processed_total Alerts successfully persisted\n# TYPE soc_alerts_processed_total counter\nsoc_alerts_processed_total ${processed}\n# HELP soc_alert_processing_failures_total Alert processing failures\n# TYPE soc_alert_processing_failures_total counter\nsoc_alert_processing_failures_total ${failed}\n`,
));
metrics.listen(Number(process.env.PROCESSOR_METRICS_PORT || 9101), '0.0.0.0');

async function main(): Promise<void> {
  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: topics.rawAlerts, fromBeginning: false });
  await consumer.run({
    autoCommit: false,
    eachMessage: async ({ topic, partition, message }) => {
      if (!message.value) return;
      try {
        const envelope = JSON.parse(message.value.toString()) as { wazuhId: string; rawEvent: any };
        if (await prisma.alert.findUnique({ where: { wazuhId: envelope.wazuhId } })) {
          await consumer.commitOffsets([{ topic, partition, offset: (BigInt(message.offset) + 1n).toString() }]);
          return;
        }
        const alert = normalizer.normalize(envelope.rawEvent);
        // Indexer document ID is the stable idempotency key; retain it even if rawEvent.id differs.
        alert.wazuhId = envelope.wazuhId;
        const incident = correlator.processAlert(alert);
        if (incident) {
          const dbIncident = await prisma.incident.upsert({
            where: { id: incident.id || 'unassigned' },
            create: {
              id: incident.id,
              title: incident.title,
              severity: incident.severity,
              riskScore: incident.riskScore,
              confidence: incident.confidence,
              status: 'NEW',
              source: incident.source,
              target: incident.target,
              description: incident.description,
              mitreTechniques: incident.mitreTechniques,
            },
            update: {
              title: incident.title,
              severity: incident.severity,
              riskScore: incident.riskScore,
              confidence: incident.confidence,
              source: incident.source,
              target: incident.target,
              description: incident.description,
              mitreTechniques: incident.mitreTechniques,
            },
          });
          incident.id = dbIncident.id;
          await prisma.alert.create({
            data: {
              wazuhId: alert.wazuhId,
              severity: alert.severity,
              timestamp: alert.timestamp,
              ruleId: alert.ruleId,
              description: alert.description,
              sourceIp: alert.sourceIp,
              targetIp: alert.targetIp,
              mitreTechnique: alert.mitreTechnique?.join(',') || null,
              rawEvent: alert.rawEvent,
              incidentId: dbIncident.id,
            },
          });
          const saved = await prisma.incident.findUnique({
            where: { id: dbIncident.id },
            include: { alerts: { orderBy: { timestamp: 'asc' }, take: 500 } },
          });
          if (saved) {
            await producer.send({ topic: topics.incidents, acks: -1, messages: [{ key: saved.id, value: JSON.stringify(saved) }] });
          }
        } else {
          await prisma.alert.create({ data: {
            wazuhId: alert.wazuhId,
            severity: alert.severity,
            timestamp: alert.timestamp,
            ruleId: alert.ruleId,
            description: alert.description,
            sourceIp: alert.sourceIp,
            targetIp: alert.targetIp,
            mitreTechnique: alert.mitreTechnique?.join(',') || null,
            rawEvent: alert.rawEvent,
          } });
        }
        processed++;
        await consumer.commitOffsets([{ topic, partition, offset: (BigInt(message.offset) + 1n).toString() }]);
      } catch (error) {
        failed++;
        console.error('Alert processing failed; Kafka offset left uncommitted for retry:', error instanceof Error ? error.message : error);
        throw error;
      }
    },
  });
  console.info('Alert processor service started');
}

main().catch((error) => { console.error('Processor service failed to start:', error); process.exit(1); });
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, async () => {
  await Promise.allSettled([consumer.disconnect(), producer.disconnect(), prisma.$disconnect()]);
  process.exit(0);
});
