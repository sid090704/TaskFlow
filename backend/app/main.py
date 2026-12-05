
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.services.avatar_storage import AVATAR_DIR

app = FastAPI()

# Ensure the avatar directory exists before mounting it.
AVATAR_DIR.mkdir(parents=True, exist_ok=True)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount(
    "/media/avatars",
    StaticFiles(directory=AVATAR_DIR),
    name="avatars",
)

app.include_router(api_router)
