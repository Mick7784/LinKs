"""Login/setup attempt budget and visitor address resolution for the admin API.

The attempt list and its lock belong to the caller (the server module), so each
server instance keeps its own budget.
"""
import ipaddress
import os
import time

WINDOW_SECONDS = 300
CLIENT_LIMIT = 20
BUCKET_LIMIT = 200


def _bucket(path):
    return 'login' if path == '/api/auth/login' else 'setup'


def attempt_allowed(attempts, lock, path, client):
    """Record an attempt in `attempts` and report whether the client is still within its budget."""
    bucket = _bucket(path)
    with lock:
        now = time.monotonic()
        attempts[:] = [x for x in attempts if x[0] > now - WINDOW_SECONDS]
        group = [x for x in attempts if x[1] == bucket]
        if len(group) >= BUCKET_LIMIT or sum(x[2] == client for x in group) >= CLIENT_LIMIT:
            return False
        attempts.append((now, bucket, client))
    return True


def attempt_cleared(attempts, lock, path, client):
    """Forget the latest attempt of a client once it succeeded: only failures count."""
    bucket = _bucket(path)
    with lock:
        for index in range(len(attempts) - 1, -1, -1):
            if attempts[index][1] == bucket and attempts[index][2] == client:
                del attempts[index]
                break


def trusted_proxy_networks():
    """Reverse proxies allowed to report the real visitor address (TRUSTED_PROXIES, comma-separated IPs or CIDRs)."""
    networks = []
    for item in os.environ.get('TRUSTED_PROXIES', '').split(','):
        try:
            networks.append(ipaddress.ip_network(item.strip(), strict=False))
        except ValueError:
            pass
    return networks


def client_ip(peer, forwarded=''):
    """Visitor address for rate limiting. X-Forwarded-For is only read when the direct peer is a trusted proxy."""
    networks = trusted_proxy_networks()

    def trusted(value):
        try:
            address = ipaddress.ip_address(value)
        except ValueError:
            return False
        return any(address in network for network in networks)

    if not networks or not trusted(peer):
        return peer
    for hop in reversed([x.strip() for x in (forwarded or '').split(',') if x.strip()]):
        try:
            ipaddress.ip_address(hop)
        except ValueError:
            return peer
        if not trusted(hop):
            return hop
    return peer
