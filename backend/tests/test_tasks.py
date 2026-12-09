
from app.models.task import Task, TaskStatus, TaskPriority
from app.models.project_member import ProjectMember, ProjectRole
from app.models.activity_log import ActivityLog
from app.models.notification import Notification
from sqlalchemy.exc import SQLAlchemyError

def register_and_login(client, email):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "TestPassword123!",
            "first_name": "Test",
            "last_name": "User",
        },
    )
    assert response.status_code == 201

    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": email,
            "password": "TestPassword123!",
        },
    )
    assert response.status_code == 200

    return response.json()["access_token"]


def create_project(client, token):
    response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "Task Test Project"},
    )

    assert response.status_code == 201
    return response.json()["id"]


def create_task(client, token, project_id, title="Test Task"):
    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": title},
    )

    assert response.status_code == 201
    return response.json()


def test_user_can_create_task(client):
    token = register_and_login(client, "taskcreate@example.com")
    project_id = create_project(client, token)

    task = create_task(client, token, project_id)

    assert task["title"] == "Test Task"
    assert task["status"] == "TODO"
    assert task["priority"] == "MEDIUM"
    assert task["creator_id"] is not None


def test_user_can_list_project_tasks(client):
    token = register_and_login(client, "tasklist@example.com")
    project_id = create_project(client, token)

    create_task(client, token, project_id, "Task One")
    create_task(client, token, project_id, "Task Two")

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    data = response.json()

    assert len(data["items"]) == 2
    assert data["total"] == 2
    assert data["page"] == 1
    assert data["limit"] == 10
    assert data["total_pages"] == 1


def test_user_can_filter_tasks_by_status(client):
    token = register_and_login(client, "taskfilter@example.com")
    project_id = create_project(client, token)

    task = create_task(client, token, project_id)

    client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"status": "DONE"},
    )

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/?status_filter=DONE",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    data = response.json()

    assert len(data["items"]) == 1
    assert data["items"][0]["status"] == "DONE"
    assert data["total"] == 1

def test_user_can_paginate_tasks(client):
    token = register_and_login(client, "taskpagination@example.com")
    project_id = create_project(client, token)

    for number in range(1, 6):
        create_task(client, token, project_id, f"Task {number}")

    headers = {"Authorization": f"Bearer {token}"}

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/?page=1&limit=2",
        headers=headers,
    )

    assert response.status_code == 200

    data = response.json()

    assert len(data["items"]) == 2
    assert data["total"] == 5
    assert data["page"] == 1
    assert data["limit"] == 2
    assert data["total_pages"] == 3

    second_page = client.get(
        f"/api/v1/projects/{project_id}/tasks/?page=2&limit=2",
        headers=headers,
    )

    assert second_page.status_code == 200
    assert len(second_page.json()["items"]) == 2
    assert second_page.json()["page"] == 2
    
def test_user_can_search_tasks_by_title(client):
    token = register_and_login(client, "tasksearchtitle@example.com")
    project_id = create_project(client, token)

    create_task(client, token, project_id, "Build authentication API")
    create_task(client, token, project_id, "Create dashboard")

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/?search=authentication",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total"] == 1
    assert data["items"][0]["title"] == "Build authentication API"

def test_user_can_search_tasks_by_description(client):
    token = register_and_login(client, "tasksearchdesc@example.com")
    project_id = create_project(client, token)

    client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "Backend task",
            "description": "Implement JWT authentication",
        },
    )

    create_task(client, token, project_id, "Frontend task")

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/?search=JWT",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total"] == 1
    assert data["items"][0]["title"] == "Backend task"
    
def test_user_can_filter_tasks_by_priority(client):
    token = register_and_login(client, "taskpriorityfilter@example.com")
    project_id = create_project(client, token)

    client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Urgent task", "priority": "URGENT"},
    )

    create_task(client, token, project_id, "Normal task")

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/?priority_filter=URGENT",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["total"] == 1
    assert data["items"][0]["priority"] == "URGENT"
    
def test_user_can_sort_tasks_by_title(client):
    token = register_and_login(client, "tasksort@example.com")
    project_id = create_project(client, token)

    create_task(client, token, project_id, "Charlie")
    create_task(client, token, project_id, "Alpha")
    create_task(client, token, project_id, "Bravo")

    headers = {"Authorization": f"Bearer {token}"}

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/?sort_by=title&sort_order=asc",
        headers=headers,
    )

    assert response.status_code == 200

    titles = [
        task["title"] for task in response.json()["items"]
    ]

    assert titles == ["Alpha", "Bravo", "Charlie"]

    response_desc = client.get(
        f"/api/v1/projects/{project_id}/tasks/?sort_by=title&sort_order=desc",
        headers=headers,
    )

    assert response_desc.status_code == 200

    titles_desc = [
        task["title"] for task in response_desc.json()["items"]
    ]

    assert titles_desc == ["Charlie", "Bravo", "Alpha"]

