# Pruning and Sparsity Explained

BackendRoadmap · Episode 18 · Michael (synthetic voice). Examples use illustrative scores and costs.

## 00:00:00  Half the weights, twice the speed?

You spent all weekend removing half the connections in a neural network. On Monday morning you show your team a beautiful picture. Half the squares are empty. Then somebody opens a stopwatch. Before the change, a request took a hundred milliseconds. After the change, ninety nine. Where did all that work go? And why is the model file still exactly the same size?

Imagine a truck carrying sixteen boxes to sixteen addresses. We take the contents out of eight boxes, seal them again, and leave every address on the driver's list. How many stops does the truck make now? Still sixteen. To shorten the route we must change the instructions, and somehow tell the driver which addresses actually need a delivery.

Welcome to BackendRoadmap. I'm Michael. The stopwatch numbers are a thought experiment. We're going to separate three achievements that people often bundle together. We can make a connection contribute zero. We can store the model in fewer bytes. And we can make the machine finish a request sooner. Each achievement needs its own evidence. By the end you'll know how to collect it.

In our last lesson, a customer's missing parcel helped us understand knowledge distillation. Today let's walk into the warehouse before that parcel leaves. A tiny model scores each box. If the score reaches a threshold, a person checks the barcode. Otherwise the box continues along the belt. We're going to prune this model and see which boxes slip past the check.

Here are four connections feeding our score. Their weights are point eight, negative point one, point zero five and point four. If I let you keep just two connections, which two would you choose? Write down your answer. One of these weights looks almost too small to matter. On the right parcel it makes a bigger contribution than a weight eight times its size.

Quantization changes how we represent numbers. Distillation gives a student a training signal from another model. In pruning we decide which parts of an existing computation we can remove. We might silence individual connections, take out an entire group of features, or select a pattern that a particular processor knows how to skip. These approaches can also work together.

Keep three questions beside you. Did we still catch the parcels that needed checking? How many bytes would the machine actually read? And how much time passed between receiving a request and returning the decision? We'll use the same small numbers throughout, and you'll get an interactive simulator where you can challenge each decision yourself.

Let's begin without a single connection missing. The warehouse uses four measurements. Multiply each by its weight, add the results, and send the parcel for inspection if the score is at least one point two five. It's the simplest possible layer. Once you can follow one box through that layer, the empty squares on our dashboard will start to mean something.

## 00:04:10  Follow one parcel through a layer

Here's the parcel. A camera has flagged a damaged label. That's our first one. The scanner eventually got two clean reads, so enter two in the second position. It also needed ten retries, our third number. Finally the printed code disagrees with the order record. Enter one for a mismatch. These four invented measurements are all the information our little layer receives.

Each measurement has its own wire leading to a single output. Each wire carries a multiplier. Read the four multipliers in exactly the same order as the measurements. Damage, clean reads, retries, mismatch. We'll use no extra constant at the output. That way you can trace every change in the final score back to a particular wire.

The damage flag contributes point eight. Two clean reads each subtract a tenth. Our running score is now point six. Why subtract? In this example clean reads are evidence that the barcode might be usable. A negative weight can be carrying a perfectly valuable signal. If we remove it, the final score actually goes up. Remember that when we start ranking connections.

Now multiply ten retries by five hundredths. That's half a point. The mismatch gives us four tenths. Here's the surprise from the opening. A weight of five hundredths contributes more on this box than a weight of four tenths. Its input is ten times as large. Looking at the multiplier alone would have hidden that difference. What's our final score?

Add the earlier point six, the half point and the four tenths. We get one point five. Our threshold is one point two five. Send the parcel for inspection. The distance above the threshold is a quarter of a point. A small change to the output could be harmless. A large enough change in the wrong direction could send this box straight through.

We've just computed a dot product. Picture a second row scoring whether the box needs a replacement shipping label. It can use the same four inputs with different weights. Stack those two rows and we have a matrix. Each row produces one score. A real network can do this across thousands of features, with many rows evaluated together.

What happens on a parcel with no damage? The first input becomes zero. That connection contributes nothing on this request even though its weight is still point eight. This distinction matters. A zero in a learned weight can persist across every request. A zero activation may come and go with the data. The best way to exploit each pattern can be quite different.

Circle the original answer. One point five, inspect, four weights. This is our reference for what the model did. Whether it was the right decision still depends on an independent check of that parcel. In the next chapter we'll make two wires disappear, calculate a new answer, and learn how to describe precisely what was removed.

## 00:08:26  Make a mask and count the zeros

