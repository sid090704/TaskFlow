
from app.models.project import Project
from app.models.project_member import ProjectMember, ProjectRole
from app.models.activity_log import ActivityLog
from app.models.notification import Notification

def register_and_login(client, email="projectuser@example.com"):
    """Create a test user and return their access token."""

    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "TestPassword123!",
            "first_name": "Project",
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



def test_authenticated_user_can_create_project(client, db_session):
    token = register_and_login(client)

    response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "name": "My First Project",
            "description": "A project created through the API",
        },
    )

    assert response.status_code == 201

    data = response.json()

    assert data["name"] == "My First Project"
    assert data["description"] == "A project created through the API"

    project = db_session.query(Project).filter_by(id=data["id"]).first()

    assert project is not None

    membership = (
        db_session.query(ProjectMember)
        .filter_by(project_id=project.id)
        .first()
    )

    assert membership is not None
    assert membership.user_id == project.owner_id
    assert membership.role == ProjectRole.OWNER


def test_unauthenticated_user_cannot_create_project(client):
    response = client.post(
        "/api/v1/projects/",
        json={
            "name": "Unauthorized Project",
            "description": "This should not be created",
        },
    )

    assert response.status_code in (401, 403)


def test_project_name_must_have_at_least_three_characters(client):
    token = register_and_login(client)

    response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "name": "AB",
            "description": "Invalid project name",
        },
    )

    assert response.status_code == 422



def test_user_can_list_their_projects(client):
    token = register_and_login(client)

    headers = {"Authorization": f"Bearer {token}"}

    # Create the first project
    client.post(
        "/api/v1/projects/",
        headers=headers,
        json={"name": "Project Alpha"},
    )

    # Create the second project
    client.post(
        "/api/v1/projects/",
        headers=headers,
        json={"name": "Project Beta"},
    )

    response = client.get(
        "/api/v1/projects/",
        headers=headers,
    )

    assert response.status_code == 200
    assert len(response.json()) == 2

    project_names = [project["name"] for project in response.json()]

    assert "Project Alpha" in project_names
    assert "Project Beta" in project_names


def test_user_cannot_list_projects_without_authentication(client):
    response = client.get("/api/v1/projects/")

    assert response.status_code in (401, 403)



def test_user_cannot_view_another_users_project(client):
    owner_token = register_and_login(
        client, "owner@example.com"
    )

    outsider_token = register_and_login(
        client, "outsider@example.com"
    )

    # Owner creates a project
    create_response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"name": "Private Project"},
    )

    project_id = create_response.json()["id"]

    # Another user tries to view it
    response = client.get(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": f"Bearer {outsider_token}"},
    )

    assert response.status_code == 404


def test_user_cannot_update_another_users_project(client):
    owner_token = register_and_login(
        client, "owner2@example.com"
    )

    outsider_token = register_and_login(
        client, "outsider2@example.com"
    )

    create_response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"name": "Owner Project"},
    )

    project_id = create_response.json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": f"Bearer {outsider_token}"},
        json={"name": "Hacked Project"},
    )

    assert response.status_code == 404



def test_member_cannot_update_project(client, db_session):
    owner_token = register_and_login(
        client, "roleowner@example.com"
    )

    member_token = register_and_login(
        client, "rolemember@example.com"
    )

    # Owner creates a project
    create_response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"name": "Team Project"},
    )

    project_id = create_response.json()["id"]

    # Add the second user as a MEMBER
    member_user_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()["id"]

    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=member_user_id,
            role=ProjectRole.MEMBER,
        )
    )
    db_session.commit()

    # Member attempts to update the project
    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": f"Bearer {member_token}"},
        json={"name": "Unauthorized Update"},
    )

    assert response.status_code == 403



