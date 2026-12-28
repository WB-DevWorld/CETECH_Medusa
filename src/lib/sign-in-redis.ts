import { Redis } from "ioredis"
import type { Counts, Limit } from "./sign-in-limit"

// The counts of ./sign-in-limit.ts in Redis, shared by the three servers. Every call gives up after
// half a second, and the guard then counts in this server's memory.

const ANSWER_MS = 500

// All or nothing in one step, so that attempts at the same moment on three servers are counted right.
const TAKE = `
local wait = 0
for i, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') >= tonumber(ARGV[i + 1]) then wait = math.max(wait, redis.call('PTTL', key), 1) end
end
if wait > 0 then return wait end
for _, key in ipairs(KEYS) do
  if redis.call('INCR', key) == 1 then redis.call('PEXPIRE', key, ARGV[1]) end
end
return 0`
const GIVE_BACK = `
for _, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') > 0 then redis.call('DECR', key) end
end
return 0`

export class RedisCounts implements Counts {
  private client: Redis
  constructor(url: string) {
    this.client = new Redis(url, { lazyConnect: true, connectTimeout: 2_000, maxRetriesPerRequest: 1 })
    // Medusa's own Redis connections log the failure; without a listener here ioredis prints it again and again.
    this.client.on("error", () => {})
  }
  private async inTime<T>(answer: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<never>((_, refuse) => { timer = setTimeout(() => refuse(new Error("Redis did not answer in time")), ANSWER_MS) })
    try {
      return await Promise.race([answer, late])
    } finally {
      clearTimeout(timer)
    }
  }
  async take(limits: Limit[], windowMs: number) {
    return Number(await this.inTime(this.client.eval(TAKE, limits.length, ...limits.map((l) => l.key), windowMs, ...limits.map((l) => l.most))))
  }
  async giveBack(keys: string[]) {
    if (keys.length) await this.inTime(this.client.eval(GIVE_BACK, keys.length, ...keys))
  }
  async welcome(forget: string, remember: string, ms: number) {
    await this.inTime(this.client.multi().del(forget).set(remember, "1", "PX", ms).exec())
  }
  async knows(key: string) {
    return (await this.inTime(this.client.exists(key))) === 1
  }
}
