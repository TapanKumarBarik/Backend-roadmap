# Quantization Explained

BackendRoadmap · Episode 16 · Michael (synthetic voice). Examples use small illustrative tensors.

## 00:00:00  Can eight billion weights fit?

You download a four gigabyte language model. Your machine has eight gigabytes free. The first question works beautifully. Halfway through a long conversation, the application runs out of memory. Where did the other four gigabytes go? And how did eight billion numbers fit inside four gigabytes in the first place?

Welcome to BackendRoadmap. I'm Michael. Let's unpack that download one number at a time. Imagine our model contains exactly eight billion learned weights. If we give every weight thirty two bits, each takes four bytes. Multiply by eight billion. You need thirty two billion bytes. I'll count in decimal gigabytes throughout, so that's thirty two gigabytes before we even open the chat.

Cut the width in half and the raw weights take sixteen gigabytes. Eight bits per weight gets us down to eight gigabytes. At four bits we can pack two weights into a single byte. That's how we got four. These are payload calculations. We still owe the computer instructions for interpreting those tiny numbers, and we haven't budgeted a single byte for the conversation.

Imagine a shop with price labels that can only show whole dollars. An item costing four dollars and fifty eight cents becomes five. Another costing four twelve becomes four. You've saved space on each label, but you've changed the bill. If the shop sells a thousand copies of the first item, will the rounding errors magically cancel out?

Each copy was rounded in the same direction. A thousand copies would add four hundred and twenty dollars to the bill. So the owner asks a better question. Could the labels count dimes? Forty six dimes gets much closer. Counting cents would be exact here, but the label would have to hold four hundred and fifty eight. Suddenly the choice of unit matters as much as the label.

A neural network has its own price labels. A weight tells a connection how strongly to influence a calculation. We'll keep every connection in our example, but store a nearby value for each weight. If you watched our mixture of experts episode, keep that distinction in mind. Choosing which weights participate in a calculation and choosing how to represent each weight are independent decisions.

We'll follow one weight, zero point seven three, from a floating point number to a four bit code. Then we'll put it back inside a tiny network and see whether the final decision changes. You'll be able to repeat the calculation by hand, and later in a simulator where you can move the numbers yourself. No model download or programming experience is needed.

As we go, keep three columns on a piece of paper. How much space did we save? Which answers changed? And how long did a request take? A smaller file answers only the first question. To tackle the second, we need to see what a number actually looks like in memory. Let's open a single thirty two bit weight.

## 00:04:14  What FP32 actually stores

Before we look at zero point seven three, use a number that behaves beautifully in binary. Six and a half. You could write it as sixty five tenths, or as point six five times ten. You've moved the decimal point and adjusted the multiplier to compensate. A computer does something similar with powers of two. That's the floating part of floating point.

Write four, two, one and a half across the top of your page as four separate column headings. Put a one under four, another under two, a zero under one, and a one under the half. Read across with the point just before the last digit. One one zero point one. Add up the columns with ones and we're back at six and a half.

Slide the point left twice until exactly one leading one remains. We get one point one zero one in binary. Moving left twice divided our value by four, so multiply it back by four. The little two in the exponent tells us how many places we moved the point. It lets one format describe both a microscopic measurement and a very large distance.

Here's the layout of a normal FP32 value. A single bit records the sign. Eight bits encode the exponent. Twenty three hold the fraction following that leading one. For ordinary normalized values the leading one is always there, so we can leave it out of storage. Zero, exceptionally small values and special patterns follow separate rules. We'll meet some of those shortly.

Six and a half is positive, so our sign is zero. Add a fixed offset of one hundred and twenty seven to our exponent of two. The stored exponent is one hundred and twenty nine. That's a one at either end of the eight exponent slots. Finally write one zero one into the fraction and fill the remaining twenty places with zeros.

Let's check. Recover the invisible leading one. In the fraction, the first place contributes a half, the second contributes nothing, and the third contributes an eighth. That gives one and five eighths. Subtract the offset from the exponent field and we get two. Multiply by two squared. Six and a half comes back exactly. What single bit would you flip to get negative six and a half?

Just flip the sign. Now go back to our weight. Seventy three hundredths has a factor of five in its reduced denominator. Adding up a finite number of binary fractions can only produce powers of two in that denominator. So our digits keep going. Even FP32 rounds this decimal. The stored value is slightly above point seven three, by about nineteen billionths.

Imagine a camera whose zoom changes as you move. Around one, adjacent FP32 numbers are extremely close together. Near a million the gaps are visibly wider. The exponent picks the neighborhood. The fraction chooses a house in that neighborhood. If we cut the entire address down to sixteen bits, what happens to the neighborhoods and the houses? Let's do that split next.

