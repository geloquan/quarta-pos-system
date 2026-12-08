use app::models::{Product, User};
use laravel::testing::prelude::*;

#[laravel::test]
async fn products_api_returns_a_paginated_data_collection(app: Application) -> laravel::Result<()> {
  let user = User::factory().create().await?;
  Product::factory().count(3).create().await?;

  app
    .get("/api/billables?type=product&page=1&per_page=2")
    .acting_as(&user)
    .await
    .assert_ok()
    .assert_json(json!({
      "current_page": 1,
      "per_page": 2,
      "total": 3,
    }))
    .assert_json_count_at("data", 2);

  Ok(())
}

#[laravel::test]
async fn billable_catalog_has_no_product_or_service_specific_routes(app: Application) -> laravel::Result<()> {
  let user = User::factory().create().await?;

  for path in [
    "/api/products",
    "/api/services",
    "/api/service_packages",
    "/api/packages",
  ] {
    app.get(path).acting_as(&user).await.assert_not_found();
  }

  Ok(())
}