Imagine a tiny switch attached to each connection. One lets the original signal through. Zero switches it off. Write those switches as a second row of numbers, one, zero, zero, one. This row is called a mask. For now we've left the original weights untouched. The mask simply tells the layer which of them can participate in the answer.

Multiply each original weight by the switch directly above it. The first stays point eight. The next two become zero. The final weight stays point four. There's no adding in this operation. Each position has its own switch. The result is the effective weight row that the next dot product sees. Now try that same parcel again.

The damage flag contributes point eight. The mismatch contributes point four. Two clean reads and ten retries contribute exactly nothing. The total is one point two, just five hundredths below our inspection threshold. This time the box passes. The change in the score was only three tenths, but the change in the action is complete. Let's account for those three tenths.

We removed one negative contribution and one positive contribution. Removing the clean reads raises the score by two tenths. Removing retries lowers it by half a point. Together we lose three tenths. Try switching the clean read wire back on while leaving retries disconnected. Would restoring a weight bring us closer to the original score, or push us even farther away?

Restoring the negative term takes us down to one. We're farther from the original answer. Restore the retry connection too and we return to one point five. This little surprise matters when comparing pruning methods. The effects of several missing terms can cancel. Adding one connection back may improve the average over many boxes while still making this particular score worse.

Count the empty positions in the effective row and divide by the original number of positions. Two out of four gives fifty percent sparsity. Count the nonzero positions and you have the density. Those fractions add up to one. Here every original weight was nonzero. If a checkpoint already contains exact zeros, record that starting point before claiming how many new zeros you created.

Suppose the entire model has ten weights. Our row contains four, and six other weights remain untouched and nonzero. We prune half of this row. How sparse is the whole model? Two zeros out of ten is twenty percent. That's a very different headline. Always ask whether a sparsity percentage describes an individual array, a subset of layers or every parameter in the checkpoint.

We know how to switch off a wire and count what remains. But I slipped a big decision past you. Why did we keep the first and fourth connections? Who chose that mask? Next we'll build the simplest ranking rule from scratch, then deliberately construct a case in which a perfectly reasonable ranking makes a poor choice.

## 00:12:41  Magnitude pruning and its blind spot

Here's the cheapest ranking we can try. Take the absolute value of every weight. Negative point one gets a size of point one. Sort those sizes from smallest to largest. The retry connection comes first, then clean reads, then mismatch, then damage. Remove the first two and you've recreated our mask. This is magnitude pruning. It needs no example parcels to make the ranking.

There's a good reason to try this rule. Suppose every input has an absolute value no bigger than one. A weight of point zero five can then contribute at most five hundredths in magnitude. Remove that wire and the direct change to this one linear score is bounded. If all the inputs live on similar scales, weight size can be a useful first approximation.

Our retry count went all the way up to ten. The mismatch flag could only be zero or one. Those features use very different units. That's how the smallest multiplier in the row beat the second largest on this parcel. Does the problem go away if we train the same model using a different unit for retries? Let's change the units and see.

Instead of counting individual attempts, measure retries in tens. Ten attempts now becomes one unit. Multiply the corresponding weight by ten to compensate. Point zero five becomes point five. Our original product was ten times point zero five. Our new product is one times point five. The dense function is identical for every parcel. But look at the ranking now.

The retry weight now outranks the mismatch weight. Keep the two largest magnitudes and we preserve damage and retries. The new pruned output is one point three, which clears the threshold. That tiny change of bookkeeping altered our pruning decision even though it didn't alter the original model. A good ranking should take the size of incoming signals seriously.

Here's a different problem. One row contains eight, seven, six and five. A second row contains four, three, two and one. We have room for four connections across the two rows. Rank all eight together by magnitude. Which four survive? Now make a second mask where every row must keep exactly two. Compare the information that reaches the second output.

Global ranking keeps the entire first row and silences the second. Per row ranking leaves two connections in each. Both remove half the weights. A row with no remaining input may still produce a constant through a bias in a real model. It loses its ability to respond to these features. Decide whether you can afford that before relying on a global cutoff.

We've found two independent decisions. Choose which weights compete for the same budget, then decide how to score them. In the next chapter we'll stay within one output row, record two example parcels, and calculate an activation aware score from the Wanda paper. A square root that looks a little mysterious on the page will turn into a familiar triangle.

## 00:16:56  Wanda and the size of an input

Open A Simple and Effective Pruning Approach for Large Language Models, by Sun and colleagues. Look for the weight importance score. On the left is an absolute weight. On the right is the length of a column of inputs collected as the model runs. Multiply the two. That's the heart of Wanda. Let's build that column from two boxes we've already inspected.