## 00:08:29  FP16 and the missing increment

The sign still needs one bit. Standard half precision uses five bits for the exponent and ten for the fraction. We can reach fewer neighborhoods and identify fewer houses within each one. Engineers call those two properties range and precision. You can have a problem with either. Let's give each problem a separate example so you'll recognize it when it happens.

First try six and a half again. The new exponent offset is fifteen. Add two and store seventeen. We still have room for one zero one followed by seven zeros in the fraction. Decode exactly as before. We used half the storage and lost absolutely nothing on this particular number. Whether a conversion hurts depends on the values you're converting.

Here comes our less cooperative weight. In half precision the closest representable value is point seven two nine nine eight zero four six eight seven five. You can see it sits just below the original. Look at the distance, roughly twenty millionths. For a single multiplication that can sound impressively small. Let's test precision somewhere else.

Between one and two, the exponent is fixed. Ten fraction bits give us a thousand and twenty four equally spaced steps across that interval. Half a step is about point zero zero zero four eight eight. Start at one and try to add point zero zero zero four. Which representable number is closer, the one we started at or the next tick to the right?

We're still closer to one. Imagine rounding back to half precision after every addition. Repeat the very same addition ten times and you'll stay at one every time. An exact running total would reach one point zero zero four. If you've ever watched a small training update seem to disappear, this is one mechanism worth investigating. The order and precision of accumulation matter.

Think of a cashier who keeps the running total in cents and only rounds when printing the final receipt. Many mixed precision computations do something similar. They read smaller operands but keep a wider running sum. You still inherit any error already present in the inputs. What you save is the repeated rounding of your growing total to a coarse format.

Now try seventy thousand. The largest finite positive value in standard FP16 is sixty five thousand five hundred and four. With ordinary rounding to nearest, seventy thousand overflows to infinity. Another sixteen bit format, BF16, gives eight bits to the exponent but only seven to the fraction. It can reach much larger magnitudes, at the price of coarser spacing near one.

Both floating point formats carry an exponent with every number. What if a whole shelf of weights could agree on a common unit instead? We could write that unit once, and give each weight a tiny integer label. This is where our shopkeeper's idea of counting dimes becomes useful. Next we'll make an eight bit ruler and measure a real row of weights.

## 00:12:44  Build an INT8 ruler

An eight bit box has two hundred and fifty six possible patterns. A common signed interpretation assigns them integers from negative one hundred and twenty eight through positive one hundred and twenty seven. For our first example, we'll leave the extra negative code unused. That gives us the same number of steps in each direction from zero. Keep this convention in mind when comparing libraries.

Here's a tiny row from our imaginary network. Negative one point four, negative point one six, positive point zero four, and our old friend point seven three. Which weight sits farthest from zero? It's the first one. Its sign doesn't matter when measuring distance. We need our ruler to reach at least one point four in either direction.

We have a hundred and twenty seven steps from the center to the positive end. Divide one point four by a hundred and twenty seven. Each little step represents about point zero one one. This number is called the scale. It's measured in units of real weight per code step. Keep the full fraction in your calculator. Rounding the scale now would introduce another error.

Take point seven three and divide by that scale. How many steps from zero would we need? A little over sixty six. Round to the nearest integer, giving sixty six. Check it against the allowed limits. It's inside, so store it. If I mailed you just the number sixty six without the ruler, could you tell me the original weight?

You couldn't. Sixty six pennies and sixty six dollars are different amounts. Send the scale too. Multiply sixty six by one point four over one hundred and twenty seven. We get about point seven two seven five six. This is called dequantization. It returns a floating point approximation. Any digits discarded when we rounded to sixty six are gone.

The largest negative weight lands right on negative one hundred and twenty seven. Negative point one six rounds to negative fifteen steps. Point zero four becomes four steps. And our final value became sixty six. Notice how the small positive signal still has its own label. If the real input had been exactly zero, the code would also be zero on this symmetric grid.

Between adjacent ticks, the greatest distance to the closer tick is half the spacing. For this row that's about five and a half thousandths. We get that guarantee because we round to nearest, assume exact scale arithmetic, and stay inside the endpoints. Give this frozen ruler a new weight of two and the closest endpoint is one point four. How large is that error?

The miss is six tenths. That's more than a hundred half steps. Clipping to a limit is a different source of loss from rounding between neighbors. We'll use both effects later when handling unusual values. First keep all four original weights fixed and shrink the labels. With only four bits available, which of our signals will disappear completely?

