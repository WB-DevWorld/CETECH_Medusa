#!/usr/bin/env bash
# Builds one commit's image and puts it in a registry, so that a server downloads it and never builds.
# Used by .github/workflows/staging.yml.
#
#   ops/build-image.sh <commit> <image name without tag>
#
# Prints <image name>@<digest>, but only when a server can download it WITHOUT signing in. Otherwise it
# fails, and the release falls back to a build on the server. (A new package at GitHub starts private;
# the owner makes it public once.)
# The build cache lives beside the image, as the tag `build-cache`. It keeps the packages' layer the
# same from release to release, so a server stores that layer once (LL-095).
set -euo pipefail
commit="$(git rev-parse --verify "${1:?a commit}^{commit}")"
image="${2:?an image name}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/src"
# The commit's own files, not the working folder's.
git archive "$commit" | tar x -C "$work/src"
printf '%s\n' "$commit" > "$work/src/RELEASE"
docker buildx build --quiet --push --provenance=false --metadata-file "$work/built.json" \
  --label "org.opencontainers.image.revision=$commit" \
  --cache-from "type=registry,ref=$image:build-cache" \
  --cache-to "type=registry,ref=$image:build-cache,mode=max" \
  ${BUILD_FLAGS:-} -t "$image:$commit" "$work/src" >&2
reference="$image@$(jq -er '."containerimage.digest"' "$work/built.json")"
# An empty Docker configuration asks as a stranger would, as the server does.
mkdir "$work/nobody"
DOCKER_CONFIG="$work/nobody" docker manifest inspect ${INSPECT_FLAGS:-} "$reference" > /dev/null \
  || { echo "the image is not public: $reference" >&2; exit 1; }
echo "$reference"
