use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrderItem, User};

#[model]
pub struct Staff {
  pub id: i64,
  pub user_id: i64,
  pub created_by: i64,
  pub updated_by: i64,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub user: BelongsTo<User>,
  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
  #[has_many(foreign_key = "service_provider")]
  pub order_items: HasMany<CustomerOrderItem>,
}

#[factory(Staff)]
pub struct StaffFactory;

impl StaffFactory {
  fn definition(_fake: &mut Faker) -> impl IntoCreate<Staff> {
    create!(Staff {
      user: User::factory(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
