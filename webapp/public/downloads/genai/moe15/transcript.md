# Mixture of Experts Explained

BackendRoadmap · Episode 15 · Michael (synthetic voice). Routing examples use illustrative weights.

## 00:00:00  How can both numbers be true?

A model has six hundred and seventy one billion parameters. Yet for a single token, it activates around thirty seven billion. So where did the other six hundred and thirty four billion go? Did someone compress the model? Can you run it on a computer that only fits thirty seven billion weights? By the end you'll be able to answer both questions.

Those figures come from the DeepSeek version three technical report. They describe two different things that you can count in the very same network. One count describes the entire collection of learned numbers. The other describes the portion involved in processing one token. Today we'll follow that token, slowly enough to see exactly what gets counted.

Imagine a busy train station with eight service counters. When you arrive, a small machine prints two tickets. One sends you to counter two, the other to counter five. Each counter gives you part of an answer. You collect those answers and leave. The other six counters are still there. You simply didn't visit them.

The person behind you gets counters five and seven. Between the two of you, four visits have happened, but only three different counters have been used. Counter five had two customers. Keep those three numbers separate. We'll meet all three again when we talk about memory, computation, and why the busiest worker can set the pace.

At a real station one window might handle refunds and another might sell tickets. A neural network expert usually doesn't arrive with a job description. It's a small neural network whose weights change during training. Its behavior emerges from the examples that reach it. A name like the mathematics expert can give you entirely the wrong mental picture.

Here's the sentence we'll keep coming back to. We sat on the bank and watched the river. Now compare it with, the bank approved a loan. Imagine our tokenizer gives us a single piece for bank. Does the same piece have to visit the same experts in both sentences? Take a moment and make a prediction.

The component making the decision is called a router. It reads a row of numbers representing the token at this point in the network. That row can carry information about earlier words. The router produces scores, the scores pick a few experts, and a mixture of their answers moves forward. We can calculate a whole miniature version on paper.

For most of the lesson we'll use four experts and select two. We'll deliberately make the vectors only two numbers wide, so you can check every multiplication. Later we'll change the rules to match different research papers. When you hear a claim about mixture of experts, always ask which routing rule the author used.

Try to predict three things. Will a repeated word always follow the same route? Will doubling the number of experts double the work? And if we only visit a quarter of the experts, will a response arrive four times faster? Write down a yes or a no for each. We'll revisit every prediction with a concrete example.

Welcome to Backend Roadmap. I'm Michael. You don't need a graphics card or a project folder for this lesson. A pencil will be useful. Before we touch the router, we need to know what piece of a transformer it replaces. Let's take apart one ordinary block and find the part that does the same work for every position.

## 00:04:49  Where experts live in a transformer

Take our short phrase, we sat on the bank. On the board each word gets a row. This is a teaching shortcut. A real tokenizer might divide the text differently. At the start, a lookup gives each token a vector of learned numbers. As the layers run, those numbers gradually become a description of the token in this particular sentence.

Watch the row for bank. In a causal transformer, it can gather information from itself and earlier positions. It can pick up sat and on. It cannot look ahead to the word river if river hasn't arrived yet. That's why the exact position of a clue matters when we use a sentence to explain routing.

Let's make our experiment cleaner. Compare, we sat on the bank, with, we went to the bank. Now the difference occurs before the final word in each case. Even if bank starts with exactly the same token identifier, the surrounding information reaching its hidden state can differ. In a few minutes, we'll see how that can change a routing decision.

After attention, focus on the feed-forward part. It takes a single row and transforms the features inside it. In a dense layer every position uses the same set of feed-forward weights. This doesn't mean every position gets the same answer. Different inputs going into the same learned function can produce very different outputs.

Imagine a row with two coordinates. A first matrix turns those two numbers into four features. A nonlinear function changes the features. A second matrix maps four numbers back to two. That final width matters because the block will add the result to a path that still has the original width. You can already see the shape of one expert.

If you multiply by one matrix and then immediately multiply by another, you could combine the two matrices into a single linear map. A nonlinear operation between them gives the network additional expressive power. For our hand calculation we'll simply replace negative values with zero. Many modern models use more elaborate gated operations inside their experts.

Now look at the long wire around the feed-forward module. That's a residual connection. Think of the feed-forward result as an update. The original signal gets a direct path to the addition. Real blocks also use normalization. We'll often hide it in the drawings so you can see where the updated row rejoins its earlier value.

Here's the surgery. Leave the attention mechanism in place. Take the box that held a single feed-forward function and replace it with a router and several candidate functions. Each candidate accepts the expected input width and produces the expected output width. From outside the box, the next part of the transformer still receives a row of the right shape.

You may see the word gate twice in a model diagram. One gate can multiply hidden features inside a feed-forward network. Another gate can choose among entire networks. If you're confused, inspect the output size. One score per candidate expert suggests routing. A vector with the internal feature width may describe a calculation inside the expert itself.

So far we have replaced one rectangle with several rectangles and a decision. That sounds like more work. Why would anybody do it? Let's count the weights in a tiny dense layer, then add three copies with different weights. We'll discover why the distinction between owning a function and running a function is so useful.

## 00:09:50  Counting weights and counting work

Here are the dimensions again. Two numbers enter. Four hidden features appear. Two numbers leave. With no biases, the first matrix has two times four, or eight weights. The second has four times two, another eight. That's sixteen weights in one small feed-forward network. Write sixteen at the top of a column called stored.

Now open a second column called used by this token. In our dense example all sixteen matrix entries participate in the ordinary calculation. Some inputs may be zero. We're counting the matrix operations the implementation schedules, so an accidental zero doesn't remove an entry from our ledger. For now both columns read sixteen.

