
from pathlib import Path
from uuid import uuid4
import zipfile

from fastapi import UploadFile

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"

MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

ALLOWED_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".txt",
    ".docx",
    ".xlsx",
}


def validate_file_content(file_path: Path, extension: str) -> None:
    """
    Validate file contents using signatures or format-specific structure.
    The filename and client-provided content type are not trusted.
    """

    with file_path.open("rb") as uploaded_file:
        header = uploaded_file.read(16)

    if extension == ".pdf":
        if not header.startswith(b"%PDF-"):
            raise ValueError("The uploaded file is not a valid PDF.")

    elif extension == ".png":
        if not header.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("The uploaded file is not a valid PNG image.")

    elif extension in {".jpg", ".jpeg"}:
        if not header.startswith(b"\xff\xd8\xff"):
            raise ValueError("The uploaded file is not a valid JPEG image.")

    elif extension == ".txt":
        try:
            content = file_path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            raise ValueError("The uploaded text file must use UTF-8 encoding.")

        if "\x00" in content:
            raise ValueError("The uploaded text file contains binary data.")

    elif extension in {".docx", ".xlsx"}:
        try:
            with zipfile.ZipFile(file_path) as archive:
                contents = set(archive.namelist())

                if "[Content_Types].xml" not in contents:
                    raise ValueError("Invalid Office document structure.")

                required_file = (
                    "word/document.xml"
                    if extension == ".docx"
                    else "xl/workbook.xml"
                )

                if required_file not in contents:
                    raise ValueError("Invalid Office document structure.")

        except zipfile.BadZipFile:
            raise ValueError("The uploaded Office document is invalid.")


async def save_upload(file: UploadFile) -> tuple[str, int]:
    original_name = (file.filename or "").replace("\\", "/")
    extension = Path(original_name).suffix.lower()

    if not original_name or extension not in ALLOWED_EXTENSIONS:
        raise ValueError("This file type is not allowed.")

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    stored_filename = f"{uuid4().hex}{extension}"
    destination = UPLOAD_DIR / stored_filename
    file_size = 0

    try:
        with destination.open("wb") as output:
            while chunk := await file.read(1024 * 1024):
                file_size += len(chunk)

                if file_size > MAX_FILE_SIZE:
                    raise ValueError("File size cannot exceed 10 MB.")

                output.write(chunk)

        if file_size == 0:
            raise ValueError("Empty files cannot be uploaded.")

        validate_file_content(destination, extension)

        return stored_filename, file_size

    except Exception:
        destination.unlink(missing_ok=True)
        raise

    finally:
        await file.close()


def get_stored_file_path(stored_filename: str) -> Path:
    if Path(stored_filename).name != stored_filename:
        raise ValueError("Invalid stored filename.")

    return UPLOAD_DIR / stored_filename


def delete_stored_file(stored_filename: str) -> None:
    path = get_stored_file_path(stored_filename)
    path.unlink(missing_ok=True)
