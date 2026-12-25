// The words of three pieces of the training and fine-tuning track (lessons 12, 13 and 15: lib/play/widgets/genai{LoraSize,Nf4Quantizer,QuantBlock}.js, group "genail"). Loaded with
// the piece, never from the first-page bundle.
export const PLAY_GENAI_L = {
  lora: {
    label: 'The size of a LoRA adapter against its rank, and the memory it saves',
    toy: 'Arithmetic only, from the shapes in the config.json of two models, the same sums as lora_counts.py and lora_memory.py in the lesson. Nothing is trained here. Training memory is weights, gradients and optimizer state only: activations are not in it, and they can be large. A real run also depends on the library, the optimizer and the precision.',
    modelLabel: 'Model',
    models: { qwen: 'Qwen2.5-0.5B', llama: 'Llama-3-8B' },
    rank: 'Rank r',
    rankValue: (r) => `Rank r = ${r}`,
    setsLabel: 'Matrices that get an adapter',
    sets: { qv: 'q, v', attention: 'attention (q, k, v, o)', all: 'all 7 linear' },
    matrixLabel: (name) => `Adapt ${name}`,
    facts: {
      adapter: 'Adapter numbers',
      ofBlock: 'Of the 7 block matrices',
      ofTotal: 'Of the whole model',
      file: 'File at 16 bits',
      perRank: 'Each +1 of rank adds'
    },
    factNotes: {
      adapter: (layers) => `over ${layers} layers`,
      ofBlock: (n) => `of ${n} weights`,
      ofTotal: (n) => `of ${n} parameters`,
      file: 'two bytes a number'
    },
    none: 'No matrix is selected, so there is no adapter: the model is the pretrained model.',
    tableTitle: 'Where the numbers are',
    tableHead: ['Matrix', 'd_in x d_out', 'One layer', 'All layers'],
    tableFormula: 'One matrix holds r x (d_in + d_out) numbers: A is r x d_in and B is d_out x r.',
    tableTotal: 'Total',
    memoryTitle: 'Training memory: weights, gradients, optimizer state',
    fullLabel: 'Full fine-tuning',
    loraLabel: 'LoRA',
    memoryNote: 'Full: 16 bytes a parameter (16-bit weight, 16-bit gradient, 32-bit master copy, two 32-bit Adam moments). LoRA: the frozen base at 2 bytes a parameter, then 16 bytes for each adapter number (32-bit weight, 32-bit gradient, two 32-bit moments).',
    gb: (x) => `${x} GB`,
    loraSplit: (base, adapter) => `base ${base} GB + adapter state ${adapter} GB`,
    ratio: (x) => `${x} times less than full fine-tuning.`,
    baseShare: (pct) => `The frozen base is ${pct}% of the LoRA memory: a bigger rank moves the adapter, not that.`,
    sumLine: (set, r, n, pct) => `${set} at r = ${r}: ${n} numbers, ${pct}% of the 7 block matrices.`,
    fits: (full, lora, fullFits, loraFits) => `On a 24 GB card, before activations: full fine-tuning needs ${full} GB (${fullFits ? 'fits' : 'does not fit'}) and LoRA needs ${lora} GB (${loraFits ? 'fits' : 'does not fit'}).`
  },

  nf4: {
    label: 'The 16 levels of NF4 against 16 even levels, and what the block size does to the error',
    toy: 'The weights are 16,384 random numbers from a bell curve with spread 0.02, drawn with the lesson\'s seed (random.Random(0)), not a real layer. The levels are rebuilt from the QLoRA recipe, as in nf4_from_scratch.py. A real model\'s weights are only roughly bell-shaped, and the loader stores the scales too.',
    rulerTitle: 'Where the 16 levels sit between -1 and +1 of a block\'s largest weight',
    rows: { nf4: 'NF4', uniform: 'Even' },
    rulerLabel: 'The 16 NF4 levels and the 16 evenly spaced levels, from -1 to +1',
    weight: 'A weight, as a fraction of its block\'s largest weight',
    weightValue: (v) => `Weight = ${v}`,
    readout: (name, v, level, err) => `${name}: ${v} rounds to ${level}, off by ${err}.`,
    readoutNote: 'Near zero NF4 has levels close together, where most weights are; far out it has few, because few weights are there.',
    gapsLine: (near, far) => `NF4 gap beside zero ${near}, at the end ${far}. The even levels are 0.133 apart everywhere.`,
    errorTitle: 'Round-trip error by block size',
    outlier: 'Put one outlier (0.4, twenty times the spread) among the weights',
    tableHead: ['Block size', 'Bits per weight', 'NF4 RMS error', 'Even RMS error'],
    tableNote: 'RMS error of a 4-bit round trip. With the outlier on, the error is measured on the other 16,383 weights. Bits per weight are 4 plus 32 over the block size: one 32-bit scale a block.',
    noOutlier: (nf, ev) => `Without an outlier NF4 is the lower at every block size (${nf} against ${ev} at block 64), and both get worse as the block grows: a bigger block has a bigger largest weight, so every level is coarser for the typical weight.`,
    withOutlier: (b64, b16k, times) => `With the outlier, block 64 keeps the other weights at ${b64}, but one scale for all 16,384 weights gives ${b16k}, ${times} times worse: the outlier sets the scale for all of them.`,
    blockLabel: 'Block size to look at',
    blockTitle: 'The first block of weights',
    blockLine: (size, scale, step, zeros) => `Block ${size}: scale ${scale}. The first NF4 level above zero is ${step} in weight units, and ${zeros} of its ${size} weights come back as exactly zero.`,
    blockSizes: (n) => `${n}`
  },

  quant: {
    label: 'Quantize one block of 32 weights in the GGML Q8_0 and Q4_0 formats, step by step',
    toy: 'The weights are random numbers from a bell curve with spread 0.02, drawn with the lesson\'s seed, not a real layer. The two formats are the ones in llama.cpp, written out as in ggml_blocks.py of the lesson. Real files also use other formats (the K-quants) and keep some tensors in 16 bits.',
    formatLabel: 'Format',
    formats: { q8_0: 'Q8_0 (8 bits)', q4_0: 'Q4_0 (4 bits)' },
    stepLabel: 'Quantize one block',
    unit: 'Step',
    cellIndex: (i) => `weight ${i}`,
    titles: ['The block: 32 weights', 'Find the scale', 'Keep the scale in 16 bits', 'Divide by the scale and round', 'Pack into bytes', 'Read it back', 'All 512 blocks of the matrix'],
    captions: [
      (f) => `A block is 32 weights. ${f === 'q8_0' ? 'Q8_0' : 'Q4_0'} stores them as one scale and 32 small integers, so a weight keeps only a few of its digits.`,
      (f, o) => (f === 'q8_0'
        ? `Largest magnitude in the block: ${o.amax}. The scale is that divided by 127, the largest int8 code: ${o.d}.`
        : `The weight of largest magnitude, with its sign: ${o.signed} (weight ${o.at}). The scale is that divided by -8: ${o.d}, negative here because the weight is positive.`),
      (f, o) => `The scale is stored as a 16-bit float, not the 64-bit number above: ${o.d} becomes ${o.scale}. Every weight is restored with the stored scale, not the exact one.`,
      (f, o) => (f === 'q8_0'
        ? `Each weight divided by the scale and rounded to a whole number between -127 and 127. The largest weight (weight ${o.at}) is exactly ${o.top}.`
        : `Each weight divided by the scale, plus 8.5, cut to a whole number from 0 to 15. The largest weight (weight ${o.at}) becomes ${o.top}, the lowest code: the scale is chosen so that the largest weight lands exactly there. In brackets, the number each code stands for (the code minus 8).`),
      (f, o) => `${o.n} bytes: 2 for the scale, then ${f === 'q8_0' ? '32, one a weight' : '16, two nibbles each: the low nibble of byte j is weight j, the high nibble weight j + 16'}. ${o.bits} bits a weight.`,
      (f, o) => `Each code times the stored scale. Weight 0 was ${o.w0} and comes back as ${o.b0}. The largest error in this block is ${o.worst}, at weight ${o.worstAt}.`,
      (f, o) => `All ${o.blocks} blocks of 16,384 weights: ${o.bytes} bytes against ${o.fp16} in 16 bits, ${o.bits} bits a weight, RMS error ${o.rmse}, which is ${o.relative} of the weights' own spread.`
    ],
    scaleFacts: {
      largest: 'Largest magnitude',
      signedLargest: 'Largest, with sign',
      exact: 'Scale (exact)',
      stored: 'Scale (16-bit)',
      bits: 'Scale bits'
    },
    totalsLabels: { bytes: 'Bytes', bits: 'Bits a weight', rmse: 'RMS error', relative: 'Relative error' },
    totalsNote: 'Q4_0 costs about half the bytes of Q8_0 and has about sixteen times the error.',
    bytesNote: 'Hex bytes. The first two are the scale, little end first.',
    byteLabel: (i, v) => `byte ${i}: ${v}`
  }
};
