#!/bin/bash
# First start of one of the three production servers (Ubuntu 24.04). Paste it as the instance's
# "Customization Script" in Horizon, the same for all three, or run it once as root. Safe to run again.
# It lets the server's own SSH key (a person's) and Dokploy's sign in as root, closes everything public but
# SSH, opens the private network to the other two servers and the load balancer, and adds swap.
# Its log: /var/log/cetech-setup.log
set -eu
exec > >(tee -a /var/log/cetech-setup.log) 2>&1
PRIVATE_NET=10.77.0.0/24
# Filled in when pasting, never in this public repository: Dokploy's PUBLIC key and its server's
# address. The key then works only from that address. Leave empty to add it later. No secrets here.
DOKPLOY_PUBLIC_KEY=""
DOKPLOY_ADDRESS=""

# Root signs in with the same key as the image's own `ubuntu` user; nobody signs in with a password.
[ -s /home/ubuntu/.ssh/authorized_keys ] || { echo "no SSH key found: stopping before anything is closed"; exit 1; }
install -d -m 700 /root/.ssh
install -m 600 /home/ubuntu/.ssh/authorized_keys /root/.ssh/authorized_keys
if [ -n "$DOKPLOY_PUBLIC_KEY" ]; then
  echo "from=\"${DOKPLOY_ADDRESS:?set it with the key}\" $DOKPLOY_PUBLIC_KEY" >> /root/.ssh/authorized_keys
fi
printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin prohibit-password' > /etc/ssh/sshd_config.d/00-cetech.conf
systemctl reload ssh || true

# The public card must stay the way out. A gateway added later for the load balancer could otherwise
# announce itself on the private card and make the server unreachable from outside.
prefix="${PRIVATE_NET%.*}."
private=$(ip -4 -o addr show | awk -v p="$prefix" 'index($4, p) == 1 {print $2; exit}')
if [ -z "$private" ]; then # not set up by the image: the card without an address
  for path in /sys/class/net/*/device; do
    [ -e "$path" ] || continue
    card=$(basename "$(dirname "$path")")
    ip -4 -o addr show dev "$card" | grep -q . || private=$card
  done
fi
if [ -n "$private" ]; then
  # Same name as the image's own entry for the card, so netplan adds this to it.
  printf 'network:\n  version: 2\n  ethernets:\n    %s:\n      dhcp4: true\n      dhcp4-overrides: {use-routes: false, use-dns: false}\n' "$private" > /etc/netplan/90-cetech-private.yaml
  chmod 600 /etc/netplan/90-cetech-private.yaml
  netplan apply || echo "netplan apply failed: check the private card"
else
  echo "WARNING: no private network card found; attach medusa-private and run this again"
fi

ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow from "$PRIVATE_NET"
ufw --force enable

if [ ! -f /swapfile ]; then
  if fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  else
    echo "no swap: carrying on without it"; rm -f /swapfile
  fi
fi
# ip_nonlocal_bind: if the database starts while the private address is missing for a moment, it would
# otherwise listen on 127.0.0.1 only and stay unreachable for the other two servers (28 Dec 2026).
printf 'vm.swappiness=10\nnet.ipv4.ip_nonlocal_bind=1\n' > /etc/sysctl.d/90-cetech.conf
sysctl -q --system
timedatectl set-timezone UTC || true
echo "setup finished $(date -u)"
