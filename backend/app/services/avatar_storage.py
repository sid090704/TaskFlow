
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile


AVATAR_DIR = (
    Path(__file__).resolve().parents[2]
    / "uploads"
    / "avatars"
)

MAX_AVATAR_SIZE = 5 * 1024 * 1024

ALLOWED_EXTENSIONS = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def validate_image_signature(content: bytes, extension: str) -> None:
    valid = False

    if extension in {".jpg", ".jpeg"}:
        valid = content.startswith(b"\xff\xd8\xff")

    elif extension == ".png":
        valid = content.startswith(b"\x89PNG\r\n\x1a\n")

    elif extension == ".webp":
        valid = (
            len(content) >= 12
            and content[:4] == b"RIFF"
            and content[8:12] == b"WEBP"
        )

    if not valid:
        raise ValueError("The uploaded file is not a valid image.")


async def save_avatar(file: UploadFile) -> str:
    original_name = (file.filename or "").replace("\\", "/")
    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise ValueError("Only JPG, PNG and WebP images are allowed.")

    AVATAR_DIR.mkdir(parents=True, exist_ok=True)

    stored_filename = f"{uuid4().hex}{extension}"
    destination = AVATAR_DIR / stored_filename

    content = await file.read(MAX_AVATAR_SIZE + 1)

    try:
        if not content:
            raise ValueError("Empty image files cannot be uploaded.")

        if len(content) > MAX_AVATAR_SIZE:
            raise ValueError("Avatar size cannot exceed 5 MB.")

        validate_image_signature(content, extension)

        destination.write_bytes(content)

        return stored_filename

    except Exception:
        destination.unlink(missing_ok=True)
        raise

    finally:
        await file.close()


def delete_avatar(stored_filename: str | None) -> None:
    if not stored_filename:
        return

    if Path(stored_filename).name != stored_filename:
        raise ValueError("Invalid avatar filename.")

    path = AVATAR_DIR / stored_filename
    path.unlink(missing_ok=True)


def get_avatar_url(stored_filename: str) -> str:
    return f"/media/avatars/{stored_filename}"