## 00:16:59  INT4 and the vanishing signal

Four bits give sixteen distinct patterns. With ordinary signed four bit integers we can count from negative eight through positive seven. Again we'll use the symmetric subset, leaving negative eight aside. Count seven steps left, seven right, and one tick at zero. That's fifteen usable ticks. Other four bit schemes use all sixteen, sometimes at very different positions.

We still have to reach a magnitude of one point four, but only seven steps to get there. Divide one point four by seven. Each step now represents two tenths. Picture a staircase with the same height as before and far fewer stairs. Each jump is much bigger. Trace our old weight up those stairs. Where should point seven three land?

Point seven three divided by point two is three point six five. Four steps is closer than three. Store the integer four. When we multiply it back by the scale, we recover point eight. The error is positive point zero seven. Compare that to the small negative miss we saw at eight bits. Even the direction of the error has changed.

Try point zero four. That's only one fifth of a step. It rounds to the center. A small positive connection now contributes exactly zero whenever we use this approximation. In a moment we'll see why even that can matter. First predict the code for negative point one six. Does it vanish as well, or does it keep its sign?

It survives. Minus point one six is minus point eight steps, closer to negative one than to zero. Decode that as negative point two. Read the whole row aloud. Negative one point four, negative point two, zero and point eight. These four tiny labels contain just sixteen bits of payload. That's the same space as a single half precision number.

Let's actually pack them. Use the usual two's complement bit patterns, and put the first code in the high half of the byte. For negative seven, add sixteen and write nine in binary. That's one zero zero one. Negative one is four ones. Together they make the hexadecimal byte nine F. The next pair, zero and four, makes the byte zero four.

Suppose we store one two byte scale alongside those two bytes of labels. We've spent four bytes for four weights. That's an average of eight bits per weight even though the codes use four. Our scale may itself round slightly in storage. We'll keep using the exact mathematical scale for the worked examples, and include the metadata when we estimate real memory.

So far, the center of every ruler was zero. Imagine measuring brightness after a layer has removed every negative value. A symmetric ruler leaves all those negative positions unused. Could we slide the labels sideways so that every position is useful? We'll do that next, and learn why an integer zero sometimes means a negative number.

## 00:21:13  Shift the grid with a zero point

Switch to an unsigned four bit container. We have integers zero through fifteen. Suppose a sensor only produces values from zero to three. Fifteen intervals across a width of three give a step of point two. Zero maps to zero, and three maps to fifteen. All the labels are useful now. The same strategy can work when just a few readings are negative.

A second sensor measures a correction. Its lowest reading is negative point six and the highest is positive two point four. We still have three units of width, so the step remains point two. Put code zero at the left endpoint. Now start there and count how many steps you need to reach real zero. Where do you end up?

Three steps. We call three the zero point. It's the integer code assigned to real zero. This detail sounds small until you add padding around an image. Fill a border with the literal code zero and the next layer sees a border of negative point six. Fill with three and it sees the intended zeros. A wrong offset can turn padding into a visible signal.

Return to our weight. Divide by the step and round to four as before. Then add the zero point, three, to get code seven. Finally constrain the result to the allowed code range. That's the affine convention we're using. We round the scaled value first. This detail matters for exact half steps when a rounding rule prefers even integers.

Reading the value back goes in reverse. Subtract three from the stored code seven and multiply the remaining four by point two. We recover point eight again. Same approximation, different stored bits. A file reader that knows the width but misses the zero point would multiply seven directly by point two and report one point four, a completely different answer.

Send a new reading of three to this second sensor. Fifteen steps plus the offset would produce eighteen. Four unsigned bits can only reach fifteen. Clamp the code to fifteen and decode. We're stuck at two point four. Notice how the first sensor could represent three perfectly with exactly the same bit budget. The interval you expect determines what you can recover.

Let's land exactly between neighbors using ideal arithmetic. A real half divided by point two is two and a half steps. With ties to even, choose two. Add the offset three to store five. Decode that as point four. A different tie rule could produce point six. When two implementations disagree on a boundary, check the rounding convention and the precision of the stored scale.

So far each row of weights or each sensor shared one ruler. That's easy to store, and cheap to describe. What if one reading is a hundred times larger than all the others? Do we really want it setting the spacing for everybody else? Next we'll split a row in two and measure exactly what that choice buys us.

## 00:25:28  Outliers and group size

Consider a row of eight weights. The first four are small. Even the largest is just point three five. The second half climbs all the way to seven. Imagine photographing a candle next to a bright window. Expose for the bright sky and you lose detail around the candle. A single shared scale can do exactly that to the small end of a weight distribution.

