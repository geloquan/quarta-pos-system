use laravel::model::{BelongsTo, model};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

use crate::models::Invoice;

#[model]
pub struct InvoiceItem {
  pub id: i64,
  pub invoice_id: i64,
  pub billable_type: String,
  pub billable_id: i64,
  pub unit_price: Decimal,
  pub discount_amount: Decimal,
  pub vatable_amount: Decimal,
  pub vat_amount: Decimal,
  pub vat_exempt_amount: Decimal,
  pub zero_rated_amount: Decimal,
  pub line_total: Decimal,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub invoice: BelongsTo<Invoice>,
}
