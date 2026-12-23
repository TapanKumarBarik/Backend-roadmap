# Operating Systems 1

<!-- hero: os -->
**Track 08: CS Fundamentals · Lecture 91 of 182 · Day 94** · Prerequisites: [How a program runs](../../../cs-core/00-how-a-program-runs/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/08-cs-fundamentals/08-operating-systems-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Process.** A running program has resources and execution state.
> 2. **Fork.** A successful call creates one child.
> 3. **Exec.** The calling process runs a new program image.
> 4. **Watch for this.** Buffered output prepared before a fork can be copied and flushed more than once. Count print executions separately from displayed text.
> 5. **Try it.** Collect child status with wait.

## Roadmap

A shell launches a program and then prints another prompt. What keeps the shell alive while the program runs?

> [!key] A running program has resources and execution state. A successful call creates one child.

## Full lessons and diagrams

- [What an Operating System Does](../../../cs-core/00-how-a-program-runs/00-what-an-operating-system-does/README.md)
- [What a Process Is](../../../cs-core/01-processes-and-threads/00-what-a-process-is/README.md)
- [Creating Processes: fork, exec and wait](../../../cs-core/01-processes-and-threads/01-creating-processes-fork-exec-and-wait/README.md)

## A shell starts a command

The operating system gives each process a virtual address space and schedules runnable work on CPUs. A program on disk is a set of instructions. A process includes a running instance, memory mappings and open resources. A process can be ready, running, waiting for an event or terminated. Ready work can run when a CPU is available. Waiting work needs its event first.

### By hand

| Event | Parent | Child |
| --- | --- | --- |
| Before fork | Running shell | Absent |
| After fork | Positive PID | Zero result |
| Launch | Wait for child | Run new program |
| Exit | Collect status | Terminated |

Starting with one process, how many execute a fresh print after three unconditional successful forks?

<details><summary>Check your reasoning</summary>

The population doubles at each round, from 1 to 2, 4 and 8. Eight execute the print, and seven are new children. This assumes every process runs every fork and output is written once after the forks.

</details>

### How it works

On a Unix-like system a successful fork returns twice. The parent sees the child PID and the child sees zero. The child can replace its program with exec while retaining its PID. The parent can wait for the child and collect its exit status. A failed fork creates no new process.

### Run the example

Model process counts without creating any OS processes.

````carousel

```python
live = 1
for turn in range(1,4):
    live += live
    print(turn, live, live-1)
```

```text
1 2 1
2 4 3
3 8 7
```

<!-- slide -->

```javascript
let live = 1;
for (let turn=1; turn<=3; turn++) {
  live += live;
  console.log(turn, live, live-1);
}
```

```text
1 2 1
2 4 3
3 8 7
```

````

> [!pitfall] Buffered output prepared before a fork can be copied and flushed more than once. Count print executions separately from displayed text.

## Practice

Only the original parent runs a second fork. How many processes exist before any exit?

<details><summary>Reveal the answer</summary>

Three. The first fork creates one child and the parent alone creates a second.

</details>

## Project

Sketch a shell that launches one child. Trace the normal path, a failed fork and an exec error. State who reports each failure and which process must wait.

## Interview questions

> [!interview] Does exec normally create another PID?
> No. A successful exec replaces the calling process image. If it fails, the caller must handle the error.

## Quiz

Test yourself with [Processes and fork](/practice/quiz/cs-process-creation/).

## Cheat sheet

- **Process** — A running program has resources and execution state.
- **Fork** — A successful call creates one child.
- **Exec** — The calling process runs a new program image.
- **Review** — Collect child status with wait.

## Practice problems for this lecture

Try the assigned questions before revealing each answer. The [scored quiz](/practice/quiz/cs-process-creation/) includes answer explanations.

<details><summary>1. A process forks once successfully. Both paths print a fresh line once. How many lines?</summary>

2. Both processes continue after the call.

</details>

<details><summary>2. Every process executes three successful unconditional forks. How many processes exist before any exit?</summary>

8. The population doubles in each round.

</details>

<details><summary>3. Starting from one process, how many new children do three such rounds create in total?</summary>

7. Subtract the original process from the final eight.

</details>

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 91 on the problem map](/practice/problem-map/#lecture-91)

## Further reading & sources

For the full explanation and references, see [What an Operating System Does](../../../cs-core/00-how-a-program-runs/00-what-an-operating-system-does/README.md).

## Next

Previous: [DBMS: Indexing](../07-dbms-indexing/README.md) · Next: [Operating Systems 2](../09-operating-systems-2/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
