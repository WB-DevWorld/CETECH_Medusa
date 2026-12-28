import { Queue, Worker } from "bullmq"
import type { Redis } from "ioredis"
import type { IFulfillmentModuleService, Logger } from "@medusajs/framework/types"
import { AGAIN, AGAIN_MS, LINES, type Line, type Messages } from "../../lib/outgoing"
import type { Report } from "../../lib/matlao-tracking"
import { readyToCollect, type ShopEvent } from "../../lib/shop-messages"

type Job = { message: Messages[Line] }

/** A stopping server waits this long for the message under way. If it takes longer, another worker sends it again. */
const STOP_MS = 5000
/** Redis remembers for three days which tracked orders were cancelled or refunded. */
const UNDONE = "outgoing:tracking:undone:"

/**
 * Messages to other systems, each receiver in a line of its own beside Medusa's events (CM-066). Medusa's workers
 * take one event at a time, so a receiver that doesn't answer used to hold up everything behind it, Paystack's
 * "paid" too. Here it holds up only its own line.
 *
 * Each line sends one message at a time, over all servers together, in the order they were put in. The lines are
 * kept in Redis, so a restart loses none; a message that was under way is sent again with the same event id.
 * Without Redis (local work) they are kept in memory.
 */
export default class OutgoingModuleService {
  private readonly logger: Logger
  private readonly fulfillment: IFulfillmentModuleService
  private readonly redisUrl?: string
  private readonly works: boolean
  private readonly queues = new Map<Line, Queue<Job>>()
  private readonly inMemory = new Map<Line, Promise<void>>()
  private readonly undoneInMemory = new Set<string>()
  private workers: Worker<Job>[] = []

  constructor({ logger, fulfillment }: { logger: Logger; fulfillment: IFulfillmentModuleService }, options: { redisUrl?: string } = {}, declaration?: { worker_mode?: string }) {
    this.logger = logger
    this.fulfillment = fulfillment
    this.redisUrl = options.redisUrl
    this.works = declaration?.worker_mode !== "server"
  }

  __hooks = {
    onApplicationStart: async () => {
      if (!this.redisUrl || !this.works) return
      for (const line of Object.keys(LINES) as Line[]) {
        await this.queue(line).setGlobalConcurrency(1)
        const worker = new Worker<Job>(this.nameOf(line), (job) => this.deliver(line, job.data.message, job.attemptsMade), {
          connection: { url: this.redisUrl },
          settings: { backoffStrategy: (attempts) => AGAIN_MS[attempts - 1] ?? 0 },
          // A worker that stops in the middle of a message leaves it behind; it is taken up again after half a minute.
          maxStalledCount: 10,
        })
        worker.on("error", (error) => this.logger.error(`Outgoing messages (${line}): ${error.message}`))
        this.workers.push(worker)
      }
    },
    onApplicationPrepareShutdown: async () => {
      const closed = Promise.all(this.workers.map((worker) => worker.close()))
      await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, STOP_MS).unref())])
    },
    onApplicationShutdown: async () => {
      await Promise.all([...this.queues.values()].map((queue) => queue.close()))
    },
  }

  /** Puts a message in its receiver's line. It is safe once this returns; nobody waits for the receiver. */
  async send<L extends Line>(line: L, message: Messages[L]): Promise<void> {
    if (line === "tracking") await this.noteUndone(message as Report)
    if (this.redisUrl) {
      const again = AGAIN.includes(line) ? { attempts: AGAIN_MS.length + 1, backoff: { type: "custom" } } : {}
      await this.queue(line).add(line, { message }, { ...again, removeOnComplete: true, removeOnFail: { age: 86_400, count: 1000 } })
      return
    }
    this.sendInMemory(line, message, 0)
  }

  private sendInMemory(line: Line, message: Messages[Line], tries: number): void {
    this.inMemory.set(line, (this.inMemory.get(line) ?? Promise.resolve()).then(() => this.deliver(line, message, tries).catch(() => {
      setTimeout(() => this.sendInMemory(line, message, tries + 1), AGAIN_MS[tries]).unref()
    })))
  }

  // A "paid" report that waited while its order was cancelled or refunded must not undo that at Matlao.
  private async noteUndone({ orderId, status }: Report): Promise<void> {
    if (status !== "refunded") return
    if (this.redisUrl) await (await this.redis()).set(`${UNDONE}${orderId}`, "1", "EX", 3 * 86_400)
    else this.undoneInMemory.add(orderId)
  }

  private async isUndone(orderId: string): Promise<boolean> {
    if (!this.redisUrl) return this.undoneInMemory.has(orderId)
    return (await (await this.redis()).get(`${UNDONE}${orderId}`)) === "1"
  }

  /** The connection that the line itself uses. */
  private redis() {
    return this.queue("tracking").backend.client as unknown as Promise<Redis>
  }

  private nameOf(line: Line) {
    return `outgoing-${line}`
  }

  private queue(line: Line): Queue<Job> {
    let queue = this.queues.get(line)
    if (!queue) {
      queue = new Queue<Job>(this.nameOf(line), { connection: { url: this.redisUrl } })
      queue.on("error", (error) => this.logger.error(`Outgoing messages (${line}): ${error.message}`))
      this.queues.set(line, queue)
    }
    return queue
  }

  /** The message as it is true now, because it may have waited. Undefined: nothing to tell any more. */
  private async asOfNow(line: Line, message: Messages[Line]): Promise<Messages[Line] | undefined> {
    if (line === "tracking") {
      const report = message as Report
      return report.status === "paid" && (await this.isUndone(report.orderId)) ? { ...report, status: "refunded" } : report
    }
    const { topic, fulfillment_id } = message as Partial<ShopEvent>
    if (topic !== "order.ready_to_collect" || !fulfillment_id) return message
    // Staff may have taken the goods back or handed them over.
    return readyToCollect(await this.fulfillment.retrieveFulfillment(fulfillment_id)) ? message : undefined
  }

  /** One try. It throws when the message is to go out again later (../../lib/outgoing.ts). */
  private async deliver(line: Line, message: Messages[Line], triesBefore: number): Promise<void> {
    let problem: string | undefined
    try {
      const now = await this.asOfNow(line, message)
      problem = now && (await LINES[line](now as never))
    } catch (error) {
      problem = `Outgoing message (${line}) not sent: ${(error as Error).message}`
    }
    if (!problem) return
    const later = AGAIN.includes(line) && triesBefore < AGAIN_MS.length
    if (later && triesBefore === 0) this.logger.warn(`${problem} It is sent again for about a day.`)
    if (later) throw new Error(problem)
    if (AGAIN.includes(line)) this.logger.error(`${problem} It was tried for about a day and is given up.`)
    else this.logger.warn(problem)
  }
}
