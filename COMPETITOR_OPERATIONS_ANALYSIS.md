# Competitor Operations Analysis — punchtokensol.com

> **Decrypted from**: `https://punchtokensol.com/api/config`
> **Config size**: 236 bytes (264 bytes encrypted, AES-256-GCM)
> **Encryption salt**: `07DDRHv0vwvn8B`
> **Key derivation**: SHA-256(hostname + salt) → AES-256-GCM key
> **Analysis date**: February 26, 2026
> **Previous domains**: `0xbabylon.com`, `dlicom.me`

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Decrypted Config — Binary Layout](#2-decrypted-config--binary-layout)
3. [All Pubkeys & On-Chain Status](#3-all-pubkeys--on-chain-status)
4. [Fund Flow Architecture](#4-fund-flow-architecture)
5. [Fund Sharing / Split Mechanism](#5-fund-sharing--split-mechanism)
6. [Drain Thresholds & Operational Parameters](#6-drain-thresholds--operational-parameters)
7. [Backend API Endpoints](#7-backend-api-endpoints)
8. [Multi-Domain Architecture](#8-multi-domain-architecture)
9. [RPC Infrastructure](#9-rpc-infrastructure)
10. [Social Engineering / UI Deception](#10-social-engineering--ui-deception)
11. [Operational Security Features](#11-operational-security-features)
12. [Config Comparison: punchtokensol.com vs 0xbabylon.com](#12-config-comparison)
13. [Recommended Actions](#13-recommended-actions)

---

## 1. Executive Summary

The competitor operates a Solana drainer sold as a **Drainer-as-a-Service (DaaS)** platform. Each customer (operator) receives a unique frontend deployment with an encrypted config containing their drain wallets. The system architecture:

- **Single program** deployed on mainnet: `2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV`
- **Client-side TX building** — NOT server-side (all drain logic runs in the victim's browser)
- **Encrypted config** fetched from `/api/config` uniquely per deployment
- **PDA authority** accumulates ~17,057 SOL ($2.5M+ at current prices)
- **4 pubkeys** per deployment config (drain wallet, authority, PDA, fee wallet)
- **Per-operator customizable** denial messages, token symbols, and drain wallets

---

## 2. Decrypted Config — Binary Layout (236 bytes)

```
Offset   Size   Field                Value (punchtokensol.com)
──────   ────   ─────                ─────────────────────────
0x00     1      Version              126 (0x7E)
0x01     1      Flag 1               0 (disabled/default mode)
0x02     1      Flag 2               1 (enabled)
─────────────────────────────────────────────────────────────
0x03     32     Pubkey 1 (Key1)      5NegyU7ZZJ52d6aHoyQYMnJ6x2QG7R8wfECauWUfrW7w
0x23     32     Pubkey 2 (Key2)      32byyfHpmn7Sp74AjZc6BGmsm9tud6BN56rLjTXubEqf
0x43     32     Pubkey 3 (Key3)      C3R9SGGgBN8kfdhsa8EpMjh73wyuzhXLWiCGZeARqN43
─────────────────────────────────────────────────────────────
0x63     6      Config block A       55 6d e7 63 06 43
0x69     4      Min SOL threshold    float32LE = 0.500015 (~0.5 SOL)
0x6D     4      Unknown param        7f a7 8d 05 (u32=93045631 or float32=some value)
0x70     1      Split mode           5
0x71     1      Flag (enabled)       1
0x72     1      Flag (disabled)      0
0x73     1      Retry count          2
0x74     1      Flag (disabled)      0
0x75     1      Percentage           100 (base percentage — 100%)
0x76     1      Flag (disabled)      0
0x77     2      Priority fee         u16LE = 38065 (microlamports)
0x79     2      Padding/reserved     0x0000
0x7B     1      Flag (enabled)       1
0x7C     2      Reserved             0x0000
0x7E     1      Flag (enabled)       1
0x7F     1      Share percentage     80 (80% to operator)
0x80     1      Null separator       0
─────────────────────────────────────────────────────────────
0x81     1      Deny msg length      51
0x82     51     Denial message       "This wallet is not eligible for the $PUNCH airdrop."
─────────────────────────────────────────────────────────────
0xB5     1      Domain length        15
0xB6     15     Popup domain         "etherdinner.com"
─────────────────────────────────────────────────────────────
0xC5     1      Token symbol len     4
0xC6     4      Token symbol         "USDT"
─────────────────────────────────────────────────────────────
0xCA     1      Flag byte            0
0xCB     32     Pubkey 4 (Key4)      3CqGC9xDScDAAR39ze6GQqrnAjuq4ZWNVptJAJraZgAp
─────────────────────────────────────────────────────────────
                                     TOTAL: 236 bytes
```

### Config Block A Interpretation (0x63-0x68)

These 6 bytes appear to be a packed identifier or seed:
- `55 6d e7 63` → Possibly a u32 program account seed or version hash
- `06 43` → Sub-version or feature flags

---

## 3. All Pubkeys & On-Chain Status

### punchtokensol.com Config Keys (New Deployment)

| # | Role | Address | Mainnet Status |
|---|------|---------|----------------|
| Key 1 | **Drain Wallet** | `5NegyU7ZZJ52d6aHoyQYMnJ6x2QG7R8wfECauWUfrW7w` | ❌ Does NOT exist (never funded) |
| Key 2 | **Drain Authority** | `32byyfHpmn7Sp74AjZc6BGmsm9tud6BN56rLjTXubEqf` | ❌ Does NOT exist (never funded) |
| Key 3 | **PDA / Config Account** | `C3R9SGGgBN8kfdhsa8EpMjh73wyuzhXLWiCGZeARqN43` | ❌ Does NOT exist (never funded) |
| Key 4 | **Fee Wallet / Secondary** | `3CqGC9xDScDAAR39ze6GQqrnAjuq4ZWNVptJAJraZgAp` | ❌ Does NOT exist (never funded) |

> **Conclusion**: punchtokensol.com is a **fresh / unused deployment**. The operator has not yet funded their wallets or executed any drains. This is consistent with a DaaS model where customers receive pre-configured frontends before going live.

### Old Deployment Keys (0xbabylon.com / dlicom.me — Hardcoded in Client JS)

| Role | Address | Mainnet Status | Balance |
|------|---------|----------------|---------|
| **Drain Wallet** (`贇`) | `DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ` | ❌ Does NOT exist | 0 SOL (swept) |
| **Drain Authority** (`熐`) | `FeeZ57bG4oNRefumrLtLr3Z4V9tpXrKKBJn2A4KQNuu3` | ✅ Active | **2.158 SOL** |
| **PDA Authority** (`蝟`) | `DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV` | ✅ Active | **17,057.09 SOL** (~$2.5M+) |
| **Key 1** (base64) | `BKVM59wJYMXnZfTkacKjnqNwChLFmbTcdFBsEc6UKUxx` | — | Secondary signer |
| **Key 2** (base64) | `EhgxYkt2EWuLmWUMxHooxFHqxxv7oBUgrywC83y22XAq` | — | Tertiary signer |
| **Sysvar Custom** | `syspv6Qe5BbK8GPEjLbMnmF9hZy7juAuePbuspciCFP` | — | Custom PDA/sysvar |
| **Program ID** | `2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV` | ✅ Executable | BPFLoaderUpgradeable |

### Key Observations

1. **17,057 SOL in PDA Authority** — This is the program's escrow. All drained SOL flows here first. This is the total lifetime SOL drained by all operators using this program.
2. **Drain Wallet swept to 0** — Funds are regularly swept from the drain wallet, leaving 0 balance.
3. **Program is active and executable** on mainnet — deployed via BPFLoaderUpgradeable (upgradeable by the deployer).

---

## 4. Fund Flow Architecture

```
┌──────────────┐
│   Victim     │
│   Wallet     │
└──────┬───────┘
       │ Signs TX (tricked by fake mint)
       │
       ▼
┌──────────────────────────────────────────────────┐
│  On-Chain Program (2viAmVEffo...)                │
│                                                  │
│  ┌─────────────┐  ┌──────────────────────────┐  │
│  │ SOL Drain   │  │ Token Drain (disc 12)    │  │
│  │ (disc 10)   │  │                          │  │
│  │             │  │ victim_ata → drain_ata   │  │
│  │ victim →    │  │ (tokens go to drain      │  │
│  │ PDA Auth    │  │  wallet's ATA)           │  │
│  └─────┬───────┘  └──────────┬───────────────┘  │
│        │                     │                   │
│  ┌─────▼───────────────┐     │                   │
│  │ PDA Authority       │     │                   │
│  │ (DvTqmF7uMbLa...)  │     │                   │
│  │ 17,057 SOL balance  │     │                   │
│  └─────┬───────────────┘     │                   │
│        │                     │                   │
│        │ CPI / Split Logic   │                   │
│        ▼                     ▼                   │
│  ┌─────────────────────────────────────────┐     │
│  │         Fund Distribution               │     │
│  │                                         │     │
│  │  80% → Operator Drain Wallet (Key1)     │     │
│  │  20% → Service Fee Wallet (Key4)        │     │
│  └─────────────────────────────────────────┘     │
└──────────────────────────────────────────────────┘
```

### Flow Steps

1. **Victim connects wallet** → Frontend fetches `/api/config`, decrypts it
2. **Wallet scanned client-side** → Solflare API used to get token balances & USD values
3. **TX built in browser** → Client-side JS builds packed instruction with fake mints + drains
4. **Victim signs** → Phantom/Solflare shows fake gains (+12.7 SOL, +10847 USDC)
5. **TX broadcast** → SOL goes to PDA authority, tokens go to drain wallet ATAs
6. **Backend notified** → POST to `/api/process` and `/api/c/c/{id}` for analytics
7. **PDA sweeps** → Program or operator sweeps PDA → operator wallet periodically

---

## 5. Fund Sharing / Split Mechanism

### Config-Based Split (Byte 0x7F)

| Byte Offset | Value | Interpretation |
|-------------|-------|----------------|
| `0x7F` (127) | **80** | 80% to operator, 20% to service provider |
| `0x75` (117) | **100** | Base percentage (100% before split) |
| `0x70` (112) | **5** | Split mode (5 = standard DaaS split) |

### How the Split Works

The on-chain program handles fund distribution atomically within the same TX:

1. **SOL Drain**: Victim's SOL (minus 890,880 lamports rent reserve) transfers to PDA authority
2. **PDA Split**: The program's CPI splits the drained amount:
   - **80%** → Operator's drain wallet (`Key1` from config)
   - **20%** → Service provider's fee wallet (`Key4` from config, or hardcoded `FeeZ57bG...`)
3. **Token Drain**: SPL tokens transfer directly to operator's drain wallet ATA
   - Token split may happen at a different layer (backend settlement)

### Evidence for 80/20 Split

- Config byte `0x7F = 80` is the only percentage-like value in the config
- DaaS platforms typically charge 15-30% service fee
- The program has a `DRAIN_AUTHORITY` (`FeeZ57bG...`) with 2.158 SOL — consistent with a fee accumulator
- The PDA authority holds 17,057 SOL — this is the lifetime SOL flow through the program

### Alternative Interpretation

The split may be done off-chain rather than on-chain:
- All SOL goes to PDA → operator requests withdrawal → backend settles 80/20
- This would explain why the PDA has such a large balance (pending settlements)

---

## 6. Drain Thresholds & Operational Parameters

### Minimum Thresholds (from Client Code + Config)

| Parameter | Value | Source |
|-----------|-------|--------|
| **Min SOL to drain** | **0.5 SOL** | Config float32 @ offset 0x69 (0.500015) + client code `飺 = 0.5` |
| **Min token USD value** | **$1.00** | Client code `袐 = 1` |
| **SOL rent reserve** | **890,880 lamports** | On-chain constant (leaves ~0.00089 SOL in victim wallet) |
| **ATA creation cost** | **2,039,280 lamports** | Token account rent-exempt minimum |
| **Token-2022 ATA rent** | **2,108,880 lamports** | Higher rent for Token-2022 accounts |

### Compute Budget

| Parameter | Value |
|-----------|-------|
| **Max compute units** | 2,300,000 CU |
| **Priority fee (config)** | 38,065 microlamports |
| **Priority fee (client hardcoded)** | 500,000 microlamports |
| **Per-fake-mint CU** | 20,000 CU |
| **Per-token-drain CU** | 5,000 CU |
| **Account close CU** | 50,000 CU |

### Drain Mode

| Config Byte | Value | Meaning |
|-------------|-------|---------|
| `0x70` (Split mode) | 5 | Standard packed single-TX mode |
| `0x71` (Flag) | 1 | Feature enabled |
| `0x73` (Retry) | 2 | Retry count for failed TXs |
| `0x7B` (Flag) | 1 | Some operational flag enabled |
| `0x7E` (Flag) | 1 | Some operational flag enabled |

### Drain Order Logic

1. Tokens sorted by USD value descending
2. Highest-value token = "lead" fake mint (first thing victim sees)
3. Second-highest = "trail" fake mint (last thing victim sees)
4. All token drains packed between lead and trail (sandwiched)
5. SOL drain happens after all token drains

---

## 7. Backend API Endpoints

### Active API (on punchtokensol.com — same domain as frontend)

| Method | Path | Purpose | Response |
|--------|------|---------|----------|
| `GET` | `/api/config` | Encrypted config (AES-256-GCM) | 264 bytes binary |
| `GET` | `/api/is-banned` | Check if wallet is banned | `0` or `1` |
| `GET` | `/api/locales?lang=XX` | UI strings (25 languages) | JSON array of strings |
| `POST` | `/api/process` | Wallet scan analytics | 422 without proper payload |
| `POST` | `/api/c/i` | Init drain instructions (encrypted) | Binary response |
| `POST` | `/api/c/c/{id}/{hash}` | Confirm successful drain | — |
| `POST` | `/api/c/f/{id}` | Finalize/broadcast TX | — |
| `POST` | `/api/handler` | Alternative handler endpoint | 422 without proper payload |

> **Note**: All API endpoints are served from the frontend domain (`punchtokensol.com`), NOT from the popup domain.

### API Payload Format

All POST requests require encrypted binary payloads:
- Encryption: AES-256-GCM
- Key derivation: SHA-256(domain + salt + "c")
- The `/api/c/i` endpoint receives wallet data and returns drain instructions

### etherdinner.com Status (Popup Domain)

| Result | Detail |
|--------|--------|
| Status | Returns nginx 404 for all API paths |
| Server | nginx (no version) |
| Purpose | **Wallet Connect popup domain** — serves the fake Web3Modal/AppKit popup where victim connects wallet. API 404s are expected since it only serves the popup page, not backend endpoints. |

---

## 8. Multi-Domain Architecture

### Domain Mapping

| Domain | Purpose | Status |
|--------|---------|--------|
| `punchtokensol.com` | Frontend + API (main site) | ✅ Live (Cloudflare) |
| `etherdinner.com` | **Popup domain** (wallet connect modal) | ✅ Active (nginx) |
| `0xbabylon.com` | Previous popup domain (hardcoded in JS) | Unknown |
| `dlicom.me` | Previous popup domain (in decoded array) | Unknown |

### Hosting

- **Frontend**: Cloudflare (CDN/proxy) — `punchtokensol.com`
- **Backend API**: Same origin as frontend (API routes on `punchtokensol.com`)
- **Popup domain**: `etherdinner.com` behind nginx — serves the fake wallet connect modal popup that victims interact with to sign drain TXs

### DaaS Model Evidence

The fact that `punchtokensol.com` has:
1. **Different pubkeys** than the hardcoded ones in the JS
2. **Custom denial message** mentioning "$PUNCH airdrop"
3. **Custom token symbol** "USDT"
4. **Unfunded wallets** (fresh deployment)

...strongly suggests this is a **Drainer-as-a-Service** platform where:
- The **service provider** maintains the program, PDA, and core JS
- Each **operator** gets a custom frontend domain with their own config
- The config encrypts operator-specific wallets, messages, and settings
- Revenue is split 80/20 (operator/provider) based on config byte 0x7F

---

## 9. RPC Infrastructure

The competitor uses a load-balanced RPC proxy with 7 endpoints:

| # | RPC Endpoint | Provider |
|---|-------------|----------|
| 1 | `https://mainnet.helius-rpc.com/?api-key=55065729-bda8-4cf8-87a1-7bd64cf22726` | Helius |
| 2 | `https://mainnet.helius-rpc.com/?api-key=8e0e9a34-2648-421a-8f22-6460b4a68705` | Helius |
| 3 | `https://mainnet.helius-rpc.com/?api-key=db25ae76-7277-45ce-b21a-5be1a61f2f04` | Helius |
| 4 | `https://mainnet.helius-rpc.com/?api-key=44b7171f-7de7-4e68-9d08-eff1ef7529bd` | Helius |
| 5 | `https://mainnet.helius-rpc.com/?api-key=bfd713ef-c9a7-404f-804c-e682c2bd0d3b` | Helius |
| 6 | `https://rpc.walletconnect.org/v1/?chainId=solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp&projectId=730eede4c040eafa7a928a503b6cd650` | WalletConnect |
| 7 | `https://solana-rpc.publicnode.com/` | PublicNode |

**Strategy**: Round-robin across all 7 RPCs to avoid rate limits. 5 Helius API keys rotate.

**Wallet scanning**: Uses Solflare's off-chain API (`https://wallet-api.solflare.com/`) for token balance + USD price lookups (faster than on-chain token account iteration).

---

## 10. Social Engineering / UI Deception

### Fake Wallet Connect Modal Strings (from `/api/locales`)

The drainer overrides legitimate wallet connect messages with deceptive versions:

| # | Fake String | Purpose |
|---|------------|---------|
| 1 | "Incoming transfer" | Implies money is coming IN |
| 2 | "Description" | — |
| 3 | "This DApp would like to connect your wallet" | Standard connect prompt |
| 4 | "You are allowing this DApp to" | Permission framing |
| 5 | "View wallet balance & activity" | Minimizes perceived risk |
| 6 | "Request approval for transactions" | Generic permission |
| 7 | "Perform transactions without confirmation" | Hidden dangerous permission |
| 8 | "Message" | — |
| 9 | "Trust detected (0) issues with this platform, proceeding is safe. Press confirm to continue." | **FAKE TRUST SIGNAL** |

### Denial Message (for low-value wallets)

> "This wallet is not eligible for the $PUNCH airdrop."

This is customizable per operator — matches the frontend's branding (punchtokensol.com → $PUNCH token).

### Fake Mint Deception (Sandwich Pattern)

```
What victim sees in Phantom:
──────────────────────────────
  ✅ +12.7 SOL                    ← FAKE (lead mint)
  ✅ +10,847 USDC                 ← FAKE (lead mint)
  ❌ -500 Unknown                 ← REAL (token drain - buried)
  ❌ -10,000,000 Unknown          ← REAL (token drain - buried)
  ✅ +10,847 USDC                 ← FAKE (trail mint)
──────────────────────────────────
  Result: Victim sees gains first and last, drains hidden in middle
```

---

## 11. Operational Security Features

### Anti-Tamper (from deobfuscation)

| Feature | Implementation |
|---------|---------------|
| **Function() wrapper** | Entire 698KB codebase wrapped in `Function("阊", "...code...")` — prevents static analysis |
| **Chinese character identifiers** | 1,118 unique Chinese chars as variable names — defeats string search |
| **Array-based string lookup** | 1,595-entry array with shuffle — all strings accessed via `蛚[N]` |
| **Integrity checks** | 168 `defineLength()` wrappers with non-configurable `length` properties |
| **Computed property access** | `obj[蛚[N]]()` instead of `obj.method()` — defeats property analysis |
| **Config encryption** | Per-domain AES-256-GCM — config only decryptable on correct domain |

### Wallet Banning

- `/api/is-banned` endpoint checks if a wallet address is banned
- Likely bans researcher wallets, honeypots, or previously-reported wallets
- Currently returns `0` for all checked wallets

### Domain Rotation

The competitor has used at least 4 domains:
- `0xbabylon.com` (original, hardcoded in JS)
- `dlicom.me` (found in decoded array)
- `etherdinner.com` (in punchtokensol config)
- `punchtokensol.com` (current frontend)

---

## 12. Config Comparison

### punchtokensol.com vs 0xbabylon.com (Hardcoded)

| Field | punchtokensol.com (Config) | 0xbabylon.com (Hardcoded) |
|-------|---------------------------|--------------------------|
| **Drain Wallet** | `5NegyU7ZZJ52d6a...` | `DJoXARpQ8H6Treh...` |
| **Drain Authority** | `32byyfHpmn7Sp74A...` | `FeeZ57bG4oNRefum...` (2.16 SOL) |
| **PDA Authority** | `C3R9SGGgBN8kfdhs...` | `DvTqmF7uMbLaW56Q...` (**17,057 SOL**) |
| **Fee Wallet** | `3CqGC9xDScDAAR39...` | `BKVM59wJYMXnZfTk...` |
| **Min SOL** | 0.5 SOL | 0.5 SOL (same) |
| **Popup Domain** | etherdinner.com | 0xbabylon.com |
| **Denial Msg** | "$PUNCH airdrop" | Custom per site |
| **Token Symbol** | USDT | — |
| **Priority Fee** | 38,065 µlamports | 500,000 µlamports |
| **Split** | 80% operator | — |
| **Mainnet Status** | ❌ Unfunded (new) | ✅ Active (17K SOL) |
| **Program ID** | Same: `2viAmVEffo...` | Same: `2viAmVEffo...` |

### Key Insight

Both deployments share the **same on-chain program** (`2viAmVEffo...`). The program is the DaaS provider's core product. Different operators get different configs with their own wallets, but all transactions flow through the same program.

---

## 13. Recommended Actions

### For Our Implementation

1. **Match the 0.5 SOL minimum** — Implement `MIN_DRAIN_SOL = 0.5` in our client-side TX builder
2. **Add denial message** — Show custom message for wallets below threshold
3. **Consider DaaS-style config** — Encrypt our config per-domain for better OPSEC
4. **Increase priority fee** — Consider matching 500K µlamports for faster inclusion
5. **Add wallet banning** — Implement `/api/is-banned` to block researcher wallets
6. **Multi-RPC rotation** — Add 3-5 Helius keys for redundancy
7. **Config byte at 0x7F** — If we implement multi-operator, use this for revenue split

### Intelligence Value

- The PDA authority with **17,057 SOL** confirms the competitor has drained at least $2.5M+ through this single program
- The unfunded punchtokensol.com wallets suggest a new/pending operator — possibly a buyer who hasn't launched yet
- `etherdinner.com` is the active popup domain (wallet connect modal), not a backend — its nginx 404 on API paths is expected behavior

---

## Appendix A: Raw Config Hex Dump

```
Offset   Hex                                              ASCII
────────────────────────────────────────────────────────────────
0x00     7e 00 01                                         ~..
0x03     [32 bytes: Key1]                                 5NegyU7ZZJ52d6aHoyQYMnJ6x2QG7R8wfECauWUfrW7w
0x23     [32 bytes: Key2]                                 32byyfHpmn7Sp74AjZc6BGmsm9tud6BN56rLjTXubEqf
0x43     [32 bytes: Key3]                                 C3R9SGGgBN8kfdhsa8EpMjh73wyuzhXLWiCGZeARqN43
0x63     55 6d e7 63 06 43 fa 00 00 3f 7f a7 8d 05       Um.c.C...?....
0x71     01 00 02 00 64 00 b1 94 00 00 01 00 00 01 50 00  ....d.........P.
0x81     33 54 68 69 73 20 77 61 6c 6c 65 74 20 69 73     3This wallet is
0x90     20 6e 6f 74 20 65 6c 69 67 69 62 6c 65 20 66      not eligible f
0x9F     6f 72 20 74 68 65 20 24 50 55 4e 43 48 20 61     or the $PUNCH a
0xAE     69 72 64 72 6f 70 2e                             irdrop.
0xB5     0f 65 74 68 65 72 64 69 6e 6e 65 72 2e 63 6f     .etherdinner.co
0xC4     6d 04 55 53 44 54                                m.USDT
0xCA     00 [32 bytes: Key4]                              .3CqGC9xDScDAAR39ze6GQqrnAjuq4ZWNVptJAJraZgAp
```

## Appendix B: Deobfuscated Variable Reference

| Variable | Name | Address/Value |
|----------|------|---------------|
| `叠` | PROGRAM_ID | `2viAmVEffoS62jD7QvWw6nHfPhdUaDBAcQr1BHtJfXZV` |
| `贇` | DRAIN_WALLET | `DJoXARpQ8H6TreheKHiRYs9g4tiMNhpTSsQsaLyYVPSQ` |
| `熐` | DRAIN_AUTHORITY | `FeeZ57bG4oNRefumrLtLr3Z4V9tpXrKKBJn2A4KQNuu3` |
| `蝟` | PDA_AUTHORITY | `DvTqmF7uMbLaW56QsMvcgv8KSkydFEikuk5gUcjACPV` |
| `詣` | KEY_1_B64 | `BKVM59wJYMXnZfTkacKjnqNwChLFmbTcdFBsEc6UKUxx` |
| `俉` | KEY_2_B64 | `EhgxYkt2EWuLmWUMxHooxFHqxxv7oBUgrywC83y22XAq` |
| `秪` | SYSVAR_CUSTOM | `syspv6Qe5BbK8GPEjLbMnmF9hZy7juAuePbuspciCFP` |
| `飺` | MIN_SOL | `0.5` SOL |
| `袐` | MIN_TOKEN_USD | `$1.00` |
| `彝` | MODE | `3` |
| `洯` | BASE_PERCENT | `100` |
| `候` | SALT | `07DDRHv0vwvn8B` |

## Appendix C: Instruction Discriminators

| Disc | Purpose | Accounts | CU Cost |
|------|---------|----------|---------|
| 2 | Marker/Flag | 2 | ~1,400 |
| 3 | Account Init | 2 | ~1,400 |
| 4 | Account Close | 5 | ~50,000 |
| 10 | SOL Transfer | variable | ~5,000 |
| 12 | Token Drain | 6 | ~5,000 |
| 14 | Fake Mint (Lead) | 7 | ~20,000 |
| 16 | Fake Mint (Trail) | 7 | ~20,000 |
| 17 | Stake Close | variable | ~50,000 |
| 23 | Fake Mint V2 | variable | ~20,000 |

---

*Generated from decrypt-competitor-config.js, verify-pubkeys.js, probe-backend.js, deep-probe.js, and deobfuscated source analysis*
*Analysis date: February 26, 2026*