def test_manager_cannot_delete_project(client, db_session):
    owner_token = register_and_login(
        client, "deleteowner@example.com"
    )

    manager_token = register_and_login(
        client, "deletemanager@example.com"
    )

    # Owner creates a project
    create_response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"name": "Manager Test Project"},
    )

    project_id = create_response.json()["id"]

    # Get manager's user ID
    manager_user_id = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {manager_token}"},
    ).json()["id"]

    # Add manager membership
    db_session.add(
        ProjectMember(
            project_id=project_id,
            user_id=manager_user_id,
            role=ProjectRole.MANAGER,
        )
    )
    db_session.commit()

    # Manager attempts to delete project
    response = client.delete(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": f"Bearer {manager_token}"},
    )

    assert response.status_code == 403



def test_owner_can_update_project(client):
    token = register_and_login(client, "updateowner@example.com")

    headers = {"Authorization": f"Bearer {token}"}

    create_response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={
            "name": "Original Project",
            "description": "Original description",
        },
    )

    project_id = create_response.json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=headers,
        json={"name": "Updated Project"},
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Updated Project"

    # Description must remain unchanged.
    assert response.json()["description"] == "Original description"



def test_deleting_project_also_deletes_memberships(client, db_session):
    token = register_and_login(
        client, "deletecascade@example.com"
    )

    headers = {"Authorization": f"Bearer {token}"}

    create_response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={"name": "Project To Delete"},
    )

    project_id = create_response.json()["id"]

    # Verify membership exists before deletion.
    membership = db_session.query(ProjectMember).filter_by(
        project_id=project_id
    ).first()

    assert membership is not None

    response = client.delete(
        f"/api/v1/projects/{project_id}",
        headers=headers,
    )

    assert response.status_code == 204

    # Verify membership was also deleted.
    membership = db_session.query(ProjectMember).filter_by(
        project_id=project_id
    ).first()

    assert membership is None



def test_creating_project_generates_activity_log(client, db_session):
    token = register_and_login(client, "activitycreate@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={
            "name": "Activity Test Project",
            "description": "Testing project activity logging",
        },
    )

    assert response.status_code == 201
    project_id = response.json()["id"]

    activity = (
        db_session.query(ActivityLog)
        .filter_by(
            project_id=project_id,
            action="PROJECT_CREATED",
        )
        .first()
    )

    assert activity is not None
    assert activity.description == 'Created project "Activity Test Project"'
    assert activity.user_id is not None
    assert activity.details["project_name"] == "Activity Test Project"
    assert activity.details["description"] == "Testing project activity logging"


def test_updating_project_generates_activity_log_with_changes(
    client, db_session
):
    token = register_and_login(client, "activityupdate@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    create_response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={
            "name": "Original Project",
            "description": "Original description",
        },
    )

    project_id = create_response.json()["id"]

    update_response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=headers,
        json={
            "name": "Updated Project",
        },
    )

    assert update_response.status_code == 200

    activity = (
        db_session.query(ActivityLog)
        .filter_by(
            project_id=project_id,
            action="PROJECT_UPDATED",
        )
        .first()
    )

    assert activity is not None
    assert activity.details["changes"]["name"]["old"] == "Original Project"
    assert activity.details["changes"]["name"]["new"] == "Updated Project"


def test_updating_project_without_changes_does_not_generate_activity_log(
    client, db_session
):
    token = register_and_login(client, "activitynochange@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    create_response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={
            "name": "Unchanged Project",
            "description": "Same description",
        },
    )

    project_id = create_response.json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=headers,
        json={
            "name": "Unchanged Project",
        },
    )

    assert response.status_code == 200

    update_logs = (
        db_session.query(ActivityLog)
        .filter_by(
            project_id=project_id,
            action="PROJECT_UPDATED",
        )
        .all()
    )

    assert len(update_logs) == 0


