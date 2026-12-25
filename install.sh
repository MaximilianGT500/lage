#!/usr/bin/env bash
set -Eeuo pipefail

REPO="MaximilianGT500/lage"
IMAGE="ghcr.io/maximiliangt500/lage"
REF="${LAGE_REF:-main}"
RAW="${LAGE_RAW:-https://raw.githubusercontent.com/$REPO/$REF}"
BIN="${LAGE_BIN:-/usr/local/bin/lage}"
LOG="${LAGE_LOG:-/var/log/lage-install.log}"
DIR="${LAGE_DIR:-}"
SOURCE=""
DOMAIN=""
PROXY=""
PORT=""
BIND=""
KEY=""
SPEECH="de"
YES=0
MODE="install"
WARNINGS=0

bold=""
dim=""
green=""
yellow=""
red=""
reset=""
if [ -t 1 ]; then
  bold=$'\033[1m'
  dim=$'\033[2m'
  green=$'\033[32m'
  yellow=$'\033[33m'
  red=$'\033[31m'
  reset=$'\033[0m'
fi

guess_language() {
  local locale="${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}"
  case "${locale%%[_.@]*}" in
    "" | C | POSIX | de) SPEECH="de" ;;
    *) SPEECH="en" ;;
  esac
}

pick() {
  if [ "$SPEECH" = "en" ] && [ $# -gt 1 ]; then printf '%s' "$2"; else printf '%s' "$1"; fi
}

log() {
  if [ -w "$LOG" ]; then printf '%s\n' "$@" | sed 's/\x1b\[[0-9;]*m//g' >>"$LOG"; fi
}
say() {
  local text
  text="$(pick "$@")"
  printf '%s\n' "$text"
  log "$text"
}
step() {
  local text
  text="$(pick "$@")"
  printf '\n%s%s%s\n' "$bold" "$text" "$reset"
  log "" "== $text"
}
ok() {
  local text
  text="$(pick "$@")"
  printf '%s✓%s %s\n' "$green" "$reset" "$text"
  log "✓ $text"
}
warn() {
  local text
  text="$(pick "$@")"
  WARNINGS=$((WARNINGS + 1))
  printf '%s!%s %s\n' "$yellow" "$reset" "$text"
  log "! $text"
}
fail() {
  local text
  text="$(pick "$@")"
  printf '%s%s%s %s\n' "$red" "$(pick "Fehler:" "Error:")" "$reset" "$text" >&2
  log "$(pick "Fehler:" "Error:") $text"
  exit 1
}

on_error() {
  local code="$1" line="$2"
  trap - ERR
  printf '\n%s%s%s\n' "$red" "$(pick "Das hat nicht geklappt" "That did not work")" "$reset ($(pick "Zeile" "line") $line, Code $code)." >&2
  if [ -s "$LOG" ]; then
    printf '%s\n' "$(pick "Die letzten Zeilen aus $LOG:" "The last lines of $LOG:")" >&2
    tail -n 15 "$LOG" | sed 's/^/  /' >&2
  fi
  printf '%s https://github.com/%s/issues\n' "$(pick "Kommst du nicht weiter, melde dich unter" "If you get stuck, open an issue at")" "$REPO" >&2
  exit "$code"
}
trap 'on_error $? $LINENO' ERR

usage() {
  if [ "$SPEECH" = "en" ]; then
    cat <<TEXT
Install or update Lage

  curl -fsSL ${RAW}/install.sh | sudo bash
  curl -fsSL ${RAW}/install.sh | sudo bash -s -- [options]

Options:
  --lang <code>      Language of this script: de or en
                     Lage itself is in German
  --domain <name>    Domain for HTTPS, for example lage.example.com
  --proxy <kind>     Who takes care of HTTPS: caddy or own
                     Without it the script decides
  --key <key>        Free key from Tankerkönig for fuel prices
  --port <port>      Port on the server (default 8097)
  --bind <address>   Address the port listens on (default 127.0.0.1)
  --dir <folder>     Installation folder (default /opt/lage)
  --update           Update an existing installation
  --check            Only check whether the server is suitable, change nothing
  --yes              Ask nothing, use the defaults
  --help             This help

If the script sits in the source code of Lage, it builds the image there.
The log is in ${LOG}.
TEXT
  else
    cat <<TEXT
Lage installieren oder aktualisieren

  curl -fsSL ${RAW}/install.sh | sudo bash
  curl -fsSL ${RAW}/install.sh | sudo bash -s -- [Optionen]

Optionen:
  --lang <kürzel>    Sprache dieses Skripts: de oder en
                     Lage selbst ist auf Deutsch
  --domain <name>    Domain für HTTPS, zum Beispiel lage.example.com
  --proxy <art>      Wer HTTPS übernimmt: caddy oder own
                     Ohne Angabe wählt das Skript selbst
  --key <schlüssel>  Kostenloser Schlüssel von Tankerkönig für Spritpreise
  --port <port>      Port auf dem Server (Standard 8097)
  --bind <adresse>   Adresse, an der der Port lauscht (Standard 127.0.0.1)
  --dir <ordner>     Installationsordner (Standard /opt/lage)
  --update           Eine bestehende Installation aktualisieren
  --check            Nur prüfen, ob der Server passt, nichts verändern
  --yes              Keine Rückfragen, Standardwerte nehmen
  --help             Diese Hilfe

Liegt das Skript im Quellcode von Lage, baut es das Image dort selbst.
Das Protokoll steht in ${LOG}.
TEXT
  fi
}

value_of() {
  [ "$2" -ge 2 ] || fail "Nach $1 fehlt ein Wert." "A value is missing after $1."
}

guess_language
while [ $# -gt 0 ]; do
  case "$1" in
    --lang)
      value_of "$1" $#
      case "$2" in
        de | en) SPEECH="$2" ;;
        *) fail "Das Skript spricht de und en, aber nicht $2." "The script speaks de and en, but not $2." ;;
      esac
      shift
      ;;
    --domain)
      value_of "$1" $#
      DOMAIN="$2"
      shift
      ;;
    --proxy)
      value_of "$1" $#
      PROXY="$2"
      shift
      ;;
    --key)
      value_of "$1" $#
      KEY="$2"
      shift
      ;;
    --port)
      value_of "$1" $#
      PORT="$2"
      shift
      ;;
    --bind)
      value_of "$1" $#
      BIND="$2"
      shift
      ;;
    --dir)
      value_of "$1" $#
      DIR="${2%/}"
      shift
      ;;
    --update) MODE="update" ;;
    --check) MODE="check" ;;
    --yes | -y) YES=1 ;;
    --help | -h)
      usage
      exit 0
      ;;
    *) fail "Die Option $1 gibt es nicht. Alle Optionen zeigt --help." "There is no option $1. All options are listed by --help." ;;
  esac
  shift
