use app::models::Product;
use laravel::testing::prelude::*;

#[laravel::test]
async fn products_api_returns_a_paginated_data_collection(app: Application) -> laravel::Result<()> {
  Product::factory().count(3).create().await?;

  app
    .get("/api/products?page=1&per_page=2")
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
