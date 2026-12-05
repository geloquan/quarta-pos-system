use laravel::db::transaction;
use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::numeric::Decimal;
use laravel::pagination::Paginator;
use laravel::prelude::*;

use crate::models::{Service, User};

#[laravel::query]
pub struct ServiceFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 20]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(Query(filters): Query<ServiceFilters>) -> laravel::Result<Json<Paginator<Service>>> {
  let services = Service::query()
    .filter(Service::is_current.eq(true))
    .order_by(Service::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(services))
}

#[laravel::input(fills = Service)]
#[validate(authenticated)]
pub struct NewService {
  #[validate(required, max_length(255))]
  pub name: String,
  #[validate(required, max_length(255))]
  pub description: String,
  #[validate(required, min_value(0))]
  pub price: Decimal,
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<NewService>,
) -> laravel::Result<Created<Service>> {
  let service = create!(Service {
    creator: &user,
    updater: &user,
    previous_id: None,
    is_current: true,
    ..input
  })
  .await?;

  Ok(Created(service))
}

#[laravel::input(fills = Service)]
#[validate(authenticated)]
pub struct UpdateService {
  #[validate(required, max_length(255))]
  pub name: String,
  #[validate(required, max_length(255))]
  pub description: String,
  #[validate(required, min_value(0))]
  pub price: Decimal,
}

pub async fn update(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<UpdateService>,
) -> laravel::Result<Created<Service>> {
  let new_service = transaction(async move |_| {
    let existing = Service::query()
      .filter(Service::id.eq(id) & Service::is_current.eq(true))
      .lock_for_update()
      .first_or_fail()
      .await?;

    let copy = create!(Service {
      created_by: existing.created_by,
      updater: &user,
      previous_id: Some(existing.id),
      is_current: true,
      ..input
    })
    .await?;

    model_update!(Service::query().filter(
      Service::id.eq(existing.id) & Service::is_current.eq(true)
    ) { is_current: false })
    .await?;

    Ok(copy)
  })
  .await?;

  Ok(Created(new_service))
}