def test_unauthorized_project_update_does_not_generate_activity_log(
    client, db_session
):
    owner_token = register_and_login(
        client, "activityowner@example.com"
    )
    outsider_token = register_and_login(
        client, "activityoutsider@example.com"
    )

    create_response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"name": "Protected Project"},
    )

    project_id = create_response.json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers={"Authorization": f"Bearer {outsider_token}"},
        json={"name": "Unauthorized Change"},
    )

    assert response.status_code == 404

    update_logs = (
        db_session.query(ActivityLog)
        .filter_by(
            project_id=project_id,
            action="PROJECT_UPDATED",
        )
        .all()
    )

    assert len(update_logs) == 0


def test_owner_can_add_project_member(client):
    owner_token = register_and_login(client, "memberowner@example.com")
    member_token = register_and_login(client, "newmember@example.com")

    headers = {"Authorization": f"Bearer {owner_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={"name": "Membership Project"},
    ).json()

    member = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {member_token}"},
    ).json()

    response = client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=headers,
        json={"email": member["email"], "role": "MEMBER"},
    )

    assert response.status_code == 201
    assert response.json()["user_id"] == member["id"]
    assert response.json()["role"] == "MEMBER"


def test_project_member_can_list_members(client):
    owner_token = register_and_login(client, "listowner@example.com")
    member_token = register_and_login(client, "listmember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "List Members Project"},
    ).json()

    member = client.get(
        "/api/v1/users/me",
        headers=member_headers,
    ).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"]},
    )

    response = client.get(
        f"/api/v1/projects/{project['id']}/members",
        headers=member_headers,
    )

    assert response.status_code == 200
    assert len(response.json()) == 2
    assert {item["role"] for item in response.json()} == {"OWNER", "MEMBER"}


def test_cannot_add_unregistered_user_to_project(client):
    token = register_and_login(client, "unknownmemberowner@example.com")

    project = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "Unknown User Project"},
    ).json()

    response = client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers={"Authorization": f"Bearer {token}"},
        json={"email": "unknown@example.com"},
    )

    assert response.status_code == 404


def test_cannot_add_duplicate_project_member(client):
    owner_token = register_and_login(client, "duplicateowner@example.com")
    member_token = register_and_login(client, "duplicatemember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Duplicate Member Project"},
    ).json()

    member = client.get("/api/v1/users/me", headers=member_headers).json()

    url = f"/api/v1/projects/{project['id']}/members"

    first_response = client.post(
        url,
        headers=owner_headers,
        json={"email": member["email"]},
    )

    second_response = client.post(
        url,
        headers=owner_headers,
        json={"email": member["email"]},
    )

    assert first_response.status_code == 201
    assert second_response.status_code == 409


def test_manager_cannot_add_another_manager(client, db_session):
    owner_token = register_and_login(client, "manageraddowner@example.com")
    manager_token = register_and_login(client, "manageraddmanager@example.com")
    new_manager_token = register_and_login(
        client, "manageraddnew@example.com"
    )

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    manager_headers = {"Authorization": f"Bearer {manager_token}"}
    new_manager_headers = {"Authorization": f"Bearer {new_manager_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Manager Permissions Project"},
    ).json()

    manager = client.get(
        "/api/v1/users/me",
        headers=manager_headers,
    ).json()

    new_manager = client.get(
        "/api/v1/users/me",
        headers=new_manager_headers,
    ).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": manager["email"], "role": "MANAGER"},
    )

    response = client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=manager_headers,
        json={"email": new_manager["email"], "role": "MANAGER"},
    )

    assert response.status_code == 403


def test_owner_can_change_member_role(client):
    owner_token = register_and_login(client, "rolechangeowner@example.com")
    member_token = register_and_login(client, "rolechangemember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Role Change Project"},
    ).json()

    member = client.get("/api/v1/users/me", headers=member_headers).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"]},
    )

    response = client.patch(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=owner_headers,
        json={"role": "MANAGER"},
    )

    assert response.status_code == 200
    assert response.json()["role"] == "MANAGER"


