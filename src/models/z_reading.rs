use laravel::model::{BelongsTo, HasMany, model};
use laravel::numeric::Decimal;
use laravel::time::Timestamp;

use crate::models::{Invoice, User};

#[model]
pub struct ZReading {
  pub id: i64,
  pub serial_number: String,
  pub daily_gross_sales: Decimal,
  pub daily_net_sales: Decimal,
  pub daily_vat_amount: Decimal,
  pub daily_vat_exempt_sales: Decimal,
  pub daily_discount_amount: Decimal,
  pub daily_void_sales: Decimal,
  pub previous_accumulated_grand_total: Decimal,
  pub closed_by: i64,
  pub closed_at: Timestamp,
  pub beg_invoice_sn: String,
  pub end_invoice_sn: String,
  pub beg_void_sn: String,
  pub end_void_sn: String,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "closed_by")]
  pub closer: BelongsTo<User>,
  #[has_many]
  pub invoices: HasMany<Invoice>,
}
