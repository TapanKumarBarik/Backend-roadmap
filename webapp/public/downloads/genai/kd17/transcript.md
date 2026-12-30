# Knowledge Distillation Explained

BackendRoadmap · Episode 17 · Michael (synthetic voice). Examples use illustrative scores and costs.

## 00:00:00  What does the runner-up know?

A customer writes, my parcel never arrived. Can I get my money back? You have three teams on night duty. Refunds, delivery, and billing. Two experienced agents both choose refunds. One says delivery was a very close second. The other thinks billing was the obvious backup. If you were training a new employee, which detail would you want them to hear?

The missing parcel makes delivery relevant. There's no mention of a duplicate charge, so billing seems less likely. A training spreadsheet might keep just one word, refunds. That word tells the trainee where to send this message. The runner up hints at what to do if the customer changes a few words. Today we'll put a number on that hint.

Welcome to BackendRoadmap. I'm Michael. Imagine you run a shopping app with a large model that understands a whole range of customer problems. You'd like a much smaller model to handle the routing step inside your own service. It needs to respond quickly and handle bursts of traffic. Can we use the large model to help train its smaller colleague?

We'll call the existing model the teacher and the model we're training the student. Give them the same message. The teacher returns a set of scores. The student makes its own prediction. We measure how those predictions differ and use the difference to adjust the student. Repeat this over many messages. That basic arrangement is called knowledge distillation.

In the last episode we stored a weight using fewer bits. Here we can start with an entirely different network, perhaps with fewer layers. There may be no individual student weight that corresponds to a particular teacher weight. The connection between the models is the behavior we ask the student to learn. And once we've trained that student, we could still quantize it.

Here's the payoff we're hoping for. The teacher can do expensive work ahead of time. Once training finishes, the student can answer a fresh request on its own. Imagine paying for one intensive training course instead of asking a senior agent to stand beside every trainee on every shift. Of course, if we keep escalating half our tickets, the economics change. We'll calculate that too.

We'll follow a single message through the mathematics. Then we'll change the wording, make the teacher give bad advice, and see how much trust to put in it. Near the end you'll make a deployment decision using a traffic estimate and a set of test results. Everything you need fits on a page. The interactive lesson will do the arithmetic with you.

Before we draw the network, change just the last sentence. My parcel never arrived. Where is it now? The missing item is exactly the same. The request is different. Would you still choose refunds? Keep your answer in mind. In the next chapter we'll build the smallest possible classroom for these two messages and make sure we're teaching the right job.

## 00:04:10  Build the classroom

For the second message, I'd pick delivery. Our imaginary shop routes by the action the customer asks for. An explicit request for money back goes to refunds. A tracking request goes to delivery. A duplicate charge goes to billing. Another shop could have different rules. Write those rules down before you pick a teacher. Otherwise you can spend weeks making the student copy the wrong policy.

Take the first message. A reviewer has confirmed refunds. Give each team a slot, always in the order refunds, delivery, billing. Place a one in the correct slot and zeros everywhere else. This is a one hot label. It's a wonderfully clear statement of what the system should do. It gives us no ranking between the other two teams.

Now suppose our teacher gives refunds about seventy six percent, delivery nineteen percent and billing just under five percent. These are illustrative model outputs. They tell us which alternatives this model favors. They don't prove that seventy six customers out of a hundred want refunds. That would be a separate claim about how well the model's confidence matches actual outcomes.

Our small student sees the words parcel and arrived, and delivery shoots to the top. Refunds and billing are tied for last place. It behaves as though it missed the question about money. If you only recorded whether the prediction was right, you'd write down zero. To teach it, we'd like something more specific. Which scores should move, and by how much?

Imagine the teacher sends its scores in alphabetical order. Billing now comes first. Our student still expects refunds first. Copy the numbers without checking those names and the training procedure rewards the wrong team. The arithmetic can look perfect. This is why a good first test follows one known message through both systems and prints the class name beside every number.

Before generating teacher answers, separate your examples. Use one collection for learning, a second to choose settings, and a final collection to estimate performance. Suppose a customer sends three follow up messages about the same order. If two land in training and one in the final test, your result might measure memory of that order. Keep related messages together when testing new cases.

Train a second copy of the small network on just the reviewed answers. That's our baseline. Give both students a comparable training budget and evaluate on the same untouched tickets. If we also give the distilled student a million extra messages, we should measure what those extra messages contribute. Otherwise we won't know which change deserves credit for an improvement.

We've defined the job, the data and the comparison. But the numbers on the screen look suspiciously convenient. Why did delivery get nineteen percent? How did the teacher spread a hundred percent across three choices in the first place? Let's open the final layer. We'll turn three raw scores into those exact shares using a small trick with powers of two.