def test_manager_cannot_change_member_role(client):
    owner_token = register_and_login(client, "rolepermissionowner@example.com")
    manager_token = register_and_login(
        client, "rolepermissionmanager@example.com"
    )
    member_token = register_and_login(
        client, "rolepermissionmember@example.com"
    )

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    manager_headers = {"Authorization": f"Bearer {manager_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Role Permission Project"},
    ).json()

    manager = client.get("/api/v1/users/me", headers=manager_headers).json()
    member = client.get("/api/v1/users/me", headers=member_headers).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": manager["email"], "role": "MANAGER"},
    )

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"], "role": "MEMBER"},
    )

    response = client.patch(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=manager_headers,
        json={"role": "MANAGER"},
    )

    assert response.status_code == 403


def test_owner_cannot_be_removed_from_project(client):
    token = register_and_login(client, "protectowner@example.com")

    project = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "Protect Owner Project"},
    ).json()

    owner = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {token}"},
    ).json()

    response = client.delete(
        f"/api/v1/projects/{project['id']}/members/{owner['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 403


def test_owner_can_remove_project_member(client):
    owner_token = register_and_login(client, "removeowner@example.com")
    member_token = register_and_login(client, "removemember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Remove Member Project"},
    ).json()

    member = client.get("/api/v1/users/me", headers=member_headers).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"]},
    )

    response = client.delete(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=owner_headers,
    )

    assert response.status_code == 204

    members_response = client.get(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
    )

    assert members_response.status_code == 200
    assert len(members_response.json()) == 1


def test_member_management_generates_activity_logs(client, db_session):
    owner_token = register_and_login(client, "memberactivityowner@example.com")
    member_token = register_and_login(client, "memberactivityuser@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Member Activity Project"},
    ).json()

    member = client.get("/api/v1/users/me", headers=member_headers).json()

    add_response = client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"]},
    )

    assert add_response.status_code == 201

    change_response = client.patch(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=owner_headers,
        json={"role": "MANAGER"},
    )

    assert change_response.status_code == 200

    remove_response = client.delete(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=owner_headers,
    )

    assert remove_response.status_code == 204

    actions = [
        log.action
        for log in db_session.query(ActivityLog)
        .filter(ActivityLog.project_id == project["id"])
        .all()
    ]

    assert "PROJECT_MEMBER_ADDED" in actions
    assert "PROJECT_MEMBER_ROLE_CHANGED" in actions
    assert "PROJECT_MEMBER_REMOVED" in actions
    

def test_project_name_cannot_be_set_to_null(client):
    token = register_and_login(client, "nullproject@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    create_response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={"name": "Original Project"},
    )
    project_id = create_response.json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=headers,
        json={"name": None},
    )

    assert response.status_code == 422

    # Verify the original name remains unchanged.
    get_response = client.get(
        f"/api/v1/projects/{project_id}",
        headers=headers,
    )

    assert get_response.status_code == 200
    assert get_response.json()["name"] == "Original Project"


def test_project_description_can_be_set_to_null(client):
    token = register_and_login(client, "nulldescription@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    create_response = client.post(
        "/api/v1/projects/",
        headers=headers,
        json={
            "name": "Description Project",
            "description": "Original description",
        },
    )
    project_id = create_response.json()["id"]

    response = client.patch(
        f"/api/v1/projects/{project_id}",
        headers=headers,
        json={"description": None},
    )

    assert response.status_code == 200
    assert response.json()["description"] is None


def test_adding_project_member_creates_notification(client, db_session):
    owner_token = register_and_login(client, "notifyaddowner@example.com")
    member_token = register_and_login(client, "notifyaddmember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Notification Add Project"},
    ).json()

    member = client.get(
        "/api/v1/users/me",
        headers=member_headers,
    ).json()

    response = client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"], "role": "MEMBER"},
    )

    assert response.status_code == 201

    notification = (
        db_session.query(Notification)
        .filter_by(
            user_id=member["id"],
            notification_type="PROJECT_MEMBER_ADDED",
        )
        .first()
    )

    assert notification is not None
    assert notification.project_id == project["id"]
    assert notification.actor_id is not None
    assert "Notification Add Project" in notification.message
    assert "MEMBER" in notification.message


