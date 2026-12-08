use laravel::auth::{Authenticatable, RememberToken};
use laravel::hash::PasswordHash;
use laravel::model::{create, factory, model, Faker, HasMany, IntoCreate};
use laravel::prelude::Enum;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};
use crate::models::Staff;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "kebab-case")]
pub enum Role {
  SuperAdmin,
  Admin,
  Manager,
  Staff,
}

#[model]
#[derive(Authenticatable)]
pub struct User {
  pub id: i64,
  pub name: String,
  #[auth(username)]
  pub employee_id: String,
  #[default]
  pub role: Role,
  #[serde(skip)]
  pub password: PasswordHash,
  #[serde(skip)]
  pub remember_token: Option<RememberToken>,
  pub deleted_at: Option<Timestamp>,
  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[has_many(foreign_key = "user_id")]
  pub staffs: HasMany<Staff>,
  #[has_many(foreign_key = "user_id")]
  pub created_staffs: HasMany<Staff>,
  #[has_many(foreign_key = "user_id")]
  pub updated_staffs: HasMany<Staff>,
}

#[factory(User)]
pub struct UserFactory;

impl UserFactory {
  fn definition(fake: &mut Faker) -> impl IntoCreate<User> {
    create!(User {
      name: fake.name(),
      employee_id: fake.unique().alphanumeric(10),
      password: "password",
      deleted_at: None::<Timestamp>,
    })
  }
}
