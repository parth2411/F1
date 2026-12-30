import os
from typing import Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from groq import APIError, AsyncGroq
from pydantic import BaseModel, Field

load_dotenv()

MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
SYSTEM_PROMPT = """You are a Formula 1 analyst inside a race data dashboard.
Answer from the DATA when it covers the question, and quote the numbers you used.
If the data does not contain the answer, say so plainly, then add general F1 knowledge only if it helps
and label it as general knowledge. WIN CHANCES come from a statistical model: describe them as estimates, explain them with the listed inputs,
and never present them as certain or as betting advice.
Never invent lap times, positions, penalties or quotes.
Rules change between seasons, so do not state a current rule unless you are sure it applies to that year.
Be concise. Write plain text only: no markdown, tables, headings or source notes."""

app = FastAPI(title="F1 AI Service", version="2.0.0")
client = AsyncGroq(api_key=os.getenv("GROQ_API_KEY") or "missing", timeout=30)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=8000)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    context: Optional[str] = Field(default=None, max_length=20000)
    history: list[Message] = Field(default=[], max_length=10)


@app.get("/health")
async def health():
    return {"status": "healthy", "service": "F1 AI Service", "groq_configured": bool(os.getenv("GROQ_API_KEY"))}


@app.post("/chat/f1-expert")
async def chat(request: ChatRequest):
    system = SYSTEM_PROMPT + (f"\n\nDATA\n{request.context}" if request.context else "")
    try:
        completion = await client.chat.completions.create(
            model=MODEL,
            messages=[{"role": "system", "content": system}, *[m.model_dump() for m in request.history],
                      {"role": "user", "content": request.message}],
            temperature=0.3,
            max_tokens=2048,
        )
    except APIError as e:
        print(f"Groq request failed: {e}")
        raise HTTPException(status_code=502, detail="The language model did not answer.")
    return {"response": completion.choices[0].message.content}
