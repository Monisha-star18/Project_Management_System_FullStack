
from app.exceptions.base_exception import AppException


class ProjectNotFoundError(AppException):
    def __init__(self) -> None:
        super().__init__(
            message="Project not found",
            status_code=404,
        )


class ProjectAlreadyExistsError(AppException):
    def __init__(self) -> None:
        super().__init__(
            message="Project name already exists",
            status_code=409,
        )


class InvalidProjectLeadError(AppException):
    def __init__(self) -> None:
        super().__init__(
            message="Project lead must be an active team lead",
            status_code=422,
        )


class InvalidProjectDateError(AppException):
    def __init__(self) -> None:
        super().__init__(
            message="Expected end date is before the start date.",
            status_code=400,
        )

class ProjectAccessDeniedError(AppException):
    def __init__(self):
        super().__init__(
            message="This team lead does not have permission to access this project's details",
            status_code=403,
        )