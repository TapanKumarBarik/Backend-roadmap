# Cloud GPU Economics

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of GPU Economics:**
> You do not buy a GPU-hour, you buy tokens. The price of a useful token is `price per hour / (tokens per second x 3600 x utilisation)`, and the three terms under the line move by factors of 5 to 20 where the price per hour moves by factors of 2 to 5. Batch size and utilisation decide the bill before the card's name does.

---

## The question this lesson answers

A cloud pricing page gives you a number per GPU-hour. Your question is "what does a million tokens cost me, and should I rent, buy, use a discounted interruptible machine, or call an API?". After this lesson you can turn an hourly price into dollars per million tokens, see how batching and utilisation change it by an order of magnitude, compute the break-even point of renting against owning and of renting against a per-token API, decide whether a spot instance pays given a checkpoint cost and an interruption rate, and name the costs that do not appear on the hourly line.

**A rule for this lesson.** Prices change. Every price below was read from a vendor page on **2026-12-24** and is labelled with its page. Where I could not read a price I give the formula and a clearly marked hypothetical number, never a figure presented as real. Every throughput figure is either an upper bound computed from datasheet bandwidth (lesson 12) or a measurement on this machine, labelled as such. Treat all dollar figures as a worked illustration of the method.

---

## 1. Visual Mental Models

The bill is a chain. Each link multiplies or divides the one before it:

```mermaid
flowchart TD
    P["Price per GPU-hour (what the page prints)"] --> T["Tokens per second the card really sustains (batch, bandwidth, engine)"]
    T --> U["Utilisation: the share of the paid hours that generate tokens"]
    U --> C["Dollars per useful million tokens"]
```

The first link is the one every comparison table shows. The second is set by the memory bandwidth and by how many sequences you serve at once. The third is set by your traffic. A change of the second or third link by 5 times moves the result as much as swapping an H100 for an RTX 4090.

### The core formula

```text
dollars per million tokens  =  price per hour / (tokens per second x 3600 x utilisation) x 1,000,000
```

At 100 percent utilisation and 1,000 tokens per second, a $1.00 per hour card costs $0.28 per million tokens. At 10 percent utilisation the same card costs $2.78. Nothing about the card changed.

### Why batching moves the denominator

Decoding one token for one sequence reads every weight once (lesson 12). Decoding one token for each of `n` sequences also reads every weight once, plus the `n` KV caches. The weights are the big part, so the cost of a step grows slowly with `n` while the tokens produced grow linearly. The step time of the memory-bound regime is `(W + n x KV) / bandwidth`, and the aggregate rate is `n / step time`. The limit is where the arithmetic, not the memory, becomes the bottleneck: the ridge of the roofline sits at `peak FLOPs / bandwidth` operations per byte. With bf16 weights each parameter read gives `2n` operations per 2 bytes, so the ridge in batch size is about `peak FLOPs / bandwidth`. The L40S page prints 362.05 TFLOPS dense BF16 and 864 GB/s, so its ridge is at about 419 sequences. The H100 SXM page prints 1,979 TFLOPS marked "with sparsity" and 3.35 TB/s: if the dense figure is half the printed one (the L40S page shows that relationship for its own rows, and I am assuming it for the H100), the ridge is about 295. Both are far above the batch sizes of the examples, which is why this lesson uses the memory-bound bound.

### What the spot machine asks of you

A discounted, interruptible machine is cheaper per hour and loses work when it is taken away. You pay for it in checkpoints and restarts:

```mermaid
flowchart TD
    W["Work runs and a checkpoint is written every T hours (costs c hours each)"] --> I["Provider reclaims the machine (notice: 2 min on AWS, up to 30 s on Google)"]
    I --> L["Lose on average T/2 of work since the last checkpoint"]
    L --> R["Restart: reload the state (R hours) and carry on"]
    R --> W
```

### The rest of the bill

Egress (data leaving a provider), storage that keeps billing while the GPU is stopped, idle time between jobs, the host's CPU and memory, and the cold start of loading weights all sit outside the hourly price. Section 3 puts a number on the cold start from a measurement. For egress and storage I did not read a price list in this session, so I give no price; the formula is `GB moved x price per GB` and the way to find the price is to read your provider's page today.

---

## 2. Worked Example: One Constructed Day of Traffic

> [!NOTE]
> **A constructed scenario, not a real incident.** The traffic below is made up to show a shape: quiet at night, a morning ramp, a midday peak and an evening tail. The card price is the RunPod page's price for an RTX 5090 (read 2026-12-24). The throughput is the memory-bound bound for 32 sequences of an 8B model at an efficiency of 0.5, an assumption (the one GPU copy test in lesson 12 reached 68 percent of the printed peak on a laptop part, so 0.5 is a rounder, more cautious number, and nothing more than that). The loading time (2.5 seconds per GB) uses this laptop's disk, not a cloud disk.

