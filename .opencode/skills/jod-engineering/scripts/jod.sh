#!/bin/sh
# The fixed steps jod commands share: the gate folder, the record of passed checks, the
# heavy-run lock, and the processes jod starts. Run it from anywhere inside the repo.
#
#   jod.sh open <commit> <who>              lock, then put that commit in the gate folder
#   jod.sh install [--force] -- <command>   frozen install there, skipped when nothing changed
#   jod.sh run [--fresh] <check> <covers> -- <command>
#                                           run a check there, or reuse its last pass
#   jod.sh close                            release the lock (only after your own open)
#   jod.sh remove                           delete the gate folder, to free disk space
#   jod.sh lock <who> | unlock              the lock alone, for a heavy run elsewhere
#   jod.sh proc add <what> <check> <stop>   register a process before starting it; prints its id
#   jod.sh proc list | proc stop <id>
#   jod.sh waiting [<main> <development>]   what is unreleased, and whether to suggest a release
#   jod.sh status                           lock, gate folder, processes, unreleased work
#
# <check> is a name such as tests:api or build:web. <covers> is a comma-separated list of the
# paths it depends on (the package and the packages it uses), or "." for everything; files in
# the repo root always count. Exit codes: 0 ok, 1 the check failed, 2 usage or setup, 3 busy.
set -u

die() { echo "jod: $*" >&2; exit 2; }
native() { cygpath -m "$1" 2>/dev/null || printf '%s\n' "$1"; }
now() { date +%s; }
stamp() { date '+%Y-%m-%d %H:%M'; }

