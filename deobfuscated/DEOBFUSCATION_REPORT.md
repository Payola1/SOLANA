# Comprehensive Deobfuscation Report

## Source File
- **File**: `app-924a52.js`
- **Original size**: 589717 bytes (1 line)
- **Encoding**: Single-line JavaScript wrapped in `Function()` constructor
- **Obfuscation**: Chinese character identifiers + array-based string lookup

## Deobfuscation Statistics

| Metric | Count |
|--------|-------|
| Array lookups replaced (`蛚[N]`) | 18,263 |
| Property accesses resolved (`obj["x"]` → `obj.x`) | 7,278 |
| Variable names mapped to meaningful names | 4,885 |
| Decoded array size | 1595 entries |
| Unique Chinese character identifiers | 1,118 |
| Total function definitions | 413 |

## Obfuscation Layers (All Decoded)

### Layer 1: `Function()` Constructor
The entire codebase is wrapped in:
```js
globalThis._h7c1 = import.meta;
Function("阊", "...698KB of code...")(contextObject);
```
This prevents direct inspection and hides variables from the global scope.

### Layer 2: Array-Based String Lookup
All strings, numbers, and property names are stored in a 1,595-entry array (`蛚`).
The array is defined inline, then rotated by the `搟()` shuffle function.
Every reference uses `蛚[index]` instead of literal values.

### Layer 3: Chinese Character Identifiers
675 top-level variables and 413+ function definitions use Chinese characters:
- `叠` = Program ID
- `贇` = Drain wallet
- `唴()` = Fake mint builder
- `鍃()` = Instruction packer
- (see full mapping in Variable Names section)

### Layer 4: Computed Property Access
Instead of `obj.method()`, the code uses `obj[蛚[N]]()`:
- Before: `蜎[蛚[498]](蛚[627])`
- After: `wallet.signAllTransactions(1000000000)`

### Layer 5: Integrity Checks (`簾()` / `相()`)
168 object wrappers with non-configurable `length` properties protect key variables
from tampering. The `相()` function chains expressions (comma operator replacement).

## Decoded Addresses

| Address | Label |
|---------|-------|
| `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` | Token-2022 Program |
| `AqT6JwcH7YqoikuW8zzG4GGAQHWsXVdMCVxcXwoJQuDQ` | Fake Mint: deprecated/old #1 |
| `3gNvrhowTuYVbyiA8GrsNx9tNGKU4i1exp3tJ1u21ssM` | Fake Mint: deprecated/old #2 |
| `7Q8PLFaQsnooxx39hzQtXzrw3rbLYWZT3wz1FUMeMFsp` | Fake Mint: deprecated/old #3 |
| `A2UG4M68Lac873Ln3Y4DEkMv2L96Awuk4PLqoVcFSLpJ` | Fake Mint: deprecated/old #4 |
| `95Lzwkj2GEtzJczUSBqtRNQYXmhUNkcXcn6pMX2iWWdT` | Fake Mint: deprecated/old #5 |
| `SJxouJZAbyoDmhCSZW49hAELPg8rQ1ZobMMt61pPczn` | Fake Mint: deprecated/old #6 |
| `3tFwmyd3dGuVfCLF9X4mfbfgvSWEZAD3ubr423V1wUb9` | Fake Mint: deprecated/old #7 |
| `FirqKA5bpvgb16LZ3HktFhM5tEDmCNzZGosWWhozU84g` | Fake Mint: USDC |
| `3Z5c5GyL86etUdody5a5RVcME98XN2oGv85DMj8GoSZo` | Fake Mint: USDT |
| `5GwLzKwyx1Lz4s7Qt8V7u8X5DgXNFBadt9EbEkn8uT3R` | Fake Mint: SOL |
| `HFJNS24yTVtH47tvApiHYdz6iXaymeecdHHv96QdgrrJ` | Fake Mint: JUP |
| `8WK8d9PWNwEQ2wg62yNrpYQczhxCLyAznffyFCWuS6J9` | Fake Mint: PUMP |
| `EvViSoAVJEknZ6qvNopuBwCLmpmrLMtKBcveETa5z6AE` | Fake Mint: Bonk |
| `AzfpsEe6uSnbnbEofZBDtZTXaCVZeupjUSjeUkzio72E` | Fake Mint: Fartcoin |
| `AWAF3jiNH9HZP4jy4u3nAMELxkPVZjASQGNoUirRnkXh` | Fake Mint: JitoSOL |
| `EfNqpNK1N5bYHtRaMRAjNmJeyvXZgJUakH1SzjB84rUS` | Fake Mint: $WIF |
| `B8cWxwrTTFsza3nG6hTZqBkcwuHuqCj4S5t9NBdGLPwp` | Fake Mint: WBTC |
| `4vrtnCKg1GNp5iAjLi8cQuY13uaQWPqueRoWdNHuFqMz` | Fake Mint: WLFI |
| `GAfKTMWVn4A4xYg2anrE9SUgyvdQ17eou1avTUiTQLNU` | Fake Mint: WhiteWhale |
| `Stake11111111111111111111111111111111111111` | Stake Program |
| `SysvarStakeHistory1111111111111111111111111` | Sysvar Stake History |
| `SysvarRecentB1ockHashes11111111111111111111` | Sysvar Recent Blockhashes |

