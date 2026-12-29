# Build Your Own MCP Server in Python

Maya and Ravi both see one copy of *Comets at Dawn*. Each taps **Reserve**. If the network drops after Maya’s request, can she try again without taking a second copy? Build Night Shelf, a small library server, and follow the answer from the Python client to a SQLite receipt.

In this workshop you’ll expose a tool, a resource and a prompt through the Model Context Protocol. You’ll also write the client, inspect the messages and switch from a child process to a local HTTP service. The core exercises run without an API key. The books and holds are fictional.

## Run the first example

Download the [complete workshop](/downloads/genai/mcp14/MCP-Workshop.zip) and extract it. Open a terminal in `night-shelf`, beside `requirements.txt`. Use Python 3.13.

```bash
python -m venv .venv
```

Activate the environment with `.\.venv\Scripts\Activate.ps1` in Windows PowerShell or `source .venv/bin/activate` on macOS and Linux. Then run the following commands.

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python -m app.client
```

The client starts the stdio server for you. Expect ten passing tests in the final project. The client should find **B1**, read the desk policy and print a request for two spoiler-free questions. You can also [open the interactive lab](/downloads/genai/mcp14/lab.html) before installing anything.

## Follow one request

| Boundary | What to inspect | How to check |
| --- | --- | --- |
| Host | Who chose the search term? | Compare the fixed proposal in `app/host.py` with the optional model. |
| Client | Was a compatible session opened? | Run `python -m app.wire` and locate the initialized notification. |
| Server | Did a valid call find a title? | Run `python -m app.check` for a hit, an empty answer and a rejected query. |
| Storage | Which operation actually won? | Run `python -m app.reserve`, type `YES` and compare the saved receipts. |

The wire script is a microscope for one quiet session. It assumes replies arrive one at a time. The application uses the Python SDK to manage the session.

## Build along from any chapter

Each checkpoint is a self-contained folder. Start with a fresh extraction and use the same environment. The test command works at every checkpoint.

| Chapter | Download | What you can prove |
| --- | --- | --- |
| 03 | [Catalog](/downloads/genai/mcp14/01-catalog.zip) | Find a title and reject a blank query. |
| 04 | [Server](/downloads/genai/mcp14/02-server.zip) | Register a typed search tool and separate import from startup. |
| 05 | [Client](/downloads/genai/mcp14/03-client.zip) | Launch the child, discover a tool and call it. |
| 07 | [Contract](/downloads/genai/mcp14/04-contract.zip) | Read a wire trace and validate structured matches. |
| 09 | [Context](/downloads/genai/mcp14/05-context.zip) | Read a resource and retrieve a reusable prompt. |
| 10 | [Host](/downloads/genai/mcp14/06-host.zip) | Compare a deterministic query with an optional local model. |
| 12 | [Holds](/downloads/genai/mcp14/07-holds.zip) | Reuse a receipt after restarting the server. |
| 14 | [HTTP](/downloads/genai/mcp14/08-http.zip) | Verify that the HTTP tool list excludes writes. |
| 15 | [Docker](/downloads/genai/mcp14/09-release.zip) | Package the read service and connect from your machine. |

## Try a losing request

Run `python -m app.race`. Twenty operations compete for a single copy in a temporary database. One should succeed and nineteen should get **unavailable**. The winning thread can vary.

Now repeat Maya’s successful operation. She receives **held** again because the store reads her receipt. That second success message accounts for zero new copies. In the lab, switch to **Reuse key on B2** to see why the same operation key cannot be used for a different title.

## Compare transports

Start `python -m app.http_server` in one terminal. In a second activated terminal, run `python -m app.http_client`. The client should find *Moon Atlas*. Only search is exposed as a tool on this service. Stop the foreground server with Ctrl+C before trying Docker on the same port.

Keep this demo local. The approval prompt is part of the demonstration client. A shared service would need to authenticate the reader and authorize each action on the server.

## Practice and review

- Use the [40-page field guide](/downloads/genai/mcp14/Guide.pdf) for a worked question and exercise per chapter.
- Keep the [one-page command sheet](/downloads/genai/mcp14/Cheat-sheet.pdf) beside your editor.
- Add branch policies and support two copies with the [assignments](/downloads/genai/mcp14/Assignments.md).
- Explain your design using the [18 interview questions](/downloads/genai/mcp14/Interview-questions.md).
- Review the [initialization handshake](../07-the-initialization-handshake/README.md) or [testing and debugging](../14-testing-and-debugging-mcp-servers/README.md).

The project pins [MCP Python SDK 1.30.0](https://github.com/modelcontextprotocol/python-sdk/tree/v1.30.0). Compare the trace with the [protocol lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) and the [transport specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports).
