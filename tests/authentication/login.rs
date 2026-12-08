use app::models::{Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn users_can_log_in(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
      name: "Test User",
      employee_id: "TEST-001",
      role: Role::SuperAdmin,
  })
  .await?;

  app
    .post("/api/login")
    .json(json!({
        "employee_id": user.employee_id,
        "password": "password",
    }))
    .await
    .assert_ok()
    .assert_json_path("user.id", user.id)
    .assert_json_path("user.name", "Test User")
    .assert_json_path("user.employee_id", "TEST-001")
    .assert_json_path("user.role", "super-admin")
    .assert_json_missing_path("user.password")
    .assert_json_missing_path("user.remember_token");

  Ok(())
}

#[laravel::test]
async fn invalid_credentials_are_rejected_as_json(app: Application) -> laravel::Result<()> {
  app
    .post("/api/login")
    .json(json!({
        "employee_id": "UNKNOWN",
        "password": "incorrect",
    }))
    .await
    .assert_unprocessable()
    .assert_json_path("errors.employee_id.0", "These credentials do not match our records.");

  Ok(())
}

#[laravel::test]
async fn soft_deleted_users_cannot_log_in(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
    employee_id: "DELETED-001",
    deleted_at: Some(laravel::now()),
  })
  .await?;

  app
    .post("/api/login")
    .json(json!({
        "employee_id": user.employee_id,
        "password": "password",
    }))
    .await
    .assert_unprocessable()
    .assert_json_path("errors.employee_id.0", "These credentials do not match our records.");

  Ok(())
}