done

case "$PROXY" in
  "" | caddy | own) ;;
  *) fail "Für --proxy gibt es caddy und own." "--proxy takes caddy or own." ;;
esac

can_ask() { [ "$YES" -eq 0 ] && { : </dev/tty; } 2>/dev/null; }

ask() {
  local prompt="$1" default="$2" answer=""
  if can_ask; then
    printf '%s%s%s ' "$bold" "$prompt" "$reset" >/dev/tty
    if [ -n "$default" ]; then printf '%s[%s]%s ' "$dim" "$default" "$reset" >/dev/tty; fi
    IFS= read -r answer </dev/tty || answer=""
  fi
  printf '%s' "${answer:-$default}"
}

confirm() {
  case "$(ask "$(pick "$1 (j/n)" "$2 (y/n)")" "$(pick j y)")" in
    j | J | ja | Ja | y | Y | yes | Yes) return 0 ;;
    *) return 1 ;;
  esac
}

progress() {
  if [ -t 1 ]; then printf '\r\033[K%s … %s s' "$1" "$2"; fi
}
progress_end() {
  if [ -t 1 ]; then printf '\r\033[K'; fi
}

task() {
  local label pid seconds=0
  label="$(pick "$1" "$2")"
  shift 2
  log "" "\$ $*"
  "$@" >>"$LOG" 2>&1 &
  pid=$!
  while kill -0 "$pid" 2>/dev/null; do
    progress "$label" "$seconds"
    sleep 1
    seconds=$((seconds + 1))
  done
  progress_end
  if wait "$pid"; then
    ok "$label"
  else
    printf '%s✗%s %s\n' "$red" "$reset" "$label"
    log "✗ $label"
    return 1
  fi
}

compose() { (cd "$DIR" && docker compose "$@"); }

env_get() {
  if [ -f "$DIR/.env" ]; then sed -n "s/^$1=//p" "$DIR/.env" | tail -n 1; fi
}

env_set() {
  local key="$1" value="$2" file="$DIR/.env"
  if grep -q "^${key}=" "$file"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$file"
  elif grep -q "^# ${key}=" "$file"; then
    sed -i "0,/^# ${key}=.*/s|^# ${key}=.*|${key}=${value}|" "$file"
  else
    printf '%s=%s\n' "$key" "$value" >>"$file"
  fi
}

env_unset() { sed -i "s|^$1=|# $1=|" "$DIR/.env"; }

has_caddy() {
  case ",$(env_get COMPOSE_PROFILES)," in
    *",caddy,"*) return 0 ;;
    *) return 1 ;;
  esac
}

