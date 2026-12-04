"""QA harness launcher: boots the target FastAPI app with the LLM replaced by a call-counting fake.

Run with cwd = the target repository. Never modifies the repository.
"""
import asyncio
import os
import sys

sys.path.insert(0, os.getcwd())

import qa_stubs  # noqa: E402,F401  (sits next to this file, so it is importable as a script sibling)
import main  # noqa: E402  (runs the app's own init_db)
from app.routers import chat as chat_router  # noqa: E402

FAKE_LLM_SECONDS = float(os.getenv("QA_FAKE_LLM_SECONDS", "0.4"))
llm_calls = {"count": 0}


async def _fake_ainvoke(state, *args, **kwargs):
    llm_calls["count"] += 1
    await asyncio.sleep(FAKE_LLM_SECONDS)
    return {"response": "QA harness stub response", "tool": "chat"}


class _FakeAgent:
    ainvoke = staticmethod(_fake_ainvoke)

    async def astream(self, state, *args, **kwargs):
        result = await _fake_ainvoke(state)
        yield {"chat": result}


chat_router.agent = _FakeAgent()

# Many virtual users share one IP in a load test; per-IP rate limiting is out of scope for this story.
for candidate in (getattr(main, "limiter", None), getattr(main.app.state, "limiter", None)):
    if candidate is not None:
        candidate.enabled = False


@main.app.get("/__qa/llm-calls")
async def qa_llm_calls():
    return llm_calls


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(main.app, host="127.0.0.1", port=int(os.environ["QA_PORT"]), log_level="warning", access_log=False)
