#!/usr/bin/env bash
# Moves the `staging` branch, which Dokploy deploys to staging. Used by .github/workflows/staging.yml.
#
#   ops/release-staging.sh publish <commit>   put that commit's files on `staging`
#     with IMAGE=<name>@sha256:<digest>: staging downloads that image (ops/build-image.sh) and builds nothing
#   ops/release-staging.sh restore <commit>   put an earlier `staging` commit's files back on top
#
# `staging` is a release branch, never a place to work: each release is one commit holding the files
# of a checked commit of `main`, minus .github (GitHub does not let a workflow's own token push
# workflow files), plus RELEASE, which names the commit. It only ever moves forward, so a rollback
# is a new commit too and nothing is force-pushed. Prints the new `staging` commit.
# The image's name is part of that commit, so a rollback also names the image that ran before.
# A rollback puts the code back, not the database: keep migrations readable by the version before.
set -euo pipefail
action="${1:?publish or restore}"
source_commit="$(git rev-parse --verify "${2:?a commit}^{commit}")"
remote="${REMOTE:-origin}"
branch="${BRANCH:-staging}"

parent="$(git ls-remote "$remote" "refs/heads/$branch" | cut -f1)"
[ -z "$parent" ] || git fetch -q "$remote" "$parent"

GIT_INDEX_FILE="$(mktemp -u)"
export GIT_INDEX_FILE
trap 'rm -f "$GIT_INDEX_FILE"' EXIT
git read-tree "$source_commit"
case "$action" in
  publish)
    git rm -r -q --cached --ignore-unmatch .github
    blob="$(printf '%s\n' "$source_commit" | git hash-object -w --stdin)"
    git update-index --add --cacheinfo "100644,$blob,RELEASE"
    if [ -n "${IMAGE:-}" ]; then
      [[ "$IMAGE" =~ ^[a-z0-9./:_-]+@sha256:[0-9a-f]{64}$ ]] || { echo "not an image with a digest: $IMAGE" >&2; exit 1; }
      compose=ops/compose.dokploy.yml
      built=$'    build:\n      context: ..\n      dockerfile: Dockerfile\n'
      before="$(git show "$source_commit:$compose")"
      after="${before/"$built"/"    image: $IMAGE"$'\n'}"
      [ "$before" != "$after" ] || { echo "$compose has no build to replace" >&2; exit 1; }
      blob="$(printf '%s\n' "$after" | git hash-object -w --stdin)"
      git update-index --cacheinfo "100644,$blob,$compose"
    fi
    message="Release $source_commit to staging"
    ;;
  restore)
    git cat-file -e "$source_commit:RELEASE" || { echo "not a staging release: $source_commit" >&2; exit 1; }
    message="Roll staging back to $(git show "$source_commit:RELEASE")"
    ;;
  *) echo "unknown action: $action" >&2; exit 1 ;;
esac
tree="$(git write-tree)"
new="$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$message")"
git push -q "$remote" "$new:refs/heads/$branch"
echo "$new"
