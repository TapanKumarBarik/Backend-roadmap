# Capstone: Write a Tiny Shell

A shell must parse a command, create a child process, replace the child image, and wait for completion.

<!-- hero: method -->

**Track 07: OS Interview Prep and Capstone · Lecture 48 of 65** · Prerequisites: the preceding lesson

> [!sixty]
> - **Core idea:** A shell is a process-control program with a parser, launch protocol, and descriptor lifecycle..
> - **Useful model:** This models argument separation only; it does not create a process or implement shell parsing.
> - **Main risk:** Keep executable and argv as separate values; do not pretend whitespace splitting handles shell syntax.
> - **Practice:** reason from a small concrete example.
> - **Takeaway:** A shell is a process-control program with a parser, launch protocol, and descriptor lifecycle.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/07-os-interview-prep-and-capstone/04-capstone-write-a-tiny-shell.pdf)

## Roadmap

By the end, you can:

1. Explain the central terms in this lesson.
2. Trace the example and state its assumptions.
3. Identify a common failure mode and its cause.
4. Choose a practical way to prevent or diagnose it.

> [!key]
> **A shell is a process-control program with a parser, launch protocol, and descriptor lifecycle..** A minimal shell reads a line, tokenizes arguments, handles built-ins in the parent, then forks and execs external commands.

## A concrete situation

A shell must parse a command, create a child process, replace the child image, and wait for completion. A minimal shell reads a line, tokenizes arguments, handles built-ins in the parent, then forks and execs external commands. The parent waits and reports status. Redirection and pipelines require descriptor manipulation and careful cleanup. A toy shell must state what quoting, expansion, signals, and job control it omits.

```mermaid
flowchart TD
  A[Parse command] --> B{Built-in?}
  B -->|yes| C[Run in shell process]
  B -->|no| D[Create child and exec] --> E[Parent waits]
```
Figure: A compact view of the main transitions or decisions in this lesson.

## Work a small example

This JavaScript model isolates one part of the idea. It is a teaching model, not an operating-system implementation.

```javascript
const argv = ["grep", "-n", "TODO", "src/main.js"];
console.log("executable:", argv[0]);
console.log("arguments:", JSON.stringify(argv.slice(1)));
```

Verified output:

```text
executable: grep
arguments: ["-n","TODO","src/main.js"]
```

The parent waits and reports status. Redirection and pipelines require descriptor manipulation and careful cleanup. A toy shell must state what quoting, expansion, signals, and job control it omits.

> [!model]
> This models argument separation only; it does not create a process or implement shell parsing.

> [!pitfall]
> **Common mistake:** Calling a shell command by concatenating untrusted input into a system shell creates injection risk; pass structured arguments to an execution API. Keep executable and argv as separate values; do not pretend whitespace splitting handles shell syntax.

## Applied design notes

### A shell is a process-control program

Start with a deliberately small contract: one command per line, whitespace-separated arguments, foreground execution, built-in cd and exit, and no quoting or expansion. Parse the command into an executable name and argv array. For a built-in such as cd, update the shell process itself; doing it in a child would not change the parent's working directory. For an external command, create a child, replace its image with the target program, and have the parent collect the child's status.

Then add features one boundary at a time. Redirection duplicates or opens file descriptors before exec and closes originals. A pipeline connects stdout of one process to stdin of another; both pipe ends must be closed in every process that does not use them or EOF will never arrive. Signal handling and process groups define which jobs receive terminal signals. Never build a shell command by concatenating untrusted input; pass structured arguments to an execution API.

## Practice

**Scenario:** A shell must parse a command, create a child process, replace the child image, and wait for completion.

What state or rule should you inspect first? State one safe next step.

<details>
<summary>Show an answer</summary>

This models argument separation only; it does not create a process or implement shell parsing. To preserve foreground command behavior, collect its exit status, and avoid leaving a zombie.

</details>

## Small observation project

Write a tiny trace for a second case of this problem. Record each state change, the rule that permits it, and the invariant you expect to hold. Then change one assumption and note which conclusion no longer follows.

## Interview questions

> [!interview]
> **Why does a shell wait for a foreground child?**
>
> To preserve foreground command behavior, collect its exit status, and avoid leaving a zombie.

> [!interview]
> **What limitation should you mention when using a toy model?**
>
> Name the assumptions it omits, then connect the model to the real mechanism without claiming they are identical.

## Quick quiz

1. Why should built-in cd run in the parent shell?
2. Which assumption in this model would you test first?

<details>
<summary>Show answers</summary>

1. A child process changing its current directory would not change the parent shell’s working directory.
2. State the model assumptions before applying its conclusion to a real system.

</details>

## Glossary

- **argv:** the central state or rule being studied here.
- **Invariant:** a condition that must remain true across every valid transition.
- **Interleaving:** the order in which concurrent actions take effect.

## Practice problems

1. Construct a minimal trace that demonstrates the failure described above.
2. Change one assumption and explain whether the rule still guarantees correctness.
3. Explain the tradeoff to a teammate in three sentences.

## Further reading & sources

- [OSTEP: Operating Systems—Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/)
- [Track overview](../README.md)

## Next

Continue with [next lesson](../05-capstone-a-scheduler-and-page-replacement-simulator/README.md).

# Supplementary Study Notes

## Preserve argument boundaries

A shell command is not safely represented by concatenating words into one string and passing it to another shell. Parse a limited grammar into an executable path and an argument vector, then call a process API that preserves each argument boundary. This avoids accidental expansion or injection and makes quoting behavior explicit. Built-ins such as `cd` must run in the shell process because changing a child process's working directory would not change the parent shell's directory.

For a foreground external command, create a child, replace its program image, and wait for its completion status. Report an exec failure from the child and ensure the parent still reaps it. A later extension can add pipelines by connecting file descriptors and closing unused ends in both parent and children. Add one feature at a time and test empty input, unknown commands, interrupted waits, child exit codes, and cleanup after parse or execution errors.

## Supplementary implementation plan

Implement the shell in milestones. First read a line and reject an empty command. Parse a deliberately limited grammar and keep the executable path separate from argv. Add built-ins that must affect the shell process, especially cd and exit. Then create a child process, replace its image, and wait for the foreground status. Use an API that accepts an argument vector rather than shell-escaping a concatenated string.

Next add redirection. Open the target with the intended flags, duplicate it onto stdin or stdout in the child, then close the original descriptor. For a two-command pipeline, create one pipe; the first child's stdout points to the write end and the second child's stdin points to the read end. Close every unused pipe end in both children and the parent. Otherwise a reader can wait forever because some process still has the write end open.

Finally add signals and job control only after the simple lifecycle is correct. Test missing executables, failed redirection, child exit codes, Ctrl-C, and EOF. Document unsupported quoting or expansion rather than pretending whitespace tokenization is a complete shell parser.

## Cheat Sheet

> [!cheatsheet]
> Capstone: Write a Tiny Shell — Master Cheat Sheet
>
> ### Core terms
> - A shell is a process-control program with a parser, launch protocol, and descriptor lifecycle
>
> ### Rule to remember
> A shell is a process-control program with a parser, launch protocol, and descriptor lifecycle.
>
> ### Debugging prompt
> Write the invariant, list the state transitions, and check which assumption can fail.
