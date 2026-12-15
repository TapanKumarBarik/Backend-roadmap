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
flowchart TD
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
  F[Executable + metadata] --> L[Kernel loader]
  L --> V[Create virtual address space]
  V --> I[Set startup instruction pointer]
  I --> R[Runtime startup]
  R --> A[Application entry point]
```
Figure: The launch path from an executable to the application's entry point.

The process address space can include file-backed code and read-only data, initialized and zero-filled data, a heap, and an initial stack. The stack commonly carries the argument strings and environment alongside startup information. Runtime startup may initialize language or C library state before it calls the application's entry point. For C, that means `main` is not generally the first machine instruction executed in the process.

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

```tex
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

## At a glance

| Phase | Input | Output or effect | Main question |
|---|---|---|---|
| Preprocessing | Source and included text | Expanded source | Which directives and headers apply? |
| Compilation | Source representation | Assembly or target instructions | What instructions implement the program? |
| Assembly | Assembly | Relocatable object file | What code and unresolved references were emitted? |
| Linking | Objects and libraries | Executable or shared library | Which symbols and addresses must be resolved? |
| Loading | Executable and launch context | Process image | What mappings and initial state does execution need? |
| Runtime startup | Initial process state | Language-level entry call | What runtime setup must happen before application code? |

## 1. Translation is a pipeline, even when one command hides it

A command such as `cc app.c -o app` looks like one action. A compiler driver coordinates tools and options, and may use temporary files or pipes. For a conventional native C build, the useful conceptual stages are preprocessing, compilation, assembly, and linking. GCC documents `-E`, `-S`, and `-c` as ways to stop at progressively later intermediate stages.

```text
app.c + headers
    │ preprocess
    ▼
expanded source
    │ compile
    ▼
assembly text
    │ assemble
    ▼
app.o ─── helpers.o ─── libraries
                    │ link
                    ▼
                   app
```
Figure: A simple build graph. Multi-file projects repeat compilation for each translation unit, then link the resulting objects and libraries.

The diagram is intentionally simplified. A compiler can optimize away source-level operations, inline functions, or emit intermediate representations rather than human-readable assembly. Link-time optimization can defer some optimization until the linker has more of the program. Managed languages may compile to bytecode and rely on a virtual machine or just-in-time compiler. The common idea is that source is transformed into a form the next stage can consume.

### Why object files carry unresolved information

Consider two source files: `main.c` calls `load_config`, while `config.c` defines it. Each source file can be compiled separately. The object produced from `main.c` records a reference to the symbol `load_config`; it does not yet know the final address of that function. The other object exports a definition. The linker matches them and records the address relationship in the final executable.

An object file may also hold sections, debug information, symbol tables, and relocation entries. A relocation entry identifies a place in code or data that must be adjusted when the linker assigns addresses. Exact records depend on the object format and target ABI. An object file produced for one architecture or ABI is not generally interchangeable with one for another.

> [!worked]
> **Undefined reference at link time.** If `main.o` names `load_config` but none of the supplied objects or libraries defines it, compilation of `main.c` can still succeed. The linker reports the unresolved symbol because it is the stage that combines definitions and references.

## 2. Linking can be static or dynamic

The word "link" covers more than copying every library function into one file.

| Style | What the executable contains | Launch-time dependency |
|---|---|---|
| Static linking | Required library code is incorporated into the executable, subject to the toolchain and options | Fewer shared-library dependencies, though OS interfaces and other resources still matter |
| Dynamic linking | References to shared libraries and metadata for a runtime linker | Compatible shared libraries and a dynamic linker must be available |

Dynamic linking can reduce duplicated library code across programs and let a library be updated independently. It also creates compatibility and deployment requirements: the process must find a library with the expected names, symbols, and ABI. Containers often package user-space libraries with the application to make that environment more predictable, while still relying on the host kernel.

Static and dynamic are not an all-or-nothing distinction for every binary. A program can statically include some components and dynamically depend on others. Some platforms have additional mechanisms such as framework bundles, shared caches, or managed runtimes.

## 3. File sections and loadable segments answer different questions

ELF is a common Unix-like format, but the terminology is easy to mix up. A linker and inspection tools use **sections** such as `.text`, `.rodata`, and `.data` to organize content and metadata. The loader primarily uses **program headers**, which describe **segments** to map into a process image. One loadable segment can contain multiple sections; sections do not each need to become a separate mapping.

