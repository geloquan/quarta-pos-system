use laravel::cookie::EncryptCookies;
use laravel::http::middleware::{PreventRequestForgery, Throttle};
use laravel::prelude::*;
use laravel::session::StartSession;
use serde_json::json;

use crate::http::handlers::api::{services, staffs, users};
use crate::http::handlers::authentication;

pub fn routes(route: &mut Router) {
  route
    .middleware((EncryptCookies::default(), StartSession, PreventRequestForgery::new()))
    .group(|route| {
      route
        .post("/login", authentication::login)
        .middleware(Throttle::per_minute(5).bucket("api-login"));

      route.get("/services", services::index);
      route.post("/services", services::store);
      route.patch("/services/{id}", services::update);

      route.get("/staffs", staffs::index);
      route.post("/staffs", async || Json(json!({ "staffs": [] })));
      route.patch("/staffs/{id}", async || Json(json!({ "staffs": [] })));

      route.get("/users", users::index);
      route.post("/users", users::store);
      route.patch("/users/{id}", users::update);

      route.get("/products", async || Json(json!({ "products": [] })));
      route.post("/products", async || Json(json!({ "products": [] })));
      route.patch("/products", async || Json(json!({ "products": [] })));

      route.get("/customers", async || Json(json!({ "customers": [] })));
      route.post("/customers", async || Json(json!({ "customers": [] })));
      route.patch("/customers", async || Json(json!({ "customers": [] })));

      route.get("/orders", async || Json(json!({ "orders": [] })));
      route.post("/orders", async || Json(json!({ "orders": [] })));
      route.patch("/orders", async || Json(json!({ "orders": [] })));

      route.get("/packages", async || Json(json!({ "packages": [] })));
      route.post("/packages", async || Json(json!({ "packages": [] })));
      route.patch("/packages", async || Json(json!({ "packages": [] })));

      route.get("/packages/{id}/items", async || Json(json!({ "items": [] })));
      route.patch("/packages/{id}/items", async || Json(json!({ "items": [] })));
    });

  route.fallback(async || laravel::abort(404));
}