## 00:08:26  From raw scores to soft targets

The last layer of our classifier gives one real number to each possible team. These scores are often called logits. They can be negative, and there's no rule that says they must add up to one. In our example, refunds gets about two point seven seven, delivery gets about one point three nine and billing gets zero. The largest score wins. Now we want shares.

I've chosen the scores carefully. They're the natural logarithms of sixteen, four and one. The natural logarithm and the exponential undo each other, a bit like closing and opening a zipper. Press the exponential key on each exact score and you get sixteen, four and one. Every result is positive. Notice the last one. A score of zero still gets a vote.

Picture a bowl containing sixteen green beads, four amber ones and one violet one. Twenty one beads altogether. If you drew one at random, the chance of green would be sixteen out of twenty one. Do the same calculation for the other colors. Exponentiate the scores and divide each result by the total. That's the softmax function.

Compare that bowl with a reviewer who puts every bead into refunds. Both tell you to choose refunds. But the teacher gives delivery four times the share it gives billing. That pattern across the alternatives is one reason to use a soft target. People sometimes call this extra structure dark knowledge. You can explain it much more simply by asking who came second.

Now it's the student's turn. Start with zero, the natural logarithm of four, and zero. After the exponential we have one, four, one. Six votes in the bowl. Divide through by six. Delivery gets two thirds, and refunds and billing each get one sixth. To compare the two models we need those shares, because their bowls hold different numbers of beads.

What if I add ten to all three teacher scores? The exponential turns that addition into the same multiplication for every vote count. The total gets multiplied by the same amount, so it cancels when we divide. Try subtracting the largest score instead. The biggest exponential is now one. This is a practical trick to avoid overflow when raw scores are large.

Multiplication behaves differently. Double every teacher score and our votes are squared. Sixteen becomes two hundred and fifty six, four becomes sixteen, and one remains one. Out of two hundred and seventy three total, refunds owns almost ninety four percent. The winning team hasn't changed. We've changed how clearly the alternatives show through. How could we move in the opposite direction?

If doubling the scores squares the vote counts, halving them should take square roots. Sixteen becomes four. Four becomes two. One remains one. Keep those three numbers on your page. We've just discovered the control at the center of classic distillation. In the next chapter we'll give it its usual name, temperature, and work out exactly what it changes.

## 00:12:41  Temperature changes the lesson

Open the paper called Distilling the Knowledge in a Neural Network. In section two, find the letter T underneath a raw score inside an exponential. That single division is the temperature control. At one we keep the original scores. At two we halve them. Try reading the denominator aloud. It's the sum of all those transformed votes, including the vote for the correct class.

At temperature two the teacher has four refund votes, two delivery votes and one billing vote. Divide by seven. Refunds gets about fifty seven percent. Delivery gets almost twenty nine. Billing gets about fourteen. The alternative teams have become easier to see. Did we collect any new evidence about the customer while moving this control?

No new evidence. We're looking at the same scores on a different scale. At temperature one the odds of delivery relative to billing were four to one. Now they're two to one. Billing has more visible probability, while the ratio between the alternatives has actually shrunk. Both things can be true. A positive temperature preserves the ranking in exact arithmetic.

The student had one, four and one votes. Take the square roots and we get one, two and one. Four votes total. So the student gives refunds a quarter, delivery a half and billing a quarter. Write the teacher and student rows directly above each other. For the soft comparison in this recipe, both rows must use the same temperature.

Increase the temperature to four. The teacher gives refunds about forty five percent. Keep increasing it and every finite score divided by that enormous number approaches zero. The exponentials all approach one, so the probabilities approach equal thirds. The raw differences between probabilities become tiny. That's one reason to pay attention to the size of the training signal as well as its direction.

Turn it the other way. A temperature of one half doubles our scores. We saw this bowl already. Refunds takes almost ninety four percent. As a positive temperature approaches zero, a unique winner takes almost everything. With an exact tie at the top the tied winners share the mass. We never need to divide by zero to describe that limit.

We're using temperature to design a training exercise. At test time our router will go back to temperature one. For a text generator, another temperature can control how randomly we choose the next token. The mathematics has the same shape, but the decision happens at a different moment. Changing a sampling control after training doesn't retroactively teach a student.

Look at the two softened rows. Refunds needs to come up. Delivery needs to come down. And billing needs to come down a little too. Can we turn all three disagreements into a single number, one that gets smaller as the student improves? We'll start with the simplest possible measure of surprise and then apply it to every class.

