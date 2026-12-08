use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{CustomerOrderItem, User};

#[model(table = "staffs")]
pub struct Staff {
  pub id: i64,
  pub name: String,
  pub user_id: Option<i64>,
  pub created_by: i64,
  pub updated_by: i64,
  pub deleted_by: Option<i64>,
  pub deleted_at: Option<Timestamp>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to]
  pub user: BelongsTo<Option<User>>,
  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<User>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<User>,
  #[belongs_to(foreign_key = "deleted_by")]
  pub deleter: BelongsTo<Option<User>>,
  #[has_many(foreign_key = "service_provider")]
  pub order_items: HasMany<CustomerOrderItem>,
}

#[factory(Staff)]
pub struct StaffFactory;

impl StaffFactory {
  fn definition(_fake: &mut Faker) -> impl IntoCreate<Staff> {
    create!(Staff {
      name: _fake.name(),
      user: User::factory(),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
