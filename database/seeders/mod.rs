mod salon_services;

pub use salon_services::salon_services;

use laravel::db::seeder;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
  salon_services().await?;

  Ok(())
}
