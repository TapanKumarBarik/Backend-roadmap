# Module 09: TLS/SSL and HTTPS

<!-- hero: hld -->
**Track 01: Request & Response Fundamentals · Lesson 10 of 14** · Prerequisites: [Module 08: Content Negotiation and Compression](../08-content-negotiation-and-compression/README.md)

> [!sixty]
> 1. **HTTPS is HTTP inside an authenticated, encrypted TLS tunnel.** TLS provides confidentiality, integrity, and server authentication while keeping HTTP headers, methods, and status codes unchanged.
> 2. **TLS 1.3 completes key agreement in 1 RTT (0 RTT on resume).** Client and server exchange `KeyShare`, `SNI`, `ALPN`, and `X.509` certificates in a single round-trip before encrypted HTTP flows.
> 3. **Always serve `fullchain.pem`, never just the leaf `cert.pem`.** Desktop browsers often mask missing intermediates via cached certs or AIA chasing, while mobile apps, `curl`, and Go/Node clients fail immediately with `x509: unknown authority`.
> 4. **Perfect Forward Secrecy (ECDHE) protects past traffic.** Even if a server's long-term private key is stolen years later, recorded TLS 1.3 / ECDHE sessions cannot be decrypted because ephemeral session keys are discarded after each connection.
> 5. **Never disable certificate verification in code (`InsecureSkipVerify: true` / `curl -k`).** Disabling verification removes authentication and opens your service to trivial Man-in-the-Middle interception.

## Roadmap

TLS misconfigurations—missing intermediate certificates, expired 90-day certs, or disabled verification—are among the most common causes of sudden production outages.

After this lecture you will be able to:
- Trace the TLS 1.3 1-RTT handshake, `SNI` virtual-host selection, `ALPN` protocol negotiation, and `ECDHE` Perfect Forward Secrecy.
- Diagnose and fix `x509: certificate signed by unknown authority` caused by serving `cert.pem` instead of `fullchain.pem`.
- Enforce TLS 1.2/1.3, modern AEAD ciphers, and automated 21-day expiration alerting.
- Inspect live certificate chains and expiration dates using `openssl s_client` and `curl`.

> [!key]
> TLS guarantees confidentiality, integrity, and identity: enforce TLS 1.3 (min 1.2) with ECDHE forward secrecy, always serve `fullchain.pem`, monitor expirations at `<21` days, and never bypass certificate verification.

## Why This Matters

HTTPS is not a separate protocol from HTTP. **HTTPS is standard HTTP running inside an encrypted, authenticated cryptographic tunnel provided by TLS** (Transport Layer Security). Every HTTP header, status code, method, and JSON body discussed in modules 01–08 is preserved intact inside this tunnel.

For backend and DevOps engineers, TLS is a core operational responsibility:
* **The Three Security Pillars:** TLS guarantees **Confidentiality** (eavesdroppers see only ciphertext), **Integrity** (payload tampering causes immediate connection abortion), and **Authentication** (proves you are connecting to `api.stripe.com` and not a man-in-the-middle).
* **Certificate Chain Failures:** Misconfigured intermediate certificates or unmonitored expirations cause catastrophic downtime across mobile applications, payment webhooks, and B2B integrations.
* **Modern Cryptographic Standards:** Deprecated protocols (SSLv3, TLS 1.0, TLS 1.1) and broken ciphers (RC4, 3DES, CBC mode) expose systems to automated compliance failures (PCI-DSS) and active network interception.

> [!NOTE]
> **The Golden Rule:** Always enforce **TLS 1.3** as the preferred protocol (minimum TLS 1.2), require Perfect Forward Secrecy (PFS via ECDHE), and never write client code or integration tests that bypass certificate verification (`rejectUnauthorized: false` or `curl -k`).

---

## The Mental Model: The TLS 1.3 1-RTT Handshake

> [!model]
> Think of TLS as **two-step diplomatic verification before opening a sealed courier pouch**: first the server presents a passport signed by a trusted embassy (`X.509` chain), then both sides derive a one-time symmetric pad (`ECDHE`) so even stolen passports years later cannot unlock past pouches.

> [!pitfall]
> **Testing HTTPS only in Chrome after a cert renewal.** Desktop browsers cache intermediate CAs and fetch missing ones via AIA, hiding a broken `cert.pem` deployment until iOS/Android apps, webhooks, and `curl` fail in production.

<!-- play: tls-handshake -->

