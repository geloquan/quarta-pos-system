use laravel::http::{Json, Query};
use laravel::pagination::Paginator;
use crate::models::Staff;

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
    .order_by(Staff::id.desc())
    .paginate(u64::from(filters.per_page))
    .page(Some(u64::from(filters.page)))
    .await?
    .with_query_string();

  Ok(Json(staffs))
}