Replace that one function with four equally sized experts, each with its own learned matrices. How many expert weights now belong to the model? Four times sixteen gives sixty four. That is true even if the first token of the day only visits one expert. It will still be possible for the next token to choose a different one.

Our router takes the same two input coordinates and produces four scores. That's a two by four matrix, with eight learned entries. We're leaving out biases again. Add eight to the sixty four and we have seventy two stored weights in the whole replacement. It's easy to forget the little router when the drawing makes it look like a simple switch.

Suppose we choose a single expert. The router uses eight entries to score all four candidates. The selected expert uses sixteen. In the second column write twenty four. Notice something slightly surprising. That's more than the sixteen in our original dense network. Routing comes with a cost, especially in a toy example where the router is relatively large.

Change the setting to two winners. We're using thirty two expert entries and eight router entries. Forty in total. The model still owns seventy two. If someone says this configuration saves work, ask them to name the baseline. Compared with running all four experts it does. Compared with our tiny single expert it actually spends more.

What happens if we double the candidate pool to eight and still pick two? Expert storage becomes a hundred and twenty eight. The router now owns sixteen. That's a hundred and forty four stored, with forty eight used. Doubling the stored count increased this particular active count by eight. Take a moment to identify where those eight came from.

They came from the wider router. Our ledger still misses some real work. We have to select the winners, move each input to them, scale the answers and put everything back in order. Counting active matrix weights gives an intuition for arithmetic. It cannot predict how many milliseconds your phone will wait for the next word.

The full transformer has more than these routed blocks. Attention weights, normalization parameters, the embedding table and the final vocabulary projection all complicate the accounting. A model card may also tell you whether certain tables were included. Don't multiply the entire model size by the fraction of experts selected. That shortcut treats every component as if it were routed.

We can now explain how a model might store far more weights than it visits for a token. We haven't explained why this token goes to one pair of experts and the next token goes somewhere else. Let's build the smallest useful router. All you'll need is multiplication, addition and the ability to put four numbers in order.

## 00:14:51  Calculating router scores by hand

Here is our hidden state for bank after the earlier words have had a chance to influence it. Two and one. These are invented coordinates for a transparent example. They don't literally mean money and water. Each expert gets a learned scoring direction with two coordinates of its own. The router compares our input with each of those directions.

Start with expert A. Its scoring direction is one, zero. Multiply the first coordinates together. Two times one gives two. Multiply the second coordinates together. One times zero gives zero. Add the two results. Expert A gets a score of two. That's a dot product, and the next three scores use exactly the same operation.

Expert B has the direction zero, one. Two times zero is zero. One times one is one. Add them and B gets one. A is ahead. It may sound as if we are running each expert and ranking the quality of its answer. Look closely. We haven't evaluated any expert yet. These are only the router's predictions.

For C use negative one, positive one. The first product is negative two. The second product is one. Together they give negative one. A negative router score is perfectly ordinary. It's a raw preference score, often called a logit. It doesn't have to lie between zero and one, and the four logits don't need to add to anything special.

Let's give D the zero direction for this exercise. Both products vanish. In expert order we have two, one, negative one, zero. Rank them carefully. A comes first. B comes second. D is ahead of C because zero is greater than negative one. With two seats available, which two experts will actually receive this input?

A and B. In software we usually stack the four scoring directions into a matrix and compute the scores together. On the screen each row lights up as it meets the same input. You might see a transposed matrix in another implementation. Check where the expert dimension ends up. We want one score for every possible destination.

Replace the input with one and three. Keep every scoring direction fixed. A now gets one. B gets three. C gets negative one plus three, which is two. D stays at zero. The winners are B and C. It's the same token identifier in our story, but the new hidden state has moved it into a different region.

Try one and two. The scores become one, two, one, zero. B clearly wins the first seat. A and C are tied for second. In our simulator we break exact ties in alphabetical order. That's a choice for reproducibility. When comparing a different system, check its tie handling before you decide a different pair means the arithmetic is wrong.

Slide the second coordinate from just below two to just above two. A stays at one. C moves from point nine nine to one point zero one. A very small movement in the input has changed membership in the winning set. This sharp boundary is going to matter when we discuss training and numerical precision.

Go back to our original input, two and one. We have two winners, with scores of two and one. Should expert A get twice the influence of B? A simple ratio might sound reasonable until you remember that logits can be negative. We need a way to convert scores into positive mixing weights. That's our next calculation.

## 00:19:51  Turning scores into a mixture

We'll use the rule shown in the Mixtral paper. Keep the two largest scores and apply softmax among the survivors. There are other ways to define a gate. We'll see a very important alternative in the Switch paper. For now, imagine drawing a line through the losing scores so they contribute exactly zero to our answer.

If you're writing this down, avoid replacing the losing logits with zero before a four-way softmax. Raising the number e to the power zero produces one. The losers would quietly receive positive weight. Instead, remove them from the calculation or mask their logits with negative infinity. That gives them zero weight after normalization.

Start with the winning pair, two and one. Subtract the largest score from both. We get zero and negative one. Why are we allowed to do that? The same shift multiplies both exponentials by the same positive factor. Dividing by their sum cancels that factor. With a very large input this little trick also prevents numerical overflow.

The exponential of zero is one. The exponential of negative one is about point three six seven nine. Add those values. That's one point three six seven nine. This sum is our denominator. If you're using a calculator, look for the exponential function, usually marked with a little x above the letter e.

Divide one by the sum. A receives about point seven three one one. B receives point three six seven nine divided by the very same sum. That's about point two six eight nine. Check our work by adding the weights. We have one, up to rounding. You can now see why the result wasn't simply two thirds and one third.

