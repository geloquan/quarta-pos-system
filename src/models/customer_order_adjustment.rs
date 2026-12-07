use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrder, User};

#[model]
pub struct CustomerOrderAdjustment {
  pub id: i64,
  pub customer_order_id: i64,
  pub customer_order_item_id: Option<i64>,
  pub r#type: String,
  pub amount: i64,
  pub reason: Option<String>,
  pub discount_beneficiary_id: Option<i64>,
  pub vat_exempted: Option<i64>,
  pub approved_by: i64,
  pub created_by: i64,
  pub updated_by: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer_order: BelongsTo<CustomerOrder>,
  #[belongs_to(foreign_key = "approved_by")]
  pub approver: BelongsTo<User>,
  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
}

#[factory(CustomerOrderAdjustment)]
pub struct CustomerOrderAdjustmentFactory;

impl CustomerOrderAdjustmentFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<CustomerOrderAdjustment> {
    create!(CustomerOrderAdjustment {
      customer_order: CustomerOrder::factory(),
      customer_order_item_id: None::<i64>,
      r#type: "discount",
      amount: fake.number(1..=10_000),
      reason: Some(fake.sentence()),
      discount_beneficiary_id: None::<i64>,
      vat_exempted: None::<i64>,
      approver: User::factory(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
