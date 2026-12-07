use laravel::model::{BelongsTo, BelongsToMany, Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

use crate::models::{Product, User};

#[model]
pub struct ProductCategory {
  pub id: i64,
  pub name: String,
  pub description: Option<String>,
  pub created_by: Option<i64>,
  pub updated_by: Option<i64>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<Option<User>>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<Option<User>>,
  #[belongs_to_many(
    table = "product_category_products",
    foreign_join_key = "product_category_id",
    related_join_key = "product_id"
  )]
  pub products: BelongsToMany<Product>,
}

#[factory(ProductCategory)]
pub struct ProductCategoryFactory;

impl ProductCategoryFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<ProductCategory> {
    create!(ProductCategory {
      name: fake.words(2),
      description: Some(fake.paragraph()),
      creator: User::factory(),
      updater: User::factory(),
    })
  }
}