def test_task_list_rejects_invalid_query_parameters(client):
    token = register_and_login(client, "taskinvalidquery@example.com")
    project_id = create_project(client, token)

    headers = {"Authorization": f"Bearer {token}"}
    base_url = f"/api/v1/projects/{project_id}/tasks/"

    invalid_queries = [
        "?page=0",
        "?limit=0",
        "?limit=101",
        "?sort_by=invalid_field",
        "?sort_order=invalid",
    ]

    for query in invalid_queries:
        response = client.get(
            base_url + query,
            headers=headers,
        )

        assert response.status_code == 422

def test_task_list_returns_empty_pagination_metadata(client):
    token = register_and_login(client, "taskempty@example.com")
    project_id = create_project(client, token)

    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    data = response.json()

    assert data["items"] == []
    assert data["total"] == 0
    assert data["page"] == 1
    assert data["limit"] == 10
    assert data["total_pages"] == 0

def test_user_can_update_task(client):
    token = register_and_login(client, "taskupdate@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"priority": "URGENT"},
    )

    assert response.status_code == 200
    assert response.json()["priority"] == "URGENT"


def test_completing_task_sets_completed_at(client):
    token = register_and_login(client, "taskcomplete@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"status": "DONE"},
    )

    assert response.status_code == 200
    assert response.json()["completed_at"] is not None


def test_reopening_task_clears_completed_at(client):
    token = register_and_login(client, "taskreopen@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    headers = {"Authorization": f"Bearer {token}"}
    task_url = f"/api/v1/projects/{project_id}/tasks/{task['id']}"

    client.patch(task_url, headers=headers, json={"status": "DONE"})

    response = client.patch(
        task_url,
        headers=headers,
        json={"status": "IN_PROGRESS"},
    )

    assert response.status_code == 200
    assert response.json()["completed_at"] is None


def test_user_cannot_assign_task_to_non_member(client):
    token = register_and_login(client, "taskassignowner@example.com")
    outsider_token = register_and_login(
        client, "taskassignoutsider@example.com"
    )

    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    outsider_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {outsider_token}"},
    ).json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"assignee_id": outsider_id},
    )

    assert response.status_code == 400


def test_user_cannot_access_another_projects_task(client):
    owner_token = register_and_login(
        client, "taskprojectowner@example.com"
    )
    outsider_token = register_and_login(
        client, "taskprojectoutsider@example.com"
    )

    project_id = create_project(client, owner_token)
    task = create_task(client, owner_token, project_id)

    # The outsider creates a separate project.
    outsider_project_id = create_project(client, outsider_token)

    response = client.get(
        f"/api/v1/projects/{outsider_project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {outsider_token}"},
    )

    assert response.status_code == 404


def test_owner_can_delete_task(client):
    token = register_and_login(client, "taskdeleteowner@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    headers = {"Authorization": f"Bearer {token}"}

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers=headers,
    )

    assert response.status_code == 204

    get_response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers=headers,
    )

    assert get_response.status_code == 404


def test_member_cannot_delete_task(client, db_session):
    owner_token = register_and_login(
        client, "taskdeletememberowner@example.com"
    )
    member_token = register_and_login(
        client, "taskdeletemember@example.com"
    )

    project_id = create_project(client, owner_token)
    task = create_task(client, owner_token, project_id)

    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    response = client.delete(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {member_token}"},
    )

    assert response.status_code == 403


def test_task_creation_generates_activity_log(client, db_session):
    token = register_and_login(client, "taskactivity@example.com")
    project_id = create_project(client, token)

    task = create_task(client, token, project_id)

    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_CREATED",
    ).first()

    assert activity is not None
    assert activity.project_id == project_id
    assert activity.description == f'Created task "{task["title"]}"'

    # An unassigned task should not generate a notification.
    notification_count = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
    ).count()

    assert notification_count == 0


def test_task_assignment_generates_notification(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "tasknotifyowner@example.com"
    )
    member_token = register_and_login(
        client, "tasknotifymember@example.com"
    )

    project_id = create_project(client, owner_token)

    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    owner_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {owner_token}"},
    ).json()["id"]

    # Add the second user to the project.
    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "title": "Build login API",
            "priority": "HIGH",
            "assignee_id": member_id,
        },
    )

    assert response.status_code == 201
    task = response.json()

    # Verify activity creation.
    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_CREATED",
    ).first()

    assert activity is not None
    assert activity.user_id == owner_id

    # Verify notification creation for the assigned member.
    notification = db_session.query(Notification).filter(
        Notification.user_id == member_id,
        Notification.task_id == task["id"],
        Notification.notification_type == "TASK_ASSIGNED",
    ).first()

    assert notification is not None
    assert notification.actor_id == owner_id
    assert notification.is_read is False
    assert "Build login API" in notification.message


