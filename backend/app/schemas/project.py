
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ProjectStatus = Literal[
    "planning",
    "started",
    "pending",
    "completed",
    "dropped",
]


class ProjectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_name: str = Field(min_length=3,max_length=100,)
    project_description: str | None = Field(default=None,max_length=500,)
    lead_id: int = Field(gt=0)
    start_date: date
    expected_end_date: date

class ProjectUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_name: str | None = Field(
        default=None,
        min_length=3,
        max_length=100,
    )
    project_description: str | None = Field(
        default=None,
        max_length=500,
    )
    start_date: date | None = None
    expected_end_date: date | None = None
    status: ProjectStatus | None = None

class ProjectLeadUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lead_id: int = Field(gt=0)
    remark_on_remove :str = Field(min_length=10,max_length=100,)


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    project_id: int
    project_name: str
    project_description: str | None
    lead_id: int
    start_date: date
    expected_end_date: date
    status: ProjectStatus
    created_by: int
    created_at: datetime
    updated_at: datetime


class PaginatedProjectResponse(BaseModel):
    pages: int
    projects: list[ProjectResponse]