## 00:16:56  Measure the disagreement

Suppose our student had to bet on the team that a reviewer will choose. Give the correct team all the probability and there's no surprise when its name is announced. Give it almost nothing and the surprise is huge. A convenient way to score that surprise is to take the negative natural logarithm of the probability given to the correct answer.

Our reviewer chose refunds. Go back to the student's ordinary prediction, at temperature one. It gave refunds one sixth. The negative logarithm of one sixth is the logarithm of six, about one point seven nine two. This is the hard label cross entropy for the example. If the student raised refunds to one half, the loss would fall to about point six nine three.

Consider two new students. Both give the correct class twenty percent. One puts nearly all the remaining probability on delivery. The other puts it on billing. For this ticket, their hard label losses are identical. The loss only reads the probability in the refunds slot. The teacher, however, has an opinion on which of those two other teams makes more sense.

Pretend a name is drawn from the teacher's softened bowl and the student pays the surprise cost for that name. It could be any of our three teams. To get the average bill, multiply each surprise by the teacher's chance of drawing that name. Add the three amounts. That's cross entropy with a soft target. Now the two alternatives can have different influence.

For refunds the student gives one quarter. Negative log of one quarter is about one point three eight six. Multiply by four sevenths to get point seven nine two. Delivery costs the negative log of one half times two sevenths. Billing costs the negative log of one quarter times one seventh. Those last two contributions happen to match. The total is about one point one eight eight.

A perfect copy would still pay something, because a draw from the teacher's own bowl is uncertain. Repeat the calculation using the teacher's probabilities in both places. That unavoidable bill is called the entropy of the teacher. Here it's about point nine five six. Subtract that from the student's bill and we get roughly point two three three of extra surprise.

That extra cost is the KL divergence from teacher to student. For each team, multiply its teacher share by the log of teacher share divided by student share. Add them up. An individual contribution can be negative, but the total can't be negative for valid distributions in exact arithmetic. Swapping the two bowls generally changes the answer. We'll return to that when we teach a language model.

We have a report card from the reviewer at ordinary temperature, and a second one comparing the models at temperature two. Both are useful. If the teacher is frozen, its entropy is constant with respect to our student, so subtracting it doesn't change the student's gradient. Next we'll combine the two report cards and calculate an actual update.

## 00:21:11  Mix the losses and take a step

Imagine a mixing desk with one slider. All the way left, only the reviewer influences learning. All the way right, only the teacher does. We'll call the teacher's share alpha and start at one half. Different papers sometimes put alpha on the other term. Read the equation before copying a setting. And even equal coefficients won't guarantee equal influence on the update.

Return to the original paper. The authors describe multiplying the soft contribution by temperature squared. There are two effects to keep in mind. At high temperatures, gaps between softened probabilities often shrink roughly in proportion to one over temperature. Differentiating through the division by temperature brings in another factor of one over temperature. Without compensation the teaching signal can become surprisingly weak.

Here's our exact recipe. Half the reviewed loss plus half the temperature squared times forward KL. Temperature is two, so the square is four. The reviewed part contributes about point eight nine six. The teacher part contributes about point four six five. Together they make one point three six one. Scaling helps keep gradients useful. It doesn't promise identical learning at every temperature.

A loss tells us how we're doing. A gradient tells us how a small change to a score affects that loss. For softmax and cross entropy, the ordinary score gradient is beautifully simple. Take the prediction and subtract the target. For refunds that's one sixth minus one. Multiply by the reviewer's half of the recipe. We get negative point four one seven.

The derivative of the scaled soft part gives alpha times temperature times the difference between the softened student and teacher probabilities. Our first two factors cancel to one. One quarter minus four sevenths is about negative point three two one. Add that to the hard contribution. The refund gradient is about negative point seven three eight. To reduce the loss we move opposite this gradient.

Repeat for delivery and billing. Their combined gradients are positive point five four eight and positive point one nine zero. The three gradients sum to zero apart from rounding. For this demonstration, treat the three scores themselves as adjustable numbers. Use a learning rate of one and subtract the gradient. The refunds score rises while delivery and billing both fall. Predict who wins now.

The new scores are roughly point seven three eight, point eight three nine and negative point one nine. Apply ordinary softmax. Refunds is up from seventeen percent to almost forty. But delivery still wins with forty four percent. We've made a large improvement in loss without fixing the classification. What would a dashboard showing only the number of correct answers have told us?

That dashboard would show no progress after step one. Recompute the gradient at the new scores, then take a second step. Refunds now has about fifty nine percent and wins. We've taught three numbers how to handle one message. A useful student needs to handle thousands it has never seen. Let's connect those numbers to weights shared across messages and see what changes.