Use our symmetric four bit recipe. The largest magnitude is seven. Divide by seven and you get a step of one. Our first four values are all below half a step. Every one rounds to zero. We've preserved the brightest part of the photograph perfectly, but the candle has completely disappeared. Can we rescue it while keeping the four bit labels?

Give each half of the row its own scale. For the first group divide point three five by seven. That's point zero five. For the second group the scale stays at one. We have changed the agreement about who shares a ruler. Now point zero four gets its own nonzero code, and the giant seven can still be represented exactly in its separate group.

The four small weights now come back as point zero five, point one five, point two and point three five. Three miss by a hundredth and one is exact, using ideal scales. Previously the absolute errors in that first group added to point seven four. Now they add to point zero three. That's a substantial improvement, but what did the extra scale cost?

Eight four bit codes take thirty two bits. At sixteen bits per scale, two scales take another thirty two. That makes sixty four bits, versus forty eight with a single scale. The numbers look extreme because our groups are tiny. Try a more realistic accounting example. How many extra bits per weight does one sixteen bit scale cost across a group of one hundred and twenty eight?

One eighth of a bit per weight on average. Add four bits of payload to get four point one two five bits per weight. Across eight billion weights, that's four point one two five decimal gigabytes. This assumes full groups, tightly packed codes, no zero points, and every weight eligible. An actual file may include other tensors at higher precision and alignment padding.

Picture a matrix where each row produces one output. A scale for the whole matrix is per tensor. One per row in this layout is per output channel. Split each row into shorter consecutive blocks for group quantization. Always check the axis. A library can store that same matrix transposed. The word channel tells you what shares a scale, and the layout tells you where to find it.

Smaller groups helped our tiny values. But suppose the model never uses the input connected to those weights. Have we actually improved anything a customer would notice? To find out, we need to multiply. We'll take the four weights from the earlier example, give them a real input vector, and watch the output move. One tiny weight is about to become surprisingly important.

## 00:29:43  When rounding changes an answer

Imagine a tiny scoring layer that flags support tickets for human review. Four features arrive as zero, one, ten and one. The third feature might count repeated failures. The rule in this toy service is simple. Send the ticket to a person if the score reaches point eight. We'll use exactly the same rule for every version of our four weights.

Multiply each input by its matching weight. The first product is zero. The second is negative point one six. Ten failures times point zero four contributes positive point four. The last product is point seven three. Add them to get point nine seven in our decimal reference calculation. That's seventeen hundredths above the line. The original system sends this ticket to a person.

Here are the eight bit codes again. Since they share one scale, we can distribute that common factor outside the sum in exact arithmetic. Ignore the first weight because its input is zero. Negative fifteen plus forty plus sixty six is ninety one. Multiply by the scale. We get about one point zero zero three. The score changed. Did our handling of the ticket change?

Eight bits kept the same decision. Now try four. The third feature has been multiplied by a zero code. Add negative one and four, then multiply by point two. The result is point six, below our threshold. This time the ticket skips human review. Think about where we lost the most score. Was it the largest weight, or the smallest one?

The largest weight has no influence because the first input is zero. The second term loses four hundredths. The third loses four tenths. The last gains seven hundredths. Together the score drops by thirty seven hundredths. This is why looking only at a histogram of weight errors can miss the practical damage. Each error arrives multiplied by something.

Set the number of failures to zero. The reference now gives point five seven, while four bits still gives point six. The two agree about skipping review. If your calibration set never contained a ticket with repeated failures, would you have discovered the problem from the previous example? This is how the requests you sample can steer the engineering decision.

There's a useful safety check. Measure the distance from the reference score to the decision boundary. If the absolute score change is strictly smaller, it cannot cross. A larger change means you have to check direction. Here the change went down far enough to flip the answer. In a language model you might compare the gap between the top two token scores and changes to both.

A support team might care much more about missing urgent cases than reviewing one extra ticket. So record error size, decision changes and which direction each change went. This one synthetic ticket illustrates a mechanism. It says nothing about accuracy on real traffic. To find a ruler that works for future requests, we'll need a process called calibration.

## 00:33:57  Calibration and clipping

When a trained model is frozen we can inspect the weights directly. The values flowing between layers are another story. These intermediate results are called activations. They change with the prompt. We need some evidence about what tomorrow's activations might look like if we're going to choose their scales today. Collecting that evidence is one purpose of calibration.

Picture the support system going live. Most messages are two sentences. Some customers paste long logs full of numbers. Others switch languages in the middle of a conversation. Collect a permitted, representative sample with those differences intact. Run it through the reference model and observe the layers you plan to compress. Keep separate examples untouched for your final evaluation.

