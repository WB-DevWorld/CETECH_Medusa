// The rules for what stored on a server may ever be removed (docs/operations/STORAGE.md). Pure: it reads
// nothing and removes nothing. Two rules carry the rest:
//   - What the rules don't know is protected.
//   - Only an unused image of ours can become a candidate. Containers, volumes, build cache and
//     everything that belongs to another team never can, whatever the policy says.

const HOUR = 3_600_000
const short = (id) => String(id ?? "").replace(/^sha256:/, "").slice(0, 12)
/** The team or app a resource says it belongs to: its Compose project or its Swarm service. */
const ownerOf = (labels) => labels?.["com.docker.compose.project"] || labels?.["com.docker.swarm.service.name"] || null
/** "registry/app:tag" and "registry/app@sha256:..." are both "registry/app". A port is not a tag. */
export const repositoryOf = (ref) => String(ref).split("@")[0].replace(/:[^:/]+$/, "")

/** Refuses a policy that would make the rules looser than they are meant to be. */
export function checkPolicy(policy) {
  const { graceHours, keepNewest, neverRemoveLabel, ownProjects = [], ownRepositories = [] } = policy ?? {}
  if (!(Number.isFinite(graceHours) && graceHours >= 24)) throw new Error("storage policy: graceHours must be 24 or more")
  if (!(Number.isInteger(keepNewest) && keepNewest >= 2)) throw new Error("storage policy: keepNewest must be 2 or more (the release that runs and the one before it)")
  if (!neverRemoveLabel) throw new Error("storage policy: neverRemoveLabel is missing")
  for (const name of [...ownProjects, ...ownRepositories]) {
    if (typeof name !== "string" || !/^[a-z0-9][a-z0-9._/:-]*$/.test(name)) throw new Error(`storage policy: "${name}" must be one exact name, without wildcards`)
  }
  return { graceHours, keepNewest, neverRemoveLabel, ownProjects, ownRepositories }
}

/** Every image that a container (running or stopped) or a service points at, by id and by name. */
function imagesInUse({ containers, services }) {
  const inUse = new Map()
  const add = (ref, why) => { if (ref && !inUse.has(ref)) inUse.set(ref, why) }
  for (const c of containers) {
    const why = `used by container ${c.Names?.[0]?.replace(/^\//, "") ?? short(c.Id)} (${c.State})`
    add(c.ImageID, why)
    add(c.Image, why)
  }
  for (const s of services) {
    // PreviousSpec is what a service goes back to when a release fails.
    for (const [spec, what] of [[s.Spec, "used by"], [s.PreviousSpec, "the way back of"]]) {
      const ref = spec?.TaskTemplate?.ContainerSpec?.Image
      if (!ref) continue
      const why = `${what} service ${s.Spec?.Name}`
      add(ref, why)
      const [name, digest] = ref.split("@")
      add(name, why)
      if (digest) { add(digest, why); add(`${repositoryOf(name)}@${digest}`, why) }
    }
  }
  return inUse
}

