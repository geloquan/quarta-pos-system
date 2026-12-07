use laravel::testing::prelude::*;

#[laravel::test]
async fn can_complete_order(app: Application) {
  let response = app.get("/sales/order").await;
  assert_eq!(response.status(), 200);
  let services_response = app.get("/services").await;
  assert_eq!(response.status(), 200);
  let products_response = app.get("/products").await;
  assert_eq!(response.status(), 200);
}
