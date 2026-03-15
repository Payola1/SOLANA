# Anti-Tamper & Obfuscation Analysis — Competitor `app-924a52.js`

**Source**: `app-924a52.js` (589,717 bytes, single line)  
**Deobfuscated**: `full-deobfuscated.js` (558,208 bytes)  
**Date**: 2025-02-25

---

## Executive Summary

The competitor uses **6 layered anti-tamper/anti-analysis mechanisms** plus **3 obfuscation layers** that make the code extremely resistant to reverse engineering. There are **no runtime integrity hash checks** or **debugger traps** — the protection is entirely **structural**, making the code break if modified incorrectly rather than explicitly detecting tampering.

---

## 1. `Function()` Constructor Wrapper (Layer 0 — Outer Shell)

**What it does**: The ENTIRE 589KB codebase is wrapped inside a `Function()` constructor call.

```js
// Original structure:
globalThis._h7c1 = import.meta;
Function("阊", "var 蜎,錥,鋡,莌,...entire code...")({
  get "譙"() { return global },
  get "躳"() { return require },
  get "蠭"() { return __dirname },
  get "襫"() { return exports },
  get "莸"() { return typeof exports }
});
```

**Anti-tamper purpose**:
- **Scope isolation**: All code runs inside the `Function()` scope — no variables leak to global scope, preventing external inspection
- **Environment abstraction**: Node.js globals (`global`, `require`, `__dirname`, `exports`) are injected via getter properties on the `阊` parameter object, not accessed directly
- **Call stack masking**: Any stack traces show anonymous `Function` frames, not file locations
- **Prevents `eval()` injection**: Since the entire code is a string parameter to `Function()`, you can't insert breakpoints or eval hooks from outside

---

## 2. `defineLength` / 簾 — Function Arity Locking (239 wrapped functions)

**Definition** (offset 449 in deobfuscated):
```js
function defineLength(fn, len = 1) {
  Object.defineProperty(fn, "length", {
    value: len,
    configurable: false  // ← CANNOT be changed
  });
  return fn;
}
```

**Usage**: 407 calls in original source, wrapping 169+ critical functions in one massive initialization chain:
```js
// Original obfuscated init chain at offset 18617:
相(簾(蛖), 簾(丶,蛚[0]), 簾(孒), 簾(葍,蛚[0]), 簾(熉), 簾(挳), ...)
// = seq(defineLength(fn1), defineLength(fn2, 1), defineLength(fn3), ...)
```

**Anti-tamper purpose**:
- **`configurable: false`** means the `.length` property CANNOT be redefined — if you swap out a function with a replacement, any code that checks `fn.length` for parameter routing will get different behavior
- The locked length becomes a **tamper canary** — replacement functions won't have matching locked lengths
- `Function.prototype.length` normally returns the number of declared parameters; by locking it to specific values, the obfuscator creates **implicit type signatures** that replacement functions can't easily replicate

**Runtime verification**: No explicit `fn.length === N` checks were found (0 matches). The protection is **passive** — it breaks function dispatching if functions are replaced, but doesn't actively detect it.

---

## 3. `seq` / 相 — Self-Disabling Comma Operator (2,083 calls)

**Definition** (offset 558366 in deobfuscated):
```js
function seq() { seq = function() {} }
```

**Usage**: 2,083 call sites wrapping comma-separated expressions:
```js
seq(expr1, expr2, expr3, expr4)
// Functionally equivalent to: (expr1, expr2, expr3, expr4)
```

**Anti-tamper purpose**:
- **One-time initialization gate**: `seq` self-destructs on first call by replacing itself with a no-op. After the code's initialization runs, calling `seq` again does nothing
- **Execution order enforcement**: If code is re-executed (e.g., after injection), the `seq` calls become no-ops, silently breaking initialization logic
- **Code structure dependency**: Since 2,083 expressions depend on `seq()` for comma-chaining, removing or replacing it breaks the entire control flow
- **Self-disabling at end of file**: The final line calls `function seq(){seq=function(){}}` then proceeds with `globalLookup("SBsW9l")("load",...)` — this formally disables `seq` before the load event fires

---

## 4. `globalLookup` — Global Access Proxy (1,090 calls, 100+ globals)