Put the results back into their four original positions. About seventy three percent for A. Twenty seven percent for B. Zero for C and D. These percentages describe how we'll combine the expert outputs for this layer. They are not estimates of how likely the next word is, or how likely the final answer is to be correct.

Here's a neat way to check a two-expert calculation. The ratio between the two weights is the exponential of the difference between the scores. Our gap is one, so A should receive about two point seven two times the weight of B. If the scores were a hundred and two and a hundred and one, we'd get precisely the same mixture.

Increase the larger score from two to three and keep the second at one. The gap is two. A now receives roughly eighty eight percent. B still gets computed. A small gate weight can make a contribution numerically tiny while the system still pays to run that expert. Strength of influence and cost of evaluation are different quantities.

You could compute softmax over all four first, select the winners, and divide their probabilities by their combined mass. In exact arithmetic those steps give the same normalized pair. Skip the final division and you get a different scale. When reading a paper, look for both the point where selection happens and the denominator in the final expression.

Our winning pair has weights now. What exactly are those weights going to multiply? A common guess is that we shrink the input before sending it down each path. In this version, both experts receive the full input. The weights multiply what comes back. Let's walk inside the two boxes and watch the numbers change.

## 00:24:52  Inside the winning experts

We are going to compute a tiny mixture all the way to the residual addition. I'll use two hidden features per expert so the sums fit on screen. Our earlier storage example used four hidden features. Nothing about the routing calculation changes. Our input is still two and one, and the winning experts are still A and B.

The first transformation inside A makes two features. Add the two input coordinates to get three. Subtract the first coordinate from the second to get negative one. We have three and negative one. Now apply our simple nonlinearity, called ReLU. Keep the positive value and replace the negative value with zero. What vector is left?

Three and zero. To keep the arithmetic small, the output matrix of A is the identity. That means it copies the hidden features straight through. Our first expert returns three and zero. The identity is a special choice for this lesson. A learned output matrix can mix the features again and can produce negative values as well.

B sees exactly the same input but uses different weights. Its first feature is two minus twice one. That's zero. Its second is two plus twice one. That's four. Both values are nonnegative, so passing them through our activation leaves them unchanged. Use another identity output matrix. B returns zero and four.

Take the first returned vector and multiply both coordinates by A's weight. Point seven three one one times three gives roughly two point one nine three. The second coordinate stays zero. On the graph this pulls A's endpoint towards the origin. Nothing happening on this path changes what B computed independently on its own copy.

Now scale B. Its first coordinate stays zero. Four times point two six eight nine gives one point zero seven five six using our rounded weight. Even though B was the weaker choice, it supplies the entire second coordinate of the update. Looking only at the winner would lose that part of the representation.

Add our two scaled vectors, first coordinate to first coordinate, second to second. The mixture is approximately two point one nine three and one point zero seven six. If you use full calculator precision and round only once, you may see a small difference in the last digit. Keep the full numbers in code whenever you can.

Draw a line between the original outputs, three zero and zero four. Our mixture sits somewhere on that line. That's a useful check whenever two weights are nonnegative and add to one. If you got a point far outside the segment, look for a missing normalization, a sign error, or a residual that you added too early.

In our simplified block the original residual is also two and one. Add it now, after the mixture. We get about four point one nine three and two point zero seven six. This final point can easily lie outside the segment. Don't apply the geometric test to the whole block. Apply it to the normalized mixture before the residual.

You just performed a complete miniature forward pass. A real network repeats related work for many positions, in many layers, and for many people using a service at the same time. Sending one row at a time through each tiny network would waste a great deal of hardware. Let's turn our drawing sideways and process a batch.

## 00:29:53  From one token to a batch

Imagine four positions arriving together. To avoid mixing up words and experts, we'll call them token one through token four. Their winning pairs are A B, B C, A D, and A B. Write each pair on a separate line. Before we group anything, count how many expert visits this batch will request.

Four rows and two destinations per row give eight assignments. Think of each assignment as a ticket carrying the original row number, the target expert and the gate weight for that particular route. We need the row number to reconstruct the sentence later. The number of original positions has stayed at four throughout this operation.

Sort the tickets by destination. A receives one, three and four. B receives one, two and four. The repeated ones and fours are intentional. A token can appear in two different expert groups because we chose two routes. It's important that each copy travels with the right coefficient, even if two tokens chose the very same pair.

C gets token two alone and D gets token three alone. Our load vector reads three, three, one, one. Add the entries. We recover eight assignments. This simple conservation check catches a surprising number of mistakes when building a router. If the sum is smaller, find out whether something was dropped or whether the counting code forgot a route.

Now A has three rows ready. Instead of invoking A independently for each row, arrange them as a little matrix. The same learned weights can transform those three rows together. On a graphics processor, larger regular matrix operations can use the machine more effectively. The single-row groups for C and D may be less efficient.

Look at the second slot in A's batch. Which original token belongs there? We listed one, three, four. The answer is token three. If you simply copied A's result into row two of the original sentence, you'd silently give someone else's features to that position. Keep an explicit mapping or an equivalent permutation to undo the grouping.

Follow token three on its return trip. One update comes from A. The other comes from D. Multiply each by the coefficient saved for token three, then add them into its original row. The implementation may fuse a few of these steps together, but it must preserve the association between a result, a weight and a destination.

Here every expert runs at least once, even though an individual token only uses half of them. That's the station puzzle again. Count four distinct sets of weights and eight visits. If the weights stay nearby while their group is processed, several rows can benefit from a single load. That matters enormously to our later discussion of serving.

The average is two tickets per expert, but the busiest expert gets three. Divide the peak by the average and we get one and a half. That's a quick measure of imbalance. It doesn't tell us the exact runtime. It does tell us that giving every expert exactly two places will leave us with a problem.