An ELF program header can describe a segment's file offset, virtual address, file size, memory size, and permissions. A segment whose memory size exceeds its file size needs additional zero-initialized memory. This is one way to represent uninitialized global storage. These fields are defined by the format and ABI, while exact mappings and policies depend on the platform loader.

| File view | Most useful for | Example |
|---|---|---|
| Sections | Linking, symbols, debugging, inspection | `.text`, `.symtab`, `.debug_info` |
| Program segments | Preparing a process image | Executable read/execute segment; writable data segment |

Not all metadata is mapped into the running process, and a file's section list is not a literal diagram of its virtual address space. `readelf -S` inspects sections; `readelf -l` inspects program headers on systems with the ELF toolchain.

## 4. From `execve` to the first application statement

On Linux, `execve(path, argv, envp)` asks the kernel to execute a file. On success, it replaces the current process image. It does not create a new process by itself; programs commonly combine process creation (for example, `fork`) with an `exec` call when launching a child. After a successful `execve`, the old code does not resume, so the call returns only on failure.

The argument vector and environment are arrays of strings made available in the new program. The new image also receives startup data such as the argument count and pointers. Exact stack layout is an ABI matter. This context is why a command-line program can inspect its arguments and environment even though those strings are not ordinary global variables in its source.

The loader checks the executable format and access rules, creates mappings for loadable regions, arranges initial memory, and sets the initial instruction state. For dynamically linked ELF programs, the executable can identify an interpreter (usually a dynamic linker); the kernel begins that path, and the dynamic linker maps dependencies and applies required relocations before transferring control to the program's runtime startup code. Scripts use an interpreter named by a `#!` line.

```mermaid
sequenceDiagram
  participant Sh as Shell
  participant K as Kernel loader
  participant DL as Dynamic linker
  participant RT as Runtime startup
  participant App as Application entry
  Sh->>K: execve(path, argv, envp)
  K->>K: Check format and establish mappings
  K->>DL: Start interpreter when required
  DL->>DL: Map shared libraries and relocate
  DL->>RT: Transfer control
  RT->>App: Initialize runtime, then call entry function
```
Figure: One common dynamically linked ELF launch path. Static executables and other formats omit or change steps.

The shell often first creates a child process, then that child calls `execve`. That explains why a command normally runs while the shell remains available afterward: the child image is replaced while the parent shell waits or continues. Some shells optimize the final command in a script, so this is a common launch pattern rather than an invariant of every command.

## 5. Process address space: the program's view

An address space is the process-visible set of virtual addresses. It is a protected view, not a promise that the process owns a contiguous block of physical RAM. The OS and memory-management hardware translate virtual addresses and enforce access permissions. Two processes can use the same numeric virtual address while referring to different physical pages.

A teaching diagram often shows code and static data, a heap, and a stack. This is useful for understanding lifetime, but real address spaces also contain shared libraries, memory-mapped files, thread stacks, guard pages, runtime metadata, and kernel-provided regions. The heap and stack do not need to grow in one fixed direction on every architecture or runtime, and a process may have several heaps or allocators.

| Region (conceptual) | Typical contents | Typical lifetime or behavior |
|---|---|---|
| Code / text | Executable instructions | Usually mapped read-only and executable; often backed by executable file pages |
| Read-only data | Constants and literal data | Typically readable but not writable |
| Initialized data | Global/static values with initial contents | Writable; initial bytes can be backed by the executable |
| Zero-initialized data | Global/static values initialized to zero by the language/runtime | Writable; memory may be zero-filled rather than stored byte-for-byte in the file |
| Heap | Dynamic allocations | Managed by an allocator; pages may be obtained from the OS as needed |
| Stack | Call frames and automatic local values | Each thread normally has a stack; the initial thread's stack also begins with launch data |
| Mapped regions | Libraries, files, shared memory | Created by loader or application; permissions and backing vary |

These labels describe logical roles, not a universal visual ordering. Address randomization, architecture, ABI, kernel version, and loader policy can alter where mappings appear. Even repeated launches of one executable can have different virtual addresses.

> [!pitfall]
> **A process does not equal a copy of the executable in RAM.** File-backed pages can be mapped and faulted in as they are accessed; read-only pages can be shared across processes. Writable mappings may use copy-on-write, and anonymous memory has no executable-file bytes behind it.

