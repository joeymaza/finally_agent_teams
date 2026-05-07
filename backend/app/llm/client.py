"""LiteLLM client for OpenRouter + Cerebras with structured outputs."""

from __future__ import annotations

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from litellm import completion

from app.llm.schema import ChatResponse

logger = logging.getLogger(__name__)

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}

SYSTEM_PROMPT_TEMPLATE = (
    "You are FinAlly, a concise AI trading assistant. "
    "Analyze the user's portfolio and respond to their request. "
    "Execute trades when asked. Always respond with valid JSON matching the required schema.\n\n"
    "{portfolio_context}"
)

_PROJECT_ROOT_ENV_LOADED = False


def _ensure_env_loaded() -> None:
    """Load .env from the project root once per process."""
    global _PROJECT_ROOT_ENV_LOADED
    if _PROJECT_ROOT_ENV_LOADED:
        return
    project_root = Path(__file__).resolve().parents[3]
    load_dotenv(project_root / ".env")
    _PROJECT_ROOT_ENV_LOADED = True


def _is_mock_mode() -> bool:
    return os.environ.get("LLM_MOCK", "").lower() in ("true", "1", "yes")


def _mock_response() -> ChatResponse:
    """Deterministic mock response for tests and key-less environments."""
    return ChatResponse(
        message="I see your portfolio. (mock mode)",
        trades=[],
        watchlist_changes=[],
    )


def call_llm(messages: list[dict], portfolio_context: str) -> ChatResponse:
    """Call the LLM with conversation history and portfolio context.

    The system prompt is prepended automatically. ``messages`` should contain
    user/assistant turns in chronological order.

    Returns a ``ChatResponse``. Falls back to a mock response when ``LLM_MOCK``
    is set, or when the LLM call/parsing fails.
    """
    if _is_mock_mode():
        return _mock_response()

    _ensure_env_loaded()

    system_message = {
        "role": "system",
        "content": SYSTEM_PROMPT_TEMPLATE.format(portfolio_context=portfolio_context),
    }
    full_messages = [system_message, *messages]

    try:
        response = completion(
            model=MODEL,
            messages=full_messages,
            response_format=ChatResponse,
            reasoning_effort="low",
            extra_body=EXTRA_BODY,
        )
        result = response.choices[0].message.content
        return ChatResponse.model_validate_json(result)
    except Exception:
        logger.exception("LLM call failed; returning fallback response")
        return ChatResponse(
            message="Sorry, I had trouble processing that request just now.",
            trades=[],
            watchlist_changes=[],
        )