Imagine each counter has only two slots available this round. A and B each have one ticket too many. C and D each have a spare slot. Can we simply hand the extra tickets to C and D? Remember what made A different from B. Their learned weights differ. We need an explicit policy for this situation.

## 00:34:49  Capacity and overflow

Here's the same batch again, with three tickets at A, three at B, and one each at C and D. Draw two boxes beside every expert. Try placing the tickets in arrival order. We have eight boxes and eight tickets. Two tickets still don't fit. Total space alone doesn't guarantee that the right destinations have space.

List the arrivals. A receives one, three, four. B receives one, two, four. If the first two arrivals win at each expert, both discarded tickets belong to token four. We lost two routes but only one original position lost its entire expert update. That distinction matters whenever a report uses the phrase drop rate.

Now imagine a different order at each destination. A loses token three and B loses token two. Token three still has D. Token two still has C. We lost exactly two routes again, yet every original position has at least one result. Whether to rescale surviving weights is another design choice. Write down the policy before comparing output vectors.

A common starting point is to take the number of assignments in a routing group and divide by the number of experts sharing that work. In this example eight divided by four gives two. Multiply by a capacity factor, then round as the implementation requires. For single choice routing, the number of assignments equals the number of tokens.

Choose a factor of one and a half. Our per expert limit becomes three. Every ticket in this batch fits. But look at C and D. They're each using one slot out of three. Across all experts we reserved twelve positions to serve eight assignments. Four positions are empty. How expensive is that empty space?

With fixed rectangular buffers, an implementation may fill the empty space with padding and run calculations on it. Eight useful positions divided by twelve is about sixty seven percent occupancy. It can be worthwhile if the predictable shape lets the hardware run efficiently. A flexible implementation may skip the extra arithmetic but needs a way to manage irregular shapes.

If an assignment is dropped, the original word doesn't get deleted from the sentence. In a residual architecture like Switch, a token that misses its expert can still travel through the shortcut. What's missing is that expert's contribution at this layer. It may still get normal processing in the next layer. That's a much more precise description of the failure.

Change the loads to four, two, one, one. Keep three spaces per expert. A overflows again. A factor that was perfect for the previous batch didn't solve this one. If you're operating the system, measure the distribution of loads over many groups and layers. An average across the whole day can hide a difficult second.

There are also designs that process every assigned row with variable size work groups. Removing a fixed limit takes away this particular source of dropped routes. It doesn't make skew disappear. The worker with the most rows can still delay everyone waiting at the next communication step. And it may need more temporary memory than its neighbors.

Buying more room handles symptoms. What if the router keeps choosing the same two experts, even when there are many others available? To understand why that can happen, we have to leave the inference picture for a moment. Let's run one tiny training example backwards and see which parts of the network get a useful learning signal.

## 00:39:50  How the router learns

Suppose a language model assigns very little probability to the correct next word. The training loss measures that error. Backpropagation traces how small changes in earlier calculations would affect the loss. Inside a mixture layer there are two questions. How should an expert change its answer, and how should the router change the influence of each answer?

For the next minute use a one dimensional example. A returns three and B returns one. The router currently gives each half the weight. The desired output is three. We aren't modeling a whole vocabulary here. We're isolating a single decision so we can do the derivatives ourselves. What does the mixture produce right now?

The output is two. Define the loss as half the squared distance from the target. Two minus three is negative one. Square it and divide by two. The loss is point five. The derivative with respect to our output is simply output minus target, which is negative one. Increasing the output a little should help.

A contributes half its value to the mixture. If its output rises by a tiny amount, the mixture rises by half that much. Multiply the negative one from the loss by one half. A receives an output gradient of negative point five. B receives the same gradient here. Their internal weight gradients still depend on their own computations.

Call A's share p. B gets one minus p. Expand the expression. We have three times p, plus one, minus p. That simplifies to one plus twice p. Moving A's share up by one percentage point raises the output by point zero two. Multiplying that slope of two by negative one gives a loss derivative of negative two.

For two softmax choices the probability of A is a sigmoid of the score difference. Its derivative with respect to A's score is p times one minus p. At one half that's one quarter. Multiply negative two by one quarter. The gradient on A's score is negative point five. A gradient descent step nudges that score upwards.

Don't worry if you haven't studied derivatives yet. Test the direction directly. Give A sixty percent and B forty percent. The answer becomes two point two. The distance to three is point eight. Half its square is point three two. We reduced the loss from point five, so our proposed direction makes sense.

Return to a four expert layer that applies softmax only within the top two. While that selected pair stays fixed, the unused experts do no forward work for this token. Their private weights receive no task gradient from this example. A different token can still train them. Auxiliary losses can also send signals to the router in other ways.

Now imagine taking just one winner and normalizing only that single score. Its share is always one. A tiny change in the winning logit leaves that share unchanged. The selection itself jumps at a boundary. Where will a smooth training signal come from? This is one reason the exact gate definition is important when we read the Switch paper.

An expert that is selected frequently gets more opportunities to improve. If those improvements make selecting it helpful, the gate may send it even more examples. This feedback can concentrate traffic and leave other experts undertrained. It isn't inevitable. The next question is how to detect it early and what to do without forcing every decision to look identical.

## 00:44:51  Balancing without losing specialization

Imagine eight single choice tokens and four experts. Every token goes to A. The mean is two. The peak is eight. Their ratio is four. That is severe imbalance for this group. If the pattern persists across training, we may be seeing expert collapse. One unusual batch by itself is much weaker evidence.

