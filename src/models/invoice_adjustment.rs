use laravel::model::{BelongsTo, model};
use laravel::numeric::Decimal;
use laravel::prelude::Enum;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::User;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceAdjustmentType {
  Void,
  Return,
  Refund,
}

#[model]
pub struct InvoiceAdjustment {
  pub id: i64,
  pub adjustment_serial_number: String,
  pub original_invoice_id: String,
  pub adjustment_type: InvoiceAdjustmentType,
  pub reason: Option<String>,
  pub approved_by_user_id: i64,
  pub voided_vatable_sales: Decimal,
  pub voided_vat_amount: Decimal,
  pub voided_vat_exempt_sales: Decimal,
  pub voided_total: Decimal,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "approved_by_user_id")]
  pub approver: BelongsTo<User>,
}