older() { [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | sed -n 1p)" = "$1" ]; }

existing_dir() {
  local path="$1"
  while [ ! -d "$path" ]; do path="$(dirname "$path")"; done
  printf '%s' "$path"
}

port_busy() {
  if command -v ss >/dev/null 2>&1; then
    ss -ltnH 2>/dev/null | awk -v port="$1" '{ n = split($4, part, ":"); if (part[n] == port) found = 1 } END { exit !found }'
  else
    (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
  fi
}

free_port() {
  local port="$1"
  while port_busy "$port"; do
    port=$((port + 1))
    [ "$port" -lt "$(($1 + 100))" ] || return 1
  done
  printf '%s' "$port"
}

normalize_domain() {
  DOMAIN="${DOMAIN#https://}"
  DOMAIN="${DOMAIN#http://}"
  DOMAIN="${DOMAIN%%/*}"
  DOMAIN="$(printf '%s' "$DOMAIN" | tr '[:upper:]' '[:lower:]')"
  if [ -n "$DOMAIN" ] && ! [[ $DOMAIN =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]]; then
    fail "Die Domain $DOMAIN ist ungültig. Umlaute trägst du in der Schreibweise xn-- ein." \
      "The domain $DOMAIN is not valid. Enter special characters in the xn-- notation."
  fi
}

check_key() {
  [ -z "$KEY" ] || [[ $KEY =~ ^[A-Za-z0-9-]{20,60}$ ]] || fail \
    "Das ist kein Schlüssel von Tankerkönig. Er besteht nur aus Buchstaben, Ziffern und Bindestrichen." \
    "That is not a key from Tankerkönig. It consists only of letters, digits and hyphens."
}

find_source() {
  local script="${BASH_SOURCE[0]:-}" dir
  [ -n "$script" ] && [ -f "$script" ] || return 0
  dir="$(cd "$(dirname "$script")" && pwd)"
  if [ -f "$dir/Dockerfile" ] && [ -f "$dir/compose.yaml" ] && [ -d "$dir/server" ]; then SOURCE="$dir"; fi
}

init_log() {
  mkdir -p "$(dirname "$LOG")"
  touch "$LOG"
  chmod 600 "$LOG"
  log "" "==== $(date '+%Y-%m-%d %H:%M:%S') install.sh ${MODE} ===="
}

check_system() {
  step "Server prüfen" "Checking the server"
  [ "$(uname -s)" = "Linux" ] || fail \
    "Dieses Skript läuft nur unter Linux. Für Windows und macOS steht in der Anleitung, wie es mit Docker Desktop geht." \
    "This script only runs on Linux. The guide explains how to use Docker Desktop on Windows and macOS."
  local arch os memory target free
  arch="$(uname -m)"
  case "$arch" in
    x86_64 | amd64 | aarch64 | arm64) ok "Architektur $arch" "Architecture $arch" ;;
    *) fail "Für $arch gibt es kein Image, nur für amd64 und arm64." "There is no image for $arch, only for amd64 and arm64." ;;
  esac
  os="$(sed -n 's/^PRETTY_NAME=//p' /etc/os-release 2>/dev/null | tr -d '"' || true)"
  if [ -n "$os" ]; then ok "System $os"; fi
  memory="$(awk '/MemAvailable/ { printf "%d", $2 / 1024 }' /proc/meminfo 2>/dev/null || echo 0)"
  if [ "${memory:-0}" -lt 400 ]; then
    warn "Nur ${memory:-0} MB Arbeitsspeicher sind frei. Lage braucht etwa 200 MB." \
      "Only ${memory:-0} MB of memory are free. Lage needs about 200 MB."
  else
    ok "$memory MB Arbeitsspeicher frei" "$memory MB of memory free"
  fi
  target="$(existing_dir "$DIR")"
  free="$(df -Pm "$target" 2>/dev/null | awk 'NR == 2 { print $4 }' || echo 0)"
  if [ "${free:-0}" -lt 1024 ]; then
    warn "Unter $target sind nur ${free:-0} MB frei. Das Image braucht etwa 300 MB, dazu kommt die Datenbank." \
      "Only ${free:-0} MB are free under $target. The image needs about 300 MB, plus the database."
  else
    ok "$((free / 1024)) GB Speicherplatz frei" "$((free / 1024)) GB of disk space free"
  fi
}

