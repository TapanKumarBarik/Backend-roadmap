# Module 08: Cost per Token and Capacity Planning

**GenAI Engineering · Serving at Scale · 45–60 minutes.** Prerequisites: basic request rates, token counts and latency percentiles. This lesson defines the serving terms it uses, and you can do the arithmetic without a GPU.

> [!key] **Size a serving fleet from demand and a benchmark that meets your latency target.** Count input and output tokens separately, measure the request mix at several offered rates, leave capacity for bursts and failures, then compare the *full* cost with a managed API. A GPU's maximum tokens per second is not a usable capacity number if users are already waiting too long at that rate.

## The decision you are making

An assistant receives requests all day. You must decide how many replicas to run, what they will cost, and whether to serve the model yourself or buy inference from an API. A spreadsheet with only “GPU price ÷ peak tokens per second” gives a deceptively cheap answer: it assumes continuous peak use, no queue, no failures and no difference between reading a prompt and generating an answer.

This lesson uses a **made-up workload and made-up prices**. They are arithmetic inputs, not current hardware benchmarks or vendor quotes. Replace every number with measurements and quotes for your model, hardware, region and traffic before making a real purchase.

By the end, you should be able to:

1. turn a daily request forecast into peak requests and input/output token demand per second;
2. find a per-replica rate that still meets a user-facing latency target;
3. add explicit headroom and a stated failure reserve;
4. compute a clearly labelled cost per million tokens; and
5. explain when a cheaper-looking option is not yet a valid comparison.

## Start with the workload, not the GPU

Suppose the assistant has this forecast:

| Input | Assumption for this exercise | What to measure in a real service |
|---|---:|---|
| Requests per day | 1,200,000 | Completed and rejected requests, by model and route |
| Input tokens per request | 800 on average | Distribution, especially long prompts and cached prefixes |
| Output tokens per request | 200 on average | Distribution, stop reasons and output limits |
| Short peak | 4 times the daily average request rate | One-minute and five-minute arrival windows, not just daily totals |
| User target | p95 time to first token at most 0.8 s; p95 time per output token at most 50 ms | Client-visible timings under the actual request mix |

**Pause and calculate.** How many requests arrive per second on average and at the short peak? At that peak, how many input and output tokens arrive each second? Do not add input and output tokens before you record them separately.

<details>
<summary>Work it out</summary>

There are 86,400 seconds in a day. Average demand is `1,200,000 / 86,400 ≈ 13.89` requests/s. The short peak is about `13.89 × 4 ≈ 55.56` requests/s. Using the unrounded rate and the *assumed average lengths*, this is about **44,444 input tokens/s** and **11,111 output tokens/s**. Those figures describe traffic, not what one GPU can serve. A long-prompt burst can change the mix even if requests/s stays fixed.

</details>

### Why the two token counts matter

The server first processes the prompt (**prefill**) and then produces output tokens (**decode**). The phases have different work and memory patterns. Prompt length also affects the KV cache kept while a request is active. A prefix cache may reduce repeated prefill work, but it does not remove the incoming request or guarantee that an API stops billing those input tokens. Record cache hits and billing rules separately.

```mermaid
flowchart LR
    A["Arrival forecast<br/>requests per second"] --> B["Prompt mix<br/>input tokens"]
    A --> C["Answer mix<br/>output tokens"]
    B --> D["Benchmark the same mix<br/>at several offered rates"]
    C --> D
    D --> E["Highest rate meeting<br/>latency and error targets"]
    E --> F["Planning fraction<br/>and failure reserve"]
    F --> G["Replicas and daily cost"]
```

**Units check:** `(requests/second) × (input tokens/request) = input tokens/second`. Keep the measurement window and the token-counting convention beside the number. Characters, words and tokens are not interchangeable.

## Measure usable capacity

