import { PrismaClient } from '@prisma/client';
import { Kafka } from 'kafkajs';
import Redis from 'ioredis';

export const prisma = new PrismaClient();
export const kafka = new Kafka({
  clientId: process.env.KAFKA_CLIENT_ID || 'soc-dashboard',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(',').map((value) => value.trim()),
  retry: { initialRetryTime: 300, retries: 10 },
});

export const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 })
  : null;

export const topics = {
  rawAlerts: process.env.KAFKA_RAW_ALERTS_TOPIC || 'soc.alerts.raw',
  incidents: process.env.KAFKA_INCIDENTS_TOPIC || 'soc.incidents.updated',
};

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!redis) return null;
  try {
    if (redis.status === 'wait') await redis.connect();
    const value = await redis.get(key);
    return value ? JSON.parse(value) as T : null;
  } catch (error) {
    console.warn('Redis cache read failed; using PostgreSQL:', error instanceof Error ? error.message : error);
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 15): Promise<void> {
  if (!redis) return;
  try {
    if (redis.status === 'wait') await redis.connect();
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (error) {
    console.warn('Redis cache write failed:', error instanceof Error ? error.message : error);
  }
}

export async function cacheInvalidate(pattern: string): Promise<void> {
  if (!redis) return;
  try {
    if (redis.status === 'wait') await redis.connect();
    const keys = await redis.keys(pattern);
    if (keys.length) await redis.del(...keys);
  } catch (error) {
    console.warn('Redis cache invalidation failed:', error instanceof Error ? error.message : error);
  }
}
