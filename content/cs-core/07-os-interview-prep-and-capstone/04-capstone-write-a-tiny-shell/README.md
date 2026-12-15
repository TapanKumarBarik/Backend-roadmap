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

## Design the shell's execution path

Begin with a small grammar: words, quoted strings, pipes, and redirections. Separate lexical parsing from execution so quoting rules do not become tangled with process creation. Convert a parsed command into an argument vector, then create the required pipes and children. For each child, connect the intended pipe ends and redirection files to standard input or output, close every descriptor it does not need, and execute the program. The parent closes its copies and waits for children.

Descriptor ownership is central. A pipe reader sees end-of-file only after every write descriptor referring to that pipe is closed. If the parent forgets its copy, the reader can wait forever even after the writer exits. If a child inherits unrelated descriptors, it can keep files or pipes alive and leak access across commands. Track each descriptor by owner and lifetime in the implementation plan.

### Handle failures without corrupting later commands

Every system call can fail. Pipe or fork failure should close resources already created and reap any children already started. An `exec` failure occurs in the child; report it to standard error and exit with a distinct status. A failed command should not leave the shell itself in a partially changed directory or with modified signal handling.

Foreground commands usually keep the shell waiting until the relevant children finish. Background commands need bookkeeping so the shell can report or reap them later. Interactive job control adds process groups, terminal ownership, and signal forwarding; it is a separate increment beyond a tiny shell. State clearly which features the capstone supports so users do not assume full POSIX shell behavior.

### Test semantics, not only happy paths

Test a single command, a two-stage pipeline, input and output redirection, a missing executable, a command that exits nonzero, and an early-closing reader such as `head`. Confirm that a pipeline does not hang after writers finish and that the shell remains usable after child failure. Include paths with spaces and quoted arguments if the parser claims to support them.

Use timeouts in automated tests to detect hangs and inspect child processes after the test. Ensure no orphaned workers remain. Compare observed behavior with the shell's documented subset; a small implementation can be correct without supporting every shell feature, provided its boundaries are explicit.

### Add parsing without creating command injection

Do not concatenate a command string and pass it to a shell when the user intends to run one executable with arguments. Parse tokens according to the shell's declared grammar and invoke the program with an argument vector. Quoting changes token boundaries; it does not make arbitrary input safe if later code evaluates it as shell syntax. Keep command execution and parser implementation separate.

Validate redirection paths and handle open errors before replacing the child image. Use the correct creation and truncation flags and set permissions deliberately. If a pipeline has several stages, close unused ends in every child and in the parent even when setup fails midway. A descriptor table in the design notes can make each ownership transition explicit.

### Set scope and acceptance criteria

For a learning shell, an explicit supported subset could include simple commands, one pipeline, and file redirection, while excluding expansion, globbing, command substitution, and job control. Write tests for each promised feature and for rejected syntax. This makes completion measurable and prevents a parser from appearing to support syntax it handles inconsistently.

Keep the interactive loop robust: handle end-of-file, recover from a malformed line, and preserve the prompt after a child fails. A shell should not confuse a command's nonzero status with failure of its own event loop.

### Track a pipeline's status and lifetime

A pipeline has several children, so define what status the shell reports: the last command's status is a common convention, while some shells offer a mode that fails if any stage fails. Wait for every child even if one exits early so no process is left unreaped. If the downstream command closes its input, the upstream writer may receive a broken-pipe signal; the shell should handle that as command behavior, not crash its own prompt loop.

A foreground job may need a process group so terminal signals reach the pipeline as a unit. Full job control also transfers terminal ownership and restores it when the job ends. If the capstone omits job control, state that Ctrl-C behavior and terminal modes are limited rather than implying interactive-shell parity.

### Keep parser and executor testable

Represent parsed syntax as a small command structure containing argv, redirections, and pipeline stages. Unit-test tokenization and syntax errors without creating processes. Test execution separately using controlled helper programs that read, write, sleep, or exit with a chosen code. This division makes parser bugs distinguishable from descriptor and lifecycle bugs.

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
