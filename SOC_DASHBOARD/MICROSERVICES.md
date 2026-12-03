# SOC microservices

The Docker Compose stack separates the event path into four independently restartable backend processes:

```text
Wazuh Indexer -> ingestion -> Kafka (soc.alerts.raw) -> processor -> PostgreSQL
                                                        |                 |
                                                        +-> Kafka --------+-> API + Socket.IO -> NGINX -> React
                                                           (soc.incidents.updated)          |
                                                                                             +-> evidence analysis service
```

- **Ingestion** polls Wazuh/OpenSearch, tracks its durable timestamp watermark in PostgreSQL, and publishes raw alerts to Kafka. Kafka is the durable handoff, so the cursor advances only after publishing.
- **Processor** consumes raw alerts, normalizes and correlates them, persists alerts/incidents, and publishes incident updates. Wazuh document IDs provide deduplication across overlapping polls and restarts.
- **API/realtime** serves persisted incident, alert, and analytics data; broadcasts processor updates over Socket.IO; and supports incident status updates.
- **Evidence analysis** runs separately from the API and produces rule-based incident summaries, evidence windows, and investigation steps. It is not a generative AI model and labels its method in responses.
- **Redis** caches overview and incident responses, plus threat-intelligence lookups. PostgreSQL remains the durable source of truth.
- **Threat intelligence** optionally enriches IPv4 addresses using AbuseIPDB when `ABUSEIPDB_API_KEY` is configured.
- **NGINX** serves the compiled React app and proxies `/api` and Socket.IO WebSocket traffic to the API.
- **Prometheus/Grafana** collect service health, ingestion and processor counters, failure counts, persisted data totals, and Kafka consumer connectivity. Grafana provisions a starter SOC Operations dashboard.

## Run the local stack

1. Copy `.env.example` to `.env` for PostgreSQL, Grafana, and the Wazuh host address. Set Wazuh and Indexer credentials in `backend/.env` (Compose passes this file to the API and ingestion service). The default `host.docker.internal` works when Wazuh is on the Docker host; set `WAZUH_HOST` to another reachable address if it runs elsewhere.
2. From this directory, run `docker compose up --build`.
3. Open the app at `http://localhost:8080`, Grafana at `http://localhost:3001`, and Prometheus at `http://localhost:9090`.

The API container runs `prisma db push` at startup so this development/demo stack creates the current schema. For production, replace that step with reviewed Prisma migrations, configure TLS and authentication at the gateway, use non-default secrets, and run Kafka/PostgreSQL/Redis with production-grade redundancy and access controls. The included single-node Kafka and local credentials are for development.

## Local backend development

Start Postgres, Redis, and Kafka first, then run the four backend processes in separate terminals with `npm run dev`, `npm run dev:ingestion`, `npm run dev:processor`, and `npm run dev:analysis`. Set `DATABASE_URL`, `KAFKA_BROKERS`, `REDIS_URL`, and Wazuh/Indexer credentials in `backend/.env`.
