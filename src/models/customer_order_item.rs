use laravel::model::{BelongsTo, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::CustomerOrder;

/// A UI cart line; finalized pricing and tax details belong to the invoice.
#[model]
pub struct CustomerOrderItem {
  pub id: i64,
  pub customer_order_id: i64,
  pub payable_type: String,
  pub payable_id: i64,
  pub quantity: i64,
  pub service_provider: Option<i64>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer_order: BelongsTo<CustomerOrder>,
}

#[factory(CustomerOrderItem)]
pub struct CustomerOrderItemFactory;

impl CustomerOrderItemFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<CustomerOrderItem> {
    create!(CustomerOrderItem {
      payable_type: "product",
      payable_id: fake.number(1..=100),
      quantity: fake.number(1..=5),
      service_provider: None::<i64>,
      customer_order: CustomerOrder::factory(),
    })
  }
}