def test_assigning_task_to_self_does_not_generate_notification(
    client,
    db_session,
):
    token = register_and_login(
        client, "taskselfassign@example.com"
    )
    project_id = create_project(client, token)

    user_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {token}"},
    ).json()["id"]

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "My own task",
            "assignee_id": user_id,
        },
    )

    assert response.status_code == 201
    task = response.json()

    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_CREATED",
    ).first()

    assert activity is not None

    notification_count = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
    ).count()

    assert notification_count == 0


def test_status_change_creates_activity_and_notifications(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "statusowner@example.com"
    )
    member_token = register_and_login(
        client, "statusmember@example.com"
    )

    project_id = create_project(client, owner_token)

    owner_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {owner_token}"},
    ).json()["id"]

    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    task = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "title": "Status test task",
            "assignee_id": member_id,
        },
    ).json()

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"status": "IN_PROGRESS"},
    )

    assert response.status_code == 200

    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_STATUS_CHANGED",
    ).first()

    assert activity is not None
    assert activity.details["old_status"] == "TODO"
    assert activity.details["new_status"] == "IN_PROGRESS"

    notifications = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
        Notification.notification_type == "TASK_STATUS_CHANGED",
    ).all()

    assert len(notifications) == 1
    assert notifications[0].user_id == member_id
    assert notifications[0].actor_id == owner_id


def test_priority_change_creates_activity_and_notification(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "priorityowner@example.com"
    )
    member_token = register_and_login(
        client, "prioritymember@example.com"
    )

    project_id = create_project(client, owner_token)

    owner_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {owner_token}"},
    ).json()["id"]

    member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    task = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "title": "Priority test task",
            "assignee_id": member_id,
        },
    ).json()

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"priority": "URGENT"},
    )

    assert response.status_code == 200

    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_PRIORITY_CHANGED",
    ).first()

    assert activity is not None
    assert activity.details["old_priority"] == "MEDIUM"
    assert activity.details["new_priority"] == "URGENT"

    notification = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
        Notification.notification_type == "TASK_PRIORITY_CHANGED",
    ).first()

    assert notification is not None
    assert notification.user_id == member_id
    assert notification.actor_id == owner_id


def test_reassignment_creates_activity_and_notifies_new_assignee(
    client,
    db_session,
):
    owner_token = register_and_login(
        client, "reassignowner@example.com"
    )
    old_member_token = register_and_login(
        client, "reassignold@example.com"
    )
    new_member_token = register_and_login(
        client, "reassignnew@example.com"
    )

    project_id = create_project(client, owner_token)

    old_member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {old_member_token}"},
    ).json()["id"]

    new_member_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {new_member_token}"},
    ).json()["id"]

    for member_id in [old_member_id, new_member_id]:
        db_session.add(
            ProjectMember(
                project_id=project_id,
                user_id=member_id,
                role=ProjectRole.MEMBER,
            )
        )
    db_session.commit()

    task = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "title": "Reassignment test",
            "assignee_id": old_member_id,
        },
    ).json()

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"assignee_id": new_member_id},
    )

    assert response.status_code == 200

    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_ASSIGNED",
    ).first()

    assert activity is not None
    assert activity.details["old_assignee_id"] == old_member_id
    assert activity.details["new_assignee_id"] == new_member_id

    notification = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
        Notification.user_id == new_member_id,
        Notification.notification_type == "TASK_ASSIGNED",
    ).first()

    assert notification is not None


def test_title_change_creates_activity_without_notification(
    client,
    db_session,
):
    token = register_and_login(
        client, "titlechange@example.com"
    )
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Updated task title"},
    )

    assert response.status_code == 200

    activity = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_UPDATED",
    ).first()

    assert activity is not None
    assert "title" in activity.details["changed_fields"]

    notification_count = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
    ).count()

    assert notification_count == 0


def test_unchanged_status_creates_no_new_activity_or_notification(
    client,
    db_session,
):
    token = register_and_login(
        client, "unchangedstatus@example.com"
    )
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"status": "TODO"},
    )

    assert response.status_code == 200

    activity_count = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_STATUS_CHANGED",
    ).count()

    notification_count = db_session.query(Notification).filter(
        Notification.task_id == task["id"],
    ).count()

    assert activity_count == 0
    assert notification_count == 0


