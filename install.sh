#!/usr/bin/env bash
set -euo pipefail

# Fluxon IDE — One-command Linux installer
# Installs the latest AppImage (auto-update friendly), desktop launcher, icon,
# PATH entry, and USB serial port permissions (group + instant udev uaccess rules).
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/Probal-Khanra/Fluxon/main/install.sh | bash
#
# Optional flags:
#   --no-launch     Do not launch Fluxon after installation
#   --no-desktop    Do not place a shortcut on ~/Desktop
#   --skip-serial   Skip serial group & udev rule setup (no sudo required)

REPO="Probal-Khanra/Fluxon"
INSTALL_DIR="${HOME}/.local/bin"
APPIMAGE_PATH="${INSTALL_DIR}/fluxon.AppImage"
SYMLINK_PATH="${INSTALL_DIR}/fluxon"
ICON_DIR="${HOME}/.local/share/icons/hicolor/128x128/apps"
ICON_PATH="${ICON_DIR}/fluxon.png"
DESKTOP_DIR="${HOME}/.local/share/applications"
DESKTOP_FILE="${DESKTOP_DIR}/fluxon.desktop"
UDEV_RULE_PATH="/etc/udev/rules.d/99-fluxon-serial.rules"

LAUNCH_AFTER=1
CREATE_DESKTOP_SHORTCUT=1
SETUP_SERIAL=1

for arg in "$@"; do
  case "$arg" in
    --no-launch) LAUNCH_AFTER=0 ;;
    --no-desktop) CREATE_DESKTOP_SHORTCUT=0 ;;
    --skip-serial) SETUP_SERIAL=0 ;;
    -h|--help)
      sed -n '3,14p' "$0" | sed 's/^# \?//'
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m  ✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m  !\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }

# 1. Basic environment checks
ARCH="$(uname -m)"
if [[ "$ARCH" != "x86_64" ]]; then
  fail "Prebuilt Linux AppImages are currently available for x86_64 only (detected: ${ARCH})."
fi
command -v curl >/dev/null 2>&1 || fail "'curl' is required. Install it with your package manager and re-run."

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# 2. Fetch latest release metadata from GitHub
info "Fetching latest Fluxon release from GitHub..."
RELEASE_JSON="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest")"

TAG="$(printf '%s\n' "$RELEASE_JSON" | grep -oE '"tag_name":[[:space:]]*"[^"]+"' | head -n1 | sed -E 's/.*"([^"]+)"$/\1/')"
DOWNLOAD_URL="$(printf '%s\n' "$RELEASE_JSON" | grep -oE '"browser_download_url":[[:space:]]*"https://[^"]+Fluxon_[^"]+_amd64\.AppImage"' | head -n1 | sed -E 's/.*"([^"]+)"$/\1/')"
EXPECTED_SHA="$(printf '%s\n' "$RELEASE_JSON" | grep -B 4 -A 8 'Fluxon_[^"]*_amd64\.AppImage' | grep -oE '"digest":[[:space:]]*"sha256:[0-9a-f]{64}"' | head -n1 | sed -E 's/.*sha256:([0-9a-f]{64})"/\1/' || true)"

if [[ -z "$DOWNLOAD_URL" ]]; then
  fail "Could not find an amd64 AppImage in the latest release (${TAG:-unknown})."
fi
ok "Found ${TAG:-latest}"

# 3. Download & verify AppImage
TMP_APPIMAGE="${TMP_DIR}/fluxon.AppImage"
info "Downloading ${DOWNLOAD_URL##*/}..."
curl -fSL --progress-bar "$DOWNLOAD_URL" -o "$TMP_APPIMAGE"

if [[ -n "$EXPECTED_SHA" ]] && command -v sha256sum >/dev/null 2>&1; then
  ACTUAL_SHA="$(sha256sum "$TMP_APPIMAGE" | awk '{print $1}')"
  if [[ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]]; then
    fail "SHA256 mismatch! Expected ${EXPECTED_SHA}, got ${ACTUAL_SHA}."
  fi
  ok "SHA256 checksum verified"
else
  warn "Skipping SHA256 verification (digest unavailable)"
fi

# 4. Install AppImage & symlink (user-writable so built-in auto-updater works without sudo)
info "Installing Fluxon to ${INSTALL_DIR}..."
mkdir -p "$INSTALL_DIR" "$ICON_DIR" "$DESKTOP_DIR"
mv "$TMP_APPIMAGE" "$APPIMAGE_PATH"
chmod 755 "$APPIMAGE_PATH"
ln -sf "$APPIMAGE_PATH" "$SYMLINK_PATH"
ok "Installed binary & symlink (${SYMLINK_PATH})"

# 5. Icon & App Drawer entry
if curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/src-tauri/icons/128x128.png" -o "$ICON_PATH"; then
  ok "Installed app icon"
else
  warn "Could not download icon (app launcher entry will still work)"
