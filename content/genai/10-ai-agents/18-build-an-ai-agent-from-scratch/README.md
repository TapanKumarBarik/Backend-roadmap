# Build an AI Agent From Scratch in Python

Maya has ₹5,000 for two nights in Goa. Palm charges ₹2,200 a night and a car from the station costs ₹600. A second hotel, Fort, looks cheaper. Can your program tell Maya which offer fits her budget and show the cancellation terms before she decides?

In this project you’ll build the planner, run it with a local language model, and expose it through FastAPI. The prices and policy documents are fictional. Approval creates a simulated receipt. No booking or payment occurs.

## Run the first example

Download the [workshop ZIP](/downloads/genai/agent13/Agent-Workshop.zip), extract it and open a terminal in the `ai-agent` folder. Use Python 3.12 or 3.13. The rules-based demo runs with the standard library.

```bash
python -m app.demo
python -m app.check
```

Watch the first two results. Both trips cost ₹5,000. Reducing Maya’s budget by one rupee changes the result from `draft` to `over`. Fort costs ₹4,200 and has no refund. The agent shows the trade-off and leaves the choice to Maya.

| Hotel | Two nights | One pickup | Budget | Result |
| --- | ---: | ---: | ---: | --- |
| Palm | ₹4,400 | ₹600 | ₹5,000 | Draft, ₹0 left |
| Palm | ₹4,400 | ₹600 | ₹4,999 | Over by ₹1 |
| Fort | ₹3,600 | ₹600 | ₹5,000 | Draft, ₹800 left |

## Follow a request through the files

| Open this file | Check this behavior |
| --- | --- |
| `app/config.py` | Trip accepts the hotel, nights and budget. Zero nights and Boolean values fail validation. |
| `app/agent.py` | The menu offers search and policy first. A quote becomes legal only after a rate arrives. |
| `app/tools/calculator.py` | Multiply the rate by the nights before adding the pickup once. |
| `app/tools/policy.py` | Scope the documents to one hotel before ranking matches. |
| `app/llm.py` | Exchange the rules function for a local Ollama model without changing the tools. |
| `app/memory/conversation.py` | Carry the trip into a second turn and compute the new price from scratch. |
| `app/review.py` | Recheck the proposal before returning a simulated receipt. |
| `app/main.py` | Accept a complete trip at `POST /plan` and distinguish invalid requests from unaffordable ones. |

## Why four decisions are enough

A new request lacks three facts. Search provides a rate, quote provides a total, and policy provides the terms. Each successful information action fills one missing field. After three successes, the only legal action is finish. A failed lookup must stop the draft.

Try **Reverse order** in the lab. Reading the policy before the rate changes the trace while preserving the result. Now inject **Early finish**. The controller rejects that choice before it can call a supplier. This check belongs in Python so it applies to both planners.

## Test the API and try the model

Create and activate a virtual environment as shown in chapter 4. Run these commands inside the extracted project.

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python -m uvicorn app.main:app --port 8000
```

In a second terminal, activate the same environment and run `python -m app.client`. For the optional model exercise, chapter 9 uses Ollama with `qwen2.5:0.5b`. Follow the shell-specific instructions in `ai-agent/README.md`. The first model download requires a connection. No paid API key is needed.

## Extend the planner

Add an optional forecast. If the lookup times out, show that the forecast is unavailable and keep the quote intact. For a second challenge, compare both hotels when Maya requires free cancellation 72 hours before arrival. Test 47, 48 and 49 hours against Palm’s 48-hour cutoff. State your rule at equality.

For the paper walkthrough, open [ReAct, Figure 1](https://arxiv.org/pdf/2210.03629#page=2). Continue with [Building a ReAct Agent From Scratch](../03-building-a-react-agent-from-scratch/README.md) for additional failure cases and [Cost and Latency Control](../16-cost-and-latency-control-in-agents/README.md) for inference budgets.
