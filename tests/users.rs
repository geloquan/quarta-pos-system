use app::models::{Role, Staff, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn employee_ids_are_generated_sequentially_and_remain_unchanged_on_update(
  app: Application,
) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    name: "Admin User",
    employee_id: "ADMIN-001",
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/users")
    .acting_as(&admin)
    .json(json!({
      "name": "First Employee",
      "employee_id": "MANUAL-001",
      "role": "staff",
    }))
    .await
    .assert_created()
    .assert_json_path("employee_id", "0000");

  let first_employee = User::query()
    .filter(User::employee_id.eq("0000"))
    .first_or_fail()
    .await?;

  app
    .post("/api/users")
    .acting_as(&admin)
    .json(json!({
      "name": "Second Employee",
      "role": "staff",
    }))
    .await
    .assert_created()
    .assert_json_path("employee_id", "0001");

  app
    .patch(format!("/api/users/{}", first_employee.id))
    .acting_as(&admin)
    .json(json!({
      "name": "Updated Employee",
      "employee_id": "MANUAL-002",
      "role": "staff",
    }))
    .await
    .assert_ok()
    .assert_json_path("employee_id", "0000");

  Ok(())
}

#[laravel::test]
async fn deleting_user_soft_deletes_it_and_can_also_delete_its_staff_profiles(app: Application) -> laravel::Result<()> {
  let admin = create!(User::factory() {
    employee_id: "ADMIN-DELETE",
    role: Role::Admin,
  })
  .await?;
  let user = create!(User::factory() {
    employee_id: "STAFF-DELETE-1",
    role: Role::Staff,
  })
  .await?;
  let staff = create!(Staff {
    name: "Keep Staff Profile",
    user: &user,
    creator: &admin,
    updater: &admin,
  })
  .await?;

  app
    .delete(format!("/api/users/{}", user.id))
    .acting_as(&admin)
    .json(json!({"delete_associated_staff": false}))
    .await
    .assert_ok();

  assert!(User::find_or_fail(user.id).await?.deleted_at.is_some());
  assert!(Staff::find_or_fail(staff.id).await?.deleted_at.is_none());

  let user_to_delete = create!(User::factory() {
    employee_id: "STAFF-DELETE-2",
    role: Role::Staff,
  })
  .await?;
  let staff_to_delete = create!(Staff {
    name: "Delete Linked Staff Profile",
    user: &user_to_delete,
    creator: &admin,
    updater: &admin,
  })
  .await?;

  app
    .delete(format!("/api/users/{}", user_to_delete.id))
    .acting_as(&admin)
    .json(json!({"delete_associated_staff": true}))
    .await
    .assert_ok();

  assert!(User::find_or_fail(user_to_delete.id).await?.deleted_at.is_some());
  assert!(Staff::find_or_fail(staff_to_delete.id).await?.deleted_at.is_some());
  app
    .get("/api/users")
    .acting_as(&admin)
    .await
    .assert_json_path("total", 1);

  Ok(())
}