ensure_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    if [ "$MODE" = "check" ]; then
      warn "Docker fehlt, das Skript würde es über get.docker.com einrichten" "Docker is missing, the script would set it up through get.docker.com"
      return 0
    fi
    say "Docker fehlt auf diesem Server. Das offizielle Skript von get.docker.com richtet es ein." \
      "Docker is missing on this server. The official script from get.docker.com sets it up."
    if [ "$YES" -eq 1 ] || confirm "Docker jetzt installieren?" "Install Docker now?"; then
      task "Docker installieren" "Installing Docker" sh -c 'curl -fsSL https://get.docker.com | sh' ||
        fail "Docker ließ sich nicht installieren. Mehr steht in $LOG." "Docker could not be installed. See $LOG for details."
    else
      fail "Ohne Docker geht es hier nicht weiter. Wie Lage direkt mit Node.js läuft, steht in der Anleitung." \
        "There is no way on without Docker here. The guide explains how to run Lage directly with Node.js."
    fi
  fi
  if ! docker info >/dev/null 2>&1; then
    if [ "$MODE" = "check" ]; then
      warn "Docker ist installiert, läuft aber gerade nicht" "Docker is installed but not running right now"
      return 0
    fi
    systemctl enable --now docker >/dev/null 2>&1 || service docker start >/dev/null 2>&1 || true
    sleep 2
    docker info >/dev/null 2>&1 || fail "Docker ist installiert, läuft aber nicht. Prüf es mit: systemctl status docker" \
      "Docker is installed but not running. Check it with: systemctl status docker"
  fi
  local version
  version="$(docker compose version --short 2>/dev/null | sed 's/^v//; s/[-+].*//' || true)"
  [ -n "$version" ] || fail \
    "Docker Compose fehlt. Installiere das Paket docker-compose-plugin, unter Ubuntu heißt es auch docker-compose-v2." \
    "Docker Compose is missing. Install the package docker-compose-plugin, on Ubuntu also called docker-compose-v2."
  if older "$version" "2.24.0"; then
    fail "Docker Compose $version ist zu alt, Lage braucht mindestens 2.24. Aktualisiere das Paket docker-compose-plugin." \
      "Docker Compose $version is too old, Lage needs at least 2.24. Update the package docker-compose-plugin."
  fi
  version="$(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '?') $(pick mit with) Compose $version"
  ok "Docker $version"
}

check_registry() {
  [ -z "$SOURCE" ] || return 0
  case "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 https://ghcr.io/v2/ 2>/dev/null || true)" in
    200 | 401) ok "Die GitHub Container Registry ist erreichbar" "The GitHub Container Registry is reachable" ;;
    *) warn "ghcr.io ist gerade nicht erreichbar. Ohne Verbindung dorthin lässt sich das Image nicht laden." \
      "ghcr.io is not reachable right now. Without that connection the image cannot be downloaded." ;;
  esac
}

check_dns() {
  [ -n "$DOMAIN" ] && command -v getent >/dev/null 2>&1 || return 0
  local resolved addresses ip
  resolved="$(getent ahosts "$DOMAIN" 2>/dev/null | awk '{ print $1 }' | sort -u | tr '\n' ' ' || true)"
  if [ -z "$resolved" ]; then
    warn "$DOMAIN zeigt noch auf keinen Server. Leg einen A- oder AAAA-Eintrag an, sonst gibt es kein Zertifikat." \
      "$DOMAIN does not point to any server yet. Create an A or AAAA record, otherwise there is no certificate."
    return 0
  fi
  addresses=" $(hostname -I 2>/dev/null || true) "
  for ip in $resolved; do
    case "$addresses" in
      *" $ip "*)
        ok "$DOMAIN zeigt auf diesen Server ($ip)" "$DOMAIN points to this server ($ip)"
        return 0
        ;;
    esac
  done
  warn "$DOMAIN zeigt auf ${resolved% }. Steht der Server hinter NAT oder einer Cloud-Firewall, ist das normal, sonst prüf den DNS-Eintrag." \
    "$DOMAIN points to ${resolved% }. That is normal behind NAT or a cloud firewall, otherwise check the DNS record."
}

choose_proxy() {
  local busy="" taken=""
  if [ -z "$DOMAIN" ]; then
    [ -z "$PROXY" ] || fail "Zu --proxy gehört eine Domain, zum Beispiel --domain lage.example.com." \
      "--proxy needs a domain, for example --domain lage.example.com."
    PROXY="none"
    return 0
  fi
  if [ -z "$PROXY" ] && has_caddy; then PROXY="caddy"; fi
  if ! has_caddy; then
    if port_busy 80; then busy="80"; fi
    if port_busy 443; then busy="${busy:+both}"; busy="${busy:-443}"; fi
  fi
  case "$busy" in
    both) taken="$(pick "Die Ports 80 und 443 sind schon belegt." "Ports 80 and 443 are already in use.")" ;;
    ?*) taken="$(pick "Port $busy ist schon belegt." "Port $busy is already in use.")" ;;
  esac
  case "$PROXY" in
    caddy)
      [ -z "$busy" ] || fail "$taken Caddy braucht 80 und 443, stopp den anderen Webserver oder nimm --proxy own." \
        "$taken Caddy needs 80 and 443, stop the other web server or use --proxy own."
      ;;
    "") if [ -z "$busy" ]; then PROXY="caddy"; else PROXY="own"; fi ;;
  esac
  case "$PROXY" in
    caddy) ok "Caddy übernimmt HTTPS für $DOMAIN" "Caddy takes care of HTTPS for $DOMAIN" ;;
    own) ok "Dein eigener Webserver übernimmt HTTPS für $DOMAIN" "Your own web server takes care of HTTPS for $DOMAIN" ;;
  esac
}

