// Pure helpers for the channels setting (M-117); no Medusa imports, so tests run them directly.

/** The channels setting: channel id -> codes of the companies whose products it sells. */
export type ChannelCompanies = Record<string, string[]>

/** Channel ids whose setting lists the company (pure; tested). */
export function channelIdsFor(code: string, setting: ChannelCompanies): string[] {
  return Object.entries(setting).filter(([, codes]) => codes.includes(code)).map(([id]) => id)
}

/** Adds a company to the channels named, unless the channel is fixed (pure; tested). */
export function withCompany(setting: ChannelCompanies, code: string, channelIds: string[], fixed: string[] = []): ChannelCompanies {
  const next: ChannelCompanies = { ...setting }
  for (const id of channelIds) {
    if (fixed.includes(id)) throw new Error(`Channel ${id} is fixed and cannot sell ${code}`)
    next[id] = [...new Set([...(next[id] ?? []), code])]
  }
  return next
}


/** Renames a company's short word in the channels setting; unchanged when absent (pure; tested). */
export function renamedCompany(setting: ChannelCompanies, from: string, to: string): ChannelCompanies {
  return Object.fromEntries(Object.entries(setting).map(([id, codes]) => [id, [...new Set(codes.map((c) => (c === from ? to : c)))]]))
}

/** Takes a company out of the channels named; unchanged when absent (pure; tested). */
export function withoutCompany(setting: ChannelCompanies, code: string, channelIds: string[]): ChannelCompanies {
  const next: ChannelCompanies = { ...setting }
  for (const id of channelIds) if (next[id]) next[id] = next[id].filter((c) => c !== code)
  return next
}

/** The channel sells this company alone, fixed or not (pure; tested). */
export function onlyCompany(setting: ChannelCompanies, code: string, channelId: string): ChannelCompanies {
  return { ...setting, [channelId]: [code] }
}

/** A delivery option's type code under the company's new short word; any other company's code as it is. */
export function renamedOptionCode(code: string, from: string, to: string): string {
  return code.startsWith(`${from}-`) ? `${to}-${code.slice(from.length + 1)}` : code
}

/** The words to put on an existing delivery choice, or undefined when it has today's words or someone's own (CM-047). */
export function newerDescription(service: { description: string; earlier: readonly string[] }, now?: string | null): string | undefined {
  return now && service.earlier.includes(now) ? service.description : undefined
}
