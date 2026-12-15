from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.exc import IntegrityError

from app.exceptions.employee_exception import (
    EmployeeHasUnfinishedTasksError,
    EmployeeNotFoundError,
)
from app.exceptions.project_allotment_exception import (
    AllotmentConflictError,
    AllotmentNotFoundError,
    InvalidAllotmentEmployeeError,
    ProjectAllotmentNotFoundError,
)
from app.schemas.project_allotment import AllotmentCreate
from app.services.project_allotment_service import ProjectAllotmentService


@pytest.fixture
def svc():
    repo, employee_repo, task_repo, db = AsyncMock(), AsyncMock(), AsyncMock(), AsyncMock()
    return (
        ProjectAllotmentService(repo, employee_repo, task_repo, db),
        repo,
        employee_repo,
        db,
    )


@pytest.fixture
def employee():
    return SimpleNamespace(employee_id=101, full_name="Ravi Kumar", is_active=True, role="employee")


@pytest.fixture
def project_lead():
    return SimpleNamespace(employee_id=202, is_active=True, role="team_lead")


@pytest.fixture
def membership(employee):
    return SimpleNamespace(allotment_id=1, project_id=1010, employee_id=101,
                           is_active=True, employee=employee)


async def test_add_employee_commits(svc, project_lead, employee, membership):
    service, repo, employee_repo, db = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    employee_repo.get_employee_by_id.return_value = employee
    repo.get_membership.return_value = None
    repo.add_member.return_value = membership

    result = await service.add_employee(1010, AllotmentCreate(employee_id=101), project_lead)

    assert result.employee_id == 101
    assert result.employee_name == "Ravi Kumar"
    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once_with(membership)


async def test_add_employee_project_not_found(svc, project_lead):
    service, repo, _, _ = svc
    repo.get_project_with_members.return_value = None

    with pytest.raises(ProjectAllotmentNotFoundError):
        await service.add_employee(999, AllotmentCreate(employee_id=101), project_lead)


async def test_add_inactive_employee_rejected(svc, project_lead):
    service, repo, employee_repo, _ = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    employee_repo.get_employee_by_id.return_value = SimpleNamespace(is_active=False, role="employee")

    with pytest.raises(InvalidAllotmentEmployeeError):
        await service.add_employee(1010, AllotmentCreate(employee_id=101), project_lead)


async def test_add_duplicate_membership(svc, project_lead, employee, membership):
    service, repo, employee_repo, _ = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    employee_repo.get_employee_by_id.return_value = employee
    repo.get_membership.return_value = membership

    with pytest.raises(AllotmentConflictError):
        await service.add_employee(1010, AllotmentCreate(employee_id=101), project_lead)

async def test_add_reactivates_inactive_membership(svc, project_lead, employee, membership):
    service, repo, employee_repo, db = svc
    membership.is_active = False
    membership.remark_on_remove = "Previous lead assignment"
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    employee_repo.get_employee_by_id.return_value = employee
    repo.get_membership.return_value = membership

    await service.add_employee(1010, AllotmentCreate(employee_id=101), project_lead)

    assert membership.is_active is True
    assert membership.remark_on_remove is None
    repo.add_member.assert_not_awaited()
    db.commit.assert_awaited_once()


async def test_add_database_error_rolls_back(svc, project_lead, employee):
    service, repo, employee_repo, db = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    employee_repo.get_employee_by_id.return_value = employee
    repo.get_membership.return_value = None
    repo.add_member.side_effect = IntegrityError("x", {}, Exception())

    with pytest.raises(IntegrityError):
        await service.add_employee(1010, AllotmentCreate(employee_id=101), project_lead)

    db.rollback.assert_awaited_once()


async def test_list_members_excludes_inactive(svc, membership):
    service, repo, _, _ = svc
    inactive = SimpleNamespace(is_active=False)
    repo.get_project_with_members.return_value = SimpleNamespace(allotments=[membership, inactive])

    result = await service.list_members(1010)

    assert result.total == 1
    assert result.members[0].employee_id == 101


async def test_list_members_project_not_found(svc):
    service, repo, _, _ = svc
    repo.get_project_with_members.return_value = None

    with pytest.raises(ProjectAllotmentNotFoundError):
        await service.list_members(999)


async def test_remove_employee_commits(svc, project_lead, membership):
    service, repo, _, db = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    repo.get_membership.return_value = membership
    service.task_repository.count_unfinished_tasks.return_value = 0

    result = await service.remove_employee(1010, 101, project_lead)

    assert result["employee_id"] == 101
    service.task_repository.count_unfinished_tasks.assert_awaited_once_with(101, 1010)
    repo.remove_member.assert_awaited_once_with(membership)
    db.commit.assert_awaited_once()


async def test_remove_employee_with_unfinished_tasks_is_blocked(svc, project_lead, membership):
    service, repo, _, db = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    repo.get_membership.return_value = membership
    service.task_repository.count_unfinished_tasks.return_value = 2

    with pytest.raises(EmployeeHasUnfinishedTasksError) as error:
        await service.remove_employee(1010, 101, project_lead)

    assert error.value.status_code == 400
    assert error.value.message == (
        "Cannot remove this employee. They have 2 unfinished tasks in this project. "
        "Complete or reassign them first."
    )
    repo.remove_member.assert_not_awaited()
    db.commit.assert_not_awaited()


async def test_remove_project_lead_rejected(svc, project_lead):
    service, repo, _, db = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)

    with pytest.raises(AllotmentConflictError):
        await service.remove_employee(1010, project_lead.employee_id, project_lead)

    db.commit.assert_not_awaited()


async def test_remove_membership_not_found(svc, project_lead):
    service, repo, _, _ = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    repo.get_membership.return_value = None

    with pytest.raises(AllotmentNotFoundError):
        await service.remove_employee(1010, 101, project_lead)


async def test_remove_failure_rolls_back(svc, project_lead, membership):
    service, repo, _, db = svc
    repo.get_project_with_members.return_value = SimpleNamespace(lead_id=project_lead.employee_id)
    repo.get_membership.return_value = membership
    service.task_repository.count_unfinished_tasks.return_value = 0
    repo.remove_member.side_effect = RuntimeError("database error")

    with pytest.raises(RuntimeError):
        await service.remove_employee(1010, 101, project_lead)

    db.rollback.assert_awaited_once()


async def test_get_employee_allotments(svc, employee, membership):
    service, repo, employee_repo, _ = svc
    employee_repo.get_employee_by_id.return_value = employee
    repo.get_employee_allotments.return_value = [membership]

    result = await service.get_employee_allotments(101)

    assert len(result) == 1
    assert result[0].project_id == 1010


async def test_get_allotments_employee_not_found(svc):
    service, _, employee_repo, _ = svc
    employee_repo.get_employee_by_id.return_value = None

    with pytest.raises(EmployeeNotFoundError):
        await service.get_employee_allotments(999)
