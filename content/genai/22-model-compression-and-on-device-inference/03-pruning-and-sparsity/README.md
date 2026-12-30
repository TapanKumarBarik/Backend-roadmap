# Pruning and Sparsity Explained

A warehouse scanner takes 100 milliseconds to decide whether a parcel needs inspection. An engineer removes half the model’s weights. The next run takes **99 milliseconds**. A second engineer spots something more worrying. The model now lets a damaged parcel through.

Can both results be right? Follow the same parcel through a tiny model, then check the storage bill and the stopwatch. All numbers here are teaching examples.

## Which connection would you cut?

A **weight** tells the scanner how strongly to respond to a signal. The scanner multiplies each input by its weight, adds the four results and sends the parcel for inspection if the score reaches 1.25.

| Signal | Input | Weight | Contribution |
| --- | ---: | ---: | ---: |
| A · Damage flag | 1 | 0.80 | 0.80 |
| B · Clean reads | 2 | −0.10 | −0.20 |
| C · Barcode retries | 10 | 0.05 | 0.50 |
| D · Address mismatch | 1 | 0.40 | 0.40 |

The score is **1.50**. The smallest weight belongs to the barcode reader. Ten retries make its contribution larger than the address mismatch.

**Pruning** removes selected connections. A **mask** records the choice with a one for a surviving wire and a zero for a cut wire. Keep A and D and the mask becomes [1, 0, 0, 1]. Two of the four positions are zero, so the row has **50% sparsity**. The scanner now scores 1.20 and lets the parcel pass.

## Let the inputs change the ranking

Open **Practice → Connections** or [run the simulator separately](/downloads/genai/pr18/lab.html). Start with ten retries and compare **Magnitude** with **Wanda**.

Magnitude keeps the two largest absolute weights. [Wanda](https://arxiv.org/pdf/2306.11695) also considers the inputs a connection typically sees. For each weight in this row, multiply its absolute value by the length of its input column across two calibration examples.

| Signal | Calibration inputs | Column length | Importance |
| --- | --- | ---: | ---: |
| Damage | 1, 1 | 1.414 | 1.131 |
| Clean reads | 2, 2 | 2.828 | 0.283 |
| Retries | 6, 8 | 10 | 0.500 |
| Mismatch | 1, 0 | 1 | 0.400 |

The length of the retry column is the square root of 36 + 64. At 10, it lifts C above D. Keeping A and C gives 0.80 + 0.50 = **1.30**. The parcel goes to inspection again.

Try **Quiet**. With zero and two retries in calibration, C’s importance falls to 0.10. The parcel under test stays the same, yet the selected mask changes. Which shifts in a real warehouse might be missing from a quiet morning sample?

## Can the machine skip the zeros?

A dense matrix still has slots for every zero. **Storage** starts with a four-by-four matrix holding four nonzero values. At two bytes per slot the dense version takes 32 bytes. Compressed sparse row needs eight bytes for values, 16 for columns and 20 for row boundaries. That’s **44 bytes**. Try two-byte indices, then increase the matrix size and watch the final offset.

A regular pattern can make addresses cheaper. In a **2:4** example, keep two entries in each group of four. Keeping three in one group and one in the next gives the right total but breaks the local rule. Check the required grouping axis and look for the selected kernel in the runtime profile. [Mishra and colleagues](https://arxiv.org/pdf/2104.08378) illustrate how the hardware uses position information.

## Find the missing millisecond

In **Timing**, the original request spends 98 ms on unchanged work and 2 ms in the eligible operation. Doubling that operation’s speed reduces it to 1 ms. The request now takes 99 ms. Try **60% eligible**, then **Erase the gain**. A conversion repeated on every request can consume the entire saving.

Finally, compare the errors on 200 reviewed parcels. The original scanner misses two inspections and adds eight unnecessary checks. The candidate misses six and adds four. Both get 190 decisions right. Among the 20 parcels that really need inspection, recall falls from 90% to 70%. An 85% recall requirement rules out this candidate.

[Compare all six masks in the guide](/downloads/genai/pr18/Guide.pdf#page=34), [run the Python checks](/downloads/genai/pr18/Python-project.zip) or [save the formula sheet](/downloads/genai/pr18/Cheat-sheet.pdf). To compare compression techniques, revisit [quantization](../01-weight-quantisation-in-depth/README.md) for smaller values and [knowledge distillation](../04-distillation-for-smaller-serving-models/README.md) for training a smaller student.

[Return to Model Compression and On-Device Inference](../README.md)