## 00:25:26  From one example to a network

Imagine writing the correct answer on the back of one flash card. Turn it over tomorrow and you can read the answer. Hand me a new card and the writing doesn't help. Adjusting three scores for one message has that limitation. Real networks share parameters. A lesson about one ticket can influence another. Let's build a tiny example where we can see the connection.

Give our student two simple detectors. One lights up when the message mentions a parcel. The other lights up when it asks for money back. The original message activates both, so write one and one. A tracking message activates only the first, giving one and zero. We have ignored word order and many other details on purpose. We want a network small enough to inspect.

Focus on the refunds output. Give the parcel detector a weight of point two and the money back detector a weight of point five. Multiply each weight by its matching input and add. Our original message gets a refund score of point seven. A tracking message only gets point two. These are raw scores. We'd still need the other two teams to calculate probabilities.

For a separate, simplified update, suppose the learning rule raises both active weights by a tenth. The first ticket now scores point nine. Without ever training on the tracking message, its refund score also rose, to point three. That's transfer through a shared feature. It might be helpful for another refund request. For the person who only wants a tracking update, it could be harmful.

Now put both messages in a training batch. Imagine the refund example asks us to raise both weights by a tenth. The tracking example asks us to lower the parcel weight by a tenth, with no change to the other weight. Average those two proposed changes. What happens to the weight shared by both messages? What happens to the one that recognizes money back?

The parcel changes cancel, and the money back weight gains half a tenth. Starting again from the original values, the refund request moves from point seven to point seven five. The tracking example stays at point two. This is a picture of how a batch can separate a useful clue from a coincidence. Real gradients don't have to line up this neatly.

In the classic offline setup, we freeze the teacher. Its predictions are targets for the calculation. The student's gradient travels backward through its output layer and earlier layers according to which parameters we allow to change. Then we repeat on a new batch. Watch out for a misleading test. A decreasing loss on the old tickets only tells us we've fitted those examples better.

Our shared feature example worked because the training messages provided useful opposing signals. What happens if the teacher has its own bad habit, like routing every missing parcel to delivery even when the customer explicitly wants money back? Now the reviewer and the teacher are pulling in opposite directions. We'll try that exact disagreement next and see which one the student follows.

## 00:29:41  When a confident teacher is wrong

A policy changed last month. Previously, every missing parcel went to delivery for investigation. Now an explicit request for money back takes priority. Our old teacher never learned the update. We'll simulate that by swapping its refund and delivery scores. Leave the verified label and the starting student exactly as they were. This gives us a controlled test of how much bad advice costs.

At temperature two the teacher now has two refund votes, four delivery votes and one billing vote. The student already likes delivery. Their KL divergence is about point zero three five, much lower than before. Model agreement has improved before we've taken a single training step. Have we made our application better? Remember what the current policy actually requires.

Start fresh with alpha at one half and temperature two. Apply the same two score updates from our previous calculation. With a helpful teacher the student ended at fifty nine percent for refunds. With the outdated teacher it's around thirty nine percent, and delivery still leads. This is why a low imitation loss can be a deeply misleading launch criterion.

Now remove the teacher's influence entirely. Train our three scores using the reviewed label alone. After just one step refunds overtakes delivery. After two steps it reaches nearly sixty six percent. On this one training example, the label alone corrected the decision fastest. Does that mean distillation has failed? Only if our real objective was to memorize this single example.

Bring the outdated teacher back. Give it ninety percent of the mixing weight and take ten steps. The ordinary student probabilities settle near twenty five percent for refunds and sixty nine percent for delivery at this point. Repeating an update doesn't guarantee that the verified label eventually wins. If the objective keeps rewarding an obsolete behavior, more training can reinforce the problem.

Choose a sample of tickets where the models disagree with a reviewer, especially recent policy changes and ambiguous wording. Also inspect examples where the teacher and student agree. Otherwise a shared blind spot can stay invisible. Keep track of who reviewed each label, which policy applied, and whether the correct response might be to request clarification instead of picking a team.

You could exclude stale teacher targets for this slice, use reviewed labels alone there, or regenerate targets with an updated teacher. Compare those choices on a validation set that includes recent and older tickets. Be careful about filtering just by confidence. A teacher can express a rule it learned perfectly and still be confidently wrong under today's policy.

We've only asked the small model to copy the final opinion. A senior agent could also point out useful clues in a message before naming a team. Some distillation methods give the student a related kind of guidance by comparing internal representations. How do we compare them when the teacher and student have different numbers of layers, or even different widths?

## 00:33:56  Teaching with hidden features

