use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct CustomerOrderPayment {
  pub id: i64,
  pub customer_order_id: i64,
  pub method: String,
  pub amount: i64,
  pub reference: Option<String>,
  pub paid_at: Timestamp,
  pub created_by: i64,
  pub updated_by: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,
}