Keep two records. The first counts which expert actually won for each token. The second averages the router probabilities before selection. Two routers could both send every token to A, while one gives A just over a quarter of the probability and the other gives it almost everything. Their hard counts match. Their confidence profiles differ.

Let's read equations four through six in Switch Transformers. For each expert, f is its fraction of the winning assignments. Capital P is its mean router probability. Multiply the two for each expert, add the products, and multiply by the number of experts. The paper scales this term by a small coefficient before adding it to the training objective.

Give every expert a quarter of the traffic and a quarter of the mean probability. Each product is one sixteenth. Four such products sum to one quarter. Multiply by four experts. The unscaled expression is one. Use that as a balanced reference for this calculation. It is not a universal threshold for judging the quality of a model.

Now every token selects A, and A receives seventy percent of the router probability on average. The other assignment fractions are zero. Only one product survives, one times point seven. Four times that gives two point eight. With a coefficient of point zero one, this term contributes point zero two eight to the combined objective.

The winning counts involve discrete decisions. They're treated as fixed in the usual gradient calculation for this loss. The mean probabilities can move smoothly. If A has received an unusually large fraction of assignments, reducing its probability can reduce this penalty. The language modeling objective still has a say in which changes are worth making.

Suppose four routes are perfectly balanced but the model keeps choosing poor transformations for a group of rare words. Would you ship it on the strength of that beautiful histogram? Track validation quality alongside the load measurement. A strong balancing pressure may fight a useful preference. A weak one may leave hardware waiting and some experts undertrained.

Here's a deliberately extreme example with two experts. All eight tokens in the first batch choose A. All eight in the next choose B. Add the batches and the chart shows a perfect fifty fifty split. Yet during each batch one of the two workers did all the expert work. Timing and grouping change the meaning of the graph.

For each layer, keep counts by expert and routing group. Inspect how often capacity is exceeded, the size of the busiest group, and how the soft probabilities are distributed. Line those measurements up with task loss and elapsed time. You want to know whether a change improved the system or just made an individual chart look nicer.

We have enough vocabulary now to read the original diagrams. We'll visit a sequence of designs and ask the same questions each time. How many networks are available? How many are chosen? What gives the winners their weights? And what stops one destination getting all the work? Let's begin before the modern transformer examples.

## 00:49:52  From sparse gates to Switch Transformers

Open the paper called Outrageously Large Neural Networks, by Shazeer and colleagues. We've linked it in the guide. The authors describe a sparsely gated mixture layer. When you encounter the summation, read it out loud. Run each selected function on the input, multiply its answer by its gate value, and add the results. We already did that calculation.

The interesting part is the gate. In section two point one, find the noisy top K rule. Start with four ordinary scores. Watch B and C in particular. B gets one. C gets point nine. B would narrowly take the last seat if we simply ranked the base scores. What happens if we perturb those scores during training?

The paper describes adding Gaussian noise with a learned scale before selecting the winners. A draw of noise can occasionally let another expert receive an example. That gives training a chance to explore alternatives. It also complicates estimates of how heavily an expert will be used. Treat this as a specific design in the paper, rather than a rule every router follows.

Try the illustrative draw on the board. B receives negative point two, taking it to point eight. C receives positive point four, taking it to one point three. A remains ahead of both. This time A and C run together. Noise changed membership for this example. It didn't train C by itself. The subsequent loss still does that work.

Now open Switch Transformers, by Fedus, Zoph and Shazeer. Look at figure two. Start at the input and follow just one token. A solid route leads to one feed-forward network. The gate also supplies a value that scales the returned answer. This is the single expert case we worried about in the training chapter.

Suppose the router computes a distribution over four candidates. Fifty five percent, twenty five, fifteen, and five. A wins. The key detail is that fifty five percent came from a denominator containing all four candidates. We keep that share for the winner. We do not run another softmax on a list containing just A.

Let's make A return the number ten. With the Switch style gate, the expert contribution is point five five times ten. That's five and a half. With a single survivor normalized to one, we'd get ten. Both diagrams could have a single arrow pointing to A. You have to read the equation to see why their answers differ.

Imagine A's probability goes from fifty five percent to sixty percent while the identity of the winner stays the same. The contribution moves from five and a half to six. Now the task loss can respond smoothly to changes in the gate value within that region. We still have a discrete switch when a different expert overtakes A.

Figure three is the capacity picture. Here's our own version with eight separate tokens making one choice each. The queue sizes happen to be three, three, one, one. Earlier we got those counts from four tokens choosing twice. Today it's eight tokens choosing once. Same number of tickets, different number of original rows. Check the denominator every time.

The appeal of one choice is straightforward. There are fewer expert visits and fewer destinations for each token. It also puts the whole routed update in one expert's hands. What if we want a blend, and we want to see whether particular experts really learn subjects like biology and mathematics? The Mixtral authors actually investigated that question.

## 00:54:53  Mixtral and the myth of job titles

Open Mixtral of Experts. The first figure should feel familiar. Follow an input to the router and then to two out of eight feed-forward experts. I've drawn a new pair of routes here so you can practice reading it yourself. The two outputs return to a weighted sum. Look for the equation below the architecture discussion.

There are two pieces to read inside the expression. The gating function keeps the two largest logits and applies softmax over the survivors. Each chosen function is a gated feed-forward block called SwiGLU. Our classroom experts used a simpler activation, but we used the same selection and mixing rule. The outer routing math is independent of that simplification.

The next layer receives a transformed representation. It has another router and another set of expert weights. Following token one to expert two in one layer says very little about where it will go in the next. Even the name expert two refers to different parameters at different depths. Never treat the index like a permanent employee number across the model.

