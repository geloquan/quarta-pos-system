use app::models::User;
use laravel::testing::prelude::*;

#[laravel::test]
async fn authenticated_users_can_access_billables_for_orders(app: Application) -> laravel::Result<()> {
  let user = User::factory().create().await?;
  let services_response = app.get("/api/billables?type=service").acting_as(&user).await;
  assert_eq!(services_response.status(), 200);
  let products_response = app.get("/api/billables?type=product").acting_as(&user).await;
  assert_eq!(products_response.status(), 200);

  Ok(())
}
