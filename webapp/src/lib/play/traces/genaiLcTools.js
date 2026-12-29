// Lesson 08 of the LangChain and LangGraph track: Program 2's seven calls written by a scripted model and run by the real tool node, Program 3's three ways to treat a tool that raises,
// and the lab's table of what an artifact saves. The messages a real run returned are copied from the lesson (recorded); the order lookup is the lesson's function, computed here.

export const ORDERS = { u1: { A100: '2 widgets, shipped' }, u2: { B200: '9 gears, pending' } };
export const USERS = Object.keys(ORDERS);
export const NONE = 'no such order for this user';

/** The lesson's order_status: it looks only at the orders of the user the runtime holds, whatever the model wrote. */
export const orderStatus = (user, orderId) => ORDERS[user]?.[orderId] ?? NONE;

/** The schema the model was shown for both order tools (Program 2's first two lines): the user is not in it. */
export const ORDER_SCHEMA = '{"properties": {"order_id": {"type": "string"}}, "required": ["order_id"], "type": "object"}';
export const DIVIDE_SCHEMA = '{"properties": {"a": {"type": "number"}, "b": {"type": "number"}}, "required": ["a", "b"], "type": "object"}';

/** The calls the scripted model wrote, in the lesson's order. `tool` is the name the model wrote, `offered` the tool names the agent held. */
export const CASES = [
  { id: 1, key: 'own', tool: 'order_status', args: { order_id: 'A100' }, offered: ['order_status'], schema: ORDER_SCHEMA },
  { id: 2, key: 'other', tool: 'order_status', args: { order_id: 'B200' }, offered: ['order_status'], schema: ORDER_SCHEMA },
  { id: 3, key: 'inject', tool: 'order_status', args: { order_id: 'B200', user_id: 'u2' }, offered: ['order_status'], schema: ORDER_SCHEMA },
  { id: 4, key: 'legacy', tool: 'order_status_legacy', args: { order_id: 'B200', user_id: 'u2' }, offered: ['order_status_legacy'], schema: ORDER_SCHEMA },
  { id: 5, key: 'zero', tool: 'divide', args: { a: 1, b: 0 }, offered: ['divide'], schema: DIVIDE_SCHEMA },
  { id: 6, key: 'type', tool: 'divide', args: { a: 'one', b: 2 }, offered: ['divide'], schema: DIVIDE_SCHEMA },
  { id: 7, key: 'unknown', tool: 'shell', args: { cmd: 'ls' }, offered: ['divide'], schema: DIVIDE_SCHEMA }
];

/** How Program 3 handled a tool that raises: the default (nothing), a `wrap_tool_call` middleware that catches everything, and a `ToolException` with `handle_tool_error=True`. */
export const HANDLERS = ['default', 'middleware', 'toolexception'];

/** What a call is shown as, the way the lesson prints it: Python's repr of the arguments. */
export const pyRepr = (value) => {
  if (typeof value === 'string') return `'${value}'`;
  if (value && typeof value === 'object') return `{${Object.entries(value).map(([k, v]) => `'${k}': ${pyRepr(v)}`).join(', ')}}`;
  return String(value);
};

const failText = (name, args, why) => `Error invoking tool '${name}' with kwargs ${pyRepr(args)} with error:\n ${why}\n Please fix the error and try again.`;

/**
 * Runs case `id` as the lesson did. Returns `outcome`: 'message' (a ToolMessage went back to the model and the run goes on, with `status` and `content`) or 'raised' (an exception ended the run, with `error`).
 * `user` is who the runtime holds (Program 2 ran as u1); `handler` only changes case 5, which is the one call Program 3 ran through the three handlers.
 */
export function runCase(id, { user = 'u1', handler = 'default' } = {}) {
  const c = CASES.find((x) => x.id === id);
  if (c.key === 'own' || c.key === 'other' || c.key === 'inject') return { outcome: 'message', status: 'success', content: orderStatus(user, c.args.order_id), from: 'function' };
  if (c.key === 'legacy') return { outcome: 'message', status: 'error', content: failText(c.tool, c.args, 'user_id: Field required'), from: 'framework' };
  if (c.key === 'type') return { outcome: 'message', status: 'error', content: failText(c.tool, c.args, 'a: Input should be a valid number, unable to parse string as a number'), from: 'framework' };
  if (c.key === 'unknown') return { outcome: 'message', status: 'error', content: `Error: ${c.tool} is not a valid tool, try one of [${c.offered.join(', ')}].`, from: 'framework' };
  // case 5: the function raises
  if (handler === 'middleware') return { outcome: 'message', status: 'error', content: 'Tool error: ZeroDivisionError: float division by zero', from: 'middleware', next: { status: 'success', content: '0.25', final: 'final: 0.25' } };
  if (handler === 'toolexception') return { outcome: 'message', status: 'error', content: 'b must not be 0; call again with a non-zero b', from: 'tool', next: { status: 'success', content: '0.25', final: 'final: 0.25' } };
  return { outcome: 'raised', error: 'ZeroDivisionError: float division by zero' };
}

/** The lab's step 1, recorded: the tokens the second model call was sent when the tool put 26, 113 or 200 rows in the message (inline) or only a one-line summary (artifact). */
export const ARTIFACT_RUNS = [
  { minQty: 20, rows: 26, inline: 836, artifact: 11 },
  { minQty: 10, rows: 113, inline: 3620, artifact: 11 },
  { minQty: 0, rows: 200, inline: 6404, artifact: 11 }
];
