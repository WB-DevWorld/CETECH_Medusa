// What happens to an event whose subscriber fails (Medusa's Redis event bus, `jobOptions`). Medusa's
// own default is one attempt and no more. Here the subscribers that failed, and only those, run again
// after 15 and then 30 seconds: long enough for another server to take over the database
// (docs/handover/PRODUCTION-CLUSTER.md). So every subscriber must be safe to run twice.
// Finished events are kept an hour and failed ones a day, for reading.
export const EVENT_JOBS = {
  attempts: 3,
  backoff: { type: "exponential", delay: 15_000 },
  removeOnComplete: { age: 3600, count: 1000 },
  removeOnFail: { age: 86400, count: 5000 },
}

/** Up to five events at once on each server, so that one slow answer from another system holds up nobody else. */
export const EVENT_WORKER = { concurrency: 5 }