Our first calibration parcel has damage, two clean reads, six retries and a mismatch. The second has damage, two clean reads, eight retries and no mismatch. Write each parcel as a row of four numbers. These are the observations used to choose our mask. We'll save the parcel with ten retries to check our arithmetic afterward. Two observations are enough for a lesson, far too few for a release.

Read down the retry column. Six and eight. Imagine walking six steps east and eight steps north. The straight line back to the starting point has length ten. Square each coordinate, add thirty six and sixty four, and take the square root. That length is the Euclidean norm. With a thousand calibration examples you'd do the same thing with a thousand coordinates.

The damage column is one and one, so multiply point eight by the square root of two. That's about one point one three. Clean reads gives point one times the square root of eight, about point two eight. Retries gives point zero five times ten, which is point five. Mismatch gives point four times one. Which two connections now have the strongest scores?

Keep damage and retries. The original weights stay exactly as they were on those two wires. On our held out parcel with ten attempts, the score becomes point eight plus point five. One point three. This mask preserves the original inspection decision. Magnitude pruning missed it. Hold off declaring a winner, though. One memorable example can make almost any technique look unbeatable.

Imagine removing the retry connection and keeping everything else. The two calibration scores fall by point three and point four respectively. The length of that change vector is point five. That's exactly the importance score we calculated. For a single removed weight in a linear row this interpretation is exact. Removing several weights together introduces interactions the individual scores don't describe.

Now imagine we collected examples on a quiet morning when retries were zero and two. Keep all other calibration measurements fixed. The column length falls to two. Our retry score drops to point one. The mismatch wire takes its place again. In a language model the equivalent might be calibrating on short English messages and serving long technical documents in several languages.

So far we can change our minds about individual connections in every row. This flexibility helps us protect important signals, but it leaves gaps scattered all over the matrix. What if we insist on removing an entire hidden feature and its connected wires together? We could draw a smaller rectangle and use ordinary dense multiplication. Let's work out what that requires.

## 00:21:11  Remove a neuron without breaking the layer

We'll step back from a single row and draw a slightly larger network. Three inputs feed four hidden units. Each hidden unit can pass a value to two outputs. Assume every neighboring pair of layers is fully connected. We'll ignore biases for the first count. Before we remove anything, how many individual weight values live in those two sets of wires?

The first layer has four rows, one per hidden unit, and three columns, one per input. That's twelve weights. The second layer has two rows and four columns, another eight. Twenty altogether. Now imagine taking out the third hidden unit. Trace every wire touching it with your finger. Three come in from the left, and two leave toward the right.

To make this network physically narrower, delete the third row of the first matrix. That stops computing the hidden feature. Delete the third column of the next matrix as well. That stops expecting the missing value. The hidden vector has length three now. If you changed only the first matrix, the second would still expect four inputs. The shapes wouldn't match.

Count again. Three hidden units times three inputs gives nine. Two outputs times three hidden units gives six. Fifteen surviving weights. We've removed a quarter of the weights in these two matrices, and they're still dense rectangles. That's a big attraction of structured pruning. Even a library with no special sparse multiplication routine can often run the new shapes.

Put back one bias per hidden unit and one per output. The original model has twenty weights and six biases. The smaller model has fifteen weights and five biases. We removed six parameters out of twenty six, about twenty three percent. We only remove the bias belonging to the hidden feature. The two final outputs still need their own biases. What else might refer to that missing channel?

If a normalization layer stores a learned scale for every channel, inspect the matching scale and any other channel statistics. A feature can feed more than one branch. At a residual addition, both sides usually have to agree on which coordinates exist. Draw the consumers before deleting an axis. Matching dimensions alone won't catch two branches that retained different channel identities.

Think of a simple transformer feed forward block. Four coordinates expand to eight, pass through a pointwise nonlinearity, then project back to four. Remove two intermediate features from both projections. Four becomes six and then four. The external width is unchanged, which helps with the residual path. In a gated variant, any parallel branch producing those same intermediate coordinates must be updated consistently too.

We've seen two extremes. Individual wires give us freedom, but leave an irregular pattern. Removing entire features keeps a compact rectangle, but ties many decisions together. Hardware designers have explored a middle ground. Allow a choice inside each tiny group of weights, but require every group to follow the same rule. That brings us to two out of four sparsity.

## 00:25:26  The two out of four rule

Here's a row with eight positions. The first four all contain values. The last four are zero. Half the row is empty. Would it qualify for a processor that allows at most two nonzero values in each consecutive group of four? Look at the first group. All four slots are occupied. The spare room at the other end can't rescue it.

