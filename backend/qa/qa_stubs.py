"""Stubs modules that are not under test. Imported by the QA app launcher and loaded into pytest via `-p qa_stubs`."""
import sys
import types


class _StubSentenceTransformer:
    def __init__(self, *args, **kwargs):
        pass

    def encode(self, chunks, *args, **kwargs):
        raise RuntimeError("Embedding model is stubbed in the QA harness")


# The RAG embedding model downloads weights at import time; RAG is out of scope for these checks.
_module = types.ModuleType("sentence_transformers")
_module.SentenceTransformer = _StubSentenceTransformer
sys.modules["sentence_transformers"] = _module
