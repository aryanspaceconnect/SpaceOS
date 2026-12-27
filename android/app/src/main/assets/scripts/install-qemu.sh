#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  qemu-system-arm qemu-efi-aarch64 qemu-utils curl ca-certificates openssh-client

mkdir -p /home/space/VMs
cat > /usr/local/bin/spaceos-create-vm <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
NAME="${1:-alpine-vm}"
RAM_MB="${2:-1024}"
DISK_GB="${3:-8}"
SSH_PORT="${4:-2222}"
VM_DIR="/home/space/VMs/${NAME}"
mkdir -p "$VM_DIR"
if [[ ! -f "$VM_DIR/disk.qcow2" ]]; then
  qemu-img create -f qcow2 "$VM_DIR/disk.qcow2" "${DISK_GB}G"
fi
if [[ ! -f "$VM_DIR/alpine-virt-aarch64.iso" ]]; then
  curl -fsSL "https://dl-cdn.alpinelinux.org/alpine/v3.21/releases/aarch64/alpine-virt-3.21.10-aarch64.iso" \
    -o "$VM_DIR/alpine-virt-aarch64.iso"
  echo "119f78d3e6cb1412dc47acdb05c9b0b75147b4234b2b9d63a000eeb98bea4220  $VM_DIR/alpine-virt-aarch64.iso" | sha256sum -c -
fi
cat > "$VM_DIR/start.sh" <<RUN
#!/usr/bin/env bash
set -euo pipefail
exec qemu-system-aarch64 \
  -machine virt -cpu cortex-a76 -smp 2 -m ${RAM_MB} \
  -accel tcg,thread=multi \
  -bios /usr/share/qemu-efi-aarch64/QEMU_EFI.fd \
  -drive if=virtio,file="$VM_DIR/disk.qcow2",format=qcow2 \
  -cdrom "$VM_DIR/alpine-virt-aarch64.iso" \
  -nic user,model=virtio-net-pci,hostfwd=tcp:127.0.0.1:${SSH_PORT}-:22 \
  -nographic
RUN
chmod +x "$VM_DIR/start.sh"
echo "[SpaceOS VM] Created VM '${NAME}' (${RAM_MB}MB RAM, ${DISK_GB}GB disk, SSH 127.0.0.1:${SSH_PORT}). Run: $VM_DIR/start.sh"
EOF
chmod +x /usr/local/bin/spaceos-create-vm
echo "[SpaceOS] QEMU ARM64 Virtual Machines pack installed."