function classifyImages(snapshot, policy, now) {
  const inUse = imagesInUse(snapshot)
  const real = (refs) => (refs ?? []).filter((r) => !r.includes("<none>"))
  const seen = snapshot.images.map((image) => {
    const tags = real(image.RepoTags)
    const digests = real(image.RepoDigests)
    const repositories = [...new Set([...tags, ...digests].map(repositoryOf))]
    const project = ownerOf(image.Labels)
    // A release we published: every name it has is in one of our own repositories.
    const published = repositories.length > 0 && repositories.every((r) => policy.ownRepositories.includes(r))
    // Built here by Compose for one of our projects.
    const built = policy.ownProjects.includes(project)
    const group = published ? repositories.join(",") : built ? `${project}/${image.Labels["com.docker.compose.service"]}` : null
    return { image, tags, published, built, group, project, use: [image.Id, ...tags, ...digests].map((ref) => inUse.get(ref)).find(Boolean) }
  })
  // The newest releases of each app stay, used or not. Equal ages all count as the newest.
  const newest = new Map()
  for (const group of new Set(seen.map((s) => s.group).filter(Boolean))) {
    const ages = seen.filter((s) => s.group === group).map((s) => s.image.Created).sort((a, b) => b - a)
    newest.set(group, ages[Math.min(policy.keepNewest, ages.length) - 1])
  }
  return seen.map(({ image, tags, published, built, group, project, use }) => {
    const known = Number.isFinite(image.SharedSize) && image.SharedSize >= 0
    const item = {
      kind: "image", id: image.Id, name: tags[0] ?? `untagged ${short(image.Id)}`, owner: published || built ? "ours" : project ?? "unknown",
      // Only what no other image shares comes back when it goes.
      bytes: known ? Math.max(0, image.Size - image.SharedSize) : 0, createdAt: image.Created * 1000,
    }
    const say = (cls, action, reason) => ({ ...item, class: cls, action, reason })
    if (use) return say("active", "protected", use)
    if (image.Labels && policy.neverRemoveLabel in image.Labels) return say("pinned", "protected", `labelled ${policy.neverRemoveLabel}`)
    if (!group) return say(project ? "another team's" : "unknown", "protected", project ? `belongs to ${project}: only that team can say` : "nothing says whose it is")
    if (!(image.Created > 0) || item.createdAt > now) return say("unknown", "protected", "its age can't be trusted")
    if (built && !published && tags.length) return say("current release", "protected", `still has the name ${tags[0]}`)
    if (image.Created >= newest.get(group)) return say("way back", "protected", `one of the ${policy.keepNewest} newest of ${group}`)
    if (now - item.createdAt < policy.graceHours * HOUR) return say("recent", "protected", `younger than ${policy.graceHours} hours`)
    return say("expired release", "candidate", `unused, older than ${policy.graceHours} hours, ${policy.keepNewest} newer ones are kept`)
  })
}

/** Everything in a snapshot, each with its class, what may happen to it and why. */
export function classify(snapshot, rawPolicy, now) {
  const policy = checkPolicy(rawPolicy)
  const mounted = new Set(snapshot.containers.flatMap((c) => (c.Mounts ?? []).filter((m) => m.Type === "volume").map((m) => m.Name)))
  const owner = (labels) => (policy.ownProjects.includes(ownerOf(labels)) ? "ours" : ownerOf(labels) ?? "unknown")
  return [
    ...classifyImages(snapshot, policy, now),
    ...snapshot.containers.map((c) => ({
      kind: "container", id: c.Id, name: c.Names?.[0]?.replace(/^\//, "") ?? short(c.Id), owner: owner(c.Labels), bytes: c.SizeRw ?? 0, createdAt: c.Created * 1000,
      ...(c.State === "running" ? { class: "active", reason: "running" } : { class: "stopped", reason: `${c.State}: its owner may start it again` }), action: "protected",
    })),
    ...snapshot.volumes.map((v) => ({
      kind: "volume", id: v.Name, name: v.Name, owner: owner(v.Labels), bytes: Math.max(0, v.UsageData?.Size ?? 0), createdAt: Date.parse(v.CreatedAt) || 0,
      ...(mounted.has(v.Name) ? { class: "data in use", reason: "a container uses it" } : { class: "data, not in use", reason: "no container uses it now, but it is data: only its owner can say" }), action: "protected",
    })),
    ...snapshot.buildCache.map((b) => ({
      // Docker doesn't say whose cache it is, so nothing here may choose what goes. Docker's own limit does that.
      kind: "build cache", id: b.ID, name: b.Description || b.Type, owner: "shared", bytes: b.Shared ? 0 : b.Size, createdAt: Date.parse(b.CreatedAt) || 0,
      class: b.InUse ? "active" : b.UsageCount > 1 ? "valuable cache" : "cache",
      action: "protected", reason: b.InUse ? "a build uses it" : b.UsageCount > 1 ? `reused ${b.UsageCount} times` : "shared by every build on this server: limit it, don't pick from it",
    })),
  ]
}