STALE=5400
home="$(native "$HOME")/.jod"
cmd="${1:-}"
[ $# -gt 0 ] && shift

repo_setup() {
  common=$(git rev-parse --git-common-dir 2>/dev/null) || die "not inside a git repository"
  common=$(native "$(cd "$common" && pwd)")
  main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
  state="$common/jod"
  lock="$state/heavy.lock"
  id=$(printf '%s' "$common" | cksum | cut -d' ' -f1)
  gate="$home/gate/$(basename "$main" | tr -c 'A-Za-z0-9._\n-' '-')-$id"
  mkdir -p "$state/passed" "$state/logs" || die "cannot write to $state"
}

# ---------------------------------------------------------------- lock
lock_take() {
  if ! mkdir "$lock" 2>/dev/null; then
    at=$(sed -n 's/^at=//p' "$lock/owner" 2>/dev/null)
    [ -n "$at" ] || { sleep 1; at=$(sed -n 's/^at=//p' "$lock/owner" 2>/dev/null); }
    age=$(( $(now) - ${at:-0} ))
    if [ "$age" -lt "$STALE" ]; then
      echo "busy: $(sed -n 's/^who=//p' "$lock/owner"), $((age / 60)) min since its last step"
      exit 3
    fi
    # Renaming is atomic, so only one session can clear a stale lock.
    mv "$lock" "$lock.stale.$$" 2>/dev/null && rm -rf "$lock.stale.$$"
    mkdir "$lock" 2>/dev/null || { echo "busy: another session just took the lock"; exit 3; }
    echo "cleared a stale lock"
  fi
  printf 'who=%s\nsince=%s\nat=%s\n' "$1" "$(stamp)" "$(now)" > "$lock/owner"
}
lock_touch() {
  [ -f "$lock/owner" ] || die "open the gate first (the lock is not held)"
  sed "s/^at=.*/at=$(now)/" "$lock/owner" > "$lock/owner.new" && mv "$lock/owner.new" "$lock/owner"
}
lock_show() {
  if [ -d "$lock" ]; then
    at=$(sed -n 's/^at=//p' "$lock/owner" 2>/dev/null)
    echo "lock: held by $(sed -n 's/^who=//p' "$lock/owner" 2>/dev/null), last step $(( ($(now) - ${at:-0}) / 60 )) min ago"
  else echo "lock: free"; fi
}

# ---------------------------------------------------------------- gate folder
is_worktree() { git worktree list --porcelain | grep -qxF "worktree $gate"; }
gate_ready() {
  [ "$gate" != "$main" ] || die "the gate folder is the main checkout"
  is_worktree && [ -e "$gate/.git" ] || die "no gate folder yet: run open first"
}
install_key() {
  {
    git -C "$gate" ls-tree -r HEAD | grep -E '(^|[/	])(package\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|yarn\.lock|bun\.lockb?|\.npmrc|\.yarnrc\.yml|\.nvmrc|\.node-version|\.python-version|\.tool-versions|\.prototools|requirements[^/]*\.txt|pyproject\.toml|uv\.lock|poetry\.lock|Pipfile\.lock|go\.sum|Cargo\.lock|Gemfile\.lock|composer\.lock)$'
    node -v 2>/dev/null
  } | cksum | cut -d' ' -f1
}
open_gate() {
  [ $# -ge 2 ] || die "usage: open <commit> <who>"
  sha=$(git rev-parse --verify --quiet "$1^{commit}") || die "no such commit: $1"
  lock_take "$2"
  mkdir -p "$home/gate"
  if is_worktree && [ -e "$gate/.git" ]; then
    gate_ready
    if [ "$(git -C "$gate" rev-parse HEAD)" = "$sha" ] && [ "$(cat "$state/opened" 2>/dev/null)" = "$sha" ] \
      && git -C "$gate" diff --quiet HEAD; then
      echo "kept: already at this commit, earlier builds are still there"
    else
      rm -f "$state/opened" "$state/passed/build"*
      git -C "$gate" checkout -q --detach --force "$sha" || { rm -rf "$lock"; die "could not check out $sha in $gate"; }
      git -C "$gate" clean -ffdxq -e node_modules -e .venv || echo "warning: some old files could not be removed from $gate"
    fi
  else
    git worktree prune
    if [ -d "$gate" ] && [ -n "$(ls -A "$gate" 2>/dev/null)" ]; then
      rm -rf "$lock"; die "$gate exists but is not this repo's gate folder: look inside, then move or delete it"
    fi
    rm -f "$state/opened" "$state/installed" "$state/passed/build"*
    git -c core.longpaths=true worktree add -q --detach "$gate" "$sha" || { rm -rf "$lock"; die "could not create $gate"; }
  fi
  echo "$sha" > "$state/opened"
  echo "folder: $gate"
  echo "commit: $(git log -1 --format='%h %s' "$sha")"
  if [ "$(cat "$state/installed" 2>/dev/null)" = "$(install_key)" ]; then echo "install: up to date"; else echo "install: needed"; fi
}

# Runs "$1" in the gate folder, output to the log "$2". Sets secs and code.
in_gate() {
  start=$(now)
  ( cd "$gate" && exec sh -c "$1" ) > "$2" 2>&1 < /dev/null
  code=$?
  secs=$(( $(now) - start ))
}
esc=$(printf '\033')
plain() { sed "s/$esc\[[0-9;]*[A-Za-z]//g" "$1" | tr -d '\r'; }

install_gate() {
  force=0; [ "${1:-}" = --force ] && { force=1; shift; }
  [ "${1:-}" = -- ] && shift
  [ $# -gt 0 ] || die "usage: install [--force] -- <command>"
  gate_ready; lock_touch
  key=$(install_key)
  if [ $force = 0 ] && [ "$(cat "$state/installed" 2>/dev/null)" = "$key" ]; then echo "REUSED install"; return 0; fi
  rm -f "$state/installed"
  in_gate "$*" "$state/logs/install.log"
  if [ $code -ne 0 ]; then
    echo "FAIL install ${secs}s (exit $code) · log $state/logs/install.log"; plain "$state/logs/install.log" | tail -30; exit 1
  fi
  echo "$key" > "$state/installed"
  echo "PASS install ${secs}s"
}

run_check() {
  fresh=0; [ "${1:-}" = --fresh ] && { fresh=1; shift; }
  [ $# -ge 4 ] && [ "$3" = -- ] || die "usage: run [--fresh] <check> <covers> -- <command>"
  check=$1; covers=$2; shift 3; command="$*"
  gate_ready; lock_touch
  file=$(printf '%s' "$check" | tr -c 'A-Za-z0-9._-' '-')
  record="$state/passed/$file"; log="$state/logs/$file.log"
  head=$(git -C "$gate" rev-parse HEAD)
  if [ $fresh = 0 ] && [ -f "$record" ] && [ "$(sed -n 's/^command=//p' "$record")" = "$command" ] \
    && [ "$(sed -n 's/^covers=//p' "$record")" = "$covers" ] && unchanged "$(sed -n 's/^sha=//p' "$record")"; then
    echo "REUSED $check · passed on $(sed -n 's/^sha=//p' "$record" | cut -c1-7), $(sed -n 's/^at=//p' "$record") · $(sed -n 's/^summary=//p' "$record")"
    return 0
  fi
  rm -f "$record"
  in_gate "$command" "$log"
  lock_touch
  if [ $code -ne 0 ]; then
    echo "FAIL $check ${secs}s (exit $code) · log $log"; plain "$log" | tail -40; exit 1
  fi
  summary=$(plain "$log" | grep -aiE '(^|[^a-z])(pass|passed|passing|fail|failed|tests?|ok)([^a-z]|$)' | grep -a '[0-9]' | tail -4 | sed 's/^[^A-Za-z0-9]*//' | tr '\n' ';' | cut -c1-300)
  printf 'sha=%s\ncovers=%s\ncommand=%s\nsummary=%s\nat=%s\n' "$head" "$covers" "$command" "$summary" "$(stamp)" > "$record"
  echo "PASS $check ${secs}s · ${summary:-no counts found, see the log} · log $log"
}
# True when nothing the check covers differs between commit $1 and the gated one.
unchanged() {
  git -C "$gate" cat-file -e "$1^{commit}" 2>/dev/null || return 1
  if [ "$covers" = . ]; then
    git -C "$gate" diff --quiet "$1" HEAD -- . ':(exclude,top).claude'
    return
  fi
  old=$IFS; IFS=,; set -f
  # shellcheck disable=SC2086
  set -- "$1" $covers
  IFS=$old; set +f
  from=$1; shift
  git -C "$gate" diff --quiet "$from" HEAD -- "$@" || return 1
  git -C "$gate" diff --quiet "$from" HEAD -- ':(top,glob)*' ':(exclude,top,glob)*.md'
}

# ---------------------------------------------------------------- processes
field() { sed -n "s/^$1=//p" "$2"; }
alive() { sh -c "$(field check "$1")" > /dev/null 2>&1 < /dev/null; }
proc() {
  dir="$home/proc"; mkdir -p "$dir"
  action="${1:-list}"; [ $# -gt 0 ] && shift
  case "$action" in
    add)
      [ $# -eq 3 ] || die "usage: proc add <what> <check command> <stop command>"
      pid="$(now)-$$"
      printf 'what=%s\nwhere=%s\nstarted=%s\nat=%s\ncheck=%s\nstop=%s\n' "$1" "$(native "$(pwd)")" "$(stamp)" "$(now)" "$2" "$3" > "$dir/$pid"
      echo "$pid" ;;
    list)
      found=0
      for f in "$dir"/*; do
        [ -f "$f" ] || continue
        if alive "$f"; then found=1; echo "running: $(basename "$f") · $(field what "$f") · $(field where "$f") · since $(field started "$f")"
        elif [ $(( $(now) - $(field at "$f") )) -lt 300 ]; then found=1; echo "starting: $(basename "$f") · $(field what "$f") · $(field where "$f")"
        else rm -f "$f"; fi
      done
      if grep -q '"stop"' "$home/processes.json" 2>/dev/null; then found=1; echo "older list, from before 2.3: read $home/processes.json, stop what still runs, then delete it"; fi
      [ $found = 1 ] || echo "processes: 0 left running" ;;
    stop)
      f="$dir/${1:-}"
      [ -n "${1:-}" ] && [ -f "$f" ] || die "no such process: ${1:-}"
      sh -c "$(field stop "$f")" > /dev/null 2>&1 < /dev/null
      n=0
      while alive "$f"; do
        n=$((n + 1)); [ $n -lt 10 ] || { echo "STILL RUNNING: $(field what "$f") · stop it with: $(field stop "$f")"; exit 1; }
        sleep 1
      done
      echo "stopped: $(field what "$f")"; rm -f "$f" ;;
    *) die "usage: proc add | list | stop" ;;
  esac
}

# ---------------------------------------------------------------- unreleased work
waiting() {
  to="${1:-main}"; from="${2:-development}"
  git rev-parse --verify --quiet "$to^{commit}" > /dev/null && git rev-parse --verify --quiet "$from^{commit}" > /dev/null \
    || { echo "waiting: unknown (no $to or $from branch)"; return 0; }
  list=$(git log --first-parent --format='%ct %s' "$to..$from" | grep -vE "^[0-9]+ (Merge (remote-tracking )?branch '(origin/)?$to'|chore\(profile\))")
  [ -n "$list" ] || { echo "waiting: 0 changes"; return 0; }
  n=$(printf '%s\n' "$list" | grep -c .)
  hours=$(( ($(now) - $(printf '%s\n' "$list" | tail -1 | cut -d' ' -f1)) / 3600 ))
  if [ $hours -ge 48 ]; then age="$((hours / 24)) days"; else age="$hours h"; fi
  line="waiting: $n change(s), the oldest $age"
  if [ "$n" -ge 3 ] || [ "$hours" -ge 24 ]; then line="$line · suggest a release"; fi
  echo "$line"
}

case "$cmd" in
  open) repo_setup; open_gate "$@" ;;
  install) repo_setup; install_gate "$@" ;;
  run) repo_setup; run_check "$@" ;;
  close|unlock) repo_setup; rm -rf "$lock"; echo "lock: free" ;;
  lock) repo_setup; [ $# -ge 1 ] || die "usage: lock <who>"; lock_take "$1"; echo "lock: yours" ;;
  remove)
    repo_setup; gate_ready; lock_take "remove"
    git worktree remove --force "$gate" 2>/dev/null || rm -rf "$gate"
    git worktree prune; rm -f "$state/opened" "$state/installed" "$state/passed/build"*; rm -rf "$lock"
    [ -d "$gate" ] && die "could not delete all of $gate (is a file in use?)"
    echo "removed $gate" ;;
  proc) proc "$@" ;;
  waiting) repo_setup; waiting "$@" ;;
  status)
    repo_setup; lock_show
    if is_worktree; then echo "gate folder: $gate"; else echo "gate folder: none"; fi
    proc list; waiting "$@" ;;
  *) sed -n '2,/^set -u/p' "$0" | sed '$d; s/^# \{0,1\}//'; [ "$cmd" = help ] || exit 2 ;;
esac
