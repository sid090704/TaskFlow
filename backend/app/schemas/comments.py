
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class CommentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)

    @field_validator("content", mode="before")
    @classmethod
    def validate_content(cls, value):
        if isinstance(value, str):
            value = value.strip()
        return value


class CommentUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)

    @field_validator("content", mode="before")
    @classmethod
    def validate_content(cls, value):
        if isinstance(value, str):
            value = value.strip()
        return value


class CommentAuthorResponse(BaseModel):
    id: int
    first_name: str
    last_name: str
    avatar_url: str | None

    model_config = ConfigDict(from_attributes=True)


class CommentResponse(BaseModel):
    id: int
    task_id: int
    user_id: int
    author: CommentAuthorResponse
    content: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