For our diagrams, read consecutive groups along the input dimension of each output row. In every group of four we keep two entries and switch off the other two. Start over at the next group. You'll also hear this called semi structured sparsity. A real operator defines its own grouping dimension and layout. Confirm those details before preparing a checkpoint.

Try actual weights. Nine, eight, seven, one in the first group. Six, five, four, three in the second. Suppose the budget is four surviving entries. Global magnitude ranking picks nine, eight, seven and six. That's three from the first group and only one from the second. A useful mask for some purposes, but it fails the local requirement.

Keep the two largest magnitudes in the first group, nine and eight. In the second group keep six and five. We've dropped a seven in order to preserve a five. Why would anybody do that? The hardware gets a predictable amount of work in every group. In return, we give up the freedom to spend all four slots wherever we'd like.

Set all eight inputs to one. Sum the original weights. That's forty three. Global selection leaves thirty, and the grouped selection leaves twenty eight. In this particular example the local restriction moved us farther from the dense result. Change the inputs and that comparison can reverse. Pattern compliance and output quality are two separate tests.

Name the positions in a group A, B, C and D. How many different pairs can we retain? Pair A with any of the other three. Pair B with C or D. Finally pair C with D. Six possibilities. Two bits can distinguish only four patterns. Three bits can distinguish eight. That's enough in principle to identify any pair, but a real encoding may spend more.

Suppose the packed representation tells us to retain A and B in the first group. We read nine and eight, then multiply by the first two matching input features. If the positions had been A and C instead, we would need a different second input. Without the map, even a perfect list of surviving values can calculate the wrong answer.

Choose a pattern your intended runtime can actually use. If you discover a grouping requirement after training a completely different mask, fixing it can change the model again. We'll return to the hardware in detail. First, suppose a valid mask has hurt the quality of our predictions. Can the remaining wires learn to do some of the missing work?

## 00:29:39  Recover accuracy after pruning

Open the paper Learning both Weights and Connections for Efficient Neural Networks, by Han and colleagues. Look at the three stages of their approach. Train a network, prune connections, then retrain so the connections that remain can adapt. Think of removing a station from a packing line and letting the remaining team reorganize. We'll do the smallest possible version of that adaptation.

Go back to the magnitude mask on our warehouse model. Only damage and mismatch survive. Each feature is one on our original parcel. Their weights are point eight and point four. The masked score is one point two and the reference score is one point five. For this demonstration we'll try to recover the reference number using just those two weights.

Subtract the target score from the current score. That's negative point three. Square it and divide by two. Our loss is point zero four five. Why the half? It makes the derivative particularly simple. For each surviving weight the slope of this loss is just the error times the matching input. Here those inputs are both one, so both slopes are negative point three.

Take a learning rate of one half. Subtract half the slope from each surviving weight. Subtracting a negative adds fifteen hundredths. Damage goes from point eight to point nine five. Mismatch goes from point four to point five five. Add the new contributions and we get one point five. We matched the original score exactly. Have we repaired the network?

Try a box identical to the previous one, except it needed zero retries. The dense model now gives point eight minus point two plus point four, which is one. Our repaired model still gives one point five. We've introduced an extra inspection. The two retained inputs are identical across the boxes. No adjustment of just those two weights can distinguish them. That's a limitation of the mask itself.

Instead of cutting straight to a final mask, we can alternate pruning and recovery. Start with a hundred connections. Remove twenty percent and eighty survive. Recover, then remove twenty percent of the survivors. That's another sixteen, leaving sixty four. We've removed thirty six percent overall. If you intended to remove forty percent, which denominator did you accidentally change?

In a fixed mask training loop, apply the mask whenever the model uses those weights. If you rely on zeroing a parameter just once, later updates may bring it back. Optimizer history can matter too. In the PyTorch pruning tutorial, look for the original parameter, the mask and the operation that combines them. Inspect the actual exported tensor after you finish training.

We've let a trained model adapt after losing connections. A fascinating experiment asks a different question. Keep the particular wires we discovered, but send their values back to the beginning of training. Did we find a small network that could have learned the task on its own? That's the idea behind the lottery ticket hypothesis. Let's examine exactly what gets reset.

## 00:33:54  The lottery ticket experiment

Imagine finding a recipe for an excellent small network. Is the secret the shape of its connections, or the exact numbers those connections started with? In the lottery ticket hypothesis, Frankle and Carbin asked about sparse subnetworks inside larger randomly initialized networks. To follow their experiment, keep two pieces of evidence separate. The mask identifies the wires. The saved initialization supplies their starting values.