In modern TLS 1.3, the cryptographic negotiation and key agreement occur in **a single round-trip (1-RTT)** before encrypted HTTP application data begins flowing:

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client
    participant Server as Origin / Proxy

    Client->>Server: TCP SYN / ACK (1 RTT)
    Note over Client,Server: TLS 1.3 Handshake (1 RTT)
    Client->>Server: ClientHello (Ciphers, SNI, ALPN, Key Share)
    Server-->>Client: ServerHello (Key Share, X.509 Chain, Finished)
    Note over Client: Verifies cert & computes session key
    Client->>Server: Encrypted: GET /v1/orders
    Server-->>Client: Encrypted: 200 OK [JSON]
```

---

## 1. Quick Reference: Certificate Chain of Trust & SNI

### The Chain of Trust
Servers prove their identity by presenting a **Certificate Chain** terminating at a root Certificate Authority pre-installed in the operating system or browser **Trust Store**:

```mermaid
flowchart TD
    Leaf["Leaf Certificate<br/>Issued to: api.example.com<br/>Public Key: ECDSA 256-bit"] -->|Signed by| Inter["Intermediate CA Certificate<br/>Let's Encrypt R3"]
    Inter -->|Signed by| Root["Root CA Certificate<br/>ISRG Root X1 (Self-Signed in OS/Browser Trust Store)"]
```

### Critical TLS Architectural Concepts

| Concept | What It Does | Why It Matters |
| :--- | :--- | :--- |
| **SNI** *(Server Name Indication)* | Transmits the requested hostname in plain text within the initial `ClientHello`. | Allows a single reverse proxy or IP address to host hundreds of distinct TLS domains and serve the correct certificate. |
| **PFS** *(Perfect Forward Secrecy)* | Uses ephemeral session keys (ECDHE) for each session rather than a static private key. | If the server's master private key is leaked in the future, past recorded encrypted network traffic **cannot be decrypted**. |
| **ALPN** *(Application-Layer Protocol Negotiation)* | Negotiates the application protocol (`h2`, `http/1.1`) during the TLS handshake. | Eliminates an extra network round-trip when determining whether the server supports HTTP/2. |
| **mTLS** *(Mutual TLS)* | Both server **and client** present X.509 certificates to authenticate each other. | The gold standard for Zero-Trust internal service-to-service microservice authentication. |

---

## 2. Production War Story: The Missing Intermediate Certificate Outage

```mermaid
sequenceDiagram
    actor Browser as Chrome
    actor Mobile as Mobile / cURL
    participant Server as Nginx (Leaf Only)

    Note over Server: Configured with cert.pem (missing fullchain!)
    Browser->>Server: ClientHello
    Server-->>Browser: Leaf Cert only
    Note over Browser: Chrome has cached Intermediate R3 -> OK!
    Mobile->>Server: ClientHello
    Server-->>Mobile: Leaf Cert only
    Note over Mobile: Missing R3 -> SslHandshakeException!<br/>All iOS/Android apps fail!
```

### The Incident
Following a routine certificate renewal, an API team replaced their SSL certificates. Web developers testing in Google Chrome verified that `https://api.company.com` displayed a valid green padlock. However, within minutes, mobile apps worldwide crashed, background cron jobs failed, and payment webhooks threw:
```text
x509: certificate signed by unknown authority
Error: unable to verify the first certificate
```

### The Root Cause
The web server was configured using `cert.pem` (which contained only the leaf certificate) instead of `fullchain.pem` (which bundles the leaf plus the intermediate CA certificate). 

Desktop web browsers often succeed in this scenario because they cache previously encountered intermediate certificates or automatically fetch missing intermediates using AIA (Authority Information Access) chasing. Native mobile clients, cURL, and Go/Node runtimes do not perform AIA fetching—they strictly require the server to transmit the complete intermediate certificate bundle.

### The Fix
Always bundle the leaf certificate and intermediate certificates into a unified bundle:
```nginx
# INCORRECT:
ssl_certificate /etc/ssl/certs/cert.pem;

# PRODUCTION CORRECT:
ssl_certificate /etc/letsencrypt/live/api.example.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;
```

---

## 3. Production War Story 2: The Silent Expiration Disaster

```mermaid
sequenceDiagram
    actor Worker as Go / Celery Worker
    participant API as Payment Gateway

    Note over API: 00:00 UTC -> TLS Certificate EXPIRES!
    Worker->>API: POST /v1/payouts ($5,000)
    Note over Worker: NotAfter expired -> x509: cert expired!<br/>250,000 payouts stall in queue!
```

