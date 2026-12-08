use app::models::{Product, Service, ServicePackage, User};
use laravel::model::create;
use laravel::model::update;
use laravel::testing::prelude::*;

#[laravel::test]
async fn services_are_paginated_with_bounded_page_sizes(app: Application) -> laravel::Result<()> {
  let user = User::factory().create().await?;
  let mut services = Service::factory().count(25).create().await?;
  let mut historical_service = Service::factory().create().await?;
  update!(historical_service { is_current: false }).await?;

  services.sort_by_key(|service| std::cmp::Reverse(service.id));

  app
    .get("/api/billables?type=service&page=2&per_page=10")
    .acting_as(&user)
    .await
    .assert_ok()
    .assert_json(json!({
      "current_page": 2,
      "per_page": 10,
      "total": 25,
      "data": [{"id": services[10].id}],
    }))
    .assert_json_count_at("data", 10)
    .assert_json_path_where("next_page_url", |url: String| url.contains("per_page=10"));

  app
    .get("/api/billables?type=service&page=not-a-number&per_page=1000")
    .acting_as(&user)
    .await
    .assert_ok()
    .assert_json(json!({
      "current_page": 1,
      "per_page": 20,
      "total": 25,
    }))
    .assert_json_count_at("data", 20);

  app
    .get("/api/billables?type=service&page=4294967295&per_page=100")
    .acting_as(&user)
    .await
    .assert_ok()
    .assert_json(json!({
      "current_page": 4294967295u64,
      "per_page": 100,
      "total": 25,
    }))
    .assert_json_count_at("data", 0);

  Ok(())
}

#[laravel::test]
async fn billables_can_be_searched_by_name(app: Application) -> laravel::Result<()> {
  let user = User::factory().create().await?;
  let service = create!(Service::factory() { name: "Searchable haircut" }).await?;
  create!(Service::factory() { name: "Massage" }).await?;
  let package = create!(ServicePackage::factory() { name: "Searchable spa bundle" }).await?;
  create!(ServicePackage::factory() { name: "Facial bundle" }).await?;
  let product = create!(Product::factory() { name: "Searchable shampoo" }).await?;
  create!(Product::factory() { name: "Conditioner" }).await?;

  for (kind, expected_id) in [
    ("service", service.id),
    ("service_package", package.id),
    ("product", product.id),
  ] {
    app
      .get(format!("/api/billables?type={kind}&search=Searchable"))
      .acting_as(&user)
      .await
      .assert_ok()
      .assert_json_path("total", 1)
      .assert_json_path("data.0.id", expected_id);
  }

  Ok(())
}
