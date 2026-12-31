#!/usr/bin/env bash
# Runs before setup-python, including on runners without a working Python install.
set -eu
dir=browser-evidence/install
stage=$1
shift

case "$stage" in
  init)
    mkdir -p "$dir"
    printf 'job=%s run=%s attempt=%s tested=%s head=%s base=%s\n' \
      "$GITHUB_JOB" "$GITHUB_RUN_ID" "$GITHUB_RUN_ATTEMPT" "$GITHUB_SHA" "$CP_HEAD" "$CP_BASE" > "$dir/context.log"
    printf 'image=%s version=%s arch=%s\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}" "$RUNNER_ARCH" >> "$dir/context.log"
    grep '^PRETTY_NAME=' /etc/os-release >> "$dir/context.log"
    exit 0 ;;
  summary)
    # Only explicit step outcomes, never the full Actions context.
    printf '%s\n' "$@" > "$dir/outcomes.log"
    exit 0 ;;
  npm|pip|chromium) ;;
  *) exit 2 ;;
esac

log="$dir/$stage.log"
printf 'stage=%s started\n' "$stage" > "$log"
# Diagnostics must not change the install command's exit status.
set +e
{
  printf "node "
  node --version
  printf "npm "
  npm --version
  if [[ "$stage" != npm ]]; then
    python3 --version
    python3 -m pip --version
  fi
  if [[ "$stage" == chromium ]]; then
    python3 -m playwright --version
  fi
  "$@"
} 2>&1 | sed -uE 's@https?://[^[:space:]]+@[URL]@g; /authorization|password|token|secret|_auth|cookie/Id' | tee -a "$log"
codes=("${PIPESTATUS[@]}")
set -e
printf 'stage=%s exit=%s\n' "$stage" "${codes[0]}" >> "$log"
if (( codes[0] != 0 )); then exit "${codes[0]}"; fi
if (( codes[1] != 0 || codes[2] != 0 )); then exit 1; fi