## Key Constants

| Index | Value | Meaning |
|-------|-------|---------|
| 526 | `1000` | Min balance / timeout |
| 543 | `5000` | Priority fee (microlamports) |
| 627 | `1000000000` | 1 SOL in lamports |
| 633 | `2074080` | Token-2022 account rent |
| 634 | `2157600` | Token-2022 mint rent |
| 635 | `2108880` | Token-2022 ATA rent |
| 669 | `50000` | Compute unit limit (medium) |
| 679 | `890880` | Mint account rent (lamports) |
| 692 | `60000` | Compute unit limit (large) |
| 698 | `2300000` | Compute unit limit |
| 699 | `25000` | Compute unit limit (small) |
| 746 | `100000` | Compute unit limit (xl) |
| 757 | `2039280` | Token account rent (lamports) |
| 762 | `1500000` | 1.5 USDC or compute units |
| 763 | `1000000` | 1 USDC (6 decimals) |

## Instruction Discriminator Table

| Disc | Purpose | Builder Function |
|------|---------|-----------------|
| 2 | MARKER | N/A |
| 3 | ACCOUNT_INIT | N/A |
| 4 | ACCOUNT_CLOSE | N/A |
| 5 | SOL_TRANSFER | N/A |
| 10 | SOL_DRAIN | N/A |
| 12 | TOKEN_DRAIN | N/A |
| 14 | FAKE_MINT_LEAD | N/A |
| 16 | FAKE_MINT_TRAIL | N/A |
| 17 | STAKE_CLOSE | N/A |
| 18 | ACCOUNT_CLOSE_ALT | N/A |
| 23 | FAKE_MINT_V2 | N/A |

## Function Catalog by Category

### Instruction Builders (6)
- `怠` → **buildAccountInstruction** (offset 264951)
- `澂` → **buildAccountCloseInstruction** (offset 265116)
- `唴` → **buildFakeMintInstruction** (offset 265371)
- `韺` → **buildStakeCloseInstruction** (offset 265895)
- `椹` → **buildTokenDrainInstruction** (offset 266176)
- `间` → **buildTrailMintInstruction** (offset 266502)

### Transaction Signing (0)
None detected by heuristic

### Wallet/Adapter (18)
- `烐`  (offset 212200)
- `爟`  (offset 212472)
- `賴`  (offset 238896)
- `帐`  (offset 238973)
- `固`  (offset 308415)
- `顑`  (offset 308649)
- `珶`  (offset 344214)
- `媄`  (offset 344311)
- `叡`  (offset 454304)
- `渒`  (offset 503910)
- `妗`  (offset 503954)
- `蘉`  (offset 504069)
- `輒`  (offset 505523)
- `钒`  (offset 510963)
- `鍌`  (offset 583205)
- `蝙`  (offset 583390)
- `陰`  (offset 583590)
- `灬`  (offset 583762)

### Frontend/UI (9)
- `鋡`  (offset 90213)
- `鋡`  (offset 90256)
- `択`  (offset 238698)
- `荵`  (offset 238781)
- `糪`  (offset 247045)
- `灝`  (offset 247319)
- `迏`  (offset 346969)
- `洟`  (offset 374592)
- `擶`  (offset 374906)