Here's a question that catches lots of people. The name says eight times seven billion. Why doesn't the model contain fifty six billion parameters? The experts are pieces of the transformer. The model isn't storing eight full copies of every attention layer, embedding table and output head. The authors report about forty six point seven billion parameters in total.

Mistral's release article gives twelve point nine billion active parameters per token. Divide that by forty six point seven and you get about twenty seven point six percent. Yet two out of eight is twenty five percent. Both statements can hold. Components outside the routed pool are part of the accounting too. The paper rounds those headline totals to whole billions.

Turn to section five of the paper. If experts had clear subject specialties, what would you expect to see? Maybe one expert would receive a much larger share of mathematics tokens, and another would light up on philosophy. Figure seven compares routing across groups of texts at several depths. Read each panel as a distribution over expert choices.

The authors didn't see a clean separation by subject of the kind we just predicted. That finding is limited to their analysis of this particular model and data. It doesn't prove all experts do the same thing. Averages over entire documents could easily hide sharp differences that only appear around specific kinds of tokens.

The paper then looks at individual tokens in examples. Some selections show patterns related to syntax. Imagine studying punctuation, repeated pieces of code, or the boundaries between words. This is a different question from asking whether a whole document belongs to a particular subject. A pattern in routing is a clue. It still doesn't establish the expert's exact function.

Suppose we wanted to investigate bank for real. Collect many matched sentence pairs with different preceding clues. Keep tokenization and the position under control. At each layer, record both winners and their weights. Compare repeated contexts against changed contexts. A single colorful screenshot can suggest a hypothesis. To test it, we need repeated examples and meaningful comparisons.

We've treated each expert as one fairly large feed-forward block. What if we split the same hidden width into smaller pieces and let the router choose more pieces? And what if some computations are so widely useful that we run them for every token? Those are the two ideas that take us back to the opening puzzle.

## 00:59:54  DeepSeek and the shared path

Start with four wide experts and choose one for each token. Now imagine splitting the intermediate width of every expert in half. We get eight narrower candidates. Select two of those. Ignoring router overhead, we can retain a similar amount of active hidden width while giving the gate more ways to assemble an answer. This is the intuition behind fine-grained segmentation.

Count the options. Choosing one of four gives four possibilities. Choosing an unordered pair from eight gives eight times seven divided by two. That's twenty eight. Some of those combinations mix pieces from different original groups. A greater number of combinations doesn't guarantee better predictions. It describes a larger menu of possible routes at a comparable expert width.

In the DeepSeek mixture paper, the authors also describe isolating shared experts. The idea is to make room for broadly useful computations on a path that always runs. Routed experts can then spend more capacity on differences between inputs. The diagram shows one shared path and a few candidates. We're going to separate that teaching sketch from the actual version three configuration.

In the DeepSeek version three report, look at the model hyperparameters. The first three layers use dense feed-forward blocks. In each mixture layer there's one shared expert, plus a pool of two hundred and fifty six routed experts. Eight of that pool are activated per token. Count the shared one as well. That's nine expert computations in such a layer.

Eight divided by two hundred and fifty six is a little over three percent. Thirty seven divided by six hundred and seventy one is about five and a half percent. The first ratio describes selection within a routed pool. The second is a model level parameter estimate. The shared expert, dense layers and attention are among the reasons those denominators differ.

Now visit section two point one point two. Version three computes affinities using a sigmoid. For load balancing, a bias can change the scores used for selecting experts. The gate values for combining their answers still come from the original affinities. Let's shrink this to three candidates and two winners to see why that distinction is important.

Give A point eight, B point six, and C point five five. Without adjustments, A and B win. Subtract point one from B for ranking and add point one to C. B now ranks at point five. C ranks at point six five. A and C win. Which value should C bring to the mixing calculation?

C brings the original point five five. For the relative shares, divide by point eight plus point five five. C gets about forty one percent and A gets about fifty nine percent. We're illustrating relative weights and leaving aside any overall scaling. Using the adjusted point six five here would mix two distinct responsibilities into a single number.

During training the report describes decreasing the bias for overloaded experts and increasing it for underloaded ones. It also describes a smaller complementary sequence level balancing loss. So read the phrase auxiliary loss free in context. It refers to the main balancing mechanism. The same section still discusses another safeguard against extreme imbalance within a sequence.

We can solve half the opening puzzle now. The other parameters still belong to the model. A given token follows a sparse route through only part of them. Another token can take a different route. But where are those other weights physically sitting? What happens when a router selects an expert on a different machine? That's our next journey.

## 01:04:54  When experts live on different GPUs

Imagine that one graphics processor can fit only two of our four experts. Put A and B on the first device and C and D on the second. Each device can now handle some of the work. Splitting expert ownership across devices is called expert parallelism. It immediately introduces a question. Where is the input when routing begins?

Start token one on the first device. It selects A and B. Both sets of expert weights are already present. In this example we can complete both expert calculations on the same device. We still pay for grouping and combining the rows, but no remote expert has to receive this token. That's our cheapest communication case.

Token two starts on the same device. This time it needs A and D. Keep a copy near A and send the other to the device that owns D. We usually move a representation of the token to the expert, rather than transferring the full expert matrices on every decision. The two updates have to meet again afterwards.

Zoom out. Many devices simultaneously have rows that belong to experts on other devices. We can gather outgoing rows by destination and exchange groups. You'll hear the term all to all for this communication pattern. Think of several post offices sending sorted bags to one another. After local processing there's a return exchange to get results back into the right places.

Take a hidden vector containing four thousand and ninety six values. Store each value in two bytes. Multiply and you get eight thousand one hundred and ninety two bytes. Divide by a thousand and twenty four and that's eight kibibytes. We'll count just the data in those vectors, leaving out routing metadata, alignment, protocol overhead and any compression.

