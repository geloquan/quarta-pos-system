use crate::models::Staff;
use laravel::auth::{Authenticatable, RememberToken, UserProvider};
use laravel::container::Container;
use laravel::hash::PasswordHash;
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::Enum;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};
use std::future::{Future, ready};
use std::sync::Arc;

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "kebab-case")]
pub enum Role {
  SuperAdmin,
  Admin,
  Manager,
  Staff,
}
impl Role {
  pub const ALL: [Role; 4] = [Role::SuperAdmin, Role::Admin, Role::Manager, Role::Staff];

  pub const VARIANTS: &'static [&'static str] = &["super-admin", "admin", "manager", "staff"];

  pub const fn as_str(&self) -> &'static str {
    match self {
      Role::SuperAdmin => "super-admin",
      Role::Admin => "admin",
      Role::Manager => "manager",
      Role::Staff => "staff",
    }
  }
  pub fn parse(value: &str) -> Option<Role> {
    Role::ALL.into_iter().find(|role| role.as_str() == value)
  }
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

  pub created_by: Option<i64>,
  pub updated_by: Option<i64>,
  pub deleted_by: Option<i64>,

  pub created_at: Timestamp,
  pub updated_at: Timestamp,

  #[belongs_to(foreign_key = "created_by")]
  pub creator: BelongsTo<Option<User>>,
  #[belongs_to(foreign_key = "updated_by")]
  pub updater: BelongsTo<Option<User>>,
  #[belongs_to(foreign_key = "deleted_by")]
  pub deleter: BelongsTo<Option<User>>,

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

pub struct ActiveUsers;

impl UserProvider for ActiveUsers {
  type User = User;

  async fn find(&self, id: &i64) -> laravel::Result<Option<User>> {
    User::query()
      .filter(User::id.eq(*id) & User::deleted_at.is_null())
      .first()
      .await
  }

  async fn find_for_login(&self, login: &str) -> laravel::Result<Option<User>> {
    User::query()
      .filter(User::employee_id.eq(login.to_owned()) & User::deleted_at.is_null())
      .first()
      .await
  }

  async fn update_password(&self, user: &User, password: &PasswordHash) -> laravel::Result<()> {
    User::query()
      .filter(User::id.eq(user.id))
      .update()
      .password(password.clone())
      .await?;

    Ok(())
  }

  async fn update_remember_token(&self, user: &User, token: &str) -> laravel::Result<()> {
    let id = user.id;
    laravel::db::query!("UPDATE users SET remember_token = {token} WHERE id = {id}")
      .update()
      .await?;

    Ok(())
  }

  fn __resolve(_: Container) -> impl Future<Output = laravel::Result<Arc<Self>>> + Send {
    ready(Ok(Arc::new(Self)))
  }
}