Before the very first update, save a copy of every parameter. Picture taking a photograph of a chessboard before the game starts. Train the full network, then save the final values too. You now have two very different rows of numbers referring to the same set of positions. You need both snapshots because we will choose the wires at the end and read their values from the beginning.

Use a toy row with four starting weights. Point two, negative point three, point one and point six. Imagine training gives us our familiar warehouse row. Pick the two largest final magnitudes. Damage and mismatch survive. Notice the choice was made using the trained values. We didn't simply choose the two largest numbers from the initialization. That would give a different pair.

Look back at the photograph. At the surviving positions the original values were point two and point six. Restore those. Leave the two other connections masked. Now train this sparse network and record its performance over time. The mask came from the completed run, but the surviving numbers came from the starting line. How is that different from our last chapter?

Fine tuning keeps the trained values and adapts them. Resetting reuses their original initial values. For another control, keep the mask and draw fresh initial values from the appropriate distribution. You could also compare a random mask at the same density. These controls help separate the effect of the wiring from the effect of the starting numbers. Keep the data and evaluation budget comparable.

In the original formulation a winning ticket can train in isolation to match the reference test accuracy within a comparable or smaller number of training iterations. That is an experimental claim about a particular setup. Check the network, optimizer and schedule. A successful run with one random seed doesn't mean every sparse mask, or every large language model, will behave that way.

Suppose discovering the mask cost a hundred training hours. Training the final subnetwork took sixty. Even if the small run finishes sooner, you've spent a hundred and sixty hours in total before counting additional search rounds. A discovery procedure and a cheap deployment are different accounting questions. You might still recover that expense through repeated use. Write the search cost down before comparing methods.

This experiment asks what a network could learn from the beginning. Now imagine someone hands you a trained language model with no original initialization and no budget for a complete training run. You can afford to pass a small set of examples through it. Can the surviving weights compensate for the missing ones using just those observations? Let's look at SparseGPT.

## 00:38:10  SparseGPT and local compensation

Turn to SparseGPT by Frantar and Alistarh. Look for the layer reconstruction problem. The original layer sees a collection of inputs and produces outputs. We want a sparse replacement whose outputs are close on those same inputs. That gives us a numerical goal even when we don't have a human label for every example. We'll start with a two wire calculation you can solve by inspection.

Suppose the warehouse stores two measurements that are almost duplicates. For our first two calibration parcels, the second measurement is exactly twice the first. A row has weights point six and point two. On the first box, multiply point six by one and point two by two. The output is one. On the second, both measurements double and the output is two.

Drop the second wire and keep the first weight at point six. Our outputs fall to point six and one point two. We could accept that error, but notice how much the remaining feature tells us about the missing one. What single multiplier on the first measurement would reproduce both original answers exactly? Try answering before you look at the next row.

Set the surviving weight to one. Because the missing input was twice the surviving input, its contribution was always point four times the surviving input. Add that point four to point six and the surviving wire carries the entire signal. Two examples, zero reconstruction error. That sounds almost too easy. Let's find the assumption that made the trick possible.

A third parcel has measurements one and zero. The original layer gives point six. The repaired layer gives one. We learned a relationship that held throughout calibration and broke on the new box. This doesn't make local reconstruction useless. It tells us to look for places where calibration features move together by accident. Rare inputs can reveal a loss that average reconstruction hides.

For a linear layer with a squared reconstruction objective, we can describe the shape of the error using products of input features. For our two columns the sums of squares are five and twenty. The sum of their pairwise products is ten. Those three numbers form a small matrix. Its off diagonal entries describe how the features overlap. The matrix here is singular because one feature is exactly twice the other.

The paper develops an efficient approximation that uses second order information, processes weights in blocks and compensates for choices as it goes. Damping helps with unstable matrix calculations. Our two wire arithmetic illustrates the motivation. We haven't run the paper's algorithm on a language model. One shot here still involves calibration and computation. The saving is avoiding a whole new training run.

Ask what each method knows. Magnitude has the numbers in the checkpoint. Wanda also sees the size of incoming features. SparseGPT uses information about how features interact while adjusting surviving weights. Now suppose one of those methods has given us a useful sparse matrix. How should we write it to memory? This is where the truck full of empty boxes comes back.

## 00:42:25  Why a sparse file can be larger

Draw a square with four rows and four columns. The first row has an eight at the start and a four at the end. The second has a three in its second position. The third row is entirely empty. The fourth has a five in the third position. That's four nonzero values among sixteen positions. Three quarters of our matrix is zero. Surely this will be cheaper to store?

Give every position a two byte floating point value. Sixteen times two makes thirty two bytes. A dense reader knows exactly where the next element is. It doesn't have to ask where the values belong because the layout already answers that question. A zero takes up the same two bytes as an eight. Now let's stop writing down zeros and see what information we lose.

