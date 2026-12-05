
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class LabelCreate(BaseModel):
    name: str = Field(min_length=2, max_length=50)
    color: str | None = Field(
        default=None,
        pattern=r"^#[0-9A-Fa-f]{6}$",
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Label name must contain at least 2 characters.")
        return value


class LabelUpdate(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=2,
        max_length=50,
    )
    color: str | None = Field(
        default=None,
        pattern=r"^#[0-9A-Fa-f]{6}$",
    )

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str | None:
        if value is None:
            return value

        value = value.strip()
        if len(value) < 2:
            raise ValueError("Label name must contain at least 2 characters.")
        return value

    @model_validator(mode="after")
    def validate_at_least_one_field(self):
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided.")
        if "name" in self.model_fields_set and self.name is None:
            raise ValueError("Label name cannot be null.")
        return self


class LabelResponse(BaseModel):
    id: int
    project_id: int
    name: str
    color: str | None

    model_config = ConfigDict(from_attributes=True)