Imagine an experienced agent underlining the phrase money back before choosing refunds. A model has no obligation to underline those words, but it does form internal numerical representations along the way. Could we use one of those arrays as an extra learning target? The FitNets paper calls this a hint. Let's see what would have to line up for that comparison to be meaningful.

Suppose the teacher has twelve layers and the student has six. We might compare teacher layer six with student layer three because both sit halfway through. That's a starting hypothesis. Their actual jobs can be different. For a text encoder, make sure we're looking at the same input and corresponding token positions. Two unrelated positions can easily produce a large, completely unhelpful mismatch.

Our toy teacher represents a position with three numbers, two, one and three. The student uses two numbers, two and one. Subtracting these arrays entry by entry makes no sense. A small learned projection can translate the student's two coordinates into three. Think of it as an adapter between two measuring instruments. It gives the loss a common space in which to compare the models.

For our first projection, copy the first student coordinate, copy the second, then repeat the first. Our projected vector is two, one, two. Compare it with the teacher. Only the last entry differs, by one. Square the three differences and average them. The result is one third. Can you propose a different third coordinate that would make this one example match perfectly?

Add the two student coordinates and use the sum in the last position. Perfect match. Now try a student vector of one and one with a teacher target of one, one, five. Our new adapter predicts two in the final slot. The loss jumps to three. A flexible adapter can make the training report look wonderful while the student learns very little that's useful elsewhere.

Some methods compare the directions of representation vectors. Draw an arrow that goes one step right and two steps up. Double both coordinates and the arrow points in exactly the same direction. Cosine similarity is one, even though the two endpoints are different. A squared distance would penalize that difference. Your choice of comparison tells the student which properties are important.

Find the diagram in FitNets showing a teacher, a student and a regressor. Follow the arrows into the hint comparison. The authors use this guidance to help train a thinner, deeper student. That's a useful counterexample to the idea that a student must always be shallower. Width, depth and the operations you keep all affect how much the student costs to run.

If that projection exists only to calculate the hint loss, leave it behind at deployment. If the final prediction actually depends on it, you must keep it. Trace the path from a live request to the answer to tell the difference. Next we'll open DistilBERT and see how several kinds of supervision can work together in a real language encoder.

## 00:38:11  DistilBERT and three teaching signals

Cover one word in the sentence, my parcel never arrived. A person reading the rest could suggest parcel, order, or even invoice. Now the output classes are vocabulary entries instead of support teams. A language encoder can look at the words on both sides of the gap. We're going to study how a smaller encoder learns from a larger one before it ever sees our routing task.

The first teacher here is the sentence itself. We know which token was removed. Train the student to assign a high probability to that original token at the masked position. Think back to our reviewed label for refunds. It specifies the observed answer. The training text really did say parcel, even though several other completions might also sound perfectly natural.

Now run the larger model on the masked sentence. Imagine it gives parcel and order substantial probability but almost nothing to Tuesday. Those scores can tell the student something about the relationship between possible completions. Follow the distillation term in the DistilBERT paper. It's the familiar soft target idea, operating across a vocabulary much larger than our three teams.

Remember our two arrows of different lengths pointing the same way? The authors include a cosine embedding loss to encourage alignment between student and teacher hidden states. So the training objective has three distinct jobs. Recover an observed token, match a distribution, and align internal representations. If you removed one of those terms, how would you find out what it was contributing?

You could run an ablation. Keep the model size, data and training procedure as comparable as you can. Train once with all three signals and again without one. Compare several runs if the difference is small. The result tells you how much that signal helped in that particular recipe. It doesn't tell you how useful the same term will be for a different model or dataset.

The paper describes halving the number of layers and initializing the student from alternating teacher layers. Matching hidden widths makes this transfer convenient. Here's an important distinction. Copying those parameters gives the student a starting point. Distillation is the learning process that follows. You can initialize a compatible student from the teacher and still learn from its predictions during training.

Suppose a toy encoder has twenty million embedding parameters and twelve blocks with five million each. That's eighty million in total. Keep the same embeddings and six blocks and you have fifty million. Half the blocks removed only thirty million parameters. These are invented numbers for counting, separate from the paper's measurements. Other components make the relationship between depth and storage nonlinear in percentage terms.

So far we've assumed access to scores or hidden vectors from a teacher we can inspect. Now imagine a service that accepts a question and returns a plain sentence. No distribution. No hidden states. Could we still train a smaller model from that response? We can, but we have to change what we're asking it to copy. Let's move from filling a gap to generating an entire answer.

## 00:42:27  Distillation when you only have text

