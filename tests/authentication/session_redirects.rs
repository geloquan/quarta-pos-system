use app::models::{Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_are_redirected_to_login_for_workspace_pages(app: Application) {
  app.get("/bo").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn guests_receive_unauthorized_responses_from_the_api(app: Application) {
  app
    .get("/api/billables?type=product")
    .header("accept", "application/json")
    .await
    .assert_unauthorized();
}

#[laravel::test]
async fn non_admin_users_cannot_open_user_management(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
    name: "Staff User",
    employee_id: "TEST-004",
    role: Role::Staff,
  })
  .await?;

  app.get("/bo/users").acting_as(&user).await.assert_forbidden();
  app
    .get("/api/users")
    .header("accept", "application/json")
    .acting_as(&user)
    .await
    .assert_forbidden();

  Ok(())
}

#[laravel::test]
async fn signed_in_users_are_redirected_away_from_the_login_page(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
    name: "Test User",
    employee_id: "TEST-002",
    role: Role::Staff,
  })
  .await?;

  app.get("/login").acting_as(&user).await.assert_redirect_to("/bo");

  Ok(())
}

#[laravel::test]
async fn authenticated_users_are_shared_with_inertia_pages(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
    name: "Test User",
    employee_id: "TEST-005",
    role: Role::Staff,
  })
  .await?;

  app
    .get("/bo")
    .acting_as(&user)
    .await
    .assert_inertia()
    .component("BackOffice/Index")
    .equals("auth.user.role", "staff")
    .missing("auth.user.password");

  Ok(())
}

#[laravel::test]
async fn users_can_sign_in_and_sign_out_through_web_routes(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
    name: "Test User",
    employee_id: "TEST-003",
    role: Role::Staff,
  })
  .await?;

  app
    .post("/login")
    .form([("employee_id", "TEST-003"), ("password", "password")])
    .await
    .assert_redirect_to("/bo")
    .assert_authenticated_as(&user);

  app
    .post("/logout")
    .acting_as(&user)
    .await
    .assert_redirect_to("/login")
    .assert_guest();

  Ok(())
}
