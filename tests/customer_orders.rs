use app::models::{CustomerOrder, CustomerOrderItem, Role, User};
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn staff_can_manage_its_only_own_customer_orders(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let other_staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;
  let other_order = create!(CustomerOrder::factory() { cashier: &other_staff }).await?;

  app
    .get("/api/orders")
    .acting_as(&staff)
    .await
    .assert_ok()
    .assert_json_path("total", 1)
    .assert_json_path("data.0.id", order.id);

  app
    .get(format!("/api/orders/{}", other_order.id))
    .acting_as(&staff)
    .await
    .assert_not_found();

  Ok(())
}

#[laravel::test]
async fn staff_can_hold_and_unhold_orders(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;

  app
    .post(format!("/api/orders/{}/hold", order.id))
    .acting_as(&staff)
    .json(json!({}))
    .await
    .assert_ok()
    .assert_json_path("is_held", true);
  assert!(CustomerOrder::find_or_fail(order.id).await?.is_held);

  app
    .post(format!("/api/orders/{}/unhold", order.id))
    .acting_as(&staff)
    .json(json!({}))
    .await
    .assert_ok()
    .assert_json_path("is_held", false);
  assert!(!CustomerOrder::find_or_fail(order.id).await?.is_held);

  Ok(())
}

#[laravel::test]
async fn staff_can_clear_order_items(app: Application) -> laravel::Result<()> {
  let staff = create!(User::factory() { role: Role::Staff }).await?;
  let order = create!(CustomerOrder::factory() { cashier: &staff }).await?;
  let _first_item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_id: 1_i64,
  })
  .await?;
  let _second_item = create!(CustomerOrderItem::factory() {
    customer_order: &order,
    payable_id: 2_i64,
  })
  .await?;

  app
    .delete(format!("/api/orders/{}/items", order.id))
    .acting_as(&staff)
    .json(json!({}))
    .await
    .assert_ok()
    .assert_json_path("cleared", true);

  assert_eq!(
    CustomerOrderItem::query()
      .filter(CustomerOrderItem::customer_order_id.eq(order.id))
      .count()
      .await?,
    0
  );

  Ok(())
}