def test_reopening_completed_task_records_status_change(
    client,
    db_session,
):
    token = register_and_login(
        client, "reopenactivity@example.com"
    )
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    headers = {"Authorization": f"Bearer {token}"}
    task_url = (
        f"/api/v1/projects/{project_id}/tasks/{task['id']}"
    )

    client.patch(
        task_url,
        headers=headers,
        json={"status": "DONE"},
    )

    response = client.patch(
        task_url,
        headers=headers,
        json={"status": "IN_PROGRESS"},
    )

    assert response.status_code == 200
    assert response.json()["completed_at"] is None

    activities = db_session.query(ActivityLog).filter(
        ActivityLog.task_id == task["id"],
        ActivityLog.action == "TASK_STATUS_CHANGED",
    ).order_by(ActivityLog.id).all()

    assert len(activities) == 2
    assert activities[0].details["new_status"] == "DONE"
    assert activities[1].details["old_status"] == "DONE"
    assert activities[1].details["new_status"] == "IN_PROGRESS"


def test_task_title_cannot_be_set_to_null(client):
    token = register_and_login(client, "nulltitle@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": None},
    )

    assert response.status_code == 422

    get_response = client.get(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert get_response.status_code == 200
    assert get_response.json()["title"] == "Test Task"


def test_task_priority_cannot_be_set_to_null(client):
    token = register_and_login(client, "nullpriority@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"priority": None},
    )

    assert response.status_code == 422


def test_task_status_cannot_be_set_to_null(client):
    token = register_and_login(client, "nullstatus@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"status": None},
    )

    assert response.status_code == 422


def test_task_assignee_can_be_set_to_null(client):
    token = register_and_login(client, "nullassignee@example.com")
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"assignee_id": None},
    )

    assert response.status_code == 200
    assert response.json()["assignee_id"] is None

def test_task_response_includes_creator_details(client):
    token = register_and_login(
        client, "taskcreator@example.com"
    )
    project_id = create_project(client, token)

    task = create_task(client, token, project_id)

    assert task["creator_id"] is not None
    assert task["creator"]["id"] == task["creator_id"]
    assert task["creator"]["first_name"] == "Test"
    assert task["creator"]["last_name"] == "User"

    # Also verify the task-list response.
    response = client.get(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200

    listed_task = response.json()["items"][0]

    assert listed_task["creator"]["id"] == task["creator_id"]
    assert listed_task["creator"]["first_name"] == "Test"

def test_task_creation_rejects_whitespace_title(client):
    token = register_and_login(
        client, "whitespacetask@example.com"
    )
    project_id = create_project(client, token)

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "    "},
    )

    assert response.status_code == 422


def test_task_creation_trims_title(client):
    token = register_and_login(
        client, "trimtask@example.com"
    )
    project_id = create_project(client, token)

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "  Prepare report  "},
    )

    assert response.status_code == 201
    assert response.json()["title"] == "Prepare report"
def test_task_creation_rolls_back_on_database_error(
    client, db_session, monkeypatch
):
    token = register_and_login(
        client, "taskrollback@example.com"
    )
    project_id = create_project(client, token)

    def raise_database_error(**kwargs):
        raise SQLAlchemyError("Simulated database failure")

    monkeypatch.setattr(
        "app.routers.tasks.create_activity_log",
        raise_database_error,
    )

    response = client.post(
        f"/api/v1/projects/{project_id}/tasks/",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "Task that should roll back"},
    )

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not create task"

    task = (
        db_session.query(Task)
        .filter_by(title="Task that should roll back")
        .first()
    )

    assert task is None

def test_task_update_rolls_back_on_database_error(
    client, db_session, monkeypatch
):
    token = register_and_login(
        client, "taskupdaterollback@example.com"
    )
    project_id = create_project(client, token)
    task = create_task(client, token, project_id)

    def raise_database_error(**kwargs):
        raise SQLAlchemyError("Simulated database failure")

    monkeypatch.setattr(
        "app.routers.tasks.create_activity_log",
        raise_database_error,
    )

    response = client.patch(
        f"/api/v1/projects/{project_id}/tasks/{task['id']}",
        headers={"Authorization": f"Bearer {token}"},
        json={"status": "DONE"},
    )

    assert response.status_code == 500
    assert response.json()["detail"] == "Could not update task"

    db_session.expire_all()

    updated_task = (
        db_session.query(Task)
        .filter_by(id=task["id"])
        .first()
    )

    assert updated_task is not None
    assert updated_task.status == TaskStatus.TODO
    assert updated_task.completed_at is None

    activity_count = (
        db_session.query(ActivityLog)
        .filter(
            ActivityLog.task_id == task["id"],
            ActivityLog.action == "TASK_STATUS_CHANGED",
        )
        .count()
    )

    assert activity_count == 0