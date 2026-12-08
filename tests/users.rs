use app::models::{Role, User};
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