**Definition** (offset 1154, 4,252 chars, 71 case branches):
```js
function globalLookup(...args) {
  args.length = 1;
  switch(args[0]) {
    case "CC0LSk": return globalThis["CustomEvent"];
    case "q76xy4": return globalThis["ArrayBuffer"];
    case "CdCBDCa": return globalThis["setInterval"];
    case "GlharBD": return globalThis["Proxy"];
    case "h950r_D": return globalThis["Object"];
    case "gkwF7qX": return globalThis.crypto;
    // ... 65+ more cases
  }
}
```

**Mapped globals** (100 entries, notable ones):
| Key | Real Global |
|-----|------------|
| `h950r_D` | `Object` |
| `kQX_ZS` | `Array` |
| `V8EHk3V` | `Math` |
| `r2qITj7` | `BigInt` |
| `AapJSA` | `Error` |
| `gkwF7qX` | `crypto` |
| `cAZqOc` | `TypeError` |
| `SBsW9l` | `addEventListener` |
| `VDydJD` | `window` |
| `eTcvReu` | `console` |
| `CdCBDCa` | `setInterval` |
| `GlharBD` | `Proxy` |

**Anti-tamper purpose**:
- **Indirection layer**: No code directly references `window`, `document`, `Object`, etc. — all 1,090 global accesses go through randomized string keys
- **Hook prevention**: Monkey-patching `window.fetch` or `Object.defineProperty` won't work if the reference was captured at load time via `globalLookup`
- **String analysis resistance**: Searching for "fetch" or "crypto" in the source won't find the call sites — they use `globalLookup("uKnA_y")` and `globalLookup("gkwF7qX")` instead
- **Central control point**: The obfuscator could add validation logic inside `globalLookup` to detect if globals have been tampered with (e.g., if `Object.defineProperty` has been overridden)

---

## 5. Generator-Based Control Flow Flattening (130 generators, 130 `with()` blocks, 139 switches)

**Pattern** (extremely consistent across 130 functions):
```js
function*generatorName(state1, state2, state3, state4, scope = {"key": {}}, param) {
  while (state1 + state2 + state3 + state4 !== TARGET_SUM) {
    with (scope["nested"] || scope) {
      switch (state1 + state2 + state3 + state4) {
        case -2:
        case 221:
          seq(/* actual logic */, state1 += N, state2 += M);
          break;
        case -125:
          // next block of logic
          seq(/* more logic */, state1 += X, state2 += Y);
          break;
        // ... many more cases
      }
    }
  }
}
```

**Key characteristics**:
- **4-variable state machine**: Execution flows through `while`/`switch` where the sum of 4 state variables determines which case runs next — each case modifies multiple state variables to jump to the next block
- **`with()` statement**: Creates scope aliasing so that variable names inside the block refer to properties of the `scope` object — modifying the code structure breaks the scope chain
- **Nested generators**: Generator functions call sub-generators via `.next().value`, creating a deep call tree that's nearly impossible to flatten manually
- **Opaque state transitions**: Each `case` block modifies 2-4 state variables with seemingly random arithmetic, making the actual control flow graph extremely difficult to reconstruct
- **130 exactly matching generator functions**: The pattern is applied uniformly to all non-trivial functions

**Anti-tamper purpose**:
- Reordering, removing, or adding code blocks breaks the state arithmetic
- Decompilers and automated analysis tools can't resolve the `with()` scope bindings
- The actual execution order is hidden behind numeric state transitions

---

## 6. Opaque Predicates / Dead Code Guards — `糑` (23 references)

**Definition**:
```js
function 糑() {}  // Empty constructor
```

**Usage pattern**:
```js
if ("oFzxG5N" in 糑) { deadCodeFunction() }
// Since 糑 is empty, "oFzxG5N" is NEVER in 糑 → dead code is never executed
```

**Anti-tamper purpose**:
- **Dead code injection**: 23 blocks of unreachable code are guarded by `"randomKey" in 糑` checks — automated deobfuscators can't prove the code is dead without understanding that `糑` is always empty
- **Dual-path confusion**: After opaque predicates, there are often two code paths (`if/else`) where both modify state variables — only one is real, but both look valid
- **Analysis cost multiplier**: Each opaque predicate doubles the possible execution paths, making symbolic execution exponentially more expensive