Suppose the large model sits behind a service. Send it our customer message and it replies, I'll send this to the refunds team. You receive just those words. You can't reconstruct the probability of every other possible reply from that sentence. But you do now have a new training pair. The input is the ticket. The target is a response generated by a teacher.

First decide whether you want a short class name or an entire response. If your system only needs a destination, extract and verify the team name. A three way classifier might be enough. If the goal is a reply, the student must learn wording and factual boundaries too. A model can route correctly while promising a refund that nobody has authorized. Those are separate outcomes.

In their work on sequence level knowledge distillation, Kim and Rush studied machine translation. A teacher generates a candidate translation for a source sentence, using search to find a promising output. The smaller model then trains on generated sequences. Think about the difference from our softened bowls. A chosen translation gives a whole path through language. The other possible paths are largely missing.

For a tiny exercise, pretend our tokenizer uses whole words. The target reply is send to refunds. First predict send from the ticket. Now include send in the prefix and predict to. Include both words and predict refunds. Finally learn when to stop. The target sequence came from the teacher. Training on its successive tokens can still use ordinary cross entropy at each position.

Suppose the student gives the desired next token probabilities of point eight, point five, point six and point nine for the stop symbol, each conditioned on the correct previous words. Multiply the four conditional probabilities. We get point two one six for this exact complete sequence. If we take negative logs, that product becomes a sum of four individual surprise costs.

What happens if the student writes route instead of send? An exact string comparison can call that a failure, even if the reply is equally useful. For a structured team name we can check an allowed list. For a sentence, test the destination, unsupported promises, required details and clarity separately. A single exact match number can hide useful alternatives and dangerous wording.

For this exercise we use invented messages. In a real pipeline, confirm that the inputs and generated outputs are permitted for your intended training use. Remove unnecessary personal details. Validate structured fields and sample the natural language replies for review. Record the teacher version and generation settings. And keep your evaluation inputs out of the generation pool you use to train the student.

There's a subtle problem hiding inside that tiny generation exercise. During training we always supplied the desired prefix. During use, the student has to live with its own words. Suppose it begins with we have. The continuation to refunds suddenly sounds strange. Who teaches the student what to do on a path the original teacher answer never visited?

## 00:46:42  Learning on the student's own path

Imagine the student begins, we have issued. The next word might be a refund. That's a serious change from promising to forward a request. Our model has no evidence a refund was issued. Training on polished teacher answers may give very few examples of how to recover from a poor opening. Let's follow the student down its own path for a moment.

When training with a known reply, we can feed the correct previous tokens as context for each prediction. This is called teacher forcing. The name can be confusing. The previous tokens could come from a human writer or a model. Teacher forcing describes how we supply context. Distillation describes where the extra teaching signal comes from. You can use one without the other.

An alternative is to sample a continuation from the current student. At a prefix the student actually visited, ask a stronger model how it would continue. If we have the right access, we can compare the two distributions at that same prefix. We can now gather training signals about situations caused by the student's own decisions. This also introduces extra generation and scoring work.

Open MiniLLM and find the objective that places the student's distribution first in the KL divergence. Earlier our average was weighted by teacher probabilities. Reverse the order and the student supplies the weights. For language generation, the set of sequences we're averaging over is enormous. Let's examine a two choice example before thinking about entire replies.

Assume the teacher gives two options ninety and ten percent. The student gives ninety nine and one percent. Forward KL includes a term equal to one tenth times the log of ten for that neglected second option. Reverse KL weights its corresponding term by just one hundredth, and reverses the ratio inside the logarithm. Add both terms in each direction and the results differ.

Forward gives about point one four four five. Reverse gives about point zero seven one three. A model that barely covers a plausible teacher alternative can be treated differently by the two objectives. These numbers don't establish a universally better direction. For instance, a translation system that values multiple valid phrasings and a tool that needs one precise action may reward different kinds of behavior.

Generating a reply one token at a time is work, and scoring the resulting path with the teacher adds more. In reverse KL, changes to the student also change which paths it tends to visit. The paper develops an on policy method for that optimization problem. Simply swapping two arrays in a fixed training file would miss the changing distribution of prefixes.

If all you have is the final reply, you can't just look up a missing probability for every alternative at every prefix. Match your method to what the teacher can actually provide. There's one more useful option when the teacher can write text. Ask it for a short explanation anchored in the input, then check whether that explanation helps the student learn.

## 00:50:57  Teach with evidence and explanations

Imagine a reviewer whose job is to explain a decision in one sentence. The customer explicitly asks for money back, so send the request to refunds. We can point directly to the words in the ticket. Compare that with a confident paragraph about what the warehouse must have done. One explanation is easy to check. The other invents facts we don't have.