Suppose we send a separate vector to each of two remote experts. That's sixteen kibibytes outbound. If each sends back a vector of the same width, we have another sixteen on the return path. Thirty two kibibytes altogether. If both experts live on the same remote device, an optimized system might send one copy and duplicate it on arrival.

Now take a thousand and twenty four tokens with the same two remote visits and no deduplication. Thirty two kibibytes each becomes thirty two mebibytes across this exchange. That's just one layer under these assumptions. The exact time depends on topology, bandwidth and how much of the exchange overlaps with independent computation.

Suppose the first device finishes its group in three milliseconds and the second needs eight. If the next step waits for both, it cannot begin at the average time of five and a half. The longer job matters. Even equal ticket counts may take different amounts of time if the links or the devices have different speeds.

Look again at the version three report. It describes limiting the number of nodes reached by one token to at most four, while selecting eight routed experts. A node here can contain multiple devices. Several experts can share a destination. The number of chosen functions and the number of machines that must exchange data are related but different quantities.

So our answer now has three pieces. We count calculations, movement between devices, and time spent waiting for the slowest work. Some can happen at the same time. Adding every isolated timing can therefore overstate wall clock latency. Let's use that insight to examine a question people ask before downloading a model. Will it fit, and will it feel fast?

## 01:09:55  Memory and speed are different budgets

Let's put the first question to bed. Suppose all six hundred and seventy one billion weights are stored at two bytes per weight. That is one thousand three hundred and forty two billion bytes. In decimal units, about one point three four terabytes. That's the raw weight payload before temporary workspace, attention caches and other runtime allocations.

Using thirty seven billion instead gives seventy four gigabytes. That number describes a hypothetical two byte representation of the active weight count. It isn't a memory plan for keeping the complete model available. The next token might need entirely different weights. You need a way to store and access those, even if some live in another memory tier.

Try one byte per weight. Now the raw payload is six hundred and seventy one gigabytes. At four bits, two weights fit in a byte. The ideal packed figure is three hundred and thirty five point five gigabytes. Real quantized representations also need metadata such as scales, and some components may use higher precision. These are arithmetic estimates.

Could you keep only some weights on the accelerator and fetch missing experts when needed? Yes, in principle. But an unexpected route can now trigger a transfer on the critical path. You have traded resident memory for movement and waiting. A useful evaluation has to include how often those transfers happen and how much work can overlap with them.

Here's another reason per token counts can be misleading. Imagine eight experts, with every token picking a uniformly random pair of distinct experts. Choices are independent across tokens in this thought experiment. For a particular expert, a single token has two chances in eight of selecting it. The probability of missing that expert is three quarters.

For two independent tokens, multiply three quarters by three quarters. The chance that our chosen expert sees neither token is point five six two five. Subtract from one, then multiply by eight possible experts. We expect three and a half different experts to run. Of course, no individual batch can wake up half an expert. This is an average.

With eight independent tokens, raise three quarters to the eighth power. The chance of being missed falls to about ten percent. On average roughly seven point two out of eight experts now receive work. Real routing can be correlated. This example shows how a batch can touch almost the entire pool while each individual token still only selects two.

Suppose our original request spends sixty milliseconds inside the part we're optimizing and forty on everything else. A hundred milliseconds altogether. An engineer makes the first part four times faster. Pause here. What's the new total, and how close is the whole request to being four times faster? Keep the unchanged forty visible while you calculate.

Sixty divided by four gives fifteen. Add forty and we're at fifty five milliseconds. A speedup of about one point eight two. If routing adds another five milliseconds that we cannot overlap, the total becomes sixty. Now the speedup falls to about one point six seven. These are example budgets, not measurements of a released model.

Measure time until the first token, time between later tokens, and aggregate tokens per second separately. Keep prompt sizes, output lengths, precision and hardware comparable. An improvement for a large batch might not help one person typing into an empty service. We've done a lot of reasoning. Let's check the core router using just a handful of Python lines.

## 01:14:57  Nine lines of Python

This is our entire coding detour. Open router dot py from the lesson, or follow the highlighted lines on screen. There's no training job, no framework and no project setup. We want to ask one precise question. Given a row of scores and a number of winners, can we reproduce our normalized mixture by hand and in Python?

Here's the input. Two, one, negative one, zero. The positions stand for A, B, C and D. We sort the indices instead of sorting the score values in place. Why? When the calculation is over, we need to know which function should receive each weight. The identifier is the return address for our calculation.

Python's sorted function normally goes from smaller to larger. The little negative sign in the key reverses that preference for the scores. With these inputs, the index order is zero, one, three, two. If two values tie, Python's stable sort preserves their original order. That's the deterministic convention we used in our pencil exercise.

Slice the first two positions from that order. We keep zero and one. Our little function assumes a nonempty row of finite scores and a valid positive count no larger than the number of candidates. The downloadable demonstration checks these assumptions before calling the function. If you're experimenting, try asking for five out of four and inspect the message.

The first surviving index points to the largest score. Read it back from the original row. That's our peak. Subtracting it turns the largest surviving exponent into zero. Even if you change the scores to a thousand and two and a thousand and one, this version can calculate the same pair of shares without trying to exponentiate a thousand.

Import the exponential function from Python's math module. The list expression applies it once per winning index. Our first result is one. Our second is about point three six eight. We're not spending time evaluating the losing expert functions. In fact this helper just produces weights. The expert calculation is a separate step in the download.

The next little operation is zip. Imagine putting the two lists on parallel strips of paper. The first identifier stays with the first value. The second identifier stays with the second. We now have pairs. If you accidentally pair these values with the unsorted list of all experts, the first example might still work. Try reversing the winning order.

