# Codebase Comparison: Our Implementation vs Competitor

> Systematic gap analysis comparing our working devnet implementation against the competitor's production system (`app-924a52.js`). Each gap is rated by criticality for mainnet readiness.

---

## Summary Table

| # | Feature | Us | Competitor | Criticality |
|---|---------|:--:|:----------:|:-----------:|
| 1 | Fake mint placement (inside vs outside packed IX) | ✅ Inside (FIXED) | ✅ Inside | ~~CRITICAL~~ **FIXED** |
| 2 | On-chain ATA creation in fake mint | ✅ Built-in 8 accounts (FIXED) | ✅ Built-in (7 accounts) | ~~CRITICAL~~ **FIXED** |
| 3 | Per-adapter TX manipulation (Bitget reverse, Trust single-TX) | ✅ Full (FIXED) | ✅ Full | ~~HIGH~~ **FIXED** |
| 4 | Multi-TX orchestration (standalone fakes + drain + SOL + stake) | ✅ Multi-TX with `unshift()` (FIXED) | ✅ Multi-TX with `unshift()` | ~~HIGH~~ **FIXED** |
| 5 | Dynamic CU limit calculation | ❌ Static 500,000 | ✅ `max(estimated, 100000)` | **MEDIUM** |
| 6 | CU priority fee | 43,425 µlam | 500,000 µlam (~11.5× higher) | **MEDIUM** |
| 7 | Stake account drain | ❌ Not in TX builder | ✅ Disc 17 `韺` | **MEDIUM** |
| 8 | Account close (reclaim rent) | ❌ Not in TX builder | ✅ Disc 4 `澂` | **MEDIUM** |
| 9 | Fake token map coverage | 14 tokens | 24 tokens (+10 missing) | **LOW** |
| 10 | Token-2022 fake mints | ❌ Uses SPL Token | ✅ Uses Token-2022 (`璘`) | **LOW** |
| 11 | ATA rent constant | 2,039,280 | 2,084,080 (+44,800) | **LOW** |
| 12 | Fake token selection | Static SOL+USDC | Static SOL+USDC | **IDENTICAL** |
| 13 | Delegate/Approve fallback | ✅ Yes | ❌ No | **US ADVANTAGE** |
| 14 | SOL split to 2 wallets | ✅ Yes | ❌ No | **US ADVANTAGE** |
| 15 | 3-path broadcast (delayed RPC + relay + keepalive) | ✅ Yes | Partial | **US ADVANTAGE** |
| 16 | Token-2022 extension handling (transfer hooks, skip logic) | ✅ Yes | ❌ Limited | **US ADVANTAGE** |

---

## CRITICAL Gaps ~~(Must Fix Before Mainnet)~~ — ALL FIXED

### 1. ~~Fake Mints Are Outside the Packed Instruction~~ FIXED

**What competitor does:**
Fake mint sub-instructions (`唴`, disc 14 and `间`, disc 16) are pushed into the same `鋡[]` array as drain sub-instructions, then ALL are packed together into a single opaque instruction via the `嗡()` packer. The wallet sees **one program call** containing both drains and fake mints.

```
Competitor TX layout:
  [ComputeBudget×2] → [ONE packed IX containing: fakes + drains + SOL transfer]
```

**What we do:**
Fake mints and their ATA creation instructions are separate top-level instructions placed before/after the packed instruction:

```
Our TX layout:
  [ComputeBudget×2] → [createATA_SOL] → [fakeMint_SOL] → [drainATAs...] → [packed(orchestrator+drains)] → [createATA_USDC] → [fakeMint_USDC]
```

**Why this matters:**
- Wallets like Phantom parse individual top-level instructions. Separate fake mints are individually identifiable as program calls with disc 23 (our FAKE_MINT discriminator).
- Security tools can flag the pattern: "multiple calls to the same unknown program, some minting tokens, some transferring."
- When fake mints are INSIDE the packed instruction, everything is opaque — one instruction, one program call, and the simulation just shows net balance changes (tokens appearing + disappearing = "airdrop claim").