The paper Distilling Step by Step treats teacher generated rationales as additional supervision in a multitask setting. Look at the diagram with two different prediction tasks. One asks for an answer. Another asks for an explanation. A shared student learns from both. The key idea is to give it more structure during training than a list of final labels provides.

Here's a simplified classroom version. Create two examples from the same message. Prefix the first with route this ticket, and provide the target refunds. Prefix the second with find the requested action, and provide the target money back. The prefixes tell the student which response we want. Our short evidence spans are a design choice for this exercise. The paper studies richer rationales.

Suppose the average label loss is point four. The average evidence loss is point eight. In a simple combined objective, add a quarter of the evidence loss to the label loss. That's point four plus point two, or point six. Measure both components separately. A long explanation can otherwise dominate a short label simply because you summed over many more tokens.

Now try a harder ticket. I do not want money back. Where is the parcel? A careless extractor finds the words money back and suggests refunds. The quoted words really occur in the message. The explanation is still wrong. Checking whether an evidence span exists is useful, but you must also check negation and what the customer is actually asking for.

Build contrast pairs that change the decision with very little change in wording. Compare I want a refund with I already received a refund, why was I charged twice? Under our policy, the second request concerns billing. Keep related variants together when splitting the data. A student that only memorized the word refund will struggle with precisely these examples.

Train a label only baseline and an otherwise comparable student with evidence supervision. Test both on new tickets, including the contrast pairs. Check the route even when the explanation sounds wonderful. Generated explanations are outputs we can evaluate. They don't give us a guaranteed window into how the model formed its answer. If the service only needs the route, test the route alone at inference.

We now have several ways to teach a smaller model. Before asking what it costs, let's ask whether it deserves the job. Could a student get ninety eight percent of all tickets right, match a teacher's overall accuracy, and still be a terrible replacement? I'll show you a complete test set summary where that happens. You decide whether to ship.

## 00:55:12  Two models with 98 percent accuracy

Your team has a thousand reviewed tickets it kept out of training. The large teacher gets nine hundred and eighty right. The small student gets nine hundred and eighty right. A manager points to the matching percentages and asks whether we can switch tonight. Before we look at a single cost estimate, what would you want to see behind those two numbers?

Fifty of the tickets are marked urgent by a separate review process. Think of customers whose replacement needs a same day handoff. Urgent here is a slice of the test set, independent of which team a message belongs to. We're measuring wrong team assignments within this slice. The other nine hundred and fifty tickets are routine. Each example appears in exactly one row of our breakdown.

The teacher makes eighteen routine mistakes and two urgent mistakes. The student makes ten of each. Both totals are twenty. Divide the urgent mistakes by fifty. The teacher misroutes four percent of urgent tickets. The student misroutes twenty percent. It's five times the error rate on the very cases where a slow handoff matters most. Those two ninety eights hid a big difference.

Let's value a routine routing mistake at one cost unit and an urgent mistake at twenty. These are invented values for a decision exercise. The teacher costs eighteen plus forty, or fifty eight units. The student costs ten plus two hundred, or two hundred and ten. Change the cost of an urgent miss to one and the two models tie again. Pick that value with the people who handle the consequences.

Now put the predictions side by side for each ticket. Suppose eight tickets fooled both models. That leaves twelve errors unique to the teacher and twelve unique to the student. Twenty four tickets changed correctness. Review those separately from the eight shared failures. Two models can also choose different wrong answers on a shared failure, so agreement needs its own calculation.

With only fifty urgent cases, a single extra mistake moves the observed rate by two percentage points. Treat that result as evidence worth investigating. Collect more examples, report uncertainty and avoid counting several versions of one incident as independent customers. If you're resampling to estimate uncertainty, keep the related tickets together. Compare models on the same cases in each resample.

What if we send uncertain messages to the teacher? That's a plausible design, but a confidently wrong student may never escalate exactly the cases we hoped to protect. Run the complete routing policy on held out examples. Measure urgent misses after escalation, the fraction of tickets that reach the teacher, and the extra wait for those customers. A fallback isn't free insurance.

Suppose our agreed release rule allows at most three urgent misses in this test. The teacher passes. The current student fails. We can still estimate how much a successful replacement might save and decide whether another training run is worthwhile. But even a wonderful price won't change the test result. Next let's do the accounting for a candidate that could pass.

## 00:59:28  What does a smaller model save?

Imagine a service that handles a million tickets a month. For this made up budget, the teacher costs four dollars for every thousand tickets. A million tickets contains a thousand groups of a thousand. Multiply by four dollars. Our current monthly bill is four thousand dollars. We'll assume costs scale directly with volume for now. Your own hardware bill may look quite different.

