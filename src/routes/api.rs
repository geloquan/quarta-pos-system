use laravel::cookie::EncryptCookies;
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;
use laravel::session::StartSession;
use serde_json::json;

use crate::http::handlers::services;

pub fn routes(route: &mut Router) {
  route
    .middleware((EncryptCookies::default(), StartSession, PreventRequestForgery::new()))
    .group(|route| {
      route.get("/services", services::index);
      route.post("/services", services::store);
      route.patch("/services/{id}", services::update);
    });

  route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

  route.fallback(async || laravel::abort(404));
}
