from app.exceptions.base_exception import AppException


class EmployeeAlreadyExistsError(AppException):
    def __init__(self):
        super().__init__(
            message="An employee with this email address or phone number already exists. Use a different email address or phone number.",
            status_code=409
        )


class EmployeeNotFoundError(AppException):
    def __init__(self):
        super().__init__(
            message="Employee not found or inactive",
            status_code=404
        )


class EmployeeHasUnfinishedTasksError(AppException):
    def __init__(self, task_count: int, project_scoped: bool = False) -> None:
        task_label = "task" if task_count == 1 else "tasks"
        project_scope = " in this project" if project_scoped else ""
        super().__init__(
            (
                "Cannot remove this employee. They have "
                f"{task_count} unfinished {task_label}{project_scope}. "
                "Complete or reassign them first."
            ),
            status_code=400,
        )


class InvalidEmployeeUpdateError(AppException):
    def __init__(self):
        super().__init__(
            message="Employee fields cannot be null",
            status_code=422
        )