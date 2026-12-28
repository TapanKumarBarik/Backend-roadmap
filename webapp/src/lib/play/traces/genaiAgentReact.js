// Lesson 02 of the AI Agents track: Program 1's text-format ReAct loop (the paper's search, lookup and finish over a made-up six-page encyclopedia, with the lesson's scripted policy
// in place of a model) and Program 3's token arithmetic, written out in JavaScript so a piece can step through the three calls and show the prompt grow. Everything is constructed.

export const QUESTION = 'In which town was the founder of Tessara Optics born?';

export const WIKI = {
  'Tessara Optics': 'Tessara Optics is a maker of lenses. It was founded in 1961 by Ines Valdor. Its head office is in Pelmoor. It employs about 400 people. It makes camera lenses and lab microscopes.',
  'Ines Valdor': 'Ines Valdor was an engineer. She was born in 1931 in Karvel. She studied optics at the Western Institute. She founded Tessara Optics in 1961. She died in 2009.',
  Karvel: 'Karvel is a port town on the Western Coast. It has about 30,000 inhabitants. The Western Institute is located in Karvel. Karvel is known for its fish market.',
  Pelmoor: 'Pelmoor is an inland town. It has about 12,000 inhabitants. Tessara Optics has its head office in Pelmoor. The river Orn flows through Pelmoor.',
  'Western Institute': 'The Western Institute is a technical college in Karvel. It was opened in 1924. It teaches optics and marine engineering.',
  Orn: 'The Orn is a river, 212 km long. It rises in the Grey Hills and flows past Pelmoor into the sea.'
};

const stripDots = (text) => text.replace(/\.+$/, '');
/** The page's first five sentences (the paper's search). Pages that do not exist are not needed by the scripted run, so they are answered with the lesson's message without the list of similar titles. */
export function search(entity) {
  if (Object.hasOwn(WIKI, entity)) return [`${stripDots(WIKI[entity].split('. ').slice(0, 5).join('. '))}.`, entity];
  return [`Could not find [${entity}].`, null];
}

const ACTION = /Action:\s*(search|lookup|finish)\[(.*?)\]/g;

/** The scripted stand-in for a model: it reads only the text of the prompt. */
export function scripted(prompt) {
  if (prompt.includes('born in 1931 in Karvel')) return 'Thought: She was born in Karvel in 1931, which answers the question.\nAction: finish[Karvel]';
  if (prompt.includes('founded in 1961 by Ines Valdor')) return 'Thought: The founder is Ines Valdor. Now find where she was born.\nAction: search[Ines Valdor]';
  return 'Thought: I need the founder of Tessara Optics first.\nAction: search[Tessara Optics]';
}

/**
 * Program 1's run_react with the stop on: the model sees the whole prompt, its completion is cut at the first "\nObservation:", the first action is run (finish ends the run) and the
 * host writes the Observation itself. Returns the status, the answer, the whole text, and one record per model call: what it was sent, what it wrote, what the host ran.
 */
export function run(question = QUESTION, model = scripted, maxSteps = 8) {
  let prompt = `Question: ${question}\n`;
  let page = null;
  const calls = [];
  for (let n = 1; n <= maxSteps; n += 1) {
    const sent = prompt;
    const raw = model(prompt);
    const step = raw.split('\nObservation:')[0];
    const found = [...step.matchAll(ACTION)];
    if (!found.length) return { status: 'ABORT_PARSE', answer: null, text: prompt + step, calls };
    const [, tool, arg] = found[0];
    if (tool === 'finish') {
      calls.push({ n, sent, completion: step, tool, arg, observation: null });
      return { status: 'COMPLETED', answer: arg, text: `${prompt}${step.trimEnd()}\n`, calls };
    }
    let obs;
    if (tool === 'search') [obs, page] = search(arg); else obs = page ? `No more results for [${arg}].` : 'No page is open: use search first.';
    calls.push({ n, sent, completion: step, tool, arg, observation: obs });
    prompt += `${step.trimEnd()}\nObservation: ${obs}\n`;
  }
  return { status: 'ABORT_MAX_STEPS', answer: null, text: prompt, calls };
}

/** Which kind of line a line of the trajectory is: Question, Thought, Action or Observation. */
export const kindOf = (line) => line.split(':')[0];

/** The characters of a prompt (or any text) by kind of line, as the lesson's Step 3 counts tokens by kind (a newline is counted with its line). */
export function charsByKind(text) {
  const count = { Question: 0, Thought: 0, Action: 0, Observation: 0 };
  for (const line of text.trim().split('\n')) count[kindOf(line)] += line.length + 1;
  return count;
}

// Program 3: constructed sizes, exact arithmetic. P0 tokens of instructions, examples and question; TA of one Thought plus one Action; O of one Observation.
export const P0 = 300;
export const TA = 40;

/** Input tokens of call j (0-based) of a run: it re-reads the P0 and the j earlier steps. */
export const callInput = (j, O, P = P0, ta = TA) => P + j * (ta + O);
/** Input tokens summed over the k + 1 model calls of a run that takes k tool steps. */
export const prefillTotal = (k, O) => Array.from({ length: k + 1 }, (_, j) => callInput(j, O)).reduce((a, b) => a + b, 0);
/** Tokens of observations that are re-read: observation i is read by every one of the k + 1 - i calls after step i, so O k (k + 1) / 2. */
export const observationPart = (k, O) => Array.from({ length: k }, (_, i) => (k - i) * O).reduce((a, b) => a + b, 0);
/** The same run with every observation cut to at most `cap` tokens before it enters the prompt. */
export const projected = (k, O, cap) => prefillTotal(k, Math.min(O, cap));

/** What the recorded tokenizer run of Step 3 printed for the final prompt of Program 1 (Qwen2.5 tokenizer, no system prompt). A fixed result: it is not computed here. */
export const RECORDED = { Question: 15, Thought: 51, Action: 26, Observation: 111, all: 203 };