choose_port() {
  local wanted="${PORT:-8097}"
  case "$wanted" in *[!0-9]*) fail "Der Port muss eine Zahl sein." "The port has to be a number." ;; esac
  if [ "$wanted" -lt 1 ] || [ "$wanted" -gt 65535 ]; then fail "Der Port muss zwischen 1 und 65535 liegen." "The port has to be between 1 and 65535."; fi
  if [ -n "$PORT" ]; then
    if port_busy "$PORT"; then fail "Port $PORT ist schon belegt. Nimm einen anderen mit --port." "Port $PORT is already in use. Choose another one with --port."; fi
    return 0
  fi
  PORT="$(free_port "$wanted")" || fail "Zwischen $wanted und $((wanted + 99)) ist kein Port frei." "There is no free port between $wanted and $((wanted + 99))."
  [ "$PORT" = "$wanted" ] || ok "Lage nimmt Port $PORT, weil $wanted belegt ist" "Lage uses port $PORT because $wanted is in use"
}

settings() {
  step "Einstellungen" "Settings"
  if [ -z "$DOMAIN" ] && can_ask; then
    say "Mit einer Domain erreichst du Lage von überall über HTTPS. Ohne ist es nur auf dem Server selbst offen." \
      "With a domain you reach Lage from anywhere over HTTPS. Without one it is only open on the server itself."
    DOMAIN="$(ask "$(pick "Domain, oder leer lassen:" "Domain, or leave empty:")" "")"
  fi
  normalize_domain
  choose_proxy
  choose_port
  BIND="${BIND:-127.0.0.1}"
  [[ $BIND =~ ^[0-9a-fA-F.:]+$ ]] || fail "Mit --bind gibst du eine IP-Adresse an, zum Beispiel 0.0.0.0." "--bind takes an IP address, for example 0.0.0.0."
  if [ -z "$KEY" ] && can_ask; then
    say "Für Spritpreise braucht Lage einen kostenlosen Schlüssel: https://creativecommons.tankerkoenig.de/api-key" \
      "For fuel prices Lage needs a free key: https://creativecommons.tankerkoenig.de/api-key"
    say "Alles andere läuft ohne. Du kannst ihn auch später eintragen." "Everything else works without it. You can also add it later."
    KEY="$(ask "$(pick "Schlüssel, oder leer lassen:" "Key, or leave empty:")" "")"
  fi
  check_key
}

download() {
  curl -fsSL --retry 3 --max-time 60 "$RAW/$1" -o "$2.neu" || fail "$1 ließ sich nicht von GitHub laden." "$1 could not be downloaded from GitHub."
  mv "$2.neu" "$2"
}

keep_own_compose() {
  local file="$DIR/compose.yaml" seen="$DIR/.compose.sha256"
  [ -f "$file" ] && [ -f "$seen" ] || return 0
  if ! (cd "$DIR" && sha256sum --status -c .compose.sha256); then
    cp "$file" "$DIR/compose.yaml.eigene"
    warn "Du hast die compose.yaml geändert. Deine Fassung liegt jetzt in compose.yaml.eigene. Eigene Anpassungen gehören in die compose.override.yaml, die fasst das Skript nicht an." \
      "You changed compose.yaml. Your version is now in compose.yaml.eigene. Your own changes belong in compose.override.yaml, the script does not touch that file."
  fi
}

fetch_files() {
  if [ -n "$SOURCE" ]; then
    install -m 755 "$SOURCE/docker/lage-host" "$BIN"
  else
    mkdir -p "$DIR/docker"
    keep_own_compose
    download compose.yaml "$DIR/compose.yaml"
    sed -i '/^    build: \.$/d' "$DIR/compose.yaml"
    (cd "$DIR" && sha256sum compose.yaml >.compose.sha256)
    if [ -d "$DIR/docker/Caddyfile" ]; then rmdir "$DIR/docker/Caddyfile" 2>/dev/null || true; fi
    download docker/Caddyfile "$DIR/docker/Caddyfile"
    download .env.example "$DIR/.env.example"
    download .env.en.example "$DIR/.env.en.example"
    download install.sh "$DIR/install.sh"
    chmod 755 "$DIR/install.sh"
    download docker/lage-host "$BIN"
  fi
  sed -i "s|^DIR=.*|DIR=\"\${LAGE_DIR:-$DIR}\"|" "$BIN"
  chmod 755 "$BIN"
}

write_env() {
  if [ ! -f "$DIR/.env" ]; then cp "$DIR/$(pick .env.example .env.en.example)" "$DIR/.env"; fi
  chmod 600 "$DIR/.env"
  env_set LAGE_PORT "$PORT"
  env_set LAGE_BIND "$BIND"
  if [ -n "$KEY" ]; then env_set TANKERKOENIG_KEY "$KEY"; fi
  if [ -n "$DOMAIN" ]; then
    env_set DOMAIN "$DOMAIN"
    env_set PUBLIC_URL "https://$DOMAIN"
    env_set TRUSTED_PROXIES 1
  fi
  case "$PROXY" in
    caddy) env_set COMPOSE_PROFILES caddy ;;
    own) env_unset COMPOSE_PROFILES ;;
  esac
  ok "Einstellungen in $DIR/.env" "Settings in $DIR/.env"
}