fi

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Name=Fluxon
Comment=Zero-bloat, native embedded systems IDE for ESP32, STM32, Arduino & MicroPython
Exec=${APPIMAGE_PATH} %F
Icon=${ICON_PATH}
Terminal=false
Type=Application
Categories=Development;IDE;Electronics;
StartupWMClass=fluxon
EOF
chmod 644 "$DESKTOP_FILE"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$DESKTOP_DIR" >/dev/null 2>&1 || true
fi
ok "Added Fluxon to your application launcher"

# Optional Desktop shortcut
if [[ "$CREATE_DESKTOP_SHORTCUT" -eq 1 && -d "${HOME}/Desktop" ]]; then
  cp "$DESKTOP_FILE" "${HOME}/Desktop/Fluxon.desktop"
  chmod 755 "${HOME}/Desktop/Fluxon.desktop"
  ok "Created Desktop shortcut (~/Desktop/Fluxon.desktop)"
fi

# 6. Ensure ~/.local/bin is in PATH for future terminals
if [[ ":${PATH}:" != *":${INSTALL_DIR}:"* ]]; then
  for rc in "${HOME}/.bashrc" "${HOME}/.zshrc"; do
    if [[ -f "$rc" ]] && ! grep -qF '.local/bin' "$rc"; then
      printf '\n# Added by Fluxon installer\nexport PATH="$HOME/.local/bin:$PATH"\n' >> "$rc"
      ok "Added ~/.local/bin to PATH in ${rc##*/}"
    fi
  done
fi

# 7. Check FUSE 2 availability (needed for AppImages)
if ! ldconfig -p 2>/dev/null | grep -q 'libfuse\.so\.2'; then
  warn "libfuse2 does not appear to be installed. If Fluxon fails to start, install libfuse2 / fuse2 (or run with --appimage-extract-and-run)."
fi

# 8. USB serial port permissions (group + instant udev uaccess rules)
if [[ "$SETUP_SERIAL" -eq 1 ]]; then
  SERIAL_GROUP=""
  if getent group uucp >/dev/null 2>&1; then
    SERIAL_GROUP="uucp"
  elif getent group dialout >/dev/null 2>&1; then
    SERIAL_GROUP="dialout"
  fi

  if command -v sudo >/dev/null 2>&1; then
    info "Configuring USB serial port access (sudo required once)..."
    if [[ -n "$SERIAL_GROUP" ]] && ! id -nG "$USER" | tr ' ' '\n' | grep -qx "$SERIAL_GROUP"; then
      sudo usermod -aG "$SERIAL_GROUP" "$USER" && ok "Added ${USER} to '${SERIAL_GROUP}' group"
    elif [[ -n "$SERIAL_GROUP" ]]; then
      ok "Already a member of '${SERIAL_GROUP}' group"
    fi

    if [[ -d /etc/udev/rules.d ]]; then
      sudo tee "$UDEV_RULE_PATH" >/dev/null <<'EOF'
# Fluxon IDE — instant user access to common MCU / USB-UART bridges (no re-login required)
SUBSYSTEM=="tty", ATTRS{idVendor}=="10c4", TAG+="uaccess"  # Silicon Labs CP210x
SUBSYSTEM=="tty", ATTRS{idVendor}=="1a86", TAG+="uaccess"  # QinHeng CH340/CH341/CH9102
SUBSYSTEM=="tty", ATTRS{idVendor}=="0403", TAG+="uaccess"  # FTDI
SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", TAG+="uaccess"  # Espressif ESP32 native USB
SUBSYSTEM=="tty", ATTRS{idVendor}=="2e8a", TAG+="uaccess"  # Raspberry Pi Pico / RP2040 / RP2350
SUBSYSTEM=="tty", ATTRS{idVendor}=="2341", TAG+="uaccess"  # Arduino
SUBSYSTEM=="tty", ATTRS{idVendor}=="0483", TAG+="uaccess"  # STMicroelectronics STM32
SUBSYSTEM=="tty", ATTRS{idVendor}=="16c0", TAG+="uaccess"  # PJRC Teensy
EOF
      if command -v udevadm >/dev/null 2>&1; then
        sudo udevadm control --reload-rules >/dev/null 2>&1 || true
        sudo udevadm trigger >/dev/null 2>&1 || true
      fi
      ok "Installed udev rules for instant serial access (unplug & replug boards if already connected)"
    fi
  else
    warn "sudo not found; skipping serial port setup. Run 'usermod -aG ${SERIAL_GROUP:-dialout} ${USER}' as root if needed."
  fi
fi

echo ""
info "Fluxon ${TAG:-latest} is installed!"
echo "  • App launcher: search for 'Fluxon'"
echo "  • Terminal:     ~/.local/bin/fluxon  (or 'fluxon' in a new terminal)"
echo "  • Auto-update:  enabled via built-in updater (no sudo needed)"
echo ""

if [[ "$LAUNCH_AFTER" -eq 1 ]]; then
  info "Launching Fluxon..."
  nohup "$APPIMAGE_PATH" >/dev/null 2>&1 &
fi
