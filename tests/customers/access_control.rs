use app::models::{Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn any_role_can_create_customers_from_pos(app: Application) -> laravel::Result<()> {
  for (index, role) in [Role::SuperAdmin, Role::Admin, Role::Manager, Role::Staff]
    .into_iter()
    .enumerate()
  {
    let user = create!(User::factory() {
      employee_id: format!("CUSTOMER-{}", index),
      role,
    })
    .await?;

    app
      .post("/api/customers")
      .header("x-client", "pos")
      .acting_as(&user)
      .json(json!({"nickname": format!("POS Customer {}", index)}))
      .await
      .assert_created();
  }

  Ok(())
}

#[laravel::test]
async fn customers_cannot_be_created_from_backoffice(app: Application) -> laravel::Result<()> {
  let user = create!(User::factory() {
    role: Role::Admin,
  })
  .await?;

  app
    .post("/api/customers")
    .acting_as(&user)
    .json(json!({"nickname": "Backoffice Customer"}))
    .await
    .assert_forbidden();

  Ok(())
}