Read the rows from left to right, skipping every zero. We get eight, four, three and five. We also need the original columns. Count columns from zero. The eight was in column zero, the four in column three, the three in column one, and the five in column two. There's still something missing. How do we know where the first row ends?

The first row starts at position zero in our list and uses two values. The second starts at two and uses one. The third starts at three and uses none. So the fourth also starts at three. Append the final position, four, just past the last value. We now have five offsets for four rows. The repeated three records the empty row beautifully.

This layout is compressed sparse row, or CSR. To recover the second row, use row index one. Look up its two neighboring offsets, two and three. Read positions starting at two and stop before three. That leaves a single value, three, stored at column one. All other entries in that row are zero. Try the next row. Its start and stop are equal.

Count the payload with two byte values and four byte integers for both index arrays. Four values cost eight bytes. Four column numbers cost sixteen bytes. Five offsets cost twenty bytes. Add them up. Forty four bytes, compared with thirty two for the original dense square. We removed three quarters of the numerical entries and made this particular representation larger.

In a much larger matrix with long rows, the row offsets can become relatively small. Each surviving value still costs six bytes with our chosen widths. A dense position costs two. Ignoring offsets for a moment, we need to keep fewer than one third of the positions to save bytes. Including offsets makes the requirement stricter. Changing the index width changes the calculation.

We've billed every survivor for an entire column number, even though the truck only needed an address inside a tiny neighborhood. A regular pattern can sometimes replace those long addresses with a small local code. Let's return to two out of four and design a packed group from scratch. Then we'll ask what has to happen for a real accelerator to use it.

## 00:46:41  How hardware skips the work

Start with a single group, nine, zero, seven, zero. The surviving weights are nine and seven. The first came from position A and the second from position C. Instead of storing both full column numbers, our teaching format writes a small identifier for the pair A and C. The next group starts exactly four positions later. We already know its neighborhood.

For our classroom format, give each of the four positions a two bit address. A is zero zero. B is zero one. C is one zero. D is one one. Concatenate the two addresses in ascending position order. A and C becomes zero zero, one zero. We used four metadata bits. This simple format is deliberately explicit so you can decode it on paper.

With sixteen bit weights the original group used sixty four bits. The packed group needs thirty two bits for values and four for positions. Thirty six bits total. We saved twenty eight out of sixty four, or forty three point seven five percent. We're assuming tight packing across groups and ignoring alignment. This is a storage example, not a promise about any particular hardware format.

Send in the vector two, three, four, five. The map selects the first and third inputs. Multiply nine by two and seven by four. Add eighteen and twenty eight. We get forty six. Compare with the original row including its zeros. The same answer appears. Skipping the zero products preserved the masked calculation. Pruning changed the original model earlier, when we chose the mask.

Picture four checkout lanes. One has a long queue while three sit empty. A processor that assigns a fixed tile of work to each lane can have a similar problem with irregular sparsity. A repeating two out of four pattern gives hardware designers a predictable number of surviving values per group. They can arrange to select matching inputs while keeping the arithmetic units busy.

Open the structured sparsity section of the Tensor R T documentation. For the supported matrix multiplication described there, groups are checked along the reduction dimension, the axis being summed. In our diagram that's across the input features of a weight row. If a runtime transposes a matrix, that axis can look different in memory. Check the operator, device, precision and dimensions together.

A runtime may have several ways to execute a layer. Its builder can consider a sparse routine and still choose a dense one for a particular shape. Look for two separate facts in the build log. Which layers met the sparsity requirement? Which actually selected a sparse implementation? The difference between these lists can explain why a carefully prepared model barely moved the stopwatch.

Even a fast sparse kernel handles only part of a request. You may have to convert a layout, launch another operation or wait for the rest of the network. A conversion during model loading has different consequences from a conversion repeated for every request. Let's split our original hundred milliseconds into pieces and calculate the best result we could possibly hope for.

## 00:50:56  Why the stopwatch barely moves

Imagine our inspection service takes exactly a hundred milliseconds. Sixty milliseconds go to a set of matrix operations that could use our new format. The remaining forty go to everything else, including image preparation and work in other layers. For this calculation assume all the pieces run one after another. That makes it easy to see what any one optimization can change.

Suppose the eligible operations really do run twice as fast. Their sixty milliseconds shrink to thirty. Add the unchanged forty and our new request takes seventy milliseconds. The ratio of the original time to the new time is about one point four three. The whole request got thirty percent shorter. This is an example of the limit described by Amdahl's law.