For each pair divide the raw value by the sum of the raw list. Place the answer in a dictionary under the original index. Reading it back, we get the same values we found by hand. For two winners, recomputing the sum is cheap. For a larger number, calculate the denominator once before building the dictionary.

Three tests tell us more than a single printed answer. The selected weights must sum to one within floating point tolerance. Adding the same constant to every score should preserve the result. And the keys should correspond to the largest entries. The supplied checks include a reversed ranking, a tie and a very large common shift.

A full sort is a clear reference calculation for four numbers. A large accelerator kernel will handle selection and grouping differently. Our small program proves nothing about throughput. It does let you check the math. Now let's leave the code behind and change the route with our fingertips. Predict the winners before every move.

## 01:19:58  Try the routing simulator

Open the practice tab on the lesson page or launch the offline lab in the download. Choose the router and press reset. The input coordinates are two and one. The number of winners is two. Look at the four scores. Before reading the percentages, say out loud which two rows should light up, and which of those gets more weight.

Change the first coordinate to one and the second to three. Imagine this represents the change in the earlier words. A scores one, B scores three and C scores two. D stays at zero. The winning names changed. The gap between the winners is still one. What does that tell you about the two percentages?

The percentages are unchanged, but now they belong to B and C. Keep the first coordinate at one and change the second to two. Look at A and C. Each scores one. B wins the first seat. Our example resolves the second seat in favor of A by its stable order. Record the selected pair before the next move.

Type two point zero one into the second coordinate. The score for C is now one point zero one. It has edged past A. The shares of first and second place hardly move, yet a different function supplies the second result. This is one reason an experiment comparing two implementations should check the selected identities as well as the percentages.

Reset the input and pick one winner. The selected only rule gives A one hundred percent. Switch to the full softmax rule. A still wins, but its share is now about sixty four percent. The other scores remain in the denominator. Don't confuse that number with the separate fifty five percent example from the paper walkthrough.

Move to the capacity experiment. Start with our four tokens and their two routes each. Set capacity to two per expert. Look at the rejected tickets. With the fixed arrival order, both belong to token four. Can you explain why two overflowing assignments don't necessarily mean two original tokens have lost their entire expert output?

Increase the limit to three and keep the original load pattern. There should be no overflow. Count the unoccupied positions. C has two free places and D has two free places. We've gained four empty slots compared with the total amount of useful work. Imagine using much wider feature vectors. What would filling those slots with padding cost?

Choose the skewed batch. Its load vector is four, two, one, one. Keep the limit at three. This time A has one more assignment than it can serve. Look at the spare slots elsewhere. There are five of them. The problem isn't a shortage of total space. It's the destination attached to each ticket.

Raise the limit to four. Eight assignments now fit in sixteen slots. Occupancy is fifty percent if you reserve every slot. Compare this run with a system that groups rows without fixed padding. Which costs could fall? And which worker would you still expect to finish last if each assigned row took the same amount of time?

If you're studying with someone, let them change the inputs while you look away. Ask for the winning scores, then predict the mixture. Ask for the load vector and predict overflow. Finally ask which measurements you would need to predict speed. We're ready to put those answers together in a short interview, starting with the original puzzle.

## 01:24:58  The interview and the bigger picture

Imagine someone hands you the model card and asks how both numbers can be true. Try answering before I do. The model stores many possible expert functions, and each token activates a subset of them alongside the parts of the network that still run for that token. The selected subset can change as the representation moves through the layers.

Now they ask whether enough memory for thirty seven billion weights guarantees you can serve the entire model. No. You still have to make the remaining weights accessible. Ask about precision, where each group is stored, the memory needed for cached attention state, and how many requests run together. Give a storage estimate before promising a deployment.

Next question. Will bank always use the same experts? Think back to our two vectors. Changing the preceding words can change the hidden state. In our example the winning pair changed from A and B to B and C. The model could also keep the same pair. The token identifier alone doesn't determine the route in this kind of router.

In our little ledger, four candidates became eight. We held the expert widths fixed and still selected two. The active matrix count went from forty to forty eight. The router became wider. The number of expert evaluations stayed the same. That's a useful answer because you stated exactly which quantities stayed fixed when you changed the model.

Suppose the interviewer wants a yes or a no. Start with no guarantee. Then describe a case. A small batch spread across many devices might spend more time moving tiny rows than doing useful arithmetic. A larger batch might use those same experts efficiently. Ask what baseline was measured and whether the target is response time or total throughput.

Our capacity puzzle offers a quick diagnostic. At two places per expert the first two queues overflow, even though the last two have space. You could increase capacity, improve the distribution during training, or change the runtime to handle variable groups. These choices affect different parts of the system. Measure quality and latency together before picking one.

One last calculation. The winning scores were two and one. Subtract the maximum and normalize the exponentials. We get roughly seventy three and twenty seven percent. Scale three zero by the first share and zero four by the second. Their sum lands on the line between the two endpoints. Only afterwards do we add the residual in this example.

The next time you open a paper, put your finger on a single input row. Find the scores. Circle the rule for choosing destinations. Underline the denominator that sets their influence. Trace the results back to their original position. Look for any computation every token receives. You now have a reliable way into a rather intimidating diagram.

At the station, the number of counters in the building tells you how much equipment you need. The tickets in your hand tell you how many visits you'll make. The longest queue can decide when you get home. A model has more moving parts than a station, but those three different questions are worth taking with you.

I'll leave you with two sentences. The dog chased the cat. The cat chased the dog. The same words appear, yet the meaning changed. How does a transformer know their order, and why would rotating a vector help? That's the question we'll explore when we look at rotary position embeddings. Thanks for learning with me on Backend Roadmap.