## 6. Build-time and launch-time failures

Separating phases helps diagnose failures:

| Symptom | Likely phase | Useful next check |
|---|---|---|
| Syntax error or missing declaration | Preprocessor or compiler | Source, include paths, language mode |
| Wrong architecture or invalid instruction in an object | Assembly or target configuration | Compiler target, assembler, ABI flags |
| Undefined reference | Linker | Missing object/library, symbol name, library ordering where relevant |
| Executable format error or permission denied | Launch / kernel | File format, execute permission, interpreter path, mount or security policy |
| Shared library cannot be found | Dynamic linker | Runtime library paths, packaged dependencies, ABI compatibility |
| Failure after entry begins | Runtime or application | Initialization, configuration, application logic |

The table is diagnostic guidance, not a one-to-one mapping: build systems wrap tools, and a loader error can stem from files produced at build time. Preserve the original error message and identify the first stage that failed.

## 7. A small experiment

On a Unix-like environment with GCC or Clang, use a tiny C file to observe artifacts:

```c
#include <stdio.h>

int main(int argc, char **argv) {
    printf("argc=%d first=%s\n", argc, argv[0]);
    return 0;
}
```

Try each stage and inspect its output:

```sh
cc -E hello.c -o hello.i
cc -S hello.c -o hello.s
cc -c hello.c -o hello.o
cc hello.o -o hello
file hello
readelf -h -l hello
```

`hello.i` is expanded source, `hello.s` is assembly, `hello.o` is a relocatable object, and `hello` is the linked program. On ELF systems, the header identifies the file class and entry metadata, while the program headers show the segments used for loading. Exact output depends on compiler options, compiler version, operating system, architecture, and whether the toolchain defaults to PIE or dynamic linking. The entry address shown in a file is not necessarily the final virtual address after relocation and address randomization.

To observe launch behavior without relying on a particular printed address, run the program with an extra argument and compare `argc` and `argv[0]`. On Linux, `strace -e execve ./hello sample` can expose the `execve` request; tracing permissions and displayed details vary by environment.

## 8. Review questions with model answers

### Why can compilation succeed while linking fails?

Each source file can compile independently even if it references a function or variable defined elsewhere. The linker sees the combined object and library inputs and reports a symbol that no input defines.

### What is the difference between a section and a segment in ELF?

A section organizes object-file content for linking and inspection. A segment is described by program headers and tells the loader how a range of the file relates to the process image. A segment can include multiple sections.

### Does `execve` create a new process?

No. On Linux it replaces the calling process's image. A launcher commonly creates a child first and then has that child execute the new program.

### Why might a source-level `main` not be the first function executed?

Startup code supplied by the runtime and language environment prepares state, handles arguments and initialization, and only then invokes the application's entry function.

### Why can two processes map the same executable efficiently?

The OS can map the same file-backed read-only pages into multiple address spaces. Each process still has its own virtual mappings and writable state, with mechanisms such as copy-on-write handling modifications where supported.

## 9. Further reading

- GCC, [Overall Options](https://gcc.gnu.org/onlinedocs/gcc/Overall-Options.html), for the stages and intermediate-output controls.
- Linux man-pages project, [`execve(2)`](https://man7.org/linux/man-pages/man2/execve.2.html), for the Linux process-image replacement interface.
- Linux man-pages project, [`elf(5)`](https://man7.org/linux/man-pages/man5/elf.5.html), for the ELF file structure.
- Remzi and Andrea Arpaci-Dusseau, [Operating Systems: Three Easy Pieces](https://pages.cs.wisc.edu/~remzi/OSTEP/), especially the chapters on processes and address spaces.

## Cheat Sheet

> [!cheatsheet] From Source Code to a Running Process — Master Cheat Sheet
> ### Quick reference
> | Stage or part | Remember |
> |---|---|
> | Compile and assemble | Turn source into target instructions and relocatable object files. |
> | Link | Resolve symbols and combine object files and libraries. |
> | Load | Use executable metadata to create process mappings and initial state. |
> | Runtime startup | Initialize language/runtime state before calling the application entry point. |
> | Address space | A process-visible virtual layout; it is not a map of fixed physical RAM addresses. |