Imagine a magical device that finishes those matrix operations instantly. The request still needs forty milliseconds. Divide a hundred by forty and we get a ceiling of two and a half times. That's the best we can ever do by accelerating only this part under our assumptions. Now let's replace magic with a much more common engineering problem. Somebody added a conversion.

Suppose the deployed path adds eight milliseconds of work that can't overlap with the rest. Our seventy becomes seventy eight. We still save twenty two milliseconds. But if the extra work reached thirty milliseconds, all the original saving would disappear. The important number is the cost on the critical path. Don't charge a one time conversion to every request if it actually happened only once.

Now go back to Monday morning. Here's one possible explanation for our ninety nine millisecond result. Only two milliseconds of the request actually reached an accelerated layer. Double the speed of those two milliseconds and we save exactly one. The rest of the graph took ninety eight. We have a plausible hypothesis. A profiler would tell us whether this story describes the real system.

Prepare three versions. First, the original dense checkpoint. Second, the pruned weights still running through the dense path. Third, those same pruned values packed for the sparse path. Compare outputs between the second and third to catch conversion errors. Compare quality against the first to measure pruning damage. Time all three under the same workload to isolate the runtime benefit.

Test a single parcel and a busy belt. Warm the device before measuring steady state. Report startup separately. Make sure asynchronous device work has completed before you stop the timer. Record how many parcels finish each second and how long the slow requests wait. If the difference between two candidates is smaller than the variation across runs, collect more data before declaring a winner.

The stopwatch gave us one part of the answer. Our boss now asks a harder question. What did those saved milliseconds cost in missed inspections? We'll look at a small reviewed dataset where the faster model and the original have exactly the same accuracy, yet one of them sends far more damaged labels down the belt without a check.

## 00:55:12  Which mistakes can you afford?

We asked a separate quality team to review two hundred parcels, including some the model allowed to pass. Twenty should have been inspected. The other hundred and eighty could safely continue in our toy workflow. Why review some of the parcels that passed? If you only ever inspect flagged boxes, the model's most important mistakes may never become visible in the data.

The original model flags eighteen of the twenty cases that needed attention. It misses two. It also pulls eight ordinary parcels off the line unnecessarily. Add two and eight. That's ten errors among two hundred parcels. Our original accuracy is ninety five percent. It catches ninety percent of the boxes it should flag. Keep those two percentages separate.

The pruned model catches fourteen and misses six. On the ordinary parcels it raises only four false alarms. That's still ten mistakes and still ninety five percent accuracy. But the fraction of required checks we actually catch, called recall, has fallen from ninety to seventy percent. Three times as many parcels needing attention slipped through. Could any standard metric actually have improved here?

Look at the boxes that reached a person. In the original system, eighteen out of twenty six flagged boxes needed checking. In the pruned system, fourteen out of eighteen did. Precision went up from about sixty nine to almost seventy eight percent. The human inspector sees fewer wasted checks while the rest of the warehouse sees more missed problems. Both observations are correct.

For an illustrative decision, give a missed inspection a cost of ten units and an unnecessary inspection a cost of one. Original cost, two times ten plus eight, or twenty eight. Pruned cost, six times ten plus four, or sixty four. Those values depend on the business. If someone disagrees, ask how much each error actually costs and rerun the calculation.

Remember the box whose score fell to one point two? Lowering the threshold to one point two would bring that example back because we include equality. But it could also send many extra parcels to the inspector. Choose a threshold on validation traffic, then measure on untouched examples. Check whether the inspection desk has enough capacity for the new arrival rate during busy periods.

Break down the errors by warehouse, printer type, lighting and barcode format. Imagine all six missed inspections came from a new printer absent from the calibration sample. That finding suggests a new experiment. Refresh calibration, compare masks, and reserve more examples from that printer for independent testing. With only twenty positives in the original set, one miss already moves recall by five percentage points.

Suppose the team requires at least eighty five percent recall on this reviewed set. We need to catch at least seventeen of the twenty. The current candidate catches fourteen. It fails. We could try a smaller pruning budget, a better mask or a different compression strategy. Before choosing, let's look at what happens when we combine pruning with the previous two episodes.

## 00:59:27  Pruning plus quantization and distillation

Suppose three teams ask for a smaller model. One wants a smaller download for a phone. One is running out of device memory. The third wants to return a decision in half the time. Those requests sound similar, but a file that compresses beautifully on disk may expand during loading. Decide which number has to change before choosing a technique. Let's combine two techniques on one tiny group.

