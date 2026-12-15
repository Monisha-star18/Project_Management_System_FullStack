
from datetime import date, timedelta

from app.models.project import ProjectDetails
from app.models.project_allotment import ProjectAllotment
from app.models.task import TaskDetails


VALID_EMPLOYEE = {
    "full_name": "Ravi Kumar",
    "email": "ravi@test.com",
    "phone": "9123456789",
    "department": "IT",
    "password": "Passw0rd@1",
    "joining_date": (date.today() - timedelta(days=1)).isoformat(),
}


# Helper to create an employee for other tests
async def create_employee(client, auth_headers):
    response = await client.post(
        "/api/employees/registration",
        json=VALID_EMPLOYEE,
        headers=auth_headers
    )
    assert response.status_code == 201
    return response.json()["employee_id"]


async def add_tasks_across_projects(test_session, employee_id, assigned_by, task_statuses):
    projects = [
        ProjectDetails(
            project_name=f"Removal test project {index}",
            lead_id=assigned_by,
            start_date=date.today(),
            expected_end_date=date.today(),
            created_by=assigned_by,
        )
        for index in range(len(task_statuses))
    ]
    test_session.add_all(projects)
    await test_session.flush()

    allotments = [
        ProjectAllotment(project_id=project.project_id, employee_id=employee_id)
        for project in projects
    ]
    test_session.add_all(allotments)
    await test_session.flush()

    tasks = [
        TaskDetails(
            allotment_id=allotment.allotment_id,
            task_title=f"Removal test task {project_index}-{task_index}",
            assigned_by=assigned_by,
            start_date=date.today(),
            due_date=date.today(),
            status=task_status,
            progress_percentage=100 if task_status == "completed" else 0,
        )
        for project_index, (allotment, statuses) in enumerate(zip(allotments, task_statuses))
        for task_index, task_status in enumerate(statuses)
    ]
    test_session.add_all(tasks)
    await test_session.commit()


# 1. CREATE EMPLOYEE - VALID
async def test_create_employee_valid(client, auth_headers):

    response = await client.post(
        "/api/employees/registration",
        json=VALID_EMPLOYEE,
        headers=auth_headers
    )

    assert response.status_code == 201
    assert response.json()["full_name"] == "Ravi Kumar"
    assert response.json()["joining_date"] == VALID_EMPLOYEE["joining_date"]


async def test_create_employee_duplicate_email_or_phone_returns_clear_conflict(
    client, auth_headers
):
    created = await client.post(
        "/api/employees/registration",
        json=VALID_EMPLOYEE,
        headers=auth_headers,
    )
    assert created.status_code == 201

    duplicate_email = await client.post(
        "/api/employees/registration",
        json={**VALID_EMPLOYEE, "phone": "9123456780"},
        headers=auth_headers,
    )
    duplicate_phone = await client.post(
        "/api/employees/registration",
        json={**VALID_EMPLOYEE, "email": "another@test.com"},
        headers=auth_headers,
    )

    for response in (duplicate_email, duplicate_phone):
        assert response.status_code == 409
        assert "email address or phone number already exists" in response.json()["message"]


# 2. CREATE EMPLOYEE - INVALID
async def test_create_employee_invalid(client, auth_headers):

    data = {**VALID_EMPLOYEE, "email": "invalid-email"}

    response = await client.post(
        "/api/employees/registration",
        json=data,
        headers=auth_headers
    )

    assert response.status_code == 422


async def test_create_employee_rejects_today_and_future_joining_dates(client, auth_headers):
    for joining_date in (
        date.today().isoformat(),
        (date.today() + timedelta(days=1)).isoformat(),
    ):
        response = await client.post(
            "/api/employees/registration",
            json={**VALID_EMPLOYEE, "joining_date": joining_date},
            headers=auth_headers,
        )

        assert response.status_code == 422
        assert any(
            item["loc"][-1] == "joining_date"
            for item in response.json()["detail"]
        )


async def test_create_employee_rejects_invalid_joining_date(client, auth_headers):
    response = await client.post(
        "/api/employees/registration",
        json={**VALID_EMPLOYEE, "joining_date": "2026-02-30"},
        headers=auth_headers,
    )

    assert response.status_code == 422


