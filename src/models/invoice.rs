use laravel::model::{BelongsTo, HasMany, model};
use laravel::numeric::Decimal;
use laravel::prelude::Enum;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{CustomerOrder, InvoiceItem, User, ZReading};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceStatus {
  Completed,
  Voided,
  Returned,
}

#[model]
pub struct Invoice {
  pub id: i64,
  pub serial_number: String,
  pub z_reading_id: Option<i64>,
  pub customer_order_id: Option<i64>,
  pub cashier_user_id: i64,
  pub status: InvoiceStatus,
  pub gross_amount: Decimal,
  pub vatable_sales: Decimal,
  pub vat_amount: Decimal,
  pub vat_exempt_sales: Decimal,
  pub zero_rated_sales: Decimal,
  pub total_discount_amount: Decimal,
  pub net_amount_payable: Decimal,
  pub customer_discount_metadata: Option<serde_json::Value>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub z_reading: BelongsTo<Option<ZReading>>,
  #[belongs_to]
  pub customer_order: BelongsTo<Option<CustomerOrder>>,
  #[belongs_to(foreign_key = "cashier_user_id")]
  pub cashier: BelongsTo<User>,
  #[has_many]
  pub items: HasMany<InvoiceItem>,
}