Start with four sixteen bit values, sixty four bits total. Quantize to four bit codes and all four fit in sixteen bits before their scale. Prune two and store two four bit values plus our four bit position map. The result uses twelve bits before scale metadata. Cutting half the codes saved only a quarter of those sixteen bits. The position map now takes a third of the packed payload.

Let's remove a bookkeeping shortcut. Use a block of a hundred and twenty eight original positions and one sixteen bit scale for the whole block. There are thirty two groups of four. Dense four bit storage needs five hundred and twelve bits plus the scale. That's sixty six bytes. How big is the sparse version if every group uses our twelve bit layout?

Thirty two times twelve gives three hundred and eighty four. Add sixteen and we get four hundred bits, or fifty bytes. That's sixteen bytes less than the dense four bit block. We've saved roughly twenty four percent relative to that baseline. This is a paper design with ideal packing. If your runtime lacks a kernel for the combined format, it might expand the block before it multiplies.

Here's a subtle interaction with quantization. In an affine format, real zero might be stored as integer three. Simply writing the integer zero into a masked position can create a negative real weight. A sparse decoder that skips the contribution needs to implement mathematical zero consistently with the quantization rule. Test a row of zeros through the entire exported pipeline and check the decoded output.

Now bring back knowledge distillation. A dense teacher can provide additional targets while we train the surviving parameters of a pruned student. The teacher may offer useful distinctions among classes beyond a single label. Keep the reviewed examples too. If the original teacher missed a printer defect, blindly copying every prediction would preserve exactly the behavior we hoped to improve.

The Deep Compression paper by Han, Mao and Dally combines pruning, trained quantization and Huffman coding. Read the stages one at a time. Pruning removes connections. A codebook lets surviving weights share values. Entropy coding gives frequent symbols shorter representations. These operations can reduce the stored file at different stages. To talk about inference, ask which representation is actually consumed by the computation.

Test a dense reference, a quantized version, a pruned version, and a combined candidate if the runtime supports it. Hold the test data and timing conditions fixed. When one candidate fails, those separate measurements help explain which change caused it. Let's finish by opening the lab. I want you to predict three things before touching the controls, starting with the parcel that started all this.

## 01:03:43  Three experiments and a verdict

Open the Pruning and Sparsity lesson on BackendRoadmap or launch the offline simulator. Begin in Connections. Our parcel has ten retries and a threshold of one point two five. The dense model scores one point five. Before you choose a pruning rule, predict the outcome with damage and mismatch as the only surviving wires. Does the parcel reach a person?

Choose Magnitude. The score falls to one point two and the box passes. Now choose Wanda with our original calibration pair. The retry feature replaces mismatch. Its contribution of half a point replaces four tenths, pushing the result up to one point three. Both masks keep two connections. The difference lies in which two survived. Try switching the individual wires yourself.

Choose the quiet calibration sample. Our test box still has ten retries. We've changed only the evidence used to rank the wires. The retry feature now looks less important, and the old mistake returns. Go back to the original sample and reduce the test retries to zero. Notice how the dense reference also changes. Calibration and live inputs have distinct jobs in this experiment.

Open Storage and choose the tiny matrix. Sixteen dense positions occupy thirty two bytes. Four surviving weights in our compressed row layout occupy forty four bytes with their metadata. Raise the matrix size and compare several densities. Use the optional Python example to reconstruct the empty row and verify the offsets. The important question is how much information accompanies each number that survives.

Open Timing. Set the eligible share to two percent, the local speedup to two, and the extra overhead to zero. That recreates the opening result of ninety nine milliseconds. Raise the eligible share to sixty percent. We've reached seventy milliseconds. How much additional work would bring us all the way back to a hundred? Try entering your prediction before looking at the answer.

Thirty milliseconds would consume all the saving in the second experiment. But even with zero overhead, I'd hold our example candidate. Its recall on reviewed parcels fell to seventy percent against an eighty five percent requirement. I'd test a different pruning budget and calibration mix, then check what the target machine actually executed. We need a working inspection policy as well as a faster layer.

Here's my interview answer. Pruning removes selected connections or groups from a model. Sparsity describes the empty positions we created or found. To estimate the benefit, tell me the pattern, the encoding and the operation the machine actually ran. Then show me quality on representative examples and elapsed time for the entire request. A picture full of zeros answers only part of the question.

Remember the truck with empty boxes? The driver needed a shorter route and a map that made it easy to skip the empty stops. Our network needed the same two things, plus evidence that nobody missed an important delivery. You can now challenge a compression claim with a pencil, a tiny matrix and a stopwatch. Next time you meet a smaller model, ask which of those checks it passed. Thanks for learning with BackendRoadmap.
