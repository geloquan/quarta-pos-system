use laravel::db::seeder;
use laravel::model::create;

use crate::models::{Staff, User};

#[seeder(without_events)]
pub async fn staffs() -> laravel::Result<()> {
  let user = User::first_or_create(
    User::employee_id.eq("TEST-002"),
    create!(User::factory() {
      name: "Test User 2",
      employee_id: "TEST-002",
      password: "password",
    }),
  )
    .await?;

  let staffs = [
    "Joyce",    // Joy
    "Bebiana",  // Bibi / Bebe
    "Bonita",   // Bona
  ];

  for name in staffs {
    Staff::first_or_create(
      Staff::name.eq(name),
      create!(Staff {
        name,
        creator: &user,
        updater: &user,
        ..
      }),
    )
      .await?;
  }

  Ok(())
}
