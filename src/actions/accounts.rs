use laravel::db;
use laravel::model::create;

use crate::models::{Role, User};

pub async fn create_user_account(name: String, role: Role, actor: &User) -> laravel::Result<User> {
  let employee_id_number =
    db::query!("UPDATE employee_id_counters SET next_value = next_value + 1 WHERE id = 1 RETURNING next_value")
      .scalar::<i64>()
      .await?
      .ok_or_else(|| laravel::Error::msg("Employee ID counter is missing"))?;
  let employee_id = format!("{employee_id_number:04}");

  create!(User {
    name,
    employee_id,
    role,
    password: "password",
    created_by: actor.id,
    updated_by: actor.id,
  })
  .await
}