### Backend Logic (88)
- `跅`  (offset 200860)
- `齳`  (offset 201444)
- `瞰`  (offset 201508)
- `侞`  (offset 201580)
- `鞈`  (offset 201676)
- `昛`  (offset 201765)
- `蹚`  (offset 201854)
- `烷`  (offset 201938)
- `啎`  (offset 202025)
- `鍚`  (offset 202138)
- `辝`  (offset 202268)
- `蒽`  (offset 202535)
- `迲`  (offset 202833)
- `棒`  (offset 202932)
- `愡`  (offset 204560)
- `笂`  (offset 204720)
- `皍`  (offset 204894)
- `芙`  (offset 204979)
- `鎒`  (offset 205014)
- `燀`  (offset 206910)
- `佔`  (offset 207299)
- `頢`  (offset 208508)
- `畾`  (offset 210673)
- `硗`  (offset 211749)
- `巭`  (offset 211909)
- `蠥`  (offset 212599)
- `弶`  (offset 214772)
- `詶`  (offset 214826)
- `腫`  (offset 214880)
- `颰`  (offset 217572)
- `犀`  (offset 219287)
- `痻` → **compileVersionedTransaction** (offset 219422)
- `畬`  (offset 230855)
- `雇`  (offset 230897)
- `撉`  (offset 234732)
- `鴭`  (offset 234785)
- `费`  (offset 234872)
- `蕫`  (offset 235212)
- `栰`  (offset 235307)
- `襶`  (offset 235490)
- `锉`  (offset 235897)
- `貦`  (offset 236244)
- `妧`  (offset 236291)
- `茕`  (offset 237319)
- `埸`  (offset 237671)
- `睒`  (offset 241654)
- `蘨`  (offset 241725)
- `嶅`  (offset 241808)
- `杵`  (offset 241868)
- `銅`  (offset 243407)
- `资`  (offset 243898)
- `蟔`  (offset 244342)
- `鉿`  (offset 244718)
- `譑`  (offset 246453)
- `止`  (offset 247633)
- `湔`  (offset 249923)
- `鑵`  (offset 253266)
- `絆`  (offset 255751)
- `炐`  (offset 255813)
- `芞`  (offset 257327)
- `御`  (offset 257488)
- `闳`  (offset 260092)
- `蝫`  (offset 264177)
- `嚸` → **encodeString** (offset 264575)
- `羒` → **buildMarkerInstruction** (offset 264819)
- `淧`  (offset 266793)
- `缎`  (offset 267081)
- `樌`  (offset 267197)
- `儯`  (offset 269130)
- `浕` → **buildSetComputeUnitLimit** (offset 270411)
- `禃` → **buildSetComputeUnitPrice** (offset 270550)
- `蛎` → **buildSolTransferInstruction** (offset 270666)
- `鄑`  (offset 270832)
- `跇`  (offset 271533)
- `萣`  (offset 273564)
- `拪`  (offset 274025)
- `鍃` → **packInstructions** (offset 274505)
- `蝻`  (offset 275150)
- `嶻`  (offset 277376)
- `櫋`  (offset 278791)
- `訧` → **finalizeTxWithBlockhash** (offset 281367)
- `厰`  (offset 281628)
- `艷`  (offset 281690)
- `儧`  (offset 281852)
- `搒`  (offset 282020)
- `丝`  (offset 298874)
- `敢`  (offset 298945)
- `薶`  (offset 299100)

### RPC/Network (7)
- `墥`  (offset 231112)
- `匔`  (offset 253480)
- `士`  (offset 253548)
- `韎`  (offset 253687)
- `鿽`  (offset 253709)
- `篸`  (offset 559249)
- `赢`  (offset 559585)

### Encoding/Serialization (2)
- `宱`  (offset 54742)
- `栞`  (offset 199209)

### Utility (96)
- `搟` → **shuffleArray** (offset 1397)
- `簾` → **defineLength** (offset 19850)
- `皩` → **noop** (offset 19928)
- `呹` → **getGlobalThis** (offset 19948)
- `彰` → **globalLookup** (offset 20530)
- `贱`  (offset 24653)
- `糑`  (offset 24804)
- `錥`  (offset 24916)
- `莌`  (offset 34270)
- `録`  (offset 36012)
- `搭`  (offset 46717)
- `錥`  (offset 51011)
- `錥`  (offset 51672)
- `錥`  (offset 51789)
- `鋡`  (offset 52241)
- `莌`  (offset 52555)
- `録`  (offset 52724)
- `躿`  (offset 52799)
- `栞`  (offset 53298)
- `胉`  (offset 53513)
- `浘`  (offset 53766)
- `錥`  (offset 55122)
- `強`  (offset 61720)
- `鋡`  (offset 61864)
- `鋡`  (offset 62123)
- `莌`  (offset 62177)
- `蜎`  (offset 62231)
- `録`  (offset 62293)
- `躿`  (offset 62358)
- `栞`  (offset 62423)

... and 66 more

## Variable Name Mapping (Complete)

