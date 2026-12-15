from app.exceptions.employee_exception import EmployeeHasUnfinishedTasksError
from app.repositories.interfaces.task_repository_interface import (
    TaskRepositoryInterface,
)


async def ensure_employee_can_be_removed(
    task_repository: TaskRepositoryInterface,
    employee_id: int,
    project_id: int | None = None,
) -> None:
    unfinished_task_count = await task_repository.count_unfinished_tasks(
        employee_id,
        project_id,
    )
    if unfinished_task_count:
        raise EmployeeHasUnfinishedTasksError(
            unfinished_task_count,
            project_scoped=project_id is not None,
        )
