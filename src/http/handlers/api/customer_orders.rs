use laravel::db::transaction;
use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::pagination::Paginator;
use laravel::prelude::*;

use crate::models::{Customer, CustomerOrder, CustomerOrderItem, Invoice, User};

#[laravel::query]
pub struct CustomerOrderFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 20]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(
  Authenticated(user): Authenticated<User>,
  Query(filters): Query<CustomerOrderFilters>,
) -> laravel::Result<Json<Paginator<CustomerOrder>>> {
  let orders = CustomerOrder::query()
    .filter(CustomerOrder::cashier_user_id.eq(Some(user.id)))
    .order_by(CustomerOrder::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(orders))
}

#[laravel::input]
#[validate(authenticated)]
pub struct NewCustomerOrder {
  #[validate(exists(Customer::id))]
  pub customer_id: Option<i64>,
  #[validate(max_length(2000))]
  pub remarks: Option<String>,
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<NewCustomerOrder>,
) -> laravel::Result<Created<CustomerOrder>> {
  let order = create!(CustomerOrder {
    customer_id: input.customer_id,
    cashier_user_id: Some(user.id),
    is_held: false,
    remarks: input.remarks,
  })
  .await?;

  Ok(Created(order))
}

pub async fn show(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
) -> laravel::Result<Json<CustomerOrder>> {
  let order = owned_order(id, user.id).await?;
  Ok(Json(order))
}

pub async fn hold(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
) -> laravel::Result<Json<CustomerOrder>> {
  set_held(id, user.id, true).await
}

pub async fn unhold(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
) -> laravel::Result<Json<CustomerOrder>> {
  set_held(id, user.id, false).await
}

pub async fn clear_items(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
) -> laravel::Result<Json<serde_json::Value>> {
  transaction(async move |_| {
    let order = owned_order_for_update(id, user.id).await?;
    if order.is_held {
      laravel::abort!(409);
    }

    let has_invoice = Invoice::query()
      .filter(Invoice::customer_order_id.eq(Some(order.id)))
      .first()
      .await?
      .is_some();
    if has_invoice {
      laravel::abort!(409);
    }

    CustomerOrderItem::query()
      .filter(CustomerOrderItem::customer_order_id.eq(order.id))
      .delete()
      .await?;

    Ok(())
  })
  .await?;

  Ok(Json(serde_json::json!({"cleared": true})))
}

async fn set_held(id: i64, user_id: i64, is_held: bool) -> laravel::Result<Json<CustomerOrder>> {
  transaction(async move |_| {
    let order = owned_order_for_update(id, user_id).await?;
    if Invoice::query()
      .filter(Invoice::customer_order_id.eq(Some(order.id)))
      .first()
      .await?
      .is_some()
    {
      laravel::abort!(409);
    }

    model_update!(CustomerOrder::query().filter(CustomerOrder::id.eq(order.id)) {
      is_held,
    })
    .await?;

    Ok(Json(owned_order(order.id, user_id).await?))
  })
  .await
}

async fn owned_order(id: i64, user_id: i64) -> laravel::Result<CustomerOrder> {
  CustomerOrder::query()
    .filter(CustomerOrder::id.eq(id) & CustomerOrder::cashier_user_id.eq(Some(user_id)))
    .first_or_fail()
    .await
}

async fn owned_order_for_update(id: i64, user_id: i64) -> laravel::Result<CustomerOrder> {
  CustomerOrder::query()
    .filter(CustomerOrder::id.eq(id) & CustomerOrder::cashier_user_id.eq(Some(user_id)))
    .lock_for_update()
    .first_or_fail()
    .await
}