**Setup.** One RTX 5090 can generate about 1,164 tokens per second under these assumptions, which is 4.19 million tokens per hour. The constructed demand over 24 hours totals 21.8 million tokens with a busiest hour of 3.4 million (81 percent of one GPU's capacity). You have two ways to buy: keep the GPU on all day, or start it only when there is demand and stop it when the demand ends.

```python
# utilization.py - the same GPU, the same price per hour, a constructed day of traffic.
# Card: RTX 5090 at $1.39/h (RunPod page, 2026-12-24). Throughput: the lesson's bound for 32 sequences at e = 0.5 (1,164 tok/s).
PRICE, TPS = 1.39, 1164
COLD_START_S = 16.06 * 2.5          # seconds: 16.06 GB of weights at 2.5 s per GB (the rate measured on THIS laptop's disk, section 4)
# CONSTRUCTED demand: thousands of tokens requested in each hour of one day (night, a morning ramp, a midday peak, an evening tail)
demand_k = [0, 0, 0, 0, 0, 0, 40, 300, 900, 1500, 2200, 2800, 3400, 3000, 2600, 2000, 1500, 900, 400, 200, 80, 0, 0, 0]
cap_k = TPS * 3600 / 1000           # thousand tokens one GPU can generate per hour

total = sum(demand_k)
print(f"capacity of one GPU: {cap_k:,.0f}k tokens/hour; demand over the day: {total:,}k tokens; peak hour {max(demand_k):,}k ({max(demand_k) / cap_k:.0%} of capacity)")
assert max(demand_k) <= cap_k, "one GPU is not enough for the peak"

always_on = 24 * PRICE
print(f"\n(a) always on:           ${always_on:6.2f}/day, utilisation {total / (24 * cap_k):5.1%}, ${always_on / total * 1000:6.2f} per million tokens")

busy_s = sum(d / cap_k * 3600 for d in demand_k)                   # seconds of full-speed work, billed per second
wakes = sum(1 for i, d in enumerate(demand_k) if d > 0 and (i == 0 or demand_k[i - 1] == 0))
scale = (busy_s + wakes * COLD_START_S) * PRICE / 3600
print(f"(b) start on demand:     ${scale:6.2f}/day, {wakes} wake-up(s) x {COLD_START_S:.0f} s of loading billed, ${scale / total * 1000:6.2f} per million tokens")

print("\nsensitivity: cost per million tokens of an always-on GPU as utilisation falls")
for u in (1.0, 0.5, 0.25, 0.10, 0.05):
    print(f"  utilisation {u:>5.0%}: ${PRICE / (TPS * 3600 * u) * 1e6:7.2f} per million tokens")
```

```text
capacity of one GPU: 4,190k tokens/hour; demand over the day: 21,820k tokens; peak hour 3,400k (81% of capacity)

(a) always on:           $ 33.36/day, utilisation 21.7%, $  1.53 per million tokens
(b) start on demand:     $  7.25/day, 1 wake-up(s) x 40 s of loading billed, $  0.33 per million tokens

sensitivity: cost per million tokens of an always-on GPU as utilisation falls
  utilisation  100%: $   0.33 per million tokens
  utilisation   50%: $   0.66 per million tokens
  utilisation   25%: $   1.33 per million tokens
  utilisation   10%: $   3.32 per million tokens
  utilisation    5%: $   6.63 per million tokens
```

**Reading it.** Always on, the GPU costs $33.36 per day and is busy 21.7 percent of the time, so each million tokens costs $1.53. Starting it on demand and paying per second, the same tokens cost $7.25 per day, or $0.33 per million tokens: 4.6 times less, which is the inverse of the utilisation. The sensitivity table at the bottom is the general statement: cost per token is proportional to `1 / utilisation`, so a card at 5 percent utilisation costs 20 times as much per token as one at 100 percent.

**What this example does not show.** The on-demand line is an optimistic bound. It assumes the work is batched perfectly within each hour, that nobody waits while the 40-second load happens, and that there is one wake-up in the whole day; real traffic has bursts and needs warm capacity to answer the first request quickly. The honest conclusion is the direction and the size of the effect, not the $7.25.

<!-- play: genai-cloud-cost -->

---

## 3. Runnable Python Example

Four standard-library programs, each a short model with its assumptions in the header. They are small on purpose: the point of each is a formula you can change.

### Program A: dollars per million tokens, by card and batch size (`cost_model.py`)

Prices are the RunPod page's, bandwidths are the vendor pages' from lesson 12, and the throughput is the memory-bound bound multiplied by an efficiency `e` that you choose. The fit rule is lesson 12's (10 percent overhead and a 1 GB reserve), so a card that cannot hold 32 sequences prints "does not fit".

```python
# cost_model.py - dollars per million generated tokens = price per hour / (tokens per second x 3600) x 1e6.
# Prices: RunPod pricing page, read 2026-12-24 (USD per GPU-hour as printed; Secure Cloud was the only tier listed).
# Bandwidths: the vendor pages read the same day (lesson 12). Throughput is an UPPER BOUND, not a benchmark:
#   one decode step reads every weight byte once and every sequence's KV cache once, so with n sequences
#   tokens/s = n / ((W + n * KV) / bandwidth), then multiplied by an efficiency factor e that you choose.
W_GB = 16.06                      # Llama 3 8B in bf16 (lesson 12)
KV_GB = 0.268                     # KV cache of one 2048-token sequence (128 KiB per token)
OVERHEAD, RESERVE = 0.10, 1.0     # same fit rule as lesson 12

CARDS = {                         # name: (price $/h, memory GB, bandwidth GB/s)
    "RTX 4090":    (0.89,  24, 1008),
    "RTX 5090":    (1.39,  32, 1792),
    "RTX PRO 6000": (2.69, 96, 1792),
    "L40S":        (1.09,  48,  864),
    "A100 PCIe":   (2.09,  80, 1935),
    "A100 SXM":    (2.19,  80, 2039),
    "H100 NVL":    (3.19,  94, 3900),
    "H100 SXM":    (4.39,  80, 3350),
    "H200":        (5.29, 141, 4800),
}


def tokens_per_second(bw, n, e):
    return e * n / ((W_GB + n * KV_GB) / bw)


def fits(mem, n):
    return (W_GB + n * KV_GB) * (1 + OVERHEAD) <= mem - RESERVE


def usd_per_million(price, tps):
    return price / (tps * 3600) * 1e6


if __name__ == "__main__":
    for e in (1.0, 0.5):
        print(f"\nefficiency e = {e}: dollars per million generated tokens (Llama 3 8B bf16, 2048-token contexts)")
        print(f"  {'card':<13}{'$/h':>6} | {'n=1':>8}{'tok/s':>8} | {'n=32':>8}{'tok/s':>8}")
        for name, (price, mem, bw) in CARDS.items():
            cells = []
            for n in (1, 32):
                if fits(mem, n):
                    tps = tokens_per_second(bw, n, e)
                    cells.append(f"{usd_per_million(price, tps):>8.2f}{tps:>8.0f}")
                else:
                    cells.append(f"{'does not fit':>16}")
            print(f"  {name:<13}{price:>6.2f} | {cells[0]} | {cells[1]}")
```

```text

efficiency e = 1.0: dollars per million generated tokens (Llama 3 8B bf16, 2048-token contexts)
  card            $/h |      n=1   tok/s |     n=32   tok/s
  RTX 4090       0.89 |     4.00      62 |     does not fit
  RTX 5090       1.39 |     3.52     110 |     0.17    2328
  RTX PRO 6000   2.69 |     6.81     110 |     0.32    2328
  L40S           1.09 |     5.72      53 |     0.27    1122
  A100 PCIe      2.09 |     4.90     119 |     0.23    2513
  A100 SXM       2.19 |     4.87     125 |     0.23    2648
  H100 NVL       3.19 |     3.71     239 |     0.17    5066
  H100 SXM       4.39 |     5.94     205 |     0.28    4351
  H200           5.29 |     5.00     294 |     0.24    6235

efficiency e = 0.5: dollars per million generated tokens (Llama 3 8B bf16, 2048-token contexts)
  card            $/h |      n=1   tok/s |     n=32   tok/s
  RTX 4090       0.89 |     8.01      31 |     does not fit
  RTX 5090       1.39 |     7.04      55 |     0.33    1164
  RTX PRO 6000   2.69 |    13.62      55 |     0.64    1164
  L40S           1.09 |    11.44      26 |     0.54     561
  A100 PCIe      2.09 |     9.80      59 |     0.46    1257
  A100 SXM       2.19 |     9.74      62 |     0.46    1324
  H100 NVL       3.19 |     7.42     119 |     0.35    2533
  H100 SXM       4.39 |    11.89     103 |     0.56    2176
  H200           5.29 |    10.00     147 |     0.47    3117
```

**What the output shows.** At one sequence the cost is $3.52 to $6.81 per million tokens at the bound, from the cheapest to the dearest card, a spread of less than 2 times across cards whose hourly prices differ by almost 6 times ($0.89 for the RTX 4090 to $5.29 for the H200). At 32 sequences every card that fits costs $0.17 to $0.32: a drop of about 21 times for every one of them, from batching alone. The hourly price decided much less than the batch size. Two cards stand out for the reason that the price tracks the bandwidth: the RTX 5090 and the H100 NVL both reach $0.17 per million tokens at the bound, one with 1,792 GB/s at $1.39 and one with 3,900 GB/s at $3.19. The RTX 4090 does not appear at 32 sequences because its 24 GB cannot hold 16.06 GB of weights plus 32 caches of 0.27 GB with the overhead: a Gate 1 failure that no price can fix. With `e = 0.5` every figure doubles and the ranking does not change, which is a useful property: the ranking is a statement about bandwidth per dollar, the level is a statement about your engine.

### Program B: renting against owning (`rent_vs_buy.py`)

```python
# rent_vs_buy.py - when does owning beat renting? The PURCHASE PRICES below are hypothetical and are not any product's price.
RENT = 0.89                         # $/h, RTX 4090 pod on the RunPod page read 2026-12-24
WATTS, KWH_PRICE = 450, 0.15        # board power from the NVIDIA page; the electricity price is a HYPOTHETICAL placeholder
power_per_hour = WATTS / 1000 * KWH_PRICE
saving = RENT - power_per_hour      # what each hour of use on your own card saves, ignoring cooling, space, host and failures
print(f"renting costs ${RENT:.2f}/h; electricity at the card's full board power costs ${power_per_hour:.4f}/h; saving per hour of use ${saving:.4f}")
print(f"\n{'purchase price (hypothetical)':>30}{'break-even hours':>18}{'months at 730 h':>17}{'months at 25% duty':>20}")
for p in (1500, 3000, 6000):
    h = p / saving
    print(f"{'$' + format(p, ','):>30}{h:>18,.0f}{h / 730:>17.1f}{h / (730 * 0.25):>20.1f}")
print("\nbreak-even hours = purchase price / (rent per hour - electricity per hour); it ignores the host machine, cooling, space, failures, resale value and your time")
```

```text
renting costs $0.89/h; electricity at the card's full board power costs $0.0675/h; saving per hour of use $0.8225

 purchase price (hypothetical)  break-even hours  months at 730 h  months at 25% duty
                        $1,500             1,824              2.5                10.0
                        $3,000             3,647              5.0                20.0
                        $6,000             7,295             10.0                40.0

break-even hours = purchase price / (rent per hour - electricity per hour); it ignores the host machine, cooling, space, failures, resale value and your time
```

The rent is the RunPod RTX 4090 price ($0.89 per hour) and the electricity uses the card's 450 W total graphics power from the NVIDIA page and a placeholder price per kWh. The purchase prices are hypothetical: I did not read a retail price in this session. The structure is what matters. The break-even is a number of hours of use, `price / (rent - electricity)`, and the number of months depends on how many hours per month you really use the card: at 25 percent duty a $3,000 purchase takes 20 months to break even where full-time use takes 5. Break-even also ignores the computer around the card, cooling, space, failures, resale value and the licence question of lesson 12, which says a GeForce card should not be placed in a datacenter.

### Program C: when does an interruptible machine pay? (`spot.py`)

Every input marked `(H)` is hypothetical. The model is a standard one: checkpoint every `T` hours at a cost of `c` hours, lose half an interval of work per interruption on average, pay `R` hours to restart. The useful fraction of the paid time is `f(T) = 1 / (1 + c/T + lam x (T/2 + R))`, and the best `T` is `sqrt(2c / lam)`. The program checks that formula against a brute-force search.

```python
# spot.py - is a discounted, interruptible GPU cheaper per USEFUL hour? Every input marked (H) is HYPOTHETICAL.
#
# Model: you checkpoint every T hours at a cost of c hours; interruptions arrive at rate lam per hour (H);
# after one, you lose on average T/2 of work and pay R hours to restart. Useful fraction of paid time:
#   f(T) = 1 / (1 + c/T + lam * (T/2 + R))          overhead per hour = c/T + lam*T/2 + lam*R
# The T that minimises it is T* = sqrt(2c/lam) (Young's rule of thumb); the code checks that numerically.
import math

STATE_GB = 16 * 7                                   # model state of a 7B model with mixed-precision Adam: 16 bytes/parameter
WRITE_GBS = 1.0                                     # (H) checkpoint write speed
c = STATE_GB / WRITE_GBS / 3600                     # hours to write one checkpoint
R = (STATE_GB / WRITE_GBS + 60) / 3600              # (H) restart: read the state back at the same speed + 60 s of start-up
ON_DEMAND = 4.39                                    # $/h, H100 SXM, RunPod page read 2026-12-24
DISCOUNT = 0.60                                     # (H) the pages only give ceilings: AWS "up to 90%", Google "up to 91%"
print(f"checkpoint = {STATE_GB} GB -> {c * 3600:.0f} s to write at {WRITE_GBS} GB/s; restart {R * 3600:.0f} s")
print(f"AWS gives a 2-minute warning, Google a best-effort 30 s: a notice-time checkpoint fits only if {c * 3600:.0f} s < 120 s (AWS) -> {c * 3600 < 120}; "
      f"< 30 s (Google) -> {c * 3600 < 30}")


def f(T, lam):
    return 1 / (1 + c / T + lam * (T / 2 + R))


print(f"\n{'interrupts/h (H)':>16}{'T* (Young)':>12}{'T* (search)':>13}{'useful fraction':>17}{'$ per useful hour':>19}{'vs on-demand':>14}")
for lam in (0.05, 0.2, 0.5, 1.0):
    t_young = math.sqrt(2 * c / lam)
    t_best = max((k / 1000 for k in range(1, 20000)), key=lambda T: f(T, lam))
    frac = f(t_best, lam)
    cost = ON_DEMAND * (1 - DISCOUNT) / frac
    print(f"{lam:>16.2f}{t_young * 60:>10.1f} m{t_best * 60:>11.1f} m{frac:>17.3f}{cost:>19.2f}{cost / ON_DEMAND:>13.0%}")
print(f"\nspot price at a {DISCOUNT:.0%} discount = ${ON_DEMAND * (1 - DISCOUNT):.2f}/h; spot only wins while (1 - discount) / useful fraction < 1")
```

```text
checkpoint = 112 GB -> 112 s to write at 1.0 GB/s; restart 172 s
AWS gives a 2-minute warning, Google a best-effort 30 s: a notice-time checkpoint fits only if 112 s < 120 s (AWS) -> True; < 30 s (Google) -> False

interrupts/h (H)  T* (Young)  T* (search)  useful fraction  $ per useful hour  vs on-demand
            0.05      66.9 m       67.0 m            0.945               1.86          42%
            0.20      33.5 m       33.5 m            0.892               1.97          45%
            0.50      21.2 m       21.2 m            0.833               2.11          48%
            1.00      15.0 m       14.9 m            0.771               2.28          52%

spot price at a 60% discount = $1.76/h; spot only wins while (1 - discount) / useful fraction < 1
```

**What the output shows.** The formula and the search agree to the minute (66.9 and 67.0 minutes at 0.05 interruptions per hour, 14.9 and 15.0 minutes at one per hour). A 60 percent discount (hypothetical; the AWS and Google pages I read give ceilings of "up to 90%" and "up to 91%", not typical values) gives $1.76 per hour against $4.39 on demand, and after the lost work and restarts the cost per useful hour is $1.86 to $2.28, or 42 to 52 percent of on demand. The discount survives, but it shrinks as the interruption rate rises, and it would vanish for a job that cannot checkpoint. The first two lines of the output are the practical point: a 112 GB state (16 bytes per parameter for a 7B model with mixed-precision Adam) written at an assumed 1 GB/s takes 112 seconds, which fits inside AWS's two-minute notice and not inside Google's 30-second best-effort shutdown. Write it at the 0.19 to 0.38 GB/s this laptop's disk reached in the cold-start runs of section 4 and it takes 295 to 590 seconds: it would not fit either, which is why spot training writes checkpoints on a schedule and treats the notice as a bonus.

### Program D: renting against a per-token API (`api_vs_rent.py`)

```python
# api_vs_rent.py - the break-even utilisation of a rented GPU against a per-token API price.
# This compares PRICES only. The two products are different models with different quality; that comparison is not made here.
# API price: Anthropic pricing page read 2026-12-24, Claude Haiku 5.5 (prompts up to 100,000 tokens): $0.50 per million output tokens,
#            $0.25 with the Batch API (the page says 50 percent off). Input tokens are ignored here.
# GPU: RTX 5090 pod at $1.39/h (RunPod page, 2026-12-24); throughput 1,164 tok/s = lesson bound for 32 sequences at e = 0.5.
HOURS_PER_MONTH = 730                     # a convention (8,760 h / 12)
PRICE_H, TPS = 1.39, 1164
monthly = PRICE_H * HOURS_PER_MONTH
capacity_mtok = TPS * 3600 * HOURS_PER_MONTH / 1e6
print(f"always-on rental: ${monthly:,.2f}/month; capacity at 100% busy: {capacity_mtok:,.0f} million tokens/month")
for name, api in (("API standard $0.50/MTok", 0.50), ("API batch $0.25/MTok", 0.25)):
    breakeven = monthly / api                                   # million tokens per month at which the API bill equals the rental
    print(f"  vs {name}: break-even at {breakeven:,.0f} MTok/month = {breakeven / capacity_mtok:.0%} of the GPU's capacity "
          f"({breakeven * 1e6 / (HOURS_PER_MONTH * 3600):,.0f} tok/s on average)")
print("below that utilisation the API is cheaper per token at these prices; above it the rented GPU is, if it really sustains the assumed throughput")
```

```text
always-on rental: $1,014.70/month; capacity at 100% busy: 3,059 million tokens/month
  vs API standard $0.50/MTok: break-even at 2,029 MTok/month = 66% of the GPU's capacity (772 tok/s on average)
  vs API batch $0.25/MTok: break-even at 4,059 MTok/month = 133% of the GPU's capacity (1,544 tok/s on average)
below that utilisation the API is cheaper per token at these prices; above it the rented GPU is, if it really sustains the assumed throughput
```

The API price is the Anthropic pricing page's for Claude Haiku 5.5 on prompts up to 100,000 tokens, $0.50 per million output tokens, and half that with the Batch API, read on 2026-12-24. This compares prices and nothing else: an 8B open model and a hosted frontier-family model are different products, and the program does not claim they are interchangeable. Under these assumptions an always-on RTX 5090 pod at $1,014.70 per month matches the standard API price when it generates 2,029 million output tokens a month, 66 percent of its assumed capacity; against the batch price the break-even is above 100 percent of the capacity, so the rental cannot win on price alone. Input tokens, quality, engineering time and your own utilisation are all outside this arithmetic, and each of them can move the answer more than the dollar figures.

---

## 4. Practical CLI Workflows

### Workflow 1: price the cold start on a machine you can touch

Every time a serverless or scaled-to-zero GPU wakes up it pays for loading weights. This program times the pieces on a real checkpoint, the Qwen2.5-0.5B-Instruct `model.safetensors` (988 MB, bf16) from the local Hugging Face cache: writing 1 GiB to disk with a sync, reading the file, turning the bytes into CPU tensors and copying them to the GPU. It needs PyTorch with CUDA and `safetensors`, so it is a plain block. The three runs below are **this machine, a laptop SSD and the RTX PRO 500 laptop GPU, 2026-12-24**, run one after another; another program held some of the GPU's memory during the runs.

```python
# coldstart.py - the pieces of a cold start on this machine, timed one by one:
#   1) writing 1 GiB to disk with fsync, 2) reading a real checkpoint file (Qwen2.5-0.5B-Instruct, bf16 safetensors),
#   3) turning it into tensors in CPU memory, 4) copying the tensors to the GPU.
import glob, os, tempfile, time
import torch
from safetensors.torch import load

path = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--Qwen--Qwen2.5-0.5B-Instruct/snapshots/*/model.safetensors"))[0]
size = os.path.getsize(path)
torch.zeros(1, device="cuda"); torch.cuda.synchronize()              # pay the CUDA start-up before any timing


def gbs(nbytes, seconds):
    return f"{seconds:6.2f} s = {nbytes / seconds / 1e9:5.2f} GB/s"


block = os.urandom(64 * 2**20)
with tempfile.NamedTemporaryFile(delete=True) as f:
    t = time.perf_counter()
    for _ in range(16):
        f.write(block)
    f.flush(); os.fsync(f.fileno())
    print("write 1 GiB + fsync     :", gbs(2**30, time.perf_counter() - t))

t = time.perf_counter(); raw = open(path, "rb").read(); t_read = time.perf_counter() - t
print(f"read the {size / 1e6:.0f} MB file     :", gbs(size, t_read))
t = time.perf_counter(); tensors = load(raw); t_cpu = time.perf_counter() - t
print("bytes -> CPU tensors    :", gbs(size, t_cpu))
t = time.perf_counter()
on_gpu = {k: v.to("cuda") for k, v in tensors.items()}
torch.cuda.synchronize(); t_gpu = time.perf_counter() - t
print(f"CPU -> GPU, {len(on_gpu)} tensors:", gbs(size, t_gpu))
print(f"total {t_read + t_cpu + t_gpu:.2f} s for {size / 1e6:.0f} MB; on the card: {torch.cuda.memory_allocated() / 1e6:.0f} MB")
```

```text
write 1 GiB + fsync     :   5.52 s =  0.19 GB/s
read the 988 MB file     :   0.99 s =  1.00 GB/s
bytes -> CPU tensors    :   0.91 s =  1.09 GB/s
CPU -> GPU, 290 tensors:   0.60 s =  1.64 GB/s
total 2.50 s for 988 MB; on the card: 996 MB

write 1 GiB + fsync     :   3.13 s =  0.34 GB/s
read the 988 MB file     :   1.05 s =  0.94 GB/s
bytes -> CPU tensors    :   0.97 s =  1.02 GB/s
CPU -> GPU, 290 tensors:   0.41 s =  2.42 GB/s
total 2.43 s for 988 MB; on the card: 996 MB

write 1 GiB + fsync     :   2.81 s =  0.38 GB/s
read the 988 MB file     :   1.36 s =  0.72 GB/s
bytes -> CPU tensors    :   0.87 s =  1.13 GB/s
CPU -> GPU, 290 tensors:   0.39 s =  2.54 GB/s
total 2.63 s for 988 MB; on the card: 996 MB
```

The whole path from disk to GPU took 2.4 to 2.6 seconds for 988 MB in these three runs: about 2.5 to 2.7 seconds per GB, which is where the 40 seconds for 16.06 GB in `utilization.py` come from (16.06 x 2.5). Two honest limits. First, an earlier version of this script that let `safetensors` load straight to the GPU took 2.8, 9.7 and 22.1 seconds in three runs, so this kind of number varies a lot between runs on a busy laptop; I show the version that separates the stages and was steady, and I do not claim either is typical of a cloud machine. Second, a cloud disk and a datacenter network have different rates. Measure your own, then use the per-GB figure in `utilization.py`.

### Workflow 2: read an interruption notice on a spot machine

The AWS documentation for Spot Instance interruption notices (read 2026-12-24) says the notice is issued two minutes before the stop or termination, is "best effort", and recommends checking every 5 seconds. On the instance it is a metadata item, and the documentation gives this command for IMDSv2. It is not run here, because I did not rent a spot machine for this lesson:

```bash
TOKEN=`curl -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 21600"` \
    && curl -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/spot/instance-action
```

A 404 means no interruption is scheduled. On Google the Spot VM page (read the same day) says Compute Engine "might preempt Spot VMs at any time", gives a best-effort shutdown period of up to 30 seconds, a default preemption notice of 0 seconds, up to 120 seconds if you set it for workloads that need more than 30 seconds, and "up to 91%" discounts. Your job must treat both as deadlines it may miss.

### Workflow 3: what the pricing pages actually print

I tried four price sources. The RunPod page printed a clean table (secure cloud, "billed per second"). The Lambda page printed per-GPU-hour prices, but its text did not label which table belongs to which GPU count: it lists the 80 GB H100 SXM at $4.69, $4.79 and $4.89 and an HGX H100 80 GB at $4.59, so the price of one provider's "same" card depends on the instance size, and I use only RunPod's cleaner numbers in the programs. The AWS on-demand page and the Google Compute Engine pricing page, as I read them, did not contain GPU hourly prices in their text (the Google page says it does not cover pricing for GPUs and points to a separate page). The lesson is a practical one: when you build a cost model, record the page, the date and the instance size next to every price, because that is what you will need when the number changes.

---

## Going deeper

**Three levers, three orders of magnitude.** From the outputs: batching moved the cost per million tokens by about 21 times (Program A), utilisation moved it by up to 20 times from 100 percent to 5 percent (worked example), and the price per hour across the nine rented cards moved it by less than 2 times at one sequence. If a plan is stuck on choosing between two cards, the better question is usually how to fill the one you pick.

**The KV cache decides how far batching goes.** The bound at 32 sequences assumes each has a 2,048-token context, a 0.27 GB cache. At 8,192 tokens each cache is 1.07 GB and 32 of them are 34 GB, which is more than the RTX 5090's memory and a quarter of an H200's. Longer contexts reduce the batch that fits, and the batch decides the cost. This is the quiet reason why long-context serving costs more per token than short-context serving on the same card.

**Efficiency is the number you must measure.** The lesson used `e = 1.0` and `e = 0.5`. A serving engine's real efficiency depends on kernels, scheduling and the mix of prompt and decode work; this laptop's simple copy kernel reached 68 percent of the printed bandwidth, so an engine that reaches `e = 0.5` of the memory-bound bound is plausible and `e = 1.0` is not. Do not publish a cost per token until you have measured the tokens per second of your own engine on your own prompts.

**Committed capacity and discounts are other points on the same curve.** The AWS spot page and the Google Spot page give ceilings (90 and 91 percent), and the Anthropic page gives the Batch API at 50 percent and cache reads at a tenth of the base input price or less. In every case the discount buys you the same thing: a lower price in return for a commitment, a deadline or a constraint on timing. Put the commitment into the formula as a utilisation or a restart cost and compare in dollars per useful token.

**Per-second billing changes the shape of the problem.** The RunPod page says its pods are "billed per second" and the cold-start cost then matters in seconds, not in rounded hours. Where a provider rounds up to an hour, a 40-second wake-up is billed as an hour and scaling to zero loses most of its advantage. Read the billing granularity line first.

---

## Hands-on lab: price your own deployment

**Goal.** Compute dollars per million tokens for a deployment of your choice, find the utilisation at which it stops being worth it, and test whether a spot instance would pay.

**Setup.** Save the four programs in one folder (`cost_model.py` is also imported by step 1). Steps 1 to 3 use only the standard library. Outputs below were produced on this machine with Python 3.13.

### Step 1: put your own card and batch into `cost_model.py`

Change `W_GB` to the weight size of your model, `KV_GB` to your context length times the KV bytes per token (lesson 12 shows how to compute that from `config.json`), and the prices to the ones you read today. For the Llama 3 70B in 8-bit weights (70.6 GB, 2.68 GB of cache per 8,192-token sequence), one sequence on an H200, with `e = 0.5`:

```python
from cost_model import tokens_per_second, usd_per_million
import cost_model as cm

cm.W_GB, cm.KV_GB = 70.6, 2.68                  # Llama 3 70B in an idealised 8-bit format; one 8,192-token sequence = 2.68 GB of cache
name, (price, mem, bw) = "H200", cm.CARDS["H200"]
for n in (1, 8):
    ok = cm.fits(mem, n)
    tps = tokens_per_second(bw, n, 0.5)
    print(f"{name}, {n} sequence(s): fits={ok}, {tps:.0f} tok/s at e=0.5, ${usd_per_million(price, tps):.2f} per million tokens")
```

```text
H200, 1 sequence(s): fits=True, 33 tok/s at e=0.5, $44.87 per million tokens
H200, 8 sequence(s): fits=True, 209 tok/s at e=0.5, $7.04 per million tokens
```

At the bound with `e = 0.5` the H200 generates 33 tokens per second for one sequence and 209 for eight, and the cost falls from $44.87 to $7.04 per million tokens, 6.4 times. The 70B model at one sequence is 4.5 times as expensive per token as the 8B model at one sequence on the same card ($10.00 in Program A at `e = 0.5`), which is the ratio of the weight bytes (70.6 / 16.06 = 4.4) plus the larger cache. Even with 8 sequences in flight, $7.04 is far above the $0.47 of the 8B model at 32: for a big model you need many more sequences in flight, and the memory for their caches, before the cost per token looks like a small model's.

### Step 2: find your break-even utilisation

Take the cost per million tokens at `e = 0.5` and a batch you can really sustain, compute `rent per month / (API price per million)` as in `api_vs_rent.py` and divide by the capacity. Write down the utilisation at which the two lines cross. If your expected traffic is below it, the rental loses on price.

### Step 3: ask whether spot would pay

Measure how long your checkpoint takes to write on your storage (Workflow 1 gives you the method), put that into `spot.py` as `WRITE_GBS` and your own state size as `STATE_GB`, and read the useful fraction at the interruption rate you can tolerate. If `(1 - discount) / useful fraction` is above 1, spot does not pay.

### Change one thing and predict

In `utilization.py`, the on-demand line pays for one 40-second wake-up. Suppose the provider rounds every started hour up to a whole hour (a billing rule, hypothetical for this exercise). The constructed demand is non-zero in the 15 hours from 06:00 to 20:00. What happens to the daily cost of the on-demand line compared with the $7.25 and with the $33.36 always-on?

<details>
<summary>Answer</summary>

Fifteen billed hours at $1.39 is $20.85: cheaper than always on ($33.36) but 2.9 times the per-second figure ($7.25). Per million tokens that is `20.85 / 21.82 = $0.96`. The saving is real and much smaller, which is why the billing granularity line on the pricing page matters as much as the hourly rate.

</details>

### Stretch

Extend `spot.py` to include the cost of the notice-time checkpoint: if the state can be written inside the notice, the lost work per interruption is not `T/2` but zero. Find the write speed at which a 112 GB state turns that corner for the AWS notice and for Google's, and decide how it changes the best `T`. No solution is given.

### What you should have noticed

The hourly price is the least movable-looking and the least decisive number in the chain. Tokens per second depends on batch and bandwidth, utilisation is a property of your traffic and billing granularity, and spot, rent, buy and API are the same formula with different commitments. Every figure in this lesson comes with an assumption, and the assumption that is easiest to forget is the efficiency of your engine.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: The cheaper card per hour is not cheaper per token</b></summary>

**Situation.** Two candidate pods: one at $0.89 per hour and one at $3.19 per hour, both able to hold your model.

**Question.** How do you decide, and what do you measure?

**Answer.** Compute dollars per million tokens for each with the same assumptions about batch and efficiency, as Program A does, and measure the tokens per second of your own engine on both. Program A at 32 sequences put the $1.39 RTX 5090 and the $3.19 H100 NVL at the same $0.17 per million at the bound, because the more expensive card has 2.2 times the bandwidth. The check is: if the throughput ratio between the two is smaller than the price ratio, the cheaper card wins on cost per token and loses on latency.

</details>

<details>
<summary><b>Checkpoint 2: The GPU bill is high and the GPUs look idle</b></summary>

**Situation.** An always-on GPU shows 20 percent average utilisation in your monitoring.

**Question.** What does the formula say, and what are the choices?

**Answer.** Cost per token is proportional to `1 / utilisation`: 20 percent costs 5 times what 100 percent costs. The choices are to add traffic to the same card (a second model, a batch job in the quiet hours), to scale to zero or to a smaller card (accepting the cold start, which is a few seconds per gigabyte on this machine and has to be measured on yours), or to move the work to a per-token API if the break-even utilisation of `api_vs_rent.py` is above yours. Measure the daily shape of the demand before choosing; an average hides the peak that sets the size.

</details>

<details>
<summary><b>Checkpoint 3: A spot instance was interrupted and the run restarted from the beginning</b></summary>

**Situation.** A training job on spot machines lost hours of work at an interruption.

**Question.** What do you check?

**Answer.** Whether checkpoints were written at all, how often (`spot.py` gives the interval `sqrt(2c / lam)` as a first guess for your write time and interruption rate), and whether the job reads the interruption notice (two minutes on AWS, "best effort"; up to 30 seconds on Google by default) and can finish a checkpoint inside it. Then check where the checkpoint was written: storage that disappears with the machine does not survive the interruption. Measure the restart time too, because it is paid on every interruption.

</details>

---

## Key takeaways

- **What does a million tokens cost?** `price per hour / (tokens per second x 3600 x utilisation) x 1e6`: at the memory bound with 32 sequences the cards in Program A cost $0.17 to $0.32 per million tokens, and about $3.52 to $6.81 with one sequence.
- **What moves the cost most?** Batch size and utilisation, not the card's price per hour: batching cut the cost about 21 times, and a utilisation drop from 100 to 5 percent multiplies it by 20.
- **Why does the hourly price mislead?** The nine rented cards differ by about 6 times in hourly price ($0.89 to $5.29 on the page) and by less than 2 times in cost per token at one sequence.
- **Is on-demand always cheaper than always-on?** Only when your traffic leaves the GPU idle: in the constructed day always-on was 21.7 percent utilised and cost 4.6 times as much per token as starting on demand, ignoring bursts and warm-up latency.
- **How do you decide rent against buy?** Break-even hours are `purchase price / (rent per hour - electricity per hour)`: for a hypothetical $3,000 card and $0.89 rent that is 3,647 hours, 20 months at a 25 percent duty.
- **When does spot pay?** When `(1 - discount) / useful fraction` is below 1: with a hypothetical 60 percent discount and 0.05 to 1 interruptions per hour the cost per useful hour was 42 to 52 percent of on demand.
- **How often should a spot job checkpoint?** About every `sqrt(2c / lam)` hours, where `c` is the checkpoint time and `lam` the interruption rate: 67 minutes at 0.05 per hour and 15 minutes at one per hour for a 112 s checkpoint.
- **What is not on the hourly line?** Cold start (about 2.5 to 2.7 s per GB on this laptop, three runs), billing granularity, egress, storage and idle time.

## Glossary: terms in one line

- **on-demand**: a machine you start and stop at will, billed at the listed rate with no commitment (RunPod's page says per second).
- **spot / preemptible**: spare capacity sold at a discount that the provider can reclaim, with a short notice (AWS: two minutes, best effort; Google: up to 30 seconds of shutdown).
- **utilisation**: the share of the hours you pay for in which the GPU generates tokens you needed.
- **cold start**: the time to start a machine and load the weights before the first token, billed even though no tokens are produced.
- **break-even**: the amount of use at which two ways of buying cost the same.
- **checkpoint**: a saved copy of the model state (for training, parameters, gradients and optimizer state) from which a job can restart.
- **egress**: data leaving a provider's network, which is billed separately from compute; I did not read a price for it in this session.
- **MTok**: a million tokens, the unit of per-token API prices.

---

## Further Reading & Sources

All were opened on 2026-12-24 while writing the lesson.

- [RunPod pricing](https://www.runpod.io/pricing) - the per-hour GPU prices of Program A and the "billed per second" statement.
- [Lambda pricing](https://lambda.com/pricing) - on-demand GPU-hour prices (the instance-size labels were not readable in the text I got) and its note about reserved capacity.
- [Anthropic API pricing](https://platform.claude.com/docs/en/about-claude/pricing) - per-million-token prices for Claude Haiku 5.5, the 50 percent Batch API discount and the prompt-cache read prices.
- [AWS Spot Instance interruption notices](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html) - the two-minute notice, best effort, and the metadata item.
- [Google Compute Engine Spot VMs](https://docs.cloud.google.com/compute/docs/instances/spot) - preemption at any time, the 30-second shutdown, "up to 91%" discounts.
- [AWS EC2 on-demand pricing](https://aws.amazon.com/ec2/pricing/on-demand/) and [Google Compute Engine GPU pricing](https://cloud.google.com/compute/gpus-pricing) - opened, but their text had no GPU hourly prices, so none are used.
- NVIDIA product pages for the bandwidths and power figures: see the source list of lesson 12.

## Next

Continue to **[14-running-models-on-cpu-and-apple-silicon](../14-running-models-on-cpu-and-apple-silicon/README.md)** to see what hardware you already own can do.