Let's build a deliberately extreme toy distribution. Ninety nine readings equal point four and one equals seven. Choose a symmetric four bit scale from the largest magnitude. The step becomes one. Every ordinary reading rounds to zero, and the exceptional reading is exact. If we scored this decision by adding absolute errors, what total would we get?

Ninety nine times point four is thirty nine point six. Now choose a much tighter endpoint of one point four. Our step becomes point two. All ninety nine ordinary readings are exact. The single seven clips down to one point four, losing five point six. If total absolute error is our objective, the tighter range wins easily. Now let's change only how we score it.

Square the errors before adding them. The wide range now costs fifteen point eight four. The tight range costs thirty one point three six. The winner switches. Squaring charges a larger penalty for the single bad miss. Neither objective tells us whether the exceptional reading was harmless noise or a crucial alarm. For that, we need task examples with meaningful outcomes.

Static activation quantization picks scales ahead of time, often using calibration. A dynamic strategy can determine a scale from the current token or batch. It can adapt to unusually large readings, but finding the range and applying the conversion costs work. And a single outlier can still dominate its group. Measure that cost inside the runtime you'll actually use.

You may see the shorthand W four A sixteen. It means four bit weights and sixteen bit activations. It leaves the activation format and the exact arithmetic to the implementation. Basic weight rounding can work directly from the weights. More sophisticated weight only methods may still collect activations, because they want to know which weight errors affect real outputs most.

Record the scale rule, grouping axis, clipping choice, calibration data and software version alongside the artifact. Evaluate on the untouched requests. If they fail, you can change the conversion, or let the network practice living with rounding during training. Those are the two paths we'll compare next. The tricky bit is teaching a network through a staircase.

## 00:38:12  After training or during training?

Suppose you inherit a trained network on Friday. You have its weights, a set of example inputs, and a target device. Trying a conversion after training is a reasonable first experiment. That's post training quantization, or PTQ. If you have access to training data and a training pipeline, quantization aware training, or QAT, gives you another lever.

Keep the original checkpoint unchanged. Create an eight bit candidate and a four bit candidate. Choose the target format and grouping based on what your device supports. Fit any calibration parameters, convert copies, then check outputs. Some post training algorithms do substantial numerical optimization during conversion. The useful distinction is whether you're running a quantization aware training loop.

Open the paper by Jacob and colleagues on integer only inference. Their first equation gives the real value as scale times the difference between an integer and its zero point. It's the sensor example in one line. The paper then uses that relationship to understand layer arithmetic. Let's take two tiny encoded values and see where the wider accumulator comes from.

Our first number has code seven, zero point three and step point two. That's point eight. The second has code six, zero point two and step point one. That's point four. Subtract both offsets before multiplying. Four times four gives sixteen. Multiply by the two scales and we recover point three two. A long dot product can sum many integer terms before rescaling when the factors are shared.

Now imagine a training run with a high precision copy of our point seven three weight. On the forward pass, insert an operation that rounds it to four steps and converts back to point eight. The next layer can use ordinary floating point math, but sees the rounded value. This is fake quantization. It simulates a deployment effect so that the training objective can react.

Change the original weight to point seven four. The rounded value is still point eight. A tiny nudge does nothing almost everywhere along the staircase, and the jumps are discontinuous. Ordinary derivatives give poor guidance for moving between steps. A common training trick is a straight through estimator. It substitutes a more useful backward rule while keeping the rounded forward calculation.

For example, pass gradients through unchanged inside a chosen range and stop them outside it. This is a design choice and only an approximation to guide learning. Small updates can accumulate in the master weight until the rounded value finally crosses a boundary. After training, export the actual packed model and compare it with the simulation. Kernel rounding and saturation details may still disagree.

We've seen the basic choices. Now imagine we cannot afford another training run. Can the conversion itself be smarter about the errors it introduces? In the next two chapters we'll read four research ideas through small calculations. Start with the observation from our support ticket. Two weights with identical numerical errors can have radically different effects on a layer.

## 00:42:27  GPTQ and AWQ by example

Open the GPTQ paper by Frantar and colleagues. Look for the expression that compares a layer's original output with its quantized output. Put a column of features into a matrix called X. Multiply by the original weights, then by the proposed compressed weights. The difference tells us what changed on that example. Add more columns and we have a small rehearsal for the whole layer.

The squared Frobenius norm in that expression is less intimidating than it looks. Subtract corresponding output entries, square each difference, and sum. It rewards keeping the layer's behavior close across those calibration inputs. It doesn't directly measure answer quality for an entire chatbot. The important move is that our input examples now help determine which weight errors matter.