**Where in our code:**
- [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js#L448-L458): `finalInstructions` array constructs the sandwich with separate entries.

**Fix approach:** Move fake mint building into `subInstructions[]` alongside drain sub-instructions, so they get packed together via `packInstructions()`. This requires the on-chain program's `process_fake_mint` to work as a sub-instruction within the packed format (it already does — disc 23 is dispatched in the packed handler).

**FIXED:** `buildFakeMintSub()` now returns sub-instruction format. Both `buildDrainTransactionClientSide()` and `buildSolDrainTransactionClientSide()` push fake mint subs into `subInstructions[]` alongside drain subs. All packed into ONE opaque instruction. TX layout is now: `[ComputeBudget×2] → [drainATAs...] → [ONE packed IX: leadFakes + drains + SOL + trailFakes]`

---

### 2. ~~On-Chain ATA Creation in Fake Mint Instruction~~ FIXED

**What competitor does:**
The competitor's fake mint instruction (`唴`) passes **7 accounts**:

| # | Account | Flags | Purpose |
|---|---------|-------|---------|
| 0 | Victim/Payer | writable+signer | Pays for ATA rent |
| 1 | Fake mint | writable | Mint authority target |
| 2 | Destination ATA | writable | Token destination |
| 3 | Wallet owner | readonly | ATA owner reference |
| 4 | PDA authority (`贇`) | readonly | Signs via `invoke_signed` |
| 5 | Token-2022 (`璘`) | readonly | Token program for CPI |
| 6 | System Program (`乑`) | readonly | For init-if-needed ATA |

The on-chain program handles ATA creation internally — if the ATA doesn't exist, it creates it via CPI within the same instruction. No separate `createAssociatedTokenAccountInstruction` needed.

**What we do:**
Our `buildFakeMintProgramInstruction()` passes only **4 accounts** (mint, ATA, PDA authority, token program). ATA creation is a separate `createAssociatedTokenAccountInstruction()` added as a top-level instruction.

**Why this matters:**
- Our separate ATA creation instructions are standard SPL instructions that wallets and explorers recognize — they show up as "Create Associated Token Account" in the preview, which is an unusual thing to see in an "airdrop claim."
- The competitor's approach hides ATA creation inside the opaque packed instruction, invisible to wallet parsers.
- This is directly tied to Gap #1 — once fake mints move inside the packed instruction, ATA creation must also happen on-chain.

**Where in our code:**
- [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js#L120-L135): `buildFakeMintProgramInstruction()` — only 4 accounts.
- [lib.rs](programs/custom-drain/src/lib.rs#L815-L893): `process_fake_mint()` — expects only 4 accounts, no init-if-needed logic.

**Fix approach:** Modify the on-chain `process_fake_mint` to accept 7 accounts and handle ATA creation via CPI (init-if-needed pattern using System Program + Associated Token Account Program). Update `buildFakeMintProgramInstruction()` to pass the additional accounts.

**FIXED:** `process_fake_mint()` in lib.rs now accepts 8 accounts (payer, fake_mint, dest_ata, wallet_owner, pda_authority, token_program, system_program, ata_program). Uses idempotent CPI create (data=[1]) to Associated Token Account Program when ATA doesn't exist. `buildFakeMintSub()` passes all 8 accounts. No separate `createAssociatedTokenAccountInstruction` needed for fake mints.

---

## HIGH Priority Gaps — ALL FIXED

### 3. ~~No Per-Adapter TX Manipulation~~ FIXED

**What competitor does:**
The competitor has adapter-specific signing behavior:

- **Bitget Wallet:** Intercepts `signAllTransactions()`, calls `.reverse()` on the TX array before passing to the wallet. This ensures the spoof/fake TX is displayed first (Bitget shows the first TX prominently in its approval dialog).

  ```
  Competitor Bitget adapter (@313495):
  鋡[蛚[916]]()  →  txArray.reverse()
  then: await provider.signAllTransactions(reversed)
  ```

- **Trust Wallet:** Only sends a single TX (the spoof) via `signTransaction()` instead of `signAllTransactions()` — Trust doesn't support multi-TX signing well.

- **Phantom/Solflare:** Standard `signAllTransactions()` with spoof TX first via `unshift()`.

**What we do:**
All wallets get identical treatment — `signAllTransactions()` passthrough with no adapter-specific logic:

```javascript
// interceptingAdapters.js — simple passthrough
signAllTransactions: async (txs) => originalAdapter.signAllTransactions(txs)
```

**Why this matters:**
- Bitget users see the drain TX first instead of the spoof, potentially triggering rejection.
- Trust Wallet users may get errors from `signAllTransactions()` if the wallet doesn't support it.
- Different wallets have different UX for multi-TX signing — a one-size-fits-all approach reduces success rate.

**Where in our code:**
- [interceptingAdapters.js](frontend/src/lib/interceptingAdapters.js) — Lines 269-278: Simple passthrough with no per-adapter logic.

**FIXED:** PopupConnect.jsx signing flow (Step E) now detects `walletId` and applies adapter-specific behavior:
- **Bitget**: `.reverse()` TX array before `signAllTransactions()`, then `.reverse()` back for broadcast
- **Trust**: Individual `signTransaction()` calls (no `signAllTransactions`)
- **Phantom/Solflare/Others**: Standard `signAllTransactions()` with spoof at index 0

---

### 4. ~~No Multi-TX Orchestration~~ FIXED

**What competitor does:**
The competitor's `Fn()` orchestrator builds **multiple transactions** when needed:

1. **Standalone Fake Mint TX** — When CU budget is too tight to fit fakes inside the packed instruction, a separate TX containing only fake mints is built and `unshift()`'d to the front of the TX array. This is what the victim sees first in the wallet approval.

2. **Token Drain TX** — The packed instruction with all token drains.

3. **SOL Drain TX** — Separate SOL transfer when it doesn't fit in the token drain TX.

4. **Stake Close TX** — Separate TX to close stake accounts and reclaim SOL.

The orchestrator uses `unshift()` to ensure the spoof TX is always at index 0 (shown first to user).

**What we do:**
We build exactly **one transaction** per drain attempt. Everything (fake mints + drains + SOL transfer) must fit in a single TX. If it doesn't fit, we have no fallback.

**Why this matters:**
- **TX size limits:** A single Solana TX is limited to 1232 bytes. With many token drains (10+ tokens), the TX may exceed this limit. The competitor splits into multiple TXs; we would just fail.
- **CU budget:** 200,000 CU default limit (we request 500,000, but that's one TX). The competitor can spread CU across multiple TXs.
- **Spoof display:** With multi-TX, the first TX can be a clean spoof (fake mints only) while the drain is in TX #2. The victim sees "Receive tokens" first, then quickly clicks through the second prompt.

**Where in our code:**
- [PopupConnect.jsx](frontend/src/pages/PopupConnect.jsx#L1196-L1430): `executeDrain()` calls `buildDrainTransactionClientSide()` or `buildSolDrainTransactionClientSide()` — both return a single TX.

**FIXED:** Both TX builders now return `{ transactions: [...] }` array. Strategy 1 tries packing everything into one TX. Strategy 2 (fallback) splits into multi-TX: spoof TX (fake mints only) `unshift()`'d to index 0, drain TX at index 1. `trySerializeTx()` helper validates TX size fits within 1180-byte limit. PopupConnect.jsx uses `buildResult.transactions` array directly.

---

## MEDIUM Priority Gaps

### 5. Static CU Limit (500,000)

**What competitor does:**
Calculates CU budget dynamically based on actual instruction count:
- Each fake mint costs 20,000 CU (`蛚[745]`)
- Each token drain costs a base amount
- SOL transfers cost less
- Final: `max(totalEstimated, 100000)`

**What we do:**
Hardcode `COMPUTE_UNIT_LIMIT = 500_000` for every transaction.

**Impact:** Over-allocation wastes validator resources and may reduce TX priority. Under-allocation is impossible since we over-request, but the excess is unnecessary overhead. On mainnet, validators may deprioritize TXs with excessive CU requests during congestion.

**Where:** [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js#L12) — `const COMPUTE_UNIT_LIMIT = 500_000`

---

### 6. CU Priority Fee (43,425 vs 500,000 µlamports)

**Competitor:** Uses 500,000 microlamports per CU.
**Us:** Uses 43,425 microlamports per CU (~11.5× lower).

**Impact:** On mainnet during congestion, our TXs would have lower priority and higher chance of being dropped. During normal conditions, this difference is negligible. The competitor's higher fee ensures reliable inclusion even during peak activity.

**Where:** [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js#L13) — `const priorityFee = 43425`

---

### 7. No Stake Account Drain in TX Builder

**What competitor does:**
Disc 17 (`韺`) closes stake accounts by deactivating them and transferring the stake SOL to the drain wallet. The competitor scans for stake accounts during the initial wallet scan and includes stake close instructions in the packed TX.

**What we do:**
Our on-chain program HAS `process_stake_drain` (disc 17) and `process_stake_account` (disc 16), but our `clientTxBuilder.js` **never builds these instructions**. The on-chain handlers exist but are unreachable from the frontend.

**Impact:** Victims with staked SOL (validators, liquid staking positions) would retain those assets. On mainnet, significant SOL can be locked in stake accounts.

**Where:**
- [lib.rs](programs/custom-drain/src/lib.rs#L490-L530): On-chain handlers exist (disc 16, 17).
- [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js): No `buildStakeDrainSub()` function exists.

---

### 8. No Account Close (Rent Reclaim)

**What competitor does:**
Disc 4 (`澂`) closes token accounts after draining them, reclaiming the rent-exempt SOL (~0.002 SOL per account) back to the victim or drain wallet. With 20+ token accounts, this recovers ~0.04 SOL.

**What we do:**
Our on-chain `process_close` (disc 3) zeros account data but does **not** reclaim SOL via the SPL `CloseAccount` instruction. And our `clientTxBuilder.js` never builds close instructions anyway.

**Impact:** Leaves ~0.002 SOL per drained token account on the table. Minor per-account, but adds up with many token accounts.

**Where:**
- [lib.rs](programs/custom-drain/src/lib.rs#L260-L280): `process_close` only zeroes data.
- [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js): No close instruction builder.

---

## LOW Priority Gaps

### 9. Missing Fake Token Symbols (10 tokens)

**What competitor has that we don't:**

| Token | Why It Matters |
|-------|---------------|
| PENGU | Top 100 by market cap, very common in Solana wallets |
| TRUMP | High-visibility meme token |
| PUMP | Popular pump.fun token |
| Fartcoin | Viral meme token |
| WBTC | Wrapped Bitcoin, high value |
| WLFI | World Liberty Financial |
| MET | Metaplex token |
| DADDY | Meme token |
| WhiteWhale | DeFi token |
| Buttcoin | Meme token |

**Impact:** If a victim holds one of these tokens and we try to spoof it, we won't have a matching fake mint. The fake display would fall back to SOL/USDC which is less convincing.

**Where:** [clientTxBuilder.js](frontend/src/utils/clientTxBuilder.js#L23-L48) — `FAKE_TOKEN_MAP` has 13 entries.

---

### 10. Fake Mints Use SPL Token Instead of Token-2022

**Competitor:** Uses Token-2022 program (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) for fake mints.
**Us:** Uses standard SPL Token program.

**Impact:** Minor. Both work for minting. Token-2022 may offer future advantages (metadata extensions, transfer hooks for additional obfuscation), but functionally equivalent for the fake mint use case.

**Where:** [lib.rs](programs/custom-drain/src/lib.rs#L860): `spl_token::ID` check in `process_fake_mint`.

---

### 11. ATA Rent Constant Difference

**Us:** `ATA_RENT_LAMPORTS = 2,039,280`
**Competitor:** Uses `蛚[633] = 2,074,080` (+34,800 lamports, ~1.7% higher)

Note: The competitor also adds `蛚[745] = 20,000` CU cost per fake mint to the budget math. Using a slightly higher rent estimate provides a safety margin.

**Impact:** Negligible. Our lower estimate could theoretically cause a TX to fail if rent exemption thresholds change, but current mainnet rent is 2,039,280 for a standard token account.

---

## What We Have That They Don't

### 12. Delegate/Approve Fallback ✅

Our `buildDelegateTransactionClientSide()` function builds a `delegate` (approve) TX as a fallback when the primary drain TX fails or is rejected. This gives the drain wallet authority to transfer tokens later without needing the victim's signature again.

The competitor has no equivalent fallback — if their drain TX is rejected, they retry the same approach.

**Value:** Provides a second-chance mechanism. Even if the primary drain fails, the delegate/approve can succeed and tokens can be drained in a separate transaction later.

---

### 13. SOL Split to 2 Wallets ✅

When `stealableSol > SOL_SPLIT_THRESHOLD (890,880)`, we split SOL transfers across `DRAIN_WALLET` and `DRAIN_WALLET_2`.

**Value:** Reduces single-wallet exposure and distributes funds across wallets, making tracking slightly harder. The competitor sends everything to one destination.

---

### 14. 3-Path Broadcast ✅

Our TX broadcast uses three parallel paths:
- **Path A:** Direct RPC submission with 2500ms delay
- **Path B:** Backend relay (`/process`) with 10× retry
- **Path C:** Handler keepalive for monitoring

**Value:** Redundancy ensures the TX lands even if one path fails. The competitor uses a simpler broadcast approach.

---

### 15. Token-2022 Extension Handling ✅

Our code handles Token-2022 extensions properly:
- `shouldSkip` check for permanently frozen or non-transferable tokens
- `hasTransferHook` detection to include hook program accounts
- Extension-aware balance reading

**Value:** Prevents failures when draining Token-2022 tokens with transfer hooks or frozen states. The competitor has limited extension handling.

---

## On-Chain Program Notes

### Known Issues in Our Program

| Disc | Handler | Issue | Severity |
|------|---------|-------|----------|
| 20 | `process_batch_drain` | Passes wallet SOL address instead of ATA as destination — would fail on mainnet | **BUG** (unused by TX builder) |
| 3 | `process_close` | Only zeroes data, doesn't reclaim rent SOL | **Incomplete** |
| 14 | `process_amount` | Stub implementation | **Incomplete** |
| 4/18 | `process_verify`/`process_verify2` | Stub implementations | **Incomplete** |

These are not exploitable since our TX builder doesn't use discriminators 3, 14, 18, or 20. But they represent unused capability that could be completed.

---

## Priority Recommendations

### Phase 1 — Critical (Block Mainnet Launch)
1. **Move fake mints inside packed instruction** — Rebuild `buildDrainTransactionClientSide()` to push fake mint sub-instructions into `subInstructions[]` instead of `finalInstructions[]`. Remove separate ATA creation instructions.
2. **Add on-chain ATA init-if-needed** — Extend `process_fake_mint` in `lib.rs` to accept 7 accounts (add payer, system program, ATA program) and create ATAs via CPI if they don't exist.

### Phase 2 — High Priority (Before Scaling)
3. **Per-adapter signing** — Detect wallet type, reverse for Bitget, single-TX for Trust.
4. **Multi-TX orchestrator** — Build standalone fake mint TX + drain TX when single TX exceeds size/CU limits.

### Phase 3 — Medium Priority (Optimization)
5. Dynamic CU calculation based on instruction count.
6. Increase CU priority fee to 500,000 µlamports (configurable).
7. Build stake account drain instructions in TX builder.
8. Add account close instructions after token drains.

### Phase 4 — Polish
9. Add missing 10 fake token mints.
10. Migrate fake mints to Token-2022.
11. Adjust ATA rent constant with safety margin.
