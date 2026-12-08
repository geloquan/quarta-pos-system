use laravel::db::transaction;
use laravel::http::{Created, Json, Query};
use laravel::model::{create, update as model_update};
use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, Sometimes, ValidatesRequest};

use crate::actions::accounts::create_user_account;
use crate::models::{Role, Staff, User};

#[laravel::query]
pub struct StaffFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 20]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(Query(filters): Query<StaffFilters>) -> laravel::Result<Json<Paginator<Staff>>> {
  let staffs = Staff::query()
    .filter(Staff::deleted_at.is_null())
    .order_by(Staff::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(staffs))
}

#[laravel::input]
#[validate(authenticated)]
pub struct NewStaff {
  #[validate(required, max_length(64))]
  pub name: String,
  #[serde(default)]
  pub create_account: bool,
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<NewStaff>,
) -> laravel::Result<Created<Staff>> {
  authorize_staff_management(&user)?;

  let staff = transaction(async move |_| {
    if input.create_account {
      let account = create_user_account(input.name.clone(), Role::Staff, &user).await?;

      create!(Staff {
        name: input.name,
        user: &account,
        creator: &user,
        updater: &user,
      })
      .await
    } else {
      create!(Staff {
        name: input.name,
        user_id: None,
        creator: &user,
        updater: &user,
      })
      .await
    }
  })
  .await?;

  Ok(Created(staff))
}

#[laravel::input]
pub struct UpdateStaff {
  #[validate(required, max_length(64))]
  pub name: String,
  pub create_account: Sometimes<bool>,
}

impl ValidatesRequest for UpdateStaff {
  async fn authorize(request: &Request) -> laravel::Result<bool> {
    let user = request.user::<User>().await?;
    Ok(user.is_some_and(|user| matches!(user.role, Role::Admin | Role::SuperAdmin)))
  }

  async fn rules(&self, request: &Request, rules: Rules) -> laravel::Result<Rules> {
    let staff_id: i64 = request.route("id").and_then(|id| id.parse().ok()).or_abort(404)?;
    let Some(staff) = Staff::query()
      .filter(Staff::id.eq(staff_id) & Staff::deleted_at.is_null())
      .first()
      .await?
    else {
      laravel::abort!(404);
    };

    if staff.user_id.is_some() {
      Ok(rules.field("create_account", [Rule::prohibited()]))
    } else {
      Ok(rules)
    }
  }
}

pub async fn update(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<UpdateStaff>,
) -> laravel::Result<Json<Staff>> {
  authorize_staff_management(&user)?;

  let create_account = input.create_account.present().copied().unwrap_or(false);
  let staff = transaction(async move |_| {
    let existing = Staff::query()
      .filter(Staff::id.eq(id) & Staff::deleted_at.is_null())
      .lock_for_update()
      .first_or_fail()
      .await?;

    if existing.user_id.is_some() && create_account {
      return Err(laravel::Error::new(
        422,
        std::io::Error::other("This staff member already has an account."),
      ));
    }

    let user_id = if existing.user_id.is_none() && create_account {
      Some(create_user_account(input.name.clone(), Role::Staff, &user).await?.id)
    } else {
      existing.user_id
    };

    model_update!(Staff::query().filter(Staff::id.eq(existing.id)) {
      name: input.name,
      user_id,
      updated_by: user.id,
    })
    .await?;

    Staff::find_or_fail(existing.id).await
  })
  .await?;

  Ok(Json(staff))
}

#[laravel::input]
#[validate(authenticated)]
pub struct DeleteStaff {
  #[serde(default)]
  pub delete_associated_user: bool,
}

pub async fn destroy(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<DeleteStaff>,
) -> laravel::Result<Json<serde_json::Value>> {
  authorize_staff_management(&user)?;

  transaction(async move |_| {
    let staff = Staff::query()
      .filter(Staff::id.eq(id) & Staff::deleted_at.is_null())
      .lock_for_update()
      .first_or_fail()
      .await?;
    let deleted_at = laravel::now();

    if input.delete_associated_user {
      if let Some(user_id) = staff.user_id {
        if let Some(account) = User::query()
          .filter(User::id.eq(user_id) & User::deleted_at.is_null())
          .lock_for_update()
          .first()
          .await?
        {
          if account.role == Role::SuperAdmin {
            laravel::abort!(403);
          }

          model_update!(User::query().filter(User::id.eq(account.id)) {
            deleted_at: deleted_at.clone(),
            deleted_by: user.id,
          })
          .await?;
        }
      }
    }

    model_update!(Staff::query().filter(Staff::id.eq(staff.id)) {
      deleted_at,
      deleted_by: user.id,
    })
    .await?;

    Ok(())
  })
  .await?;

  Ok(Json(serde_json::json!({"deleted": true})))
}

fn authorize_staff_management(user: &User) -> laravel::Result<()> {
  if !matches!(user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  Ok(())
}