Consider a row of only two weights, point seven three and point two five. For a calibration input of one and one, the target output is point nine eight. Use a grid spaced by two tenths. If the first weight rounds up to point eight, what value would you ideally want for the second one, before you have to round that one too?

Point one eight would restore the exact target on that example. Round it to point two and we end at one, just two hundredths away. In this tiny case independent rounding happens to land there too. Change the second original weight to point three one. Independent rounding now gives point eight plus point four. The target is one point zero four. Can compensation do better?

Yes. After fixing point eight, the remaining target is point two four. Round that to point two. Our sum becomes one, only four hundredths away instead of sixteen. GPTQ uses information about how input features vary together to update weights that haven't yet been quantized. Our two number illustration shows why compensating might help. The paper uses a second order approximation and efficient block updates.

Now turn to activation aware weight quantization, called AWQ. Remember the feature that counted ten failures? The corresponding weight was tiny, yet losing it mattered. AWQ uses activation statistics to identify important channels and searches for a scaling strategy that reduces quantization damage. Let's use that same connection to understand the maneuver without reproducing the full search algorithm.

Multiply the small weight by five and divide its input by five. Point zero four times ten becomes point two times two. The product remains point four. On a fixed point two grid, the transformed weight lands exactly on a tick. The original rounded to zero. This worked beautifully because another weight still set the range. Rescaling can hurt neighbors if it expands the group maximum.

For GPTQ, picture committing a rounded value and adjusting the remaining choices. For AWQ, picture changing the size of a sensitive channel before rounding the weights. Both approaches use evidence from inputs. If our two features stop moving together, the compensation we liked might lose its advantage. Next, turn the camera around. What happens when the difficult numbers are the activations themselves?

## 00:46:42  Activation outliers and SmoothQuant

Imagine three activation channels. Two read point two and point three. The third reads fifty. On a symmetric eight bit grid, fifty divided by a hundred and twenty seven gives a step just under point four. Both small readings round to the same code. We lost the difference between them despite having eight bits. How could we preserve that difference?

One option is to split the computation. Let the ordinary features use a smaller range and handle the exceptional feature separately at higher precision. The paper called LLM dot int eight describes a mixed precision decomposition for outlier feature dimensions alongside vector wise quantization. The principle is easiest to see by breaking a single dot product into two parts.

Give those features the weights two, three and point one. The ordinary channels contribute point four plus point nine, which makes one point three. The third contributes five. Add the two partial sums and we're back at six point three before rounding. This identity lets different pieces use different computation paths. The engineering question is whether the extra path is worth its cost.

SmoothQuant takes another approach. Find the equation in the paper where a diagonal scaling matrix and its inverse appear between two factors. Those matrices are shorthand for multiplying individual channels by their own constants. Shrink an extreme activation and enlarge the corresponding weight. This shifts some of the difficulty of quantization from the changing inputs into the fixed weights.

Divide fifty by ten and multiply point one by ten. Our third product is now five times one. The result stays five. The biggest activation dropped from fifty to five, while the biggest weight in this little vector is still three. At eight bits the new activation step is roughly point zero three nine. What codes do our two smaller readings get now?

Point two divided by that step is just over five. Point three is a little over seven and a half steps. Round those to five and eight. We recovered a distinction the old grid couldn't express. The corresponding decoded numbers are about point one nine seven and point three one five. They're still approximations. Distinct labels alone don't guarantee a good final prediction.

Suppose the original third weight had been thirty instead of point one. Multiplying by ten would create a weight of three hundred and stretch a shared weight grid. The paper uses a parameter called alpha to control how the scaling is shared, using observed activation and weight magnitudes. Choose it with evidence from both sides of the multiplication. One perfect looking histogram can hide damage elsewhere.

When reading these papers, ask which numbers are troublesome and where the extra precision went. One approach keeps a separate path for exceptional features. Another redistributes range before converting both operands. So far, adjacent codes on every integer ruler have been evenly spaced. What if four bits simply picked one of sixteen values from a list? That's our next idea.

## 00:50:58  NF4 and QLoRA

Imagine a paint shop with sixteen color samples. The label on the can says seven. Nobody thinks that means seven units of blue. It means look up sample seven. A four bit code can work the same way. Its bits choose an entry in a table, and the table tells us which numerical value to use before applying a block scale.

Suppose almost every customer orders a shade close to gray. You might use more samples around gray and spread the remaining colors far apart. For weights that cluster around zero, a nonuniform list can put many reconstruction points near the center. The cost is larger gaps elsewhere. Whether that trade works depends on the distribution of the weights inside each scaled block.

