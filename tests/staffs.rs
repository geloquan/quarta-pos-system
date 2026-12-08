use app::models::{Role, Staff, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn staff_profiles_can_be_created_without_accounts_and_linked_later(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    name: "Admin User",
    employee_id: "ADMIN-001",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/staffs")
    .acting_as(&admin)
    .json(json!({
      "name": "Unlinked Staff",
      "create_account": false,
    }))
    .await
    .assert_created()
    .assert_json_path("user_id", json!(null));

  let staff = Staff::query()
    .filter(Staff::name.eq("Unlinked Staff"))
    .first_or_fail()
    .await?;

  app
    .patch(format!("/api/staffs/{}", staff.id))
    .acting_as(&admin)
    .json(json!({
      "name": "Linked Staff",
      "create_account": true,
    }))
    .await
    .assert_ok()
    .assert_json_path("name", "Linked Staff");

  let account = User::query()
    .filter(User::employee_id.eq("0000"))
    .first_or_fail()
    .await?;
  let updated_staff = Staff::find_or_fail(staff.id).await?;

  assert_eq!(account.role, Role::Staff);
  assert_eq!(updated_staff.user_id, Some(account.id));
  assert_eq!(updated_staff.name, "Linked Staff");

  app
    .post("/api/staffs")
    .acting_as(&admin)
    .json(json!({
      "name": "Accounted Staff",
      "create_account": true,
    }))
    .await
    .assert_created()
    .assert_json_path("name", "Accounted Staff");

  let created_account = User::query()
    .filter(User::employee_id.eq("0001"))
    .first_or_fail()
    .await?;
  let created_staff = Staff::query()
    .filter(Staff::name.eq("Accounted Staff"))
    .first_or_fail()
    .await?;

  assert_eq!(created_account.role, Role::Staff);
  assert_eq!(created_staff.user_id, Some(created_account.id));

  Ok(())
}

#[laravel::test]
async fn creating_a_staff_user_can_also_create_its_profile(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "ADMIN-002",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/users")
    .acting_as(&admin)
    .json(json!({
      "name": "Profiled Staff",
      "role": "staff",
      "create_staff_profile": true,
    }))
    .await
    .assert_created()
    .assert_json_path("employee_id", "0000");

  let account = User::query()
    .filter(User::employee_id.eq("0000"))
    .first_or_fail()
    .await?;

  app
    .assert_database_has(
      "staffs",
      json!({
        "name": "Profiled Staff",
        "user_id": account.id,
        "created_by": admin.id,
      }),
    )
    .await;

  app
    .post("/api/users")
    .acting_as(&admin)
    .json(json!({
      "name": "Manager",
      "role": "manager",
      "create_staff_profile": true,
    }))
    .await
    .assert_unprocessable();

  app.assert_database_count("staffs", 1).await;

  Ok(())
}

#[laravel::test]
async fn linked_staff_accounts_cannot_be_requested_again_and_non_admins_cannot_manage_staff(
  app: Application,
) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "ADMIN-003",
    role: Role::Admin,
  })
  .await?;
  let account = create!(User::factory() {
    employee_id: "STAFF-001",
    role: Role::Staff,
  })
  .await?;
  let staff = create!(Staff {
    name: "Existing Staff",
    user: &account,
    creator: &admin,
    updater: &admin,
  })
  .await?;

  app
    .patch(format!("/api/staffs/{}", staff.id))
    .acting_as(&admin)
    .json(json!({
      "name": "Changed Name",
      "create_account": false,
    }))
    .await
    .assert_unprocessable();

  app
    .patch(format!("/api/staffs/{}", staff.id))
    .acting_as(&admin)
    .json(json!({"name": "Changed Name"}))
    .await
    .assert_ok();

  let manager = create!(User::factory() {
    employee_id: "MANAGER-001",
    role: Role::Manager,
  })
  .await?;

  app
    .post("/api/staffs")
    .acting_as(&manager)
    .json(json!({"name": "Unauthorized Staff"}))
    .await
    .assert_forbidden();
  app
    .patch(format!("/api/staffs/{}", staff.id))
    .acting_as(&manager)
    .json(json!({"name": "Unauthorized Change"}))
    .await
    .assert_forbidden();
  app
    .delete(format!("/api/staffs/{}", staff.id))
    .acting_as(&manager)
    .json(json!({}))
    .await
    .assert_forbidden();
  app.get("/bo/staffs").acting_as(&manager).await.assert_forbidden();

  app
    .get("/bo/staffs")
    .acting_as(&admin)
    .await
    .assert_inertia()
    .component("Staff/Index");

  Ok(())
}

#[laravel::test]
async fn deleting_staff_soft_deletes_it_and_can_also_delete_its_user(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "ADMIN-004",
    role: Role::Admin,
  })
  .await?;
  let account = create!(User::factory() {
    employee_id: "STAFF-002",
    role: Role::Staff,
  })
  .await?;
  let staff = create!(Staff {
    name: "Keep Account Staff",
    user: &account,
    creator: &admin,
    updater: &admin,
  })
  .await?;

  app
    .delete(format!("/api/staffs/{}", staff.id))
    .acting_as(&admin)
    .json(json!({"delete_associated_user": false}))
    .await
    .assert_ok();

  assert!(Staff::find_or_fail(staff.id).await?.deleted_at.is_some());
  assert!(User::find_or_fail(account.id).await?.deleted_at.is_none());

  let account_to_delete = create!(User::factory() {
    employee_id: "STAFF-003",
    role: Role::Staff,
  })
  .await?;
  let staff_to_delete = create!(Staff {
    name: "Delete Linked Account Staff",
    user: &account_to_delete,
    creator: &admin,
    updater: &admin,
  })
  .await?;

  app
    .delete(format!("/api/staffs/{}", staff_to_delete.id))
    .acting_as(&admin)
    .json(json!({"delete_associated_user": true}))
    .await
    .assert_ok();

  assert!(Staff::find_or_fail(staff_to_delete.id).await?.deleted_at.is_some());
  assert!(User::find_or_fail(account_to_delete.id).await?.deleted_at.is_some());
  app
    .get("/api/staffs")
    .acting_as(&admin)
    .await
    .assert_json_path("total", 0);

  Ok(())
}
