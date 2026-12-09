use laravel::model::model;
use laravel::time::Timestamp;

#[model]
pub struct InvoiceSerialCounter {
  pub id: i64,
  pub last_number: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,
}