For a tiny example, compare two lists with five entries each. The first is negative one, negative one half, zero, one half, one. The second replaces the two inner neighbors with negative and positive point zero five. A normalized weight of point zero four prefers zero in the first list and point zero five in the second. Which list would you choose for point four nine?

For point four nine, the evenly spaced list wins easily. Those five value lists were illustrations. In the QLoRA paper, look for four bit NormalFloat, or NF4. The authors derive sixteen reconstruction values using quantiles of a normal distribution and include an exact zero. Block scaling maps the weights into the working range. Calling this ordinary signed integer rounding would miss the essential lookup step.

Remember that a ruler costs space. Imagine one thirty two bit scaling constant shared by sixty four four bit weights. The constant adds half a bit per weight. Double quantization compresses those constants too. If the first level scales use eight bits each, their direct cost falls to one eighth of a bit per weight. We must still pay for the next level of scaling information.

Now separate storage from learning. In QLoRA, a compressed base model stays frozen while small low rank adapter matrices are trained. Imagine a large printed manual with editable notes in the margin. Every answer uses both the manual and the notes, but training changes the notes. Gradients travel through computations involving the frozen model to reach those trainable parameters.

For a matrix operation, the implementation can recover values in a wider computation format as it needs them. A four bit checkpoint doesn't imply four bit gradients or four bit arithmetic everywhere. Optimizer state for the trainable adapters, saved activations and temporary buffers still occupy memory. If you're estimating the size of a training run, list those separately from the frozen weights.

So four bits can mean a signed grid, an offset grid, or entries from a codebook. Before loading a file, ask how numbers are represented, how they're arranged, and whether your runtime supports that exact combination. We're ready to revisit the mystery of the four gigabyte download. This time we'll leave room for the conversation.

## 00:55:13  Where the other gigabytes went

Back to our eight gigabyte device. Let's choose a completely specified hypothetical configuration. Our eight billion weights use four bit codes and one sixteen bit scale per group of a hundred and twenty eight. That's four point one two five gigabytes. Reserve one more gigabyte for runtime overhead and other buffers in this example. What's left for our conversation?

We have two point eight seven five gigabytes left. Suppose the model keeps keys and values for each previous token so it can reuse them during generation. That's the KV cache. Assume thirty two layers, eight key and value heads per layer, and a hundred and twenty eight numbers per head for each of the key and the value. We'll assume full attention and one conversation.

Count two arrays, one for keys and one for values. Multiply by thirty two layers, eight heads and a hundred and twenty eight elements. That's sixty five thousand five hundred and thirty six elements per token. Each takes two bytes in our example. One more token costs a hundred and thirty one thousand and seventy two bytes of cache payload. The four bit weight setting didn't change that.

At sixteen thousand three hundred and eighty four cached tokens, multiply that per token cost by the sequence length. The cache is about two point one five decimal gigabytes. Add weights and our fixed reserve and we get roughly seven point two seven. It fits under eight in this idealized calculation. That leaves less than three quarters of a gigabyte for anything we've missed.

Now paste a document that brings the total to twenty four thousand five hundred and seventy six tokens. Assume the model supports this context length. The cache grows past three point two gigabytes. The full estimate reaches eight point three five. We've crossed the limit without changing a single weight. Can you think of a way to cross it with shorter conversations too?

Two independent conversations of twelve thousand two hundred and eighty eight tokens each need the same total number of cached positions in this simplified model. The requests can share model weights but need separate state. Some runtimes share identical prefixes or allocate fixed capacity ahead of time. Others keep only a sliding window. Inspect your actual cache policy before using this estimate for admission control.

A file extension such as GGUF describes a container. Inside, different tensors can have different storage types. Look for the tensor inventory, block sizes, metadata and the runtime's loading behavior. A loader might repack data or create temporary copies. Peak memory during startup can differ from steady state. A file size alone can't promise that loading will succeed.

If memory grows with context, reducing weight precision further may be a poor first move. Try limiting live tokens, adjusting concurrency or testing supported cache compression with long context evaluations. Measure the peak during loading, prompt processing and generation. Once everything fits, one last question remains. Does moving fewer weight bytes actually make your application faster?

## 00:59:28  Smaller weights and actual speed

Imagine a restaurant where one cook spends most of the evening fetching ingredients. Smaller packages might help if they reduce those trips. But if the oven is always full, a faster walk to the storeroom barely matters. In inference, ask whether you're waiting on moving bytes, doing arithmetic, or some other part of the request. We'll put rough numbers on each possibility.

