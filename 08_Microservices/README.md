# 19 · Microservices Mini

Three small services behind an nginx gateway: **auth**, **product** and **order**. They talk to each other over **HTTP** (synchronous) and **Redis events** (asynchronous), and the whole system starts with one command.

**Concepts practiced:** service boundaries and data ownership, API gateway, Docker and Docker Compose networking, stateless JWT verification across services, service-to-service authentication, **synchronous vs asynchronous communication**, **idempotency**, the **saga pattern** (compensating actions instead of a shared transaction), **circuit breaker**, timeouts and retries, event-driven reactions, why not to share databases or runtime code between services.

## Architecture

```
                         public
client ──:8080──> [ nginx gateway ] ──/auth/*──────> auth-service    (users, passwords, JWT issuing)
                         │          ──/products*───> product-service (catalogue, stock)
                         │          ──/orders*─────> order-service   (orders)
                         x  no route to /internal/*
                                                      
order-service ──HTTP POST /internal/reserve──> product-service       "take 2 keyboards for order X" (sync, needs an answer now)
order-service ──publishes order.created / order.cancelled──> Redis ──> product-service   (async, "FYI something happened")
```

| Service | Port | Owns | Talks to |
|---------|------|------|----------|
| auth-service | 3001 | users, password hashes | nobody |
| product-service | 3002 | products, stock, reservations | listens to Redis events |
| order-service | 3003 | orders | product-service (HTTP), Redis (events) |
| gateway (nginx) | 8080 | nothing, just routing | all three |

## Run it

Needs Docker.

```bash
cp .env.example .env              # optional: the defaults work for local use
docker compose up --build         # http://localhost:8080
npm test                          # 36 tests of the logic, no Docker or packages needed
```

```bash
# 1. sign up and log in
curl -X POST localhost:8080/auth/register -H "Content-Type: application/json" -d '{"email":"me@example.com","password":"Password123"}'
TOKEN=$(curl -s -X POST localhost:8080/auth/login -H "Content-Type: application/json" -d '{"email":"me@example.com","password":"Password123"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

# 2. browse products (public)
curl localhost:8080/products

# 3. order 2 keyboards (needs the token): stock is reserved in product-service
curl -X POST localhost:8080/orders -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"items":[{"productId":1,"quantity":2}]}'

# 4. stock dropped, and soldCount went up because of the "order.created" EVENT
curl localhost:8080/products/1

# 5. cancel: the "order.cancelled" event returns the stock
curl -X POST localhost:8080/orders/<orderId>/cancel -H "Authorization: Bearer $TOKEN"

# admin (created from ADMIN_EMAIL / ADMIN_PASSWORD) can add products
curl -X POST localhost:8080/products -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Monitor","priceCents":26900,"stock":5}'

# the internal API is not reachable from outside (nginx returns 404)
curl -i -X POST localhost:8080/internal/reserve
```

Each service also runs without Docker (`cd services/product-service && npm install && npm start`, with `JWT_SECRET` and `INTERNAL_KEY` set). Run the three on ports 3001-3003 and call them directly.

## Patterns, and where to find them

| Pattern | Where | Why |
|---------|-------|-----|
| **Database per service** | each service has its own store | A shared database couples services: a schema change breaks everyone |
| **Stateless auth** | `jwt.js` in each service | Services verify tokens locally with the shared secret. No call to auth on every request |
| **Service-to-service auth** | `x-internal-key` + no public route | `/internal/*` must not be callable by users |
| **Saga + compensation** | `order-service/src/orders.js` | No distributed transaction exists: reserve stock, save order, and **undo the reservation** if saving fails |
| **Idempotency** | `inventory.reserve/release/recordSale` keyed by `orderId` | Networks lose responses, so callers retry. The same call twice must not take stock twice |
| **Timeout + retry** | `productClient.js` | Never wait forever; retry once, safely because of idempotency |
| **Circuit breaker** | `circuitBreaker.js` | After 3 failures stop calling the sick service for 10 s (fail fast with 503) so requests do not pile up |
| **Events** | `eventBus.js`, `server.js` of product/order | Order service does not need to know who cares about orders |
| **Consistent failure semantics** | 409 = business rejection (not a sick service), 503 = temporarily unavailable | Only 503-type failures trip the breaker |

## Break things on purpose

```bash
docker compose stop product-service
curl -X POST localhost:8080/orders -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"items":[{"productId":1,"quantity":1}]}'
# -> 503 (after a short timeout). Repeat a few times: after 3 failures the breaker opens and answers instantly.
docker compose start product-service
# -> after ~10 s the breaker lets one probe through and closes again

docker compose stop redis      # orders still work; events are lost (see "Limits" below)
```

## Limits of this project (and what real systems add)

- **Data is in memory**: restarting a service loses its data. Real services use their own databases (project 13/16).
- **Redis pub/sub does not store messages**: a service that is down misses events. Use Redis Streams, RabbitMQ or Kafka for durable delivery.
- **Publish can fail after the order is saved.** Production systems use the **outbox pattern**: write the event to the database in the same transaction, then publish it from there.
- **HS256 shared secret**: every service could forge tokens. Prefer RS256/EdDSA, where only the auth service holds the private key.
- **No observability**: add structured logs with the request id (nginx already sets `X-Request-Id`), metrics, and distributed tracing (OpenTelemetry).
- **Service discovery and scaling** are handled by Docker's DNS here; Kubernetes does this in production.

## Ideas to extend

- [ ] A notification service that consumes `order.created` and sends emails (project 17)
- [ ] Replace the in-memory stores with PostgreSQL per service
- [ ] Add the outbox pattern to the order service
- [ ] Replace HS256 with RS256 and a public-key endpoint on the auth service
- [ ] Add a payment service (project 16) and make the saga three steps long

## What I learned

_Write 3-4 lines here after you finish the project._