The smaller system costs one dollar per thousand tickets. Every message runs through it first, even the ones we'll escalate. That's one thousand dollars a month. A very common accounting mistake is to charge the student only for the requests it finishes. It also has to read and score the requests it hands off. Include those before calculating any savings.

Suppose one fifth of the messages also go to the teacher. That's two hundred thousand teacher calls. At four dollars per thousand, those calls cost eight hundred dollars. Add the student bill and the new monthly cost is eighteen hundred. Compared with four thousand, we save twenty two hundred dollars per month. These are serving costs. We still have to pay for the teaching.

Suppose preparing examples, generating targets, reviewing labels and running training together cost forty four hundred dollars up front. Divide by twenty two hundred in monthly savings. After two months our cumulative spend catches up with the old system. With steady traffic that's two million requests. If we had to repeat the whole training run every month, what would happen to this calculation?

A recurring forty four hundred dollar training expense would overwhelm those savings. Now hold training aside and move just the escalation rate. At half the tickets, our monthly bill reaches three thousand. At three quarters, the new system costs exactly as much as the old one to serve. Beyond that point we're paying more. At equality, can we ever recover a positive up front investment through serving savings alone?

No, because there's no saving left. Let's check latency too. Suppose the student takes twenty milliseconds and an escalated message then waits another hundred milliseconds. Four out of five customers see twenty milliseconds. One in five sees a hundred and twenty. The mean is forty. Under these fixed times, what does the ninety fifth percentile customer see?

The slow tail still sees a hundred and twenty milliseconds. The average got faster while the ninety fifth percentile got slower than calling the teacher directly. Real queueing, batching and network time complicate this example. Replay your traffic at peak concurrency, including long messages and the extra hop. Count retries, idle capacity and monitoring work before trusting a cost comparison.

We now have two independent questions. Does the candidate meet the quality rule, and does the routing policy pay for itself over the time we expect it to run? Our twenty percent example has promising arithmetic. We haven't measured the quality of that cascade yet. Let's finish in the interactive lab and use all three experiments to prepare a recommendation.

## 01:03:44  Three experiments and a verdict

Open the Knowledge Distillation lesson on BackendRoadmap or launch the offline lab. Start on Temperature. Here's the customer from the beginning. My parcel never arrived. Can I get my money back? The teacher leads with refunds. The student leads with delivery. Before touching the controls, predict whether a temperature change alone can make either model switch its favorite team.

Try one, two and four. The teacher's refund share falls from about seventy six percent to fifty seven, then forty five. The ranking stays the same. Notice what happens to the smallest bar. Billing becomes easier to see. Then return to two and check the raw disagreement number. That's the softened KL before we multiply by temperature squared or mix in a reviewed label.

Open Training. Begin with the helpful teacher, temperature two and a teacher weight of one half. Take one step. The delivery team still wins. Take another. Refunds now has about fifty nine percent. Expand the arithmetic and look at the gradient that would drive the next update. It changes after every step, because the student no longer makes the same prediction.

Switch to Old policy. Start from the same scores and take two steps again. Delivery still wins. Now try a teacher weight of zero from a fresh start. The labels alone are enough to correct this one case quickly. If you want to check the arithmetic in code, the short Python example repeats the same softmax, loss and update using only the standard library.

Open Serving. Leave the traffic at a million requests per month. At twenty percent escalation, you should see twenty two hundred dollars in monthly serving savings. Raise the rate to seventy five percent. The saving disappears. Go back to twenty and compare the mean delay with the ninety fifth percentile. A customer waiting for the second model may experience a slower service even as the average improves.

Time for a verdict. Would you replace the existing system tonight? I'd hold the student we tested. It missed ten urgent cases against a limit of three. I'd evaluate the fallback policy on separate reviewed data, paying particular attention to confident mistakes. Only after that would I compare the measured latency and the cost of operating a second system. A spreadsheet cannot certify the quality of a reply.

If someone asks you to explain knowledge distillation, name the behavior the student learns. It might be a probability distribution, an internal representation, or a generated response. Explain how the training objective compares them. Then say which model actually handles live requests. A smaller student can be useful even when it learns just one well defined part of the teacher's job.

Our first agent knew where to send the ticket. The extra clue was who came second. You now know how to turn that clue into a training signal, how to question it when a policy changes, and how to check whether the resulting system is worth running. Last time we changed the precision of weights. Today we changed who does the work. Next we can ask which connections the network can live without. Thanks for learning with BackendRoadmap.