Suppose one decoding step streams sixteen gigabytes of weights from memory once. Assume a sustained bandwidth of four hundred gigabytes per second for this calculation. Divide bytes by bytes per second. That's forty milliseconds for the traffic alone. We are deliberately ignoring other reads, writes and computation. This is a conditional estimate for an imaginary machine. It's useful precisely because the assumptions are visible.

With our grouped four bit representation, the same idealized pass moves four point one two five gigabytes including scales. At unchanged bandwidth that's about ten point three milliseconds. Compare the two traffic times and the ratio is roughly three point nine. Have we just proved a nearly four times faster chatbot? Think about how a request reaches the device in the first place.

In a simple sequential example, suppose the other work takes sixty milliseconds either way. Original total, one hundred milliseconds. New total, just over seventy. Divide the old total by the new one. That's about one point four two times as fast overall. If unpacking adds more time, the improvement shrinks again. In a real kernel some work overlaps, so measure elapsed time directly.

During prompt processing, a layer can use the same weights for many positions. During generation for a single conversation, each step adds one token. A larger batch can reuse weights across requests. Those different workloads can put pressure on different parts of the device. A conversion that helps single user generation may give you a very different result during a large prompt or a busy batch.

A well matched kernel can read packed groups, unpack nearby, apply scales and multiply without writing an entire expanded matrix back to memory. An unsupported path might expand the weights first or run a slower fallback. Record the actual kernel and device. A four bit file doesn't guarantee a hardware instruction with the same name, or that the model stays packed throughout execution.

Match tokenizer, prompt tokens, output length, sampling settings, hardware and concurrency. Report startup separately. Warm up the device, then repeat the measurement. Track time to first token, time between later tokens, total throughput and peak memory. Include a high percentile so slow requests can't hide inside a nice average. Compare task quality on the same held out examples at the same time.

Put those results beside our original three questions. A candidate can fit comfortably and still be too slow or lose too many urgent tickets. You now have a way to explain each failure. Let's finish by opening the simulator and making three predictions. You'll use the same weight, the same support ticket, and the same eight gigabyte device that started this story.

## 01:03:44  Three experiments and a verdict

Open the Quantization lesson on BackendRoadmap, or use the included offline simulator. Start in Ruler. Leave the weight at point seven three and the maximum magnitude at one point four. Cover the results for a moment. Which integer format gives an approximation above our starting value? And which one lands just below it? Say the codes out loud before you check.

Eight bits gave sixty six and landed slightly below. Four bits gave four and landed above. Now try point six nine, followed by point seven one. The inputs are only two hundredths apart. On our four bit grid their reconstructions are point six and point eight. Move slowly across the boundary and watch the code change. The staircase is the whole reason rounding needs special treatment during training.

Return to point seven three and raise the maximum magnitude to seven. Our four bit step is now one. The chosen code is one, and the decoded value is also one. Compare this with the earlier code four. The code got smaller while the reconstructed number grew. That alone should convince you never to compare raw codes from different groups without checking their scales first.

Switch to Ticket. Set repeated failures to zero and keep the review threshold at point eight. Raise the count one at a time. The reference starts at point five seven and gains four hundredths each time. The four bit score stays fixed at point six. At what whole number of failures does the reference first request a review while four bits still skips it?

At five failures the reference score is point seven seven. At six it reaches point eight one. That's the first disagreement between the reference and four bits as you increase from zero. The optional Python file computes the same products. Follow the scale, round, clamp and multiply operations there if you'd like to verify the results independently. The simulator does all the arithmetic locally.

Open Memory with our default eight billion weights and four bit grouping. At sixteen thousand three hundred and eighty four tokens, the estimate fits. At twenty four thousand five hundred and seventy six, it crosses eight gigabytes. Try two conversations with half as many tokens each. The payload is the same under our assumptions. Tell a teammate which assumptions you would check before promising the same behavior in production.

Here's my interview answer. Quantization replaces values with nearby choices from a smaller set. Floating point formats encode a scale through their exponent. Integer schemes often share a scale and sometimes a zero point. Fewer bits reduce the raw storage budget. Quality depends on where errors land, and speed depends on the computation path. I'd show one rounded weight, one changed output and a measurement on the intended device.

A four gigabyte download and an eight gigabyte machine were never the whole story. You can now account for the scales, trace the growing cache, and explain why a tiny missing weight can change an answer. Next time you see a smaller model, ask what changed. Did we store each number differently, remove connections, or teach a smaller network to imitate a larger one? That's where pruning and distillation enter the picture. Thanks for learning with BackendRoadmap.