get_caddy() {
  has_caddy || return 0
  task "Caddy laden" "Downloading Caddy" compose pull caddy && return 0
  docker image inspect caddy:2-alpine >/dev/null 2>&1 || fail "Caddy ließ sich nicht von Docker Hub laden. Mehr steht in $LOG." \
    "Caddy could not be downloaded from Docker Hub. See $LOG for details."
  warn "Caddy ließ sich nicht aktualisieren und läuft in der vorhandenen Fassung weiter." "Caddy could not be updated and keeps running in its current version."
}

get_image() {
  local tag
  if [ -n "$SOURCE" ]; then
    task "Image bauen" "Building the image" compose build lage ||
      fail "Das Image ließ sich nicht bauen. Mehr steht in $LOG." "The image could not be built. See $LOG for details."
  elif ! task "Image von ghcr.io laden" "Downloading the image from ghcr.io" compose pull lage; then
    tail -n 5 "$LOG" 2>/dev/null | sed 's/^/  /' >&2 || true
    tag="$(env_get LAGE_TAG)"
    if [ -n "$tag" ] && [ "$tag" != "latest" ]; then
      fail "Das Image mit dem Tag $tag ließ sich nicht laden. Prüf LAGE_TAG in $DIR/.env." \
        "The image with the tag $tag could not be downloaded. Check LAGE_TAG in $DIR/.env."
    fi
    fail "Das Image $IMAGE ließ sich nicht laden. Prüf die Verbindung zu ghcr.io und versuch es noch einmal." \
      "The image $IMAGE could not be downloaded. Check the connection to ghcr.io and try again."
  fi
  get_caddy
}

container_state() {
  docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$(compose ps -q lage 2>/dev/null | head -n 1)" 2>/dev/null || pick gestoppt stopped
}

wait_healthy() {
  local state="" seconds
  for seconds in $(seq 0 90); do
    state="$(container_state)"
    case "$state" in
      healthy)
        progress_end
        ok "Lage antwortet" "Lage answers"
        return 0
        ;;
      unhealthy | exited | dead) break ;;
    esac
    progress "$(pick "Lage startet" "Lage is starting")" "$seconds"
    sleep 1
  done
  progress_end
  compose logs --tail=20 lage 2>&1 | sed 's/^/  /' || true
  fail "Lage ist nicht hochgekommen (Zustand: $state). Mehr zeigt: sudo lage logs" "Lage did not come up (state: $state). See: sudo lage logs"
}

running_version() { compose exec -T lage lage version 2>/dev/null </dev/null | tr -d '\r' || true; }

report() {
  local address tunnel="" ip
  DOMAIN="${DOMAIN:-$(env_get DOMAIN)}"
  ip="$(hostname -I 2>/dev/null | awk '{ print $1 }' || true)"
  if [ -n "$DOMAIN" ]; then
    address="https://$DOMAIN"
  elif [ "$BIND" = "127.0.0.1" ] || [ "$BIND" = "::1" ]; then
    address="http://127.0.0.1:$PORT"
    tunnel="ssh -L $PORT:127.0.0.1:$PORT ${SUDO_USER:-root}@${ip:-$(pick dein-server your-server)}"
  else
    address="http://${ip:-localhost}:$PORT"
  fi
  step "Fertig" "Done"
  if [ -n "$tunnel" ]; then
    say "Lage ist nur auf diesem Server selbst erreichbar. Von deinem Rechner aus öffnest du zuerst einen Tunnel:" \
      "Lage is only reachable on this server itself. From your computer, open a tunnel first:"
    say ""
    say "  $tunnel"
    say ""
  fi
  if [ "$PROXY" = "own" ]; then
    say "Leite $DOMAIN in deinem Webserver auf http://127.0.0.1:$PORT weiter. Beispiele stehen in der Anleitung:" \
      "Point $DOMAIN to http://127.0.0.1:$PORT in your web server. The guide has examples:"
    say "https://github.com/$REPO/blob/main/docs/https.md" "https://github.com/$REPO/blob/main/docs/en/https.md"
    say ""
  fi
  say "Öffne Lage im Browser: ${bold}${address}${reset}" "Open Lage in the browser: ${bold}${address}${reset}"
  say "Die ersten Zahlen stehen sofort da, nach einer Minute haben alle Quellen geantwortet." \
    "The first figures are there right away, after a minute all sources have answered."
  if [ -z "$(env_get TANKERKOENIG_KEY)" ]; then
    say ""
    say "Spritpreise fehlen noch. Den kostenlosen Schlüssel dafür gibt es hier:" "Fuel prices are still missing. The free key for them is here:"
    say "https://creativecommons.tankerkoenig.de/api-key"
    say "Eintragen kannst du ihn mit: sudo lage env" "Enter it with: sudo lage env"
  fi
  if [ -n "$DOMAIN" ] && [ -z "$(env_get IMPRINT_URL)" ]; then
    say ""
    say "Eine öffentliche Seite braucht meist ein Impressum. Trag seine Adresse als IMPRINT_URL ein." \
      "In Germany most public sites need an imprint. Enter its address as IMPRINT_URL."
  fi
  say ""
  say "Nützliche Befehle:" "Useful commands:"
  say "  sudo lage status     Zustand, Version und Adresse" "  sudo lage status     State, version and address"
  say "  sudo lage sources    Welche Quellen gerade liefern" "  sudo lage sources    Which sources deliver right now"
  say "  sudo lage env        Einstellungen in der .env ändern" "  sudo lage env        Change the settings in .env"
  say "  sudo lage update     Auf die neueste Version aktualisieren" "  sudo lage update     Update to the newest version"
  say "  sudo lage help       Alle Befehle" "  sudo lage help       All commands"
}

