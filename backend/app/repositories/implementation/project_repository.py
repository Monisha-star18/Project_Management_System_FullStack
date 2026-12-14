
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.project import ProjectDetails
from app.models.project_allotment import ProjectAllotment
from app.repositories.interfaces.project_repository_interface import (
    ProjectRepositoryInterface,
)
from app.schemas.project import ProjectCreate


class ProjectRepository(ProjectRepositoryInterface):
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create_new_project(
        self,
        project: ProjectCreate,
        created_by: int,
    ) -> ProjectDetails:
        
        new_project = ProjectDetails(
            **project.model_dump(),
            created_by=created_by,
        )

        self.db.add(new_project)
        await self.db.flush()

        return new_project

    async def get_project_by_id(
        self,
        project_id: int,
    ) -> ProjectDetails | None:
        
        result = await self.db.execute(
            select(ProjectDetails).where(ProjectDetails.project_id == project_id)
        )

        return result.scalar_one_or_none()


    async def get_all_projects(
        self,
        page: int,
        size: int,
        lead_id: int | None = None,
        created_by: int | None = None,
        member_employee_id: int | None = None,
    ) -> list[ProjectDetails]:
        query = select(ProjectDetails)
        if lead_id is not None:
            query = query.where(ProjectDetails.lead_id == lead_id)
        if created_by is not None:
            query = query.where(ProjectDetails.created_by == created_by)
        if member_employee_id is not None:
            query = query.join(
                ProjectAllotment,
                ProjectAllotment.project_id == ProjectDetails.project_id,
            ).where(
                ProjectAllotment.employee_id == member_employee_id,
                ProjectAllotment.is_active.is_(True),
            )

        query = (
            query.order_by(ProjectDetails.created_at.desc(), ProjectDetails.project_id.desc())
            .offset((page - 1) * size)
            .limit(size)
        )
        result = await self.db.execute(query)
        return list(result.scalars().unique().all())

    async def update_project(
        self,
        project: ProjectDetails,
        data: dict[str, Any],
    ) -> ProjectDetails:
        
        for field, value in data.items():
            setattr(project, field, value)

        await self.db.flush()

        return project

    async def delete_project(
        self,
        project: ProjectDetails,
    ) -> None:
        
        await self.db.delete(project)
        await self.db.flush()
