use laravel::pagination::Paginator;
use laravel::prelude::*;

use crate::models::Product;

#[laravel::query]
pub struct ProductFilters {
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 20]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
}

pub async fn index(Query(filters): Query<ProductFilters>) -> laravel::Result<Json<Paginator<Product>>> {
  let products = Product::query()
    .order_by(Product::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(products))
}
