use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrder, User};

#[model]
pub struct CustomerOrderItem {
  pub id: i64,
  pub customer_order_id: i64,
  pub payable_type: String,
  pub payable_id: i64,
  pub quantity: i64,
  pub unit_price: i64,
  pub vat_type: String,
  pub discount_beneficiary_id: Option<i64>,
  pub service_provider: Option<i64>,
  pub created_by: i64,
  pub updated_by: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer_order: BelongsTo<CustomerOrder>,
  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
}

#[factory(CustomerOrderItem)]
pub struct CustomerOrderItemFactory;

impl CustomerOrderItemFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<CustomerOrderItem> {
    create!(CustomerOrderItem {
      payable_type: "product",
      payable_id: fake.number(1..=100),
      quantity: fake.number(1..=5),
      unit_price: fake.number(100..=100_000),
      vat_type: "vatable",
      discount_beneficiary_id: None::<i64>,
      service_provider: None::<i64>,
      customer_order: CustomerOrder::factory(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