Run the candidate model and server configuration with a representative prompt-and-output mix. Sweep the *offered* request rate. Record completed requests/s, failures, client-visible time to first token (TTFT), time per output token (TPOT) and end-to-end latency. TTFT includes queueing, so it can rise sharply even while aggregate tokens/s looks impressive. [vLLM's benchmark documentation](https://docs.vllm.ai/en/v0.36.0/benchmarking/cli/) defines its timing points and warns that metric names can differ between tools. [NVIDIA's inference metrics guide](https://docs.nvidia.com/nim/benchmarking/llm/metrics) also separates TTFT, end-to-end latency, token latency and throughput.

Here is an **illustrative benchmark**, not a measurement of any named GPU or model. Each row uses the same 800-input/200-output-token workload. The targets are p95 TTFT ≤ 0.8 s, p95 TPOT ≤ 50 ms and errors below 0.5%.

| Offered requests/s to one replica | Completed requests/s | p95 TTFT | p95 TPOT | Errors | Decision |
|---:|---:|---:|---:|---:|---|
| 2 | 2.0 | 0.30 s | 28 ms | 0% | Pass |
| 4 | 4.0 | 0.48 s | 34 ms | 0% | Pass |
| 5 | 5.0 | 0.65 s | 40 ms | 0.2% | Pass |
| 6 | 5.3 | 1.20 s | 60 ms | 1.0% | Fail: queue and errors grow |

Five requests/s is the highest **measured** rate that passes in this exercise. It is not a universal GPU throughput figure. To protect against short bursts, changing prompt lengths and noisy neighbours, suppose the team plans to use **65% of that measured rate**: `5 × 0.65 = 3.25` requests/s per replica. The 65% is an explicit planning choice; validate it under burst tests rather than treating it as a law.

> [!tip] Record the exact model revision, tokenizer, quantization, context limit, GPU type and count, server version, batching settings, prefix-cache state, prompt-length distribution and concurrency. A tokens/s figure without those conditions cannot size another workload. Sweep both arrivals and concurrency, warm the system, then inspect the tails and failures as well as the mean.

## Size the fleet and state the failure you can survive

At the short peak, the serving replicas needed are:

$$N_{\mathrm{serve}} = \left\lceil\frac{\text{peak requests/s}}{\text{planned requests/s per replica}}\right\rceil = \left\lceil\frac{55.56}{3.25}\right\rceil = 18.$$

If the requirement is “continue serving that peak after **one replica** fails,” provision **19**: one can disappear and 18 remain. This is an *N+1 replica* reserve. It does **not** promise survival of an entire zone failure, a bad model rollout, or a shared network outage. State each failure target separately before adding its capacity.

Do not infer 5 requests/s by dividing a synthetic maximum output-tokens/s number by 200. Prefill and decode share resources, active requests occupy KV cache, and queueing affects the p95 target. If the workload changes to long documents or longer answers, **rebenchmark at that new mix**. The token-demand calculation identifies what changed; the benchmark determines whether the same replica rate still passes.

### A runnable planning worksheet

This pure Python example repeats the arithmetic. Its prices are **illustrative dollars**, not a provider quotation. The API price charges input and output tokens separately. The GPU price covers the replica GPU only.

```python
from math import ceil

requests_per_day = 1_200_000
input_per_request = 800
output_per_request = 200
peak_factor = 4
measured_slo_rps = 5.0
planning_fraction = 0.65
gpu_dollars_per_hour = 2.00

average_rps = requests_per_day / 86_400
peak_rps = average_rps * peak_factor
safe_rps = measured_slo_rps * planning_fraction
serving_replicas = ceil(peak_rps / safe_rps)
provisioned_replicas = serving_replicas + 1

daily_input = requests_per_day * input_per_request
daily_output = requests_per_day * output_per_request
gpu_dollars_per_day = provisioned_replicas * 24 * gpu_dollars_per_hour
api_dollars_per_day = (
    daily_input / 1_000_000 * 0.50
    + daily_output / 1_000_000 * 2.00
)

print(f"Average: {average_rps:.2f} requests/s")
print(f"Peak: {peak_rps:.2f} requests/s")
print(f"Peak demand: {peak_rps * input_per_request:,.0f} input tokens/s, {peak_rps * output_per_request:,.0f} output tokens/s")
print(f"Safe capacity: {safe_rps:.2f} requests/s per replica")
print(f"Serving: {serving_replicas}; with one-replica reserve: {provisioned_replicas}")
print(f"Daily tokens: {daily_input:,} input, {daily_output:,} output")
print(f"GPU-only cost: ${gpu_dollars_per_day:,.2f}/day")
print(f"GPU-only blended cost: ${gpu_dollars_per_day / ((daily_input + daily_output) / 1_000_000):.2f} per million total tokens")
print(f"Illustrative API cost: ${api_dollars_per_day:,.2f}/day")
```

```text
Average: 13.89 requests/s
Peak: 55.56 requests/s
Peak demand: 44,444 input tokens/s, 11,111 output tokens/s
Safe capacity: 3.25 requests/s per replica
Serving: 18; with one-replica reserve: 19
Daily tokens: 960,000,000 input, 240,000,000 output
GPU-only cost: $912.00/day
GPU-only blended cost: $0.76 per million total tokens
Illustrative API cost: $960.00/day
```

**Check the denominators.** The `$0.76` is GPU dollars divided by **1,200 million total input-plus-output tokens** delivered during this assumed day. It is not an output-token price and excludes CPU, RAM, networking, storage, observability, engineering time and failed or retried requests. The API's `$960` uses different made-up prices: `$0.50` per million input tokens and `$2.00` per million output tokens. Quoting the two blended numbers as if they covered the same things would mislead a buyer.

## Build or buy: compare the same service

The worksheet puts GPU-only self-hosting at `$912/day` and a managed API at `$960/day`. **That $48 gap is not a decision.** The self-hosted side still needs supporting machines, deployment and monitoring, reserve capacity, upgrades and people on call. The managed side may charge for cached prompts, retries, fine-tuning, tools or egress under its own contract. Model quality, supported context length, data residency, privacy requirements and uptime obligations also have to match.

Use this comparison sheet for a real decision:

| Question | Self-hosted evidence | Managed evidence |
|---|---|---|
| Same work? | Model quality, context, tokenizer and request mix | Equivalent quality and limits, measured on the same evaluation set |
| Latency at peak? | Fleet test with routing, p95 TTFT/TPOT, failures and queue time | Client-side p95 under the contract's limits and rate limits |
| How billed? | GPU-hours, support machines, networking, storage and staff | Separate input/output rates, caching, retries and any minimum commitment |
| How resilient? | Replica, zone and rollout failure tests | Provider SLA, fallbacks and regional availability |
| What can change? | Hardware cost, utilization, workload mix | Prices, limits and contract terms |

Autoscaling can reduce GPU-hours during quiet periods, but it is not free capacity. Measure how long a replica takes to start and load the model, how quickly traffic rises, and what minimum warm pool keeps TTFT within target. A daily average and a 4× peak do **not** specify how many hours to run each replica; do not invent autoscaling savings from those two numbers.

## A sizing review before launch

1. **Collect a trace.** Count input and output tokens with the deployed tokenizer. Save distributions by route and time window, not only averages. Separate cache hits and misses.
2. **Write the SLO.** Name p95 or p99 TTFT, TPOT, end-to-end latency, error rate, region and test window. “Fast enough” cannot be benchmarked.
3. **Sweep the load.** At each rate, observe accepted, completed, failed and queued requests. Check p95 latencies and KV-cache pressure. [vLLM's server metrics](https://docs.vllm.ai/en/latest/design/metrics/) expose prompt/generation tokens, queue time, waiting requests and KV-cache usage for this purpose.
4. **Pick the measured passing point.** Apply a stated planning fraction and calculate peak replicas. Test a long-context slice and a burst; if either fails, lower the usable per-replica rate and recalculate.
5. **Reserve for a named failure.** Remove one replica during a peak test for an N+1 claim. Test an entire zone separately if that is a requirement.
6. **Price the same boundary.** Put hardware, utilization, supporting services and operations beside the provider's bill. Include a sensitivity case for longer outputs and a second for lower utilization.
7. **Revisit the plan.** Alert when token mix, queue time, cache hit rate, error rate or price changes enough to invalidate the benchmark.

## Try it yourself

**Exercise 1 — request mix.** Change `output_per_request` from 200 to 300 in the worksheet. What happens to daily output tokens and the illustrative API bill? Can you keep the 5 requests/s benchmark without a new test?

<details><summary>Answer</summary>

Daily output becomes `1,200,000 × 300 = 360,000,000` tokens. At the stated `$2.00` per million output tokens, output cost is `$720`; input cost remains `$480`, so the illustrative API total is **$1,200/day**. Do **not** reuse the 5 requests/s benchmark: decode work and request duration changed. The worksheet can show the new token demand, but replica count needs a benchmark for the 800-input/300-output mix.

</details>

**Exercise 2 — failure target.** The 19-replica plan claims one-replica survival at the short peak. What does it prove about losing one of two equal zones?

<details><summary>Answer</summary>

Nothing. Losing one of two roughly equal zones could remove about half the fleet, leaving far fewer than the 18 serving replicas required at peak. A zone-failure requirement needs a placement and capacity plan for that specific failure, followed by a test.

</details>

**Exercise 3 — misleading unit.** An estimate says “$0.76 per million output tokens” after dividing `$912` by the day's 1,200 million tokens. Identify the error.

<details><summary>Answer</summary>

The denominator included **960 million input** plus **240 million output** tokens. `$0.76` is per million *total* tokens and covers only GPU-hours. If a report uses output tokens as its denominator, it must use 240 million and label the same `$912` as `$3.80 per million output tokens`—still GPU-only, and still not a causal allocation of prefill versus decode cost.

</details>

## Interview check

> **“Why can't I divide GPU price by the highest published tokens/s and call that cost per token?”** Published throughput may use another model, length mix, batch size, quantization or latency target. Even a valid peak result says nothing about low-load hours, queueing or spare replicas. Benchmark your own mix at a passing SLO point, then divide the *cost over a time window* by the *tokens delivered in that same window*.

> **“Which number would you watch first after deploying the fleet?”** Watch client-visible p95 TTFT alongside offered/completed requests and queue time. It reveals overload before an average throughput chart does. Also watch TPOT, errors, token mix and KV-cache pressure to identify why latency moved.

> **“Does N+1 make my service highly available?”** It covers one replica loss at the planned peak if traffic can be routed to the survivors. It says nothing by itself about a zone, shared dependency, bad release or cold replacement time.

## Sources and next step

- [vLLM benchmarking CLI and latency metric definitions](https://docs.vllm.ai/en/v0.36.0/benchmarking/cli/) — what a serving benchmark measures and how TTFT/TPOT are defined.
- [vLLM serving metrics](https://docs.vllm.ai/en/latest/design/metrics/) — queue, token, latency and KV-cache measurements to inspect in production.
- [NVIDIA NIM inference metric definitions](https://docs.nvidia.com/nim/benchmarking/llm/metrics) — another primary reference for throughput and client-visible latency; compare definitions before comparing numbers.

The next lesson is the [serving-fleet capstone](../09-capstone-size-and-design-a-serving-fleet/README.md): apply this worksheet to a full design with routing and failure tests.

---

Previous: [Scheduling for Latency Targets](../07-scheduling-for-latency-targets/README.md) · Next: [Capstone: Size and Design a Serving Fleet](../09-capstone-size-and-design-a-serving-fleet/README.md) · Track overview: [Track: Serving at Scale: Parallelism and Routing](../README.md)