### The Root Cause & The Fix
* **The Failure:** 90-day automated certificates (Let's Encrypt) fail to renew due to DNS challenge errors, firewall changes, or expired API tokens. Because engineers didn't set up alert thresholds, the certificate expired unnoticed.
* **The Production Fix:**
  1. Monitor certificates externally using tools like Prometheus `blackbox_exporter` or Datadog Synthetic Monitoring.
  2. Configure PagerDuty alerts when any production certificate has **less than 21 days** remaining before expiration.

---

## 4. Multi-Language Implementation: Hardened TLS Configuration

### Go (`crypto/tls`)
Production server enforcing TLS 1.2+ with modern cipher suites and HTTP/2:

````carousel
```go
package main

import (
	"crypto/tls"
	"fmt"
	"net/http"
	"time"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/secure", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprintf(w, `{"status":"secure","proto":"%s"}`, r.Proto)
	})

	tlsConfig := &tls.Config{
		MinVersion: tls.VersionTLS12,
		// Prefer modern, hardware-accelerated AEAD cipher suites
		CipherSuites: []uint16{
			tls.TLS_AES_128_GCM_SHA256,
			tls.TLS_AES_256_GCM_SHA384,
			tls.TLS_CHACHA20_POLY1305_SHA256,
			tls.TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256,
			tls.TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256,
		},
		CurvePreferences: []tls.CurveID{
			tls.X25519, // Modern fast elliptic curve
			tls.CurveP256,
		},
	}

	server := &http.Server{
		Addr:         ":8443",
		Handler:      mux,
		TLSConfig:    tlsConfig,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 10 * time.Second,
	}

	fmt.Println("Hardened HTTPS server running on :8443")
	server.ListenAndServeTLS("fullchain.pem", "privkey.pem")
}
```

<!-- slide -->

### Node.js (Hardened HTTPS Configuration)
```typescript
import https from 'https';
import fs from 'fs';
import express from 'express';

const app = express();
app.get('/api/secure', (req, res) => {
  res.json({ status: 'secure', authorized: req.socket.authorized });
});

const options: https.ServerOptions = {
  key: fs.readFileSync('privkey.pem'),
  cert: fs.readFileSync('fullchain.pem'),
  // Enforce TLS 1.2 minimum
  minVersion: 'TLSv1.2',
  ciphers: [
    'ECDHE-ECDSA-AES128-GCM-SHA256',
    'ECDHE-RSA-AES128-GCM-SHA256',
    'ECDHE-ECDSA-AES256-GCM-SHA384',
    'ECDHE-RSA-AES256-GCM-SHA384'
  ].join(':'),
  honorCipherOrder: true
};

https.createServer(options, app).listen(8443, () => {
  console.log('Node.js HTTPS server active on port 8443');
});
```
````

### Python (FastAPI with Uvicorn SSL)
```python
# Start hardened Uvicorn server via CLI with TLS 1.2 minimum:
# uvicorn app:app --host 0.0.0.0 --port 8443 \
#   --ssl-keyfile privkey.pem \
#   --ssl-certfile fullchain.pem \
#   --ssl-version 5 # PROTOCOL_TLSv1_2 or higher
```

---

## Practice Labs & Active Recall

### Guided Lab 1: Inspect a Live Certificate Chain & Negotiated Cipher

> [!exercise]
> **Goal:** Verify the full certificate chain, TLS protocol version, and AEAD cipher suite for a live HTTPS endpoint.
>
> **Inputs:**
> ```bash
> openssl s_client -connect api.github.com:443 -servername api.github.com -showcerts </dev/null
> ```
>
> **Expected Output:**
> - `Certificate chain` lists leaf (`0`) and intermediate (`1`) certificates.
> - `Verify return code: 0 (ok)`
> - `Protocol : TLSv1.3` and `Cipher : TLS_AES_128_GCM_SHA256` (or `TLS_AES_256_GCM_SHA384`).
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> Passing `-servername api.github.com` sends the TLS **SNI** extension so the server selects the matching virtual-host certificate. `Verify return code: 0 (ok)` confirms the chain validates cleanly against your local OS root trust store.
> </details>

### Guided Lab 2: Check Certificate Expiration Date via cURL

> [!exercise]
> **Goal:** Extract the certificate's `expire date` from a TLS handshake for automated monitoring scripts.
>
> **Inputs:**
> ```bash
> curl -v -I https://api.github.com/ 2>&1 | grep -i "expire date"
> ```
>
> **Expected Output:**
> ```text
> *  expire date: Mar  4 23:59:59 2027 GMT
> ```
>
> <details>
> <summary><strong>Solution & Walkthrough</strong></summary>
>
> `curl -v` prints TLS handshake metadata to `stderr` (`2>&1` merges it for `grep`). In production, automate this check with Prometheus `blackbox_exporter` (`probe_ssl_earliest_cert_expiry`) and alert when fewer than 21 days remain.
> </details>

### Spot the Bug Challenge

> [!exercise]
> **Buggy Client & Proxy Setup:**
> 1. An Nginx edge proxy is configured with `ssl_certificate /etc/ssl/certs/cert.pem;`. Desktop Chrome loads fine, but iOS apps fail with `x509: certificate signed by unknown authority`.
> 2. A Go microservice developer "fixes" a staging cert error by setting `TLSClientConfig: &tls.Config{InsecureSkipVerify: true}`.
>
> What is wrong with both choices, and how do you fix them properly?
>
> <details>
> <summary><strong>Click to reveal the fix</strong></summary>
>
> **Bugs:**
> 1. `cert.pem` only contains the leaf certificate, omitting the intermediate CA (`fullchain.pem`). Mobile OSes and non-browser clients do not perform AIA chasing and reject incomplete chains.
> 2. `InsecureSkipVerify: true` disables certificate authentication, leaving the service vulnerable to trivial Man-in-the-Middle attacks.
>
> **Fix:**
> 1. Configure Nginx with `ssl_certificate /etc/letsencrypt/live/api.example.com/fullchain.pem;`.
> 2. Remove `InsecureSkipVerify: true` and mount the internal CA into `RootCAs` (`x509.CertPool`).
> </details>

### What Breaks at 10x Scale? & Trace

At 10x connection churn (e.g., 50,000 new TLS handshakes/sec from mobile clients):
1. **CPU Saturation on Asymmetric Handshakes:** Full TLS handshakes require ECDSA/RSA signing and ECDHE key exchange (~1–2 ms CPU per handshake). Without TLS session resumption, edge proxies burn CPU on handshakes instead of serving traffic.
2. **Session Resumption & TLS Termination Trace:** `Client -> Edge Envoy/ALB (TLS 1.3 Session Ticket / 0-RTT)` -> Edge terminates TLS once using hardware-accelerated AES-GCM/X25519 and forwards requests over persistent internal connections (or mTLS pools inside a Zero-Trust mesh).

### When to Use vs. When NOT to Use

| TLS Feature / Practice | Use When | Do NOT Use When |
| :--- | :--- | :--- |
| **TLS 1.3 (min TLS 1.2)** | All public and internal HTTPS endpoints | Legacy TLS 1.0/1.1 or SSLv3 (broken & non-compliant) |
| **`fullchain.pem`** | Every production web server, ALB, and reverse proxy | Serving `cert.pem` alone (breaks mobile/CLI clients) |
| **mTLS (Mutual TLS)** | Zero-Trust microservice-to-microservice or B2B API authentication | Public browser traffic (users do not have client certs) |
| **`InsecureSkipVerify` / `-k`** | Never in production or CI/CD | Any environment where MITM risk or compliance matters |

### Explain Out Loud in 60s

1. **Why can a site work in Chrome while failing in `curl` and iOS apps after a certificate renewal?**
<details>
<summary><strong>60-second answer</strong></summary>
The server was likely configured with `cert.pem` (leaf only) instead of `fullchain.pem` (leaf + intermediate CA). Chrome caches intermediate certificates from other sites or fetches them via AIA chasing, whereas `curl`, Go, Node, and mobile apps require the server to send the complete intermediate chain during the handshake.
</details>

2. **How does Perfect Forward Secrecy (PFS) protect recorded HTTPS traffic if a server's private key is stolen?**
<details>
<summary><strong>60-second answer</strong></summary>
With ECDHE (ephemeral Diffie-Hellman), the server's long-term private key only signs the handshake to prove identity—it never encrypts the traffic. Each connection derives unique ephemeral symmetric session keys that are wiped from RAM when the connection closes, so stolen private keys cannot decrypt past recordings.
</details>

3. **Why is SNI (Server Name Indication) required when hosting multiple HTTPS domains on one IP?**
<details>
<summary><strong>60-second answer</strong></summary>
TLS negotiation completes before any encrypted HTTP `Host` header is sent. SNI places the target hostname in plaintext inside the initial `ClientHello` so the reverse proxy knows which domain's certificate to present.
</details>

---

## Interview questions

> [!interview]
> **If an attacker steals your server's `privkey.pem` in 2028, can they decrypt HTTPS traffic they recorded in 2026?**  
> No, provided the connections used Perfect Forward Secrecy (ECDHE / TLS 1.3). The long-term private key only authenticates the handshake; actual payload encryption uses ephemeral per-connection keys that are discarded immediately after the session ends.

> [!interview]
> **Why did `x509: certificate signed by unknown authority` affect mobile apps and `curl` after a cert rotation while Chrome worked?**  
> The proxy served only the leaf certificate (`cert.pem`) instead of the full bundle (`fullchain.pem`). Chrome masked the misconfiguration via cached intermediates or AIA chasing, whereas mobile/CLI runtimes strictly require the server to send the intermediate chain.

> [!interview]
> **Why does setting `InsecureSkipVerify: true` break HTTPS security even though the wire bytes are still encrypted?**  
> Encryption without authentication only hides bytes from passive observers—an active MITM attacker can present a self-signed certificate, terminate the client's TLS session, read/modify every token, and re-encrypt to the real server.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [TLS and HTTPS Basics Quiz](/practice/quizzes/tls-and-https-basics/).

<details>
<summary><strong>1. What are the three security guarantees provided by TLS?</strong></summary>

Confidentiality (encryption), Integrity (tamper detection), and Authentication (certificate identity verification).
</details>

<details>
<summary><strong>2. How many round-trips does a fresh TLS 1.3 handshake take before encrypted HTTP data is sent?</strong></summary>

1 RTT (`0`-RTT on session resumption).
</details>

<details>
<summary><strong>3. Which TLS extension lets a single IP address serve certificates for multiple hostnames?</strong></summary>

SNI (Server Name Indication) inside `ClientHello`.
</details>

<details>
<summary><strong>4. Which file should Nginx `ssl_certificate` point to: `cert.pem` or `fullchain.pem`?</strong></summary>

`fullchain.pem`, because it includes both the leaf certificate and the intermediate CA certificate(s).
</details>

<details>
<summary><strong>5. What is Mutual TLS (mTLS) used for?</strong></summary>

Authenticating both the server and the client via X.509 certificates, commonly for Zero-Trust service-to-service communication.
</details>

<details>
<summary><strong>6. At how many days remaining should production teams alert on TLS certificate expiration?</strong></summary>

Typically `< 21` days remaining (for 90-day Let's Encrypt certificates), giving ample time to fix failed automated renewals.
</details>

---

> [!cheatsheet] TLS/SSL & HTTPS — Master Cheat Sheet
> ### 1. Handshake & Extensions
> - **TLS 1.3:** 1-RTT handshake (0-RTT resume), mandatory PFS (ECDHE), AEAD ciphers only
> - **SNI:** Sends hostname in `ClientHello` for multi-domain routing on one IP
> - **ALPN:** Negotiates `h2` vs. `http/1.1` during the handshake
>
> ### 2. Certificate Chain
> - **Leaf Cert** -> **Intermediate CA** -> **Root CA** (in OS/browser trust store)
> - Always configure **`fullchain.pem`**, never bare `cert.pem`
>
> ### 3. Production Checklist
> - [ ] Enforce TLS 1.3 preferred / TLS 1.2 minimum
> - [ ] Serve `fullchain.pem` and verify with `openssl s_client` (`Verify return code: 0`)
> - [ ] Alert at `< 21` days before `NotAfter` expiration
> - [ ] Never disable cert verification (`InsecureSkipVerify: true` / `curl -k`)

---

## Free PDF Notes

Download the notes for each video on this page as a printable PDF, with every diagram and interview question: [SD-B-011: HTTPS & TLS 1.3 Handshake](https://backendroadmap.com/notes/system-design/SD-B-011.pdf), [SD-B-012: Certificates & PKI](https://backendroadmap.com/notes/system-design/SD-B-012.pdf). Each section in one file: [Phase 2, Networking (PDF)](https://backendroadmap.com/notes/system-design/Phase2_Networking_Notes.pdf).

---

## Next Step

Now that you have mastered TLS and HTTPS transport security, proceed to **[10-routing-fundamentals](../10-routing-fundamentals/README.md)** to master trie-based request multiplexing, path parameters, and high-performance URL pattern matching.
