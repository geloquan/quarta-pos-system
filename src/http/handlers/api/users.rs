use crate::actions::accounts::create_user_account;
use crate::models::Staff;
use crate::models::{Role, User};
use laravel::db::transaction;
use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, Sometimes, ValidatesRequest};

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
    .filter(User::deleted_at.is_null())
    .order_by(User::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(users))
}

#[laravel::input]
pub struct NewUser {
  #[validate(required, max_length(64))]
  pub name: String,
  #[validate(required)]
  pub role: Role,
  pub create_staff_profile: Sometimes<bool>,
}

impl ValidatesRequest for NewUser {
  async fn authorize(request: &Request) -> laravel::Result<bool> {
    Ok(request.authenticated().await?)
  }

  async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
    if self.role == Role::Staff {
      Ok(rules)
    } else {
      Ok(rules.field("create_staff_profile", [Rule::prohibited()]))
    }
  }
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

  let create_staff_profile = input.create_staff_profile.present().copied().unwrap_or(false);
  let user = transaction(async move |_| {
    let account = create_user_account(input.name, role, &user).await?;

    if create_staff_profile {
      create!(Staff {
        name: account.name.clone(),
        user: &account,
        creator: &user,
        updater: &user,
      })
      .await?;
    }

    Ok(account)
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
    let user = User::query()
      .filter(User::id.eq(user_id) & User::deleted_at.is_null())
      .first()
      .await?
      .ok_or_else(|| laravel::Error::msg("User not found"))?;

    if user.role == Role::SuperAdmin {
      return Err(laravel::Error::msg("Cannot update super admin"));
    }

    let role = Role::parse(input.role.as_str()).ok_or_else(|| laravel::Error::msg("Invalid role"))?;

    if role == Role::SuperAdmin {
      return Err(laravel::Error::msg("Invalid role"));
    }

    let _updated_user = model_update!(User::query().filter(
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

#[laravel::input]
#[validate(authenticated)]
pub struct DeleteUser {
  #[serde(default)]
  pub delete_associated_staff: bool,
}

pub async fn destroy(
  Authenticated(current_user): Authenticated<User>,
  Params(user_id): Params<i64>,
  Valid(input): Valid<DeleteUser>,
) -> laravel::Result<Json<serde_json::Value>> {
  if !matches!(current_user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  transaction(async move |_| {
    let user = User::query()
      .filter(User::id.eq(user_id) & User::deleted_at.is_null())
      .lock_for_update()
      .first_or_fail()
      .await?;

    if user.role == Role::SuperAdmin {
      laravel::abort!(403);
    }

    let deleted_at = laravel::now();
    if input.delete_associated_staff {
      model_update!(Staff::query().filter(
        Staff::user_id.eq(user.id) & Staff::deleted_at.is_null()
      ) {
        deleted_at: deleted_at.clone(),
        deleted_by: current_user.id,
      })
      .await?;
    }

    model_update!(User::query().filter(User::id.eq(user.id)) {
      deleted_at,
      deleted_by: current_user.id,
    })
    .await?;

    Ok(())
  })
  .await?;

  Ok(Json(serde_json::json!({"deleted": true})))
}
