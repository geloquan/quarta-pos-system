use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{
  Customer, CustomerOrderAdjustment, CustomerOrderDiscountBeneficiary, CustomerOrderItem, CustomerOrderPayment, User,
};

#[model]
pub struct CustomerOrder {
  pub id: i64,
  pub customer_id: Option<i64>,
  pub created_by: i64,
  pub updated_by: i64,
  pub completed_at: Option<Timestamp>,
  pub voided_at: Option<Timestamp>,
  pub cancelled_at: Option<Timestamp>,
  pub remarks: Option<String>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub customer: BelongsTo<Option<Customer>>,
  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
  #[has_many]
  pub items: HasMany<CustomerOrderItem>,
  #[has_many]
  pub adjustments: HasMany<CustomerOrderAdjustment>,
  #[has_many]
  pub payments: HasMany<CustomerOrderPayment>,
  #[has_many]
  pub discount_beneficiaries: HasMany<CustomerOrderDiscountBeneficiary>,
}

#[factory(CustomerOrder)]
pub struct CustomerOrderFactory;

impl CustomerOrderFactory {
  fn definition(_fake: &mut Faker) -> impl IntoCreate<CustomerOrder> {
    create!(CustomerOrder {
      customer: Customer::factory(),
      creator: User::factory(),
      updater: User::factory(),
      completed_at: None::<Timestamp>,
      voided_at: None::<Timestamp>,
      cancelled_at: None::<Timestamp>,
      remarks: None::<String>,
    })
  }
}
