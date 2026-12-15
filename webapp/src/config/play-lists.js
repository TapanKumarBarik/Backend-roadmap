// The words of the piece of Linked List Basics (lecture 30), apart from the other groups so that the first piece a reader opens loads only the words of its own group.

const arrow = (values) => `${values.join(' → ')} → None`;

export const PLAY_LISTS = {
  // a step-through: one pointer change at a time on a small linked list (insert, insert in the wrong order, delete, reverse)
  pointers: {
    label: 'Changing the pointers of a linked list',
    unit: 'Step',
    choose: 'What to do',
    ops: { insert: 'Insert after', wrong: 'Insert, wrong order', delete: 'Delete after', reverse: 'Reverse' },
    rowLabel: 'The nodes. Each holds a value and the node it points at; the head is where the list starts',
    none: 'None',
    itself: 'itself',
    nextOf: (target) => `next: ${target}`,
    tags: { head: 'head', cur: 'cur', new: 'new', prev: 'previous', next: 'following' },
    notLinked: 'not in the list',
    lost: 'no one points here',
    start: {
      insert: (values) => `The list is ${arrow(values)}. We hold the node 10 (cur) and want to put 15 after it, with two pointer changes.`,
      wrong: (values) => `The list is ${arrow(values)}. We hold the node 2 (cur) and want to put 99 after it, but the two pointer changes will be made in the wrong order.`,
      delete: (values) => `The list is ${arrow(values)}. We hold the node 20 (cur) and want to take out the 30 after it.`,
      reverse: (values) => `The list is ${arrow(values)}. Each node takes three steps: remember the rest of the list, turn the link round, and step forward. previous starts as None and current as the head.`
    },
    captions: {
      make: (i) => `A new node holding ${i.value} is made. It points at nothing and nothing points at it yet.`,
      copy: (i) => `new.next = cur.next: the new node points at what cur points at, the ${i.to}. The list has not changed yet: no one points at the new node.`,
      link: (i) => `cur.next = new: now the ${i.cur} points at the new node ${i.value}. The list has the new node in it, after two pointer changes made in this order.`,
      'link-first': (i) => `cur.next = new, done first: the ${i.cur} now points at the ${i.value}, and the only pointer to the rest of the list has been overwritten. The 3 and the 4 are lost: no one points at them.`,
      'copy-late': (i) => `new.next = cur.next, done second: but cur.next is now the new node itself, so the ${i.value} points at itself. The list loops on the ${i.value}, and the 3 and the 4 are gone for good.`,
      skip: (i) => `cur.next = cur.next.next: the ${i.cur} now points at the ${i.to}. Nothing points at the ${i.gone} any more, so it is out of the list. One pointer change.`,
      remember: (i) => `following = cur.next: remember the rest of the list${i.following === null ? ' (there is none)' : ` (it starts at the ${i.following})`} before the link is cut.`,
      turn: (i) => `cur.next = previous: the ${i.cur} now points at ${i.to === null ? 'None' : `the ${i.to}`}.`,
      advance: (i) => `previous = cur and cur = following: previous is now the ${i.prev}${i.cur === null ? ', and current is None' : `, and current is the ${i.cur}`}.`,
      done: (i) => `Current is None, so the loop ends. The head is the old last node, the ${i.head}, and every link has been turned round.`
    }
  }
};