def test_changing_member_role_creates_notification(client, db_session):
    owner_token = register_and_login(client, "notifyroleowner@example.com")
    member_token = register_and_login(client, "notifyrolemember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Notification Role Project"},
    ).json()

    member = client.get(
        "/api/v1/users/me",
        headers=member_headers,
    ).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"], "role": "MEMBER"},
    )

    response = client.patch(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=owner_headers,
        json={"role": "MANAGER"},
    )

    assert response.status_code == 200

    notification = (
        db_session.query(Notification)
        .filter_by(
            user_id=member["id"],
            notification_type="PROJECT_MEMBER_ROLE_CHANGED",
        )
        .first()
    )

    assert notification is not None
    assert notification.project_id == project["id"]
    assert "MEMBER" in notification.message
    assert "MANAGER" in notification.message


def test_removing_project_member_creates_notification(client, db_session):
    owner_token = register_and_login(client, "notifyremoveowner@example.com")
    member_token = register_and_login(client, "notifyremovemember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Notification Remove Project"},
    ).json()

    member = client.get(
        "/api/v1/users/me",
        headers=member_headers,
    ).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"]},
    )

    response = client.delete(
        f"/api/v1/projects/{project['id']}/members/{member['id']}",
        headers=owner_headers,
    )

    assert response.status_code == 204

    notification = (
        db_session.query(Notification)
        .filter_by(
            user_id=member["id"],
            notification_type="PROJECT_MEMBER_REMOVED",
        )
        .first()
    )

    assert notification is not None
    assert notification.project_id == project["id"]
    assert "Notification Remove Project" in notification.message


def test_project_update_notifies_other_members_only(client, db_session):
    owner_token = register_and_login(client, "notifyupdateowner@example.com")
    member_token = register_and_login(client, "notifyupdatemember@example.com")

    owner_headers = {"Authorization": f"Bearer {owner_token}"}
    member_headers = {"Authorization": f"Bearer {member_token}"}

    project = client.post(
        "/api/v1/projects/",
        headers=owner_headers,
        json={"name": "Notification Update Project"},
    ).json()

    owner = client.get(
        "/api/v1/users/me",
        headers=owner_headers,
    ).json()

    member = client.get(
        "/api/v1/users/me",
        headers=member_headers,
    ).json()

    client.post(
        f"/api/v1/projects/{project['id']}/members",
        headers=owner_headers,
        json={"email": member["email"]},
    )

    response = client.patch(
        f"/api/v1/projects/{project['id']}",
        headers=owner_headers,
        json={"name": "Updated Notification Project"},
    )

    assert response.status_code == 200

    member_notification = (
        db_session.query(Notification)
        .filter_by(
            user_id=member["id"],
            project_id=project["id"],
            notification_type="PROJECT_UPDATED",
        )
        .first()
    )

    owner_notification = (
        db_session.query(Notification)
        .filter_by(
            user_id=owner["id"],
            project_id=project["id"],
            notification_type="PROJECT_UPDATED",
        )
        .first()
    )

    assert member_notification is not None
    assert "Updated Notification Project" in member_notification.message
    assert owner_notification is None

def test_project_creation_rejects_whitespace_name(client):
    token = register_and_login(
        client, "whitespaceproject@example.com"
    )

    response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "    "},
    )

    assert response.status_code == 422


def test_project_creation_trims_name(client):
    token = register_and_login(
        client, "trimproject@example.com"
    )

    response = client.post(
        "/api/v1/projects/",
        headers={"Authorization": f"Bearer {token}"},
        json={"name": "  My Project  "},
    )

    assert response.status_code == 201
    assert response.json()["name"] == "My Project"