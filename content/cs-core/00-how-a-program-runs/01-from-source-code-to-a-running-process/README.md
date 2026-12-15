# From Source Code to a Running Process

A program becomes runnable through several transformations, then the operating system builds a process image from its executable.

<!-- hero: program -->

**Track 00: How a Program Runs · Lecture 2 of 65** · Prerequisites: [What an Operating System Does](../00-what-an-operating-system-does/README.md)

> [!sixty]
> - **Build:** source passes through compiler stages and a linker.
> - **Object file:** machine code plus symbols and relocation information.
> - **Executable:** a file format describes what can be loaded.
> - **Launch:** a loader maps program parts into a new address space.
> - **Start:** arguments, environment, libraries, and an entry point are prepared.

> [!TIP]
> **CS Core Chapter PDF:** [Open the deeper study guide](/notes/cs-core/00-how-a-program-runs/01-from-source-code-to-a-running-process.pdf)

## Cheat Sheet

> [!cheatsheet] From Source Code to a Running Process — Master Cheat Sheet
> ### Quick reference
> ### Quick reference
> | Stage or part | Remember |
> |---|---|
> | Compile and assemble | Turn source into target instructions and relocatable object files. |
> | Link | Resolve symbols and combine object files and libraries. |
> | Load | Use executable metadata to create process mappings and initial state. |
> | Runtime startup | Initialize language/runtime state before calling the application entry point. |
> | Address space | A process-visible virtual layout; it is not a map of fixed physical RAM addresses. |

## Roadmap

By the end, you can:

1. Trace source through preprocessing, compilation, assembly, and linking.
2. Tell an object file from a linked executable.
3. Describe the information an executable format gives a loader.
4. Explain how launching a program creates its initial process image.
5. Distinguish the file on disk from the process's virtual address space.

> [!key]
> **Building makes an executable file; launching creates a process.** The loader uses the executable's metadata to establish a virtual address space and initial execution state. Exact formats and startup details depend on the platform.

## One command, two jobs

You run a service with `./server`. If the source changed yesterday, a build tool may first turn it into an executable. At launch, the operating system arranges a process that can begin executing it. These are separate jobs: compilation and linking happen before launch, while loading happens as the program starts.

```mermaid
flowchart LR
  S[Source files] --> P[Preprocess]
  P --> C[Compile to assembly]
  C --> A[Assemble to object files]
  A --> L[Link objects and libraries]
  L --> E[Executable file]
  E --> X[OS loader maps program]
  X --> R[Runtime startup]
  R --> M[Program entry point]
```
Figure: A common native-code path from source to execution; build tools and platforms can combine or change stages.

## From text to executable

For a conventional C build with GCC, the driver coordinates several stages:

| Stage | What it does | Typical result |
|---|---|---|
| Preprocessing | Expands directives such as `#include` and conditional compilation | Expanded source text |
| Compilation | Checks and translates source into target-specific assembly | Assembly text |
| Assembly | Encodes instructions and data into a relocatable object file | `.o` object file |
| Linking | Resolves references across object files and libraries, and lays out an executable | Executable or shared library |

