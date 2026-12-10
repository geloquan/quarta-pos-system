use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::pagination::Paginator;
use laravel::prelude::*;
use laravel::validation::ValidRequest;

use crate::models::{Customer, Role, User};

#[laravel::query]
pub struct CustomerFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 100]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(Query(filters): Query<CustomerFilters>) -> laravel::Result<Json<Paginator<Customer>>> {
  let customers = Customer::query()
    .order_by(Customer::nickname.asc())
    .order_by(Customer::id.asc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(customers))
}

#[laravel::input]
#[validate(authenticated)]
pub struct NewCustomer {
  #[validate(required, max_length(255))]
  pub nickname: String,
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  input: ValidRequest<NewCustomer>,
) -> laravel::Result<Created<Customer>> {
  if input.request().header("x-client") != Some("pos") {
    laravel::abort!(403);
  }

  let (input, _) = input.into_parts();
  let customer = create!(Customer {
    nickname: input.nickname,
    created_by: user.id,
    updated_by: user.id,
  })
  .await?;

  Ok(Created(customer))
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateCustomer {
  #[validate(required, max_length(255))]
  pub nickname: String,
}

pub async fn update(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<UpdateCustomer>,
) -> laravel::Result<Json<Customer>> {
  if !matches!(user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  model_update!(Customer::query().filter(Customer::id.eq(id)) {
    nickname: input.nickname,
    updated_by: user.id,
  })
  .await?;

  Ok(Json(Customer::find_or_fail(id).await?))
}
