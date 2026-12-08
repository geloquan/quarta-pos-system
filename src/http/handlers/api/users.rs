use crate::models::{Role, User};
use laravel::db::{self, transaction};
use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::pagination::Paginator;
use laravel::prelude::*;

#[laravel::query]
pub struct UserFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 20]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(
  Authenticated(current_user): Authenticated<User>,
  Query(filters): Query<UserFilters>,
) -> laravel::Result<Json<Paginator<User>>> {
  if !matches!(current_user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  let users = User::query()
    .order_by(User::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(users))
}

#[laravel::input]
#[validate(authenticated)]
pub struct NewUser {
  #[validate(required, max_length(64))]
  pub name: String,
  #[validate(required)]
  pub role: Role,
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<NewUser>,
) -> laravel::Result<Created<User>> {
  if !matches!(user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  let role = Role::parse(input.role.as_str()).ok_or_else(|| laravel::Error::msg("Invalid role"))?;

  if role == Role::SuperAdmin {
    return Err(laravel::Error::msg("Invalid role"));
  }

  let user = transaction(async move |_| {
    let employee_id_number =
      db::query!("UPDATE employee_id_counters SET next_value = next_value + 1 WHERE id = 1 RETURNING next_value")
        .scalar::<i64>()
        .await?
        .ok_or_else(|| laravel::Error::msg("Employee ID counter is missing"))?;
    let employee_id = format!("{employee_id_number:04}");

    create!(User {
      name: input.name,
      employee_id,
      role,
      password: "password",
      created_by: user.id,
      updated_by: user.id,
    })
    .await
  })
  .await?;

  Ok(Created(user))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateUser {
  #[validate(required, max_length(64))]
  pub name: String,
  #[validate(required)]
  pub role: Role,
}

pub async fn update(
  Authenticated(current_user): Authenticated<User>,
  Params(user_id): Params<i64>,
  Valid(input): Valid<UpdateUser>,
) -> laravel::Result<Json<User>> {
  if !matches!(current_user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  let updated_user = transaction(async move |_| {
    let user = User::find(user_id)
      .await?
      .ok_or_else(|| laravel::Error::msg("User not found"))?;

    if user.role == Role::SuperAdmin {
      return Err(laravel::Error::msg("Cannot update super admin"));
    }

    let role = Role::parse(input.role.as_str()).ok_or_else(|| laravel::Error::msg("Invalid role"))?;

    if role == Role::SuperAdmin {
      return Err(laravel::Error::msg("Invalid role"));
    }

    let updated_user = model_update!(User::query().filter(
      User::id.eq(user.id)
    ) {
      name: input.name,
      role: role,
      updated_by: current_user.id,
    })
    .await?;

    Ok(
      User::find(user_id)
        .await?
        .ok_or_else(|| laravel::Error::msg("User not found"))?,
    )
  })
  .await?;

  Ok(Json(updated_user))
}