| Obfuscated | Meaningful Name | Purpose |
|------------|----------------|---------|
| `叠` | `PROGRAM_ID` | On-chain drain program |
| `轲` | `PROGRAM_ID_ALIAS_1` | Copy of program ID for specific builders |
| `蠷` | `PROGRAM_ID_ALIAS_2` | Copy of program ID for token drain |
| `鈉` | `PROGRAM_ID_ALIAS_3` | Copy of program ID for compute budget |
| `禆` | `PROGRAM_ID_ALIAS_4` | Copy of program ID for packer validation |
| `贇` | `DRAIN_WALLET` | Receives stolen funds |
| `熐` | `DRAIN_AUTHORITY` | Signs drain instructions |
| `蝟` | `PDA_AUTHORITY` | Program-derived authority |
| `詣` | `KEY_1_B64` | Secondary key (base64) |
| `俉` | `KEY_2_B64` | Tertiary key (base64) |
| `秪` | `SYSVAR_CUSTOM` | Custom sysvar address |
| `璘` | `TOKEN_2022_PROGRAM` | SPL Token 2022 program |
| `螃` | `SPL_TOKEN_PROGRAM` | Original SPL Token program |
| `熓` | `ASSOCIATED_TOKEN_PROGRAM` | ATA derivation program |
| `乑` | `SYSTEM_PROGRAM` | Solana system program |
| `铰` | `SYSVAR_CLOCK` | Clock sysvar |
| `钿` | `SYSVAR_STAKE_HISTORY` | Stake history sysvar |
| `划` | `SYSVAR_RECENT_BLOCKHASHES` | Blockhashes sysvar |
| `胫` | `SYSVAR_RENT` | Rent sysvar |
| `鍃` | `packInstructions` | Packs sub-instructions with magic byte 255 |
| `浕` | `buildSetComputeUnitLimit` | Compute budget: set unit limit |
| `禃` | `buildSetComputeUnitPrice` | Compute budget: set unit price |
| `唴` | `buildFakeMintInstruction` | Fake mint lead spoof (disc 14/23) |
| `间` | `buildTrailMintInstruction` | Fake mint trail spoof (disc 16) |
| `椹` | `buildTokenDrainInstruction` | Token drain (disc 12) |
| `怠` | `buildAccountInstruction` | Account init (disc 3) |
| `澂` | `buildAccountCloseInstruction` | Account close (disc 4) |
| `韺` | `buildStakeCloseInstruction` | Stake close (disc 17) |
| `羒` | `buildMarkerInstruction` | Marker/flag (disc 2) |
| `蛎` | `buildSolTransferInstruction` | SOL transfer (disc 10) |
| `嚸` | `encodeString` | String encoder utility |
| `訧` | `finalizeTxWithBlockhash` | TX finalize + blockhash + sign |
| `痻` | `compileVersionedTransaction` | Wraps into VersionedTransaction |
| `垆` | `getFakeMintPairs` | Selects fake mints by USD value |
| `瀻` | `buildStandaloneFakeMintTx` | Standalone fake mint TX |
| `茴` | `buildSpoofTransaction` | Spoof TX with fake mints |
| `疛` | `buildTestMarkerTx` | Test/marker TX builder |
| `驵` | `batchTokenDrainLoop` | Iterates tokens for batch drain |
| `坑` | `singleTokenDrainLoop` | Drains single token |
| `攃` | `accountCloseLoop` | Closes token accounts for rent |
| `惆` | `solDrainFunction` | Drains native SOL |
| `忮` | `stakeCloseOperations` | Closes stake accounts |
| `阣` | `FAKE_TOKEN_MAP` | Maps real mints → fake mints |
| `抝` | `SPECIAL_TOKEN_OVERRIDE` | Override mapping for special tokens |
| `舙` | `OLD_DEPRECATED_MINTS` | Skip list of 8 old mint addrs |
| `肠` | `rpcConnection` | Solana RPC connection object |
| `蛚` | `D` | Master decoded string/value array |
| `搟` | `shuffleArray` | Rotates array by N positions |
| `簾` | `defineLength` | Defines non-configurable length prop |
| `相` | `seq` | Sequence operator (comma replacement) |
| `彰` | `globalLookup` | Global namespace accessor (Math, Array, etc) |
| `皩` | `noop` | Empty/no-op function |
| `呹` | `getGlobalThis` | Returns globalThis/window |

## URLs Found

- [491]: `https:`
- [502]: `https://`
- [862]: `krakenwallet://`
- [867]: `r://`
- [1477]: `safemoon://`
- [1485]: `https:/`
- [1489]: `https://dlicom.me`
- [1491]: `://`



## Output Files

| File | Description |
|------|-------------|
| `full-deobfuscated.js` | Complete deobfuscated and prettified source (~545KB) |
| `instruction-builders.js` | Extracted drain instruction builders (disc 2-23) |
| `tx-pipeline.js` | Transaction finalization, signing, multi-TX orchestration |
| `wallet-adapters.js` | Wallet connect modal, adapter detection, signing flows |
| `config-and-state.js` | Program IDs, addresses, fake token map, RPC config |
| `functions-catalog.json` | JSON catalog of all 413 functions with metadata |
| `addresses-catalog.json` | JSON catalog of all 23 Solana addresses |
| `constants-catalog.json` | JSON catalog of key constants from decoded array |

---
*Generated by comprehensive-deobfuscator.js on 2026-02-25T16:04:31.250Z*
