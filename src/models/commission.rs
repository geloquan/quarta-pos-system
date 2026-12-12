use laravel::model::{BelongsTo, HasMany, model};
use laravel::numeric::Decimal;
use laravel::prelude::Enum;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{InvoiceAdjustment, InvoiceItem, Staff, User};

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CommissionType {
  Percentage,
  Fixed,
}

#[model(table = "billable_commission_rules")]
pub struct BillableCommissionRule {
  pub id: i64,
  pub billable_type: String,
  pub billable_id: i64,
  pub staff_id: Option<i64>,
  pub previous_id: Option<i64>,
  #[default]
  pub version: i64,
  #[default]
  pub is_current: bool,
  pub commission_type: CommissionType,
  pub commission_value: Decimal,
  #[default]
  pub is_active: bool,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub staff: BelongsTo<Option<Staff>>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CommissionStatus {
  Pending,
  Approved,
  Paid,
  Reversed,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum DisbursementMethod {
  Cash,
  Gcash,
  BankTransfer,
}

#[model(table = "commission_payouts")]
pub struct CommissionPayout {
  pub id: i64,
  pub payout_reference: Option<String>,
  pub staff_id: Option<i64>,
  pub period_start: Option<Timestamp>,
  pub period_end: Option<Timestamp>,
  pub total_commission_amount: Option<Decimal>,
  pub disbursement_method: Option<DisbursementMethod>,
  pub issued_by_user_id: Option<i64>,
  pub issued_at: Option<Timestamp>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub staff: BelongsTo<Option<Staff>>,
  #[belongs_to(foreign_key = "issued_by_user_id")]
  pub issuer: BelongsTo<Option<User>>,
  #[has_many(foreign_key = "payout_id")]
  pub commissions: HasMany<StaffCommission>,
}

#[model(table = "staff_commissions")]
pub struct StaffCommission {
  pub id: i64,
  pub invoice_item_id: Option<i64>,
  pub staff_id: Option<i64>,
  pub commission_basis_amount: Option<Decimal>,
  pub commission_rate_snapshot: Option<Decimal>,
  pub commission_amount: Option<Decimal>,
  pub invoice_adjustment_id: Option<i64>,
  pub payout_id: Option<i64>,
  #[default]
  pub status: Option<CommissionStatus>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub invoice_item: BelongsTo<Option<InvoiceItem>>,
  #[belongs_to]
  pub staff: BelongsTo<Option<Staff>>,
  #[belongs_to]
  pub invoice_adjustment: BelongsTo<Option<InvoiceAdjustment>>,
  #[belongs_to]
  pub payout: BelongsTo<Option<CommissionPayout>>,
}