The stages are a useful model, not a requirement that every compiler writes each intermediate file. GCC can stop after preprocessing with `-E`, after assembly output with `-S`, or after an object file with `-c`; a normal invocation usually continues through linking. [GCC documents these stages and stop options](https://gcc.gnu.org/onlinedocs/gcc/Overall-Options.html).

An object file is not usually a ready-to-run program. It can contain machine instructions, data, symbol names, and relocation records that tell a linker which addresses still need to be fixed. Linking combines the needed pieces and resolves references such as a call to a function defined in another object file.

## What the executable describes

On Linux, a common executable format is ELF (Executable and Linkable Format). An ELF file includes a header and tables describing its contents. Sections are useful to linkers and inspection tools; program headers describe segments relevant when the file is loaded. Other operating systems use other executable formats, and not every file that looks like a program is native machine code: scripts can name an interpreter.

For a dynamically linked executable, some library code is supplied by shared libraries at launch. The executable can identify a dynamic linker, which helps load those libraries and finish runtime relocations. A statically linked executable packages more of its dependencies into the executable. These are common arrangements, with platform and build-tool variation.

## Launching: file becomes process image

When a shell launches a program on Unix-like systems, it commonly creates a child process and asks that process to execute the requested file. The `execve` system call replaces the calling process's program image with the new one: the process keeps its identity as a process, while its code, data, heap, stack, and related state are initialized for the new program. The call receives an argument vector and environment strings. [The Linux `execve(2)` manual describes this replacement and its arguments](https://man7.org/linux/man-pages/man2/execve.2.html).

The loader reads executable metadata and establishes mappings in the process's **virtual address space**. A mapping connects a range of virtual addresses to file contents or zero-filled memory with access permissions. The OS and hardware handle translation to physical memory; a program normally uses virtual addresses and does not choose physical RAM locations itself. Some pages can be brought into memory only when first accessed, so creating a process does not necessarily mean copying every byte of every file-backed segment into RAM immediately.

```mermaid
flowchart TD
  F[Executable file and metadata] --> L[Kernel loader]
  L --> V[Process virtual address space]
  V --> M[Executable mappings]
  V --> H[Heap]
  V --> S[Initial stack: args and environment]
  M --> T[Code and read-only data]
  M --> D[Initialized and zero-filled data]
  L --> I[Instruction pointer set to startup entry]
  I --> R[Runtime startup code]
  R --> A[Application entry point]
```
Figure: A simplified process image. Real layouts include more mappings, and addresses vary by platform and run.

The initial stack commonly carries the argument strings and environment, alongside startup information. Runtime startup code may initialize language or C library state before it calls the application's entry point. For C, that means `main` is not generally the first machine instruction executed in the process.

## A toy process image

This example labels the kinds of regions a program might use. It is a teaching model: it does not parse an executable, allocate virtual memory, or launch a process. Real address ranges and layout depend on the OS, architecture, executable, and security settings.

```python
regions = [
    ("code", "instructions"),
    ("data", "global values"),
    ("heap", "dynamic allocations"),
    ("stack", "calls and local values"),
]

for name, purpose in regions:
    print(f"{name}: {purpose}")
```

Expected output:

```text
code: instructions
data: global values
heap: dynamic allocations
stack: calls and local values
```

The same model in JavaScript:

```javascript
const regions = [
  ["code", "instructions"],
  ["data", "global values"],
  ["heap", "dynamic allocations"],
  ["stack", "calls and local values"],
];

for (const [name, purpose] of regions) {
  console.log(`${name}: ${purpose}`);
}
```

Expected output is the same four lines. The list describes concepts, not a promise about where a platform places them.

> [!model]
> **Think of an executable as a recipe and a process as a running instance.** The loader uses the recipe to establish mappings and initial state. Two launches of one executable create separate process instances, though the OS may share read-only file-backed pages internally.

> [!pitfall]
> **Compiling is not loading.** A successful link creates a file that can be launched. It does not by itself create a running process, and a source file is not necessarily compiled every time its program is launched.

## Practice

<details>
<summary>What does the linker resolve when one object file calls a function defined in another?</summary>

It matches the unresolved symbol reference with a definition and arranges the final addresses or runtime relocation information needed for the call.
</details>

<details>
<summary>Why is an object file not always directly executable?</summary>

It may still contain unresolved external symbols and relocation records. A linker combines it with other objects and libraries and creates an executable or library in the target format.
</details>

<details>
<summary>Does a loader have to copy the whole executable into RAM before the first instruction runs?</summary>

No. Systems commonly map file-backed pages and can bring pages into memory on demand. Exact behavior depends on the operating system and file format.
</details>

## Small observation project

If a C compiler is available, save a tiny program and build it in stages: `cc -E hello.c -o hello.i`, `cc -S hello.c -o hello.s`, `cc -c hello.c -o hello.o`, then `cc hello.o -o hello`. Use `file hello` and, on ELF systems, `readelf -h -l hello` to inspect the executable header and loadable segments. These commands are examples for a Unix-like environment; tool names and output vary. Do not infer the exact in-memory layout just from the file's sections.

## Interview questions

> [!interview]
> **What is the difference between compiling, linking, and loading?**
>
> Compilation translates source into target code, assembly produces object files, and linking resolves references and creates a loadable executable. Loading establishes a process image and prepares it to begin execution.

> [!interview]
> **What is in an object file that a linker needs?**
>
> It commonly contains machine code and data plus symbol and relocation information. The linker uses those records to combine objects, resolve references, and produce the final program or library.

> [!interview]
> **What happens when `execve` succeeds?**
>
> On Linux, the calling process's program image is replaced with the new program image. The process receives a new initialized address space and starts at the executable's entry path; arguments and environment are made available to it. A successful `execve` does not return to the old program image.

> [!interview]
> **Why might two launches of the same executable have different addresses?**
>
> The OS creates separate virtual address spaces, and security features such as address-space randomization can vary mapping locations. The executable file does not dictate one universal physical address.

## Quick quiz

1. Put preprocessing, compilation, assembly, and linking in a common order.
2. What extra information can an object file contain besides machine instructions?
3. Which ELF table describes segments relevant to loading?
4. What is replaced when `execve` succeeds: the process identity or its program image?
5. Does a mapped file-backed segment have to be fully resident before execution begins?

<details>
<summary>Answers</summary>

1. Preprocessing, compilation, assembly, linking.
2. Symbols and relocation records, among other metadata.
3. The program header table.
4. Its program image is replaced; the process continues as the same process.
5. No. Pages may be brought into memory as they are accessed.
</details>

## Glossary

- **Compiler:** A program that translates source code into a lower-level representation or target code.
- **Assembler:** A tool that encodes assembly instructions into object code.
- **Object file:** A compiled unit that can contain code, data, symbols, and relocation information.
- **Linker:** A tool that combines object files and libraries and resolves references between them.
- **Executable format:** A file format describing executable content and metadata used to start a program.
- **Loader:** OS machinery that establishes a process image from an executable.
- **Virtual address space:** The process-visible address ranges that the OS and hardware map to physical memory or file-backed content.
- **Process image:** A process's mapped program code, data, stack, heap, and startup state.
- **Entry point:** The address at which execution begins in a program image; runtime startup often calls the language-level entry function later.

## Practice problems

1. A build fails with an undefined reference to `parse_config`. At which stage is the failure likely detected, and what information should you check?
2. Sketch a process image with code, writable data, heap, shared library mappings, and stack. Label which regions might be backed by files and which can grow during execution.
3. A service's source code did not change, but its shared library was upgraded. Explain why the launched process can behave differently without recompiling the service.

## Further reading & sources

- GCC documentation, [Overall Options](https://gcc.gnu.org/onlinedocs/gcc/Overall-Options.html), including the `-E`, `-S`, and `-c` stage controls.
- Linux man-pages project, [`execve(2)`](https://man7.org/linux/man-pages/man2/execve.2.html), for process-image replacement, arguments, and environment.
- Linux man-pages project, [`elf(5)`](https://man7.org/linux/man-pages/man5/elf.5.html), for ELF file headers, sections, and program headers.
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/), the open textbook's chapters on processes and address spaces.

## Next

Continue with [The CPU and the Memory Hierarchy](../02-the-cpu-and-the-memory-hierarchy/README.md).
