# From Source Code to a Running Process: Deep Dive

*A field guide to build artifacts, executable metadata, loading, and startup.*

> [!oneline]
> **A build turns source into a file the platform can load; launching turns that file into a process with an address space and initial execution state.** The build pipeline and the loader meet at the executable format, but they are different phases.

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