---

## 7. Chinese Character Identifier Obfuscation (1,118 unique characters)

All variable names, function names, and property keys are replaced with Chinese Unicode characters:

| Original Role | Obfuscated Name |
|--------------|----------------|
| `defineLength` | `簾` |
| `seq` (comma op) | `相` |
| `stringArray` | `蛚` (1,595 entries) |
| `arrayShuffle` | `搟` |
| `getGlobalThis` | has Chinese params (蜎, 錥, 鋡, 莌, etc.) |
| Dead code guard | `糑` |

**Anti-tamper purpose**:
- Variable names carry zero semantic information
- Standard deobfuscation heuristics fail (no `var_1`, `func_2` patterns)
- Chinese characters in JavaScript are legal identifiers but break most analysis tools

---

## 8. Array-Based String Obfuscation (1,595-entry `蛚` array + `搟` shuffle)

```js
var 蛚 = ["length", "value", ...1593 more strings];
搟();  // Shuffles the array indices at load time
// Then: obj[蛚[14]]  →  obj["defineProperty"]
//       蛚[4]         →  "length"
```

**Anti-tamper purpose**:
- All string literals are replaced with array lookups (`蛚[N]`)
- The shuffle function (`搟`) randomizes array order at runtime — static analysis of array indices is useless
- 18,263 array lookups + 7,278 computed property accesses in the original

---

## 9. Computed Property Access via `with()` Scope

Properties on scope objects use Unicode-escaped keys:

```js
with(栞["\\u7124"] || 栞) {
  // Inside this block, bare identifiers resolve to properties
  // of the 栞 scope object, not normal variables
}
```

Combined with the generator state machines, this means:
- Local variables inside `with()` blocks are actually object properties
- The "variables" don't exist in any normal scope — they're dynamically resolved
- IDE autocomplete, debugger watches, and code search all fail to find them

---

## Summary: What's NOT Present

| Technique | Present? | Notes |
|-----------|----------|-------|
| `debugger` statements | ❌ (0) | No debugger traps |
| DevTools detection | ❌ (0) | No `devtools` references |
| `eval()` calls | ❌ (0) | No dynamic eval |
| `setInterval` monitoring | ❌ | 1 use is just a UI timer for loading messages |
| Runtime hash/checksum | ❌ (0) | No sha256/checksum of code |
| Function.toString() checks | ❌ | 13 `.toString` are all normal usage (hex conversion, PublicKey display) |
| Object.freeze/seal | ❌ (0) | No frozen objects |
| Prototype chain validation | ❌ | 129 `.prototype` are normal class behavior |
| Stack trace analysis | ❌ | No Error().stack inspection |

---

## Keyword Census

| Pattern | Count | Purpose |
|---------|-------|---------|
| `defineLength()` | 239 | Function arity locking |
| `seq()` | 2,083 | Self-disabling comma operator |
| `globalLookup()` | 1,090 | Global access indirection |
| `function*` | 130 | Generator control flow flattening |
| `with()` | 130 | Scope-based variable aliasing |
| `switch()` | 139 | State machine dispatchers |
| `while()` | 176 | Generator loops + normal loops |
| `in 糑)` | 23 | Opaque predicate dead code guards |
| `.call()` | 94 | Dynamic invocations |
| `.bind()` | 13 | Context binding |
| `.prototype` | 129 | Class/object behavior |
| `.toString` | 13 | Normal string conversion |
| `configurable` | 3 | Property locking (1 in defineLength + 2 in Lit framework) |

---

## Implications for Our Implementation

1. **We don't need to replicate these anti-tamper mechanisms** — they protect the competitor's source code from analysis, but our code is already private
2. **If cloning the competitor's frontend**: The `Function()` wrapper, `globalLookup`, and generator control flow are the hardest to reproduce and would break if incorrectly reconstructed
3. **For defense against analysis of our own code**: Consider implementing `defineLength` + `globalLookup` proxy as minimal anti-tamper, since they're simple but effective
4. **The lack of runtime integrity checks** (no debugger traps, no hash verification) means the competitor relies entirely on **structural complexity** for protection — if you can deobfuscate the code, there's nothing stopping you from modifying it
