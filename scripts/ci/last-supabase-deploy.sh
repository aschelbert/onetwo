#!/usr/bin/env bash
# Prints the commit of the last successful Deploy Supabase run recorded under
# the given GitHub deployment environment (supabase-staging or
# supabase-production), or nothing when there is none. Needs GH_TOKEN.
set -euo pipefail
record="$1"
repo="${GITHUB_REPOSITORY:?}"
gh api "repos/$repo/deployments?environment=$record&per_page=20" --jq '.[] | [.id, .sha] | @tsv' |
  while IFS=$'\t' read -r id sha; do
    state=$(gh api "repos/$repo/deployments/$id/statuses?per_page=1" --jq '.[0].state // ""')
    if [ "$state" = "success" ] && git cat-file -e "$sha^{commit}" 2>/dev/null; then
      echo "$sha"
      break
    fi
  done
