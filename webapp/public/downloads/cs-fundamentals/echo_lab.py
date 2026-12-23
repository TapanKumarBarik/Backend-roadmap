"""Run with Python 3. A one-client TCP lab bound to loopback only."""
from concurrent.futures import ThreadPoolExecutor
import socket

LIMIT = 8


def echo_one(listener):
    peer, _ = listener.accept()
    with peer:
        peer.settimeout(3)
        line = bytearray()
        while True:
            part = peer.recv(4)
            if not part:
                if line:
                    raise ValueError("incomplete command")
                return
            for byte in part:
                if byte == 10:
                    peer.sendall(line + b"\n")
                    line.clear()
                elif not 32 <= byte <= 126:
                    raise ValueError("expected printable ASCII")
                elif len(line) == LIMIT:
                    raise ValueError("line too long")
                else:
                    line.append(byte)


def exchange(chunks):
    with socket.socket() as listener, ThreadPoolExecutor(max_workers=1) as pool:
        listener.settimeout(3)
        listener.bind(("127.0.0.1", 0))
        listener.listen(1)
        worker = pool.submit(echo_one, listener)
        with socket.create_connection(listener.getsockname(), timeout=3) as client:
            for chunk in chunks:
                client.sendall(chunk)
            client.shutdown(socket.SHUT_WR)
            reply = bytearray()
            while True:
                part = client.recv(3)
                if not part:
                    break
                reply.extend(part)
        worker.result()
        return bytes(reply)


if __name__ == "__main__":
    expected = b"PING\nECHO\n"
    for chunks in ([b"PI", b"NG\nE", b"CHO\n"], [expected]):
        received = exchange(chunks)
        if received != expected:
            raise AssertionError(received)
        print("Verified", received)
    for payload in [b"123456789", b"PART"]:
        try:
            exchange([payload])
        except ValueError as error:
            print("Rejected", error)
        else:
            raise AssertionError("invalid command accepted")