# 3. GET ALL EMPLOYEES - VALID
async def test_get_all_employees_valid(client, auth_headers):

    response = await client.get(
        "/api/employees/?page=1&size=10",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert "employees" in response.json()


# 4. GET ALL EMPLOYEES - INVALID
async def test_get_all_employees_invalid(client, auth_headers):

    response = await client.get(
        "/api/employees/?page=0",
        headers=auth_headers
    )

    assert response.status_code == 422


# 5. GET EMPLOYEE BY ID - VALID
async def test_get_employee_valid(client, auth_headers):

    employee_id = await create_employee(client, auth_headers)

    response = await client.get(
        f"/api/employees/{employee_id}",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["employee_id"] == employee_id


# 6. GET EMPLOYEE BY ID - INVALID
async def test_get_employee_invalid(client, auth_headers):

    response = await client.get(
        "/api/employees/99999",
        headers=auth_headers
    )

    assert response.status_code == 404


# 7. UPDATE EMPLOYEE - VALID
async def test_update_employee_valid(client, auth_headers):

    employee_id = await create_employee(client, auth_headers)

    response = await client.patch(
        f"/api/employees/{employee_id}",
        json={"full_name": "Ravi Updated"},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["full_name"] == "Ravi Updated"


# 8. UPDATE EMPLOYEE - INVALID
async def test_update_employee_invalid(client, auth_headers):

    employee_id = await create_employee(client, auth_headers)

    response = await client.patch(
        f"/api/employees/{employee_id}",
        json={"full_name": None},
        headers=auth_headers
    )

    assert response.status_code == 422


# 9. DELETE EMPLOYEE - VALID
async def test_delete_employee_valid(client, auth_headers):

    employee_id = await create_employee(client, auth_headers)

    response = await client.delete(
        f"/api/employees/{employee_id}",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["employee_id"] == employee_id


async def test_delete_employee_blocked_by_unfinished_tasks_across_projects(
    client, auth_headers, admin, test_session
):
    employee_id = await create_employee(client, auth_headers)
    await add_tasks_across_projects(
        test_session,
        employee_id,
        admin.employee_id,
        [["completed"], ["todo"]],
    )

    response = await client.delete(
        f"/api/employees/{employee_id}",
        headers=auth_headers,
    )

    assert response.status_code == 400
    assert response.json()["message"] == (
        "Cannot remove this employee. They have 1 unfinished task. "
        "Complete or reassign them first."
    )


async def test_delete_employee_allowed_when_all_tasks_are_completed(
    client, auth_headers, admin, test_session
):
    employee_id = await create_employee(client, auth_headers)
    await add_tasks_across_projects(
        test_session,
        employee_id,
        admin.employee_id,
        [["completed"], ["completed", "completed"]],
    )

    response = await client.delete(
        f"/api/employees/{employee_id}",
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert response.json()["employee_id"] == employee_id


# 10. DELETE EMPLOYEE - INVALID
async def test_delete_employee_invalid(client, auth_headers):

    response = await client.delete(
        "/api/employees/99999",
        headers=auth_headers
    )

    assert response.status_code == 404


async def test_restore_employee_valid(client, auth_headers):

    employee_id = await create_employee(client, auth_headers)

    delete_response = await client.delete(
        f"/api/employees/{employee_id}",
        headers=auth_headers
    )
    assert delete_response.status_code == 200

    restore_response = await client.patch(
        f"/api/employees/{employee_id}/restore",
        headers=auth_headers
    )

    assert restore_response.status_code == 200
    assert restore_response.json()["employee_id"] == employee_id

    employee_response = await client.get(
        f"/api/employees/{employee_id}",
        headers=auth_headers
    )
    assert employee_response.status_code == 200
    assert employee_response.json()["employee_id"] == employee_id


async def test_restore_employee_invalid(client, auth_headers):

    response = await client.patch(
        "/api/employees/99999/restore",
        headers=auth_headers
    )

    assert response.status_code == 404


async def test_get_inactive_employees_lists_deleted_accounts(client, auth_headers):

    employee_id = await create_employee(client, auth_headers)
    delete_response = await client.delete(
        f"/api/employees/{employee_id}",
        headers=auth_headers
    )
    assert delete_response.status_code == 200

    response = await client.get(
        "/api/employees/inactive?page=1&size=10",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert any(
        employee["employee_id"] == employee_id
        for employee in response.json()["employees"]
    )
    active_response = await client.get(
        "/api/employees/?page=1&size=100",
        headers=auth_headers
    )
    assert all(
        employee["employee_id"] != employee_id
        for employee in active_response.json()["employees"]
    )


async def test_get_inactive_employees_is_admin_only(client, lead_headers):

    response = await client.get(
        "/api/employees/inactive",
        headers=lead_headers
    )

    assert response.status_code == 403
