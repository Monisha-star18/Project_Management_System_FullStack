from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.exc import IntegrityError

from app.exceptions.employee_exception import (
    EmployeeAlreadyExistsError,
    EmployeeHasUnfinishedTasksError,
    EmployeeNotFoundError,
    InvalidEmployeeUpdateError,
)
from app.schemas.employee import EmployeeCreate, EmployeeUpdate
from app.services.employee_service import EmployeeService

VALID_EMPLOYEE = dict(
    full_name="Ravi Kumar", email="ravi@test.com", phone="9876543210",
    department="IT", password="Passw0rd@1",
    joining_date=(date.today() - timedelta(days=1)).isoformat(),
)


@pytest.fixture
def svc():
    repo, task_repo, db = AsyncMock(), AsyncMock(), AsyncMock()
    return EmployeeService(repo, task_repo, db), repo, db


async def test_create_employee_commits(svc):
    service, repo, db = svc
    
    repo.create_new_employee.return_value = SimpleNamespace(employee_id=101)

    result = await service.create_employee(
        EmployeeCreate(**VALID_EMPLOYEE)
        )
    
    assert result.employee_id == 101

    db.commit.assert_awaited_once()


async def test_create_duplicate_employee_rolls_back(svc):
    service, repo, db = svc
    
    repo.create_new_employee.side_effect = IntegrityError("x", {}, Exception())

    with pytest.raises(EmployeeAlreadyExistsError):
        await service.create_employee(EmployeeCreate(**VALID_EMPLOYEE))

    db.rollback.assert_awaited_once()


async def test_get_employee_not_found(svc):
    service, repo, _ = svc
   
    repo.get_employee_by_id.return_value = None
   
    with pytest.raises(EmployeeNotFoundError):
        await service.get_employee_by_id(999)


async def test_update_with_null_value_rejected(svc):
    
    service, repo, _ = svc
    
    repo.get_employee_by_id.return_value = SimpleNamespace()
    with pytest.raises(InvalidEmployeeUpdateError):
        await service.update_employee(101, EmployeeUpdate(full_name=None))


async def test_pagination_page_count(svc):
    
    service, repo, _ = svc
    
    repo.get_all_employees.return_value = ([], 25)
    assert (await service.get_all_employees(page=1, size=10))["pages"] == 3


async def test_delete_employee(svc):
   
    service, repo, db = svc
   
    repo.get_employee_by_id.return_value = SimpleNamespace()
    service.task_repository.count_unfinished_tasks.return_value = 0
   
    result = await service.delete_employee(101)
   
    assert result["employee_id"] == 101
   
    repo.soft_delete_employee.assert_awaited_once()
    db.commit.assert_awaited_once()


async def test_delete_employee_with_unfinished_tasks_is_blocked(svc):
    service, repo, db = svc
    repo.get_employee_by_id.return_value = SimpleNamespace()
    service.task_repository.count_unfinished_tasks.return_value = 2

    with pytest.raises(EmployeeHasUnfinishedTasksError) as error:
        await service.delete_employee(101)

    assert error.value.status_code == 400
    assert error.value.message == (
        "Cannot remove this employee. They have 2 unfinished tasks. "
        "Complete or reassign them first."
    )
    repo.soft_delete_employee.assert_not_awaited()
    db.commit.assert_not_awaited()