prepare_data() {
  local project pair target volume source moved="" targets=()
  project="$(compose config --format json | tr -d '\n' | sed -n 's/^{ *"name": *"\([^"]*\)".*/\1/p')"
  for pair in storage:storage caddy-data:caddy/data caddy-config:caddy/config; do
    target="$DIR/${pair#*:}"
    if [ -n "$(ls -A "$target" 2>/dev/null)" ]; then continue; fi
    volume="$(docker volume ls -q --filter "label=com.docker.compose.project=${project:-lage}" --filter "label=com.docker.compose.volume=${pair%%:*}" | head -n 1)"
    if [ -z "$volume" ]; then continue; fi
    source="$(docker volume inspect -f '{{.Mountpoint}}' "$volume")"
    if [ -z "$(ls -A "$source" 2>/dev/null)" ]; then continue; fi
    if [ -z "$moved" ]; then compose --profile caddy stop >>"$LOG" 2>&1 || true; fi
    targets+=("$target")
    mkdir -p "$(dirname "$target")"
    rm -rf "${target:?}.neu"
    if ! cp -a "$source" "$target.neu" 2>>"$LOG"; then
      for target in "${targets[@]}"; do rm -rf "${target:?}.neu"; done
      if [ -f "$DIR/.compose.vorher" ]; then
        mv "$DIR/.compose.vorher" "$DIR/compose.yaml"
        (cd "$DIR" && sha256sum compose.yaml >.compose.sha256)
      fi
      compose start >>"$LOG" 2>&1 || true
      fail "Das Volume $volume ließ sich nicht nach $DIR kopieren. Es ist unverändert, Lage läuft damit weiter. Mehr steht in $LOG." \
        "The volume $volume could not be copied to $DIR. It is unchanged and Lage keeps using it. See $LOG for details."
    fi
    moved="$moved $volume"
  done
  for target in "${targets[@]}"; do
    if [ -d "$target" ]; then rmdir "$target"; fi
    mv "$target.neu" "$target"
  done
  if [ ! -d "$DIR/storage" ]; then install -d -m 700 -o 1000 -g 1000 "$DIR/storage"; fi
  rm -f "$DIR/.compose.vorher"
  if [ -n "$moved" ]; then
    ok "Deine Daten liegen jetzt in Ordnern unter $DIR" \
        "Your data is now in folders under $DIR"
    say "Die alten Volumes bleiben als Reserve. Läuft alles, löschst du sie mit: sudo docker volume rm$moved" \
        "The old volumes stay as a reserve. Once everything works, delete them with: sudo docker volume rm$moved"
  fi
}

start_containers() {
  compose up -d "$@"
}

install_lage() {
  check_system
  ensure_docker
  check_registry
  settings
  check_dns
  step "Lage einrichten" "Setting up Lage"
  mkdir -p "$DIR"
  fetch_files
  write_env
  get_image
  prepare_data
  task "Container starten" "Starting the container" start_containers ||
    fail "Der Container ließ sich nicht starten. Mehr steht in $LOG." "The container could not be started. See $LOG for details."
  wait_healthy
  report
}

save_before_update() {
  local dir="$DIR/backups" file
  [ "$(container_state)" = "healthy" ] || return 0
  mkdir -p "$dir"
  chmod 700 "$dir"
  file="$dir/vor-update-$(date +%Y-%m-%d-%H%M%S).tar.gz"
  if (umask 077 && compose exec -T lage lage backup >"$file" 2>>"$LOG" </dev/null) && gzip -t "$file" 2>/dev/null; then
    ok "Daten gesichert in $file" "Data backed up to $file"
    find "$dir" -maxdepth 1 -name 'vor-update-*.tar.gz' | sort | head -n -3 | xargs -r rm -f
  else
    rm -f "$file"
    log "Keine Sicherung vor dem Update"
  fi
}

reconfigure() {
  local port
  port="$(env_get LAGE_PORT)"
  step "Einstellungen" "Settings"
  normalize_domain
  check_key
  if [ -n "$DOMAIN" ]; then
    choose_proxy
    check_dns
  elif [ -n "$PROXY" ]; then
    fail "Zu --proxy gehört eine Domain, zum Beispiel --domain lage.example.com." "--proxy needs a domain, for example --domain lage.example.com."
  fi
  if [ -n "$PORT" ] && [ "$PORT" != "${port:-8097}" ]; then choose_port; fi
  PORT="${PORT:-${port:-8097}}"
  BIND="${BIND:-$(env_get LAGE_BIND)}"
  BIND="${BIND:-127.0.0.1}"
  write_env
}

update_lage() {
  local before after changed=""
  [ -f "$DIR/compose.yaml" ] || fail "In $DIR liegt keine Installation. Ohne --update richtest du Lage neu ein." \
    "There is no installation in $DIR. Leave out --update to set up Lage."
  if [ -n "$DOMAIN$PROXY$PORT$BIND$KEY" ]; then changed=1; fi
  step "Lage aktualisieren" "Updating Lage"
  ensure_docker
  before="$(running_version)"
  save_before_update
  if [ -z "$SOURCE" ]; then cp -p "$DIR/compose.yaml" "$DIR/.compose.vorher"; fi
  fetch_files
  if [ ! -f "$DIR/.env" ]; then
    cp "$DIR/$(pick .env.example .env.en.example)" "$DIR/.env"
    chmod 600 "$DIR/.env"
  fi
  if [ -n "$changed" ]; then reconfigure; fi
  get_image
  prepare_data
  task "Container neu starten" "Restarting the container" start_containers --remove-orphans ||
    fail "Der Container ließ sich nicht starten. Mehr steht in $LOG." "The container could not be started. See $LOG for details."
  wait_healthy
  docker image prune -f --filter "label=org.opencontainers.image.title=Lage" >>"$LOG" 2>&1 || true
  after="$(running_version)"
  if [ -n "$before" ] && [ "$before" != "$after" ]; then
    ok "Lage ist jetzt auf $after, vorher $before" "Lage is now on $after, before that $before"
  else
    ok "Lage $after ist aktuell" "Lage $after is up to date"
  fi
  if [ -n "$changed" ]; then report; fi
}

check_only() {
  normalize_domain
  check_system
  ensure_docker
  check_registry
  if installed; then
    ok "In $DIR liegt schon eine Installation, ein erneuter Aufruf aktualisiert sie" "There is already an installation in $DIR, running the script again updates it"
  else
    choose_port
    ok "Port $PORT ist frei" "Port $PORT is free"
  fi
  check_dns
  step "Ergebnis" "Result"
  if [ "$WARNINGS" -eq 0 ]; then
    ok "Der Server passt." "The server is suitable."
  else
    say "Schau dir die Hinweise mit einem ! oben an." "Have a look at the notes marked with ! above."
  fi
}

installed() { [ -f "$DIR/compose.yaml" ] && [ -f "$DIR/.env" ]; }

find_source
DIR="${DIR:-${SOURCE:-/opt/lage}}"
[[ $DIR =~ ^/[A-Za-z0-9._/-]+$ ]] || fail \
  "Der Installationsordner muss ein absoluter Pfad ohne Leerzeichen und Sonderzeichen sein, zum Beispiel /opt/lage." \
  "The installation folder has to be an absolute path without spaces or special characters, for example /opt/lage."
if [ -n "$SOURCE" ] && [ "$DIR" != "$SOURCE" ]; then SOURCE=""; fi

[ "$(id -u)" -eq 0 ] || fail "Starte das Skript mit sudo, es richtet Docker, den Ordner $DIR und den Befehl lage ein." \
  "Run the script with sudo, it sets up Docker, the folder $DIR and the command lage."
command -v curl >/dev/null 2>&1 || fail "curl fehlt. Installiere es zuerst, zum Beispiel mit: apt install curl" \
  "curl is missing. Install it first, for example with: apt install curl"
init_log

say "${bold}Lage${reset}, Live-Lagebild für Deutschland" "${bold}Lage${reset}, a live picture of the situation in Germany"
say "${dim}Ordner $DIR, Protokoll $LOG${reset}" "${dim}Folder $DIR, log $LOG${reset}"

case "$MODE" in
  check) check_only ;;
  update) update_lage ;;
  *)
    if installed; then
      say "In $DIR gibt es schon eine Installation. Sie wird aktualisiert, deine Daten bleiben." \
        "There is already an installation in $DIR. It will be updated, your data stays."
      update_lage
    else
      install_lage
    fi
    ;;
esac
