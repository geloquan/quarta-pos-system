use app::models::{Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn users_can_be_assigned_each_role_and_default_to_staff(_app: Application) -> laravel::Result<()> {
  for role in [Role::SuperAdmin, Role::Admin, Role::Manager, Role::Staff] {
    let user = create!(User::factory() { role }).await?;

    assert_eq!(user.role, role);
  }

  let user = create!(User::factory() {}).await?;

  assert_eq!(user.role, Role::Staff);

  Ok(())
}
