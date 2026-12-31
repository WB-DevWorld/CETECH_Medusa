# Storage on the servers

What fills the disks, what may ever be removed, and how to look. Status on 24 Dec 2026: **stage 1 is built and tested, not in use on a server.** It reads and reports. Nothing in this repository can remove anything from a server's Docker.

## The rules

1. **Unknown means protected.** A resource goes only if a rule says it may.
2. **Only one kind of thing can ever be a candidate:** an image of ours that no container (running or stopped) and no service uses, is older than 72 hours, and is not one of the three newest of its app.
3. **Never:** volumes, containers, databases and their logs, backups, uploaded files, build cache, and anything that belongs to another team. No setting changes this. Backups and uploaded files have their own rules (`ops/backup.sh`, and the bucket's).
4. **Ownership is an exact name**, never a pattern. The names are given on the server. Without them nothing is ours, so nothing is a candidate.
5. **Pinning:** the label `cetech.storage.keep` on an image keeps it for good.

The numbers are in [policy.json](../../ops/storage/policy.json). The code refuses less than 24 hours and fewer than two releases.

| Resource | Development and CI | Staging | Production | How it is limited |
|---|---|---|---|---|
| Our old images | Yours to decide | 3 newest and 72 hours | The same, with approval of the exact list | The gate, below |
| Other teams' images | - | Theirs | Theirs | Reported to them |
| Build cache | Docker's own limit | Docker's own limit | None needed once servers stop building | `builder.gc` in Docker's settings |
| Container logs | Docker's default | 5 files of 20 MB | 5 files of 20 MB | The compose files |
| Database dumps | - | 14 days | 30 days, and off-site | `ops/backup.sh` |
| Volumes | Never by a tool | Never by a tool | Never by a tool | Only the owner decides, one by one |

## The report

[report.mjs](../../ops/storage/report.mjs) shows the disk, images, volumes, build cache and logs, unused images by owner, and what a clean-up would remove. Its last line is JSON, for comparing one day with another. On a server, from the repository's folder:

```sh
docker run --rm --network none \
  -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD/ops/storage:/storage:ro" \
  -v /var/lib/docker/containers:/logs:ro -e STORAGE_LOGS_DIR=/logs \
  -e STORAGE_OWN_PROJECTS=<our Compose project> node:24-bookworm-slim node /storage/report.mjs
```

- It can only ask Docker questions: `GET`, to five fixed addresses. If one answer is missing it fails, because a gap could look like "unused".
- Docker's socket gives full control of a server to whatever holds it ([Docker](https://docs.docker.com/engine/security/#docker-daemon-attack-surface)), so it is lent to one short run without a network. Don't give it to a service that stays up.
- The output names other teams' projects. Keep it out of this public repository.

## The gate

[gate.mjs](../../ops/storage/gate.mjs) is what any later clean-up must go through. For each single image it takes a fresh look, checks the rules again, and needs an approval that names the image and has not run out. It is a dry run unless switched off by name. It has no way to remove anything itself: whoever runs it must hand it one, and nothing here does.

## The eight points, and their proof

| What must hold | Proof |
|---|---|
| 1. Running applications are unaffected | [storage-docker.test.ts](../../test/storage-docker.test.ts): an app answers without one failure while old images go, and is not restarted |
| 2. Active data is protected | The same test reads its data back after a restart. The gate refuses a volume even with an approval |
| 3. Builds and releases are protected | A clean-up during a real build stops; the build finishes. The three newest releases and a service's way back stay |
| 4. Shared cache is kept | The cache of the test machine is the same before and after |
| 5. Other people's data can't go | Images of another team, of nobody known, or with a name like ours are never candidates |
| 6. Ownership and permission count | No approval, an old one, or one for another image: nothing goes. A loose policy is refused |
| 7. No unsafe races | An image that a container takes after the list was made stays. Docker's own refusal is respected. Two clean-ups can't run together |
| 8. Watched, recorded, stoppable | A line before and after each removal; if it can't be written, nothing goes. A stop takes effect before the next image |

The rules are in [storage.test.ts](../../test/storage.test.ts) and run with `pnpm test`. The Docker tests run in CI, and locally with `STORAGE_DOCKER_TEST=1`.

**Limits.** These tests ran on one machine with Docker 29. Not tested: a server that other teams share, Docker's older image store, and a Swarm service on a real Swarm. "A release is running" must come from whoever calls the gate. Between the last look and the removal there is a moment; there Docker's own refusal is the protection, which is why `--force` must never be used.

## Next stages

Each is its own pull request with the owner's yes, measured before and after.

2. **Stop the growth.** The packages have their own stage in the `Dockerfile`: a change to our code leaves 30 to 60 MB on disk, not 820 MB, and builds in 12 seconds, not 24, while the build cache is there. After an emptied cache a build costs the same as before, about 800 MB, and the old copy goes with the old image (measured 29 Dec on a test machine). Every staging service has a log limit, and a check in `commerce.yml` keeps it so. Don't try to win the rest by fixing the files' times: [LL-095](../knowledge/LESSONS_LEARNED.md#ll-095). An image built in GitHub and pulled by the server (stage 3) wins it safely. `ops/backup.sh` deletes old dumps only after a good new one.
3. **Build once.** "Release to staging" builds the image at GitHub, and the staging server only downloads it. Measured on a test machine with staging's Docker version: a code change adds 14 MB and downloads in a second, also after an emptied build cache. The `staging` branch names the image by its digest, so a rollback also goes back to the image that ran before. A release that passed the outside check gets the tag `healthy-<commit>`. It starts once the package is public ([CONTINUOUS-DELIVERY.md](../handover/CONTINUOUS-DELIVERY.md), step 6). Production still builds on its own servers.
4. **Selective removal**, on staging first, after a week of reports that nobody disputes. Only then does Dokploy's nightly "remove everything unused" go off.
