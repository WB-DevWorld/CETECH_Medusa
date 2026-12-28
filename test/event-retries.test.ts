import { test } from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
import { EVENT_JOBS } from "../src/lib/event-retries.ts"

test("a failed event is tried 3 times, 15 and then 30 seconds later", () => {
  assert.equal(EVENT_JOBS.attempts, 3)
  assert.deepEqual(EVENT_JOBS.backoff, { type: "exponential", delay: 15_000 })
  assert.match(readFileSync(new URL("../medusa-config.ts", import.meta.url), "utf8"), /event-bus-redis", options: \{ redisUrl, jobOptions: EVENT_JOBS, workerOptions: EVENT_WORKER \}/)
})

// Medusa's own event bus with our settings (only the wait is shorter), on a queue of its own.
test("a subscriber that fails once runs again, the others don't, and one that always fails stops after 3", { skip: !process.env.REDIS_URL && "needs REDIS_URL", timeout: 30_000 }, async () => {
  const require = createRequire(import.meta.url)
  const from = createRequire(require.resolve("@medusajs/event-bus-redis"))
  const { default: Bus } = from("./services/event-bus-redis")
  const { default: Redis } = from("ioredis")
  const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null, enableReadyCheck: false })
  const quiet = { info() {}, warn() {}, error() {} }
  const bus = new Bus({
    logger: quiet, eventBusRedisConnection: redis, eventBusRedisQueueName: `test-events-${process.pid}`,
    eventBusRedisJobOptions: { ...EVENT_JOBS, backoff: { ...EVENT_JOBS.backoff, delay: 50 } },
  }, {}, { worker_mode: "shared" })
  const runs: Record<string, number> = { once: 0, fine: 0, never: 0 }
  const subscribe = (event: string, name: string, failures: number) =>
    bus.subscribe(event, async () => { if (++runs[name] <= failures) throw new Error("made to fail") }, { subscriberId: name })
  subscribe("test.placed", "once", 1)
  subscribe("test.placed", "fine", 0)
  subscribe("test.broken", "never", 99)
  try {
    await bus.__hooks.onApplicationStart()
    await bus.emit([{ name: "test.placed", data: { id: "1" } }, { name: "test.broken", data: { id: "2" } }])
    for (let i = 0; i < 100 && (await bus.queue_.getFailedCount()) === 0; i++) await new Promise((r) => setTimeout(r, 100))
    await new Promise((r) => setTimeout(r, 500))
    assert.deepEqual(runs, { once: 2, fine: 1, never: 3 })
    assert.equal(await bus.queue_.getFailedCount(), 1, "the event that never worked is kept, for reading")
  } finally {
    await bus.__hooks.onApplicationPrepareShutdown()
    await bus.queue_.obliterate({ force: true })
    await bus.__hooks.onApplicationShutdown()
  }
})
