use laravel::auth::Authenticate;
use laravel::cookie::EncryptCookies;
use laravel::http::middleware::{PreventRequestForgery, Throttle};
use laravel::prelude::*;
use laravel::session::StartSession;

use crate::http::handlers::api::{products, services, staffs, unimplemented, users};
use crate::http::handlers::authentication;

pub fn routes(route: &mut Router) {
  route
    .middleware((EncryptCookies::default(), StartSession, PreventRequestForgery::new()))
    .group(|route| {
      route
        .post("/login", authentication::login)
        .middleware(Throttle::per_minute(5).bucket("api-login"));

      route.middleware(Authenticate).group(|route| {
        route.get("/services", services::index);
        route.post("/services", services::store);
        route.patch("/services/{id}", services::update);

        route.get("/staffs", staffs::index);
        route.post("/staffs", staffs::store);
        route.patch("/staffs/{id}", staffs::update);
        route.delete("/staffs/{id}", staffs::destroy);

        route.get("/users", users::index);
        route.post("/users", users::store);
        route.patch("/users/{id}", users::update);
        route.delete("/users/{id}", users::destroy);

        route.get("/products", products::index);
        route.post("/products", unimplemented::collection);
        route.patch("/products/{id}", unimplemented::item);

        route.get("/customers", unimplemented::collection);
        route.post("/customers", unimplemented::collection);
        route.patch("/customers/{id}", unimplemented::item);

        route.get("/orders", unimplemented::collection);
        route.post("/orders", unimplemented::collection);
        route.patch("/orders/{id}", unimplemented::item);

        route.get("/packages", unimplemented::collection);
        route.post("/packages", unimplemented::collection);
        route.patch("/packages/{id}", unimplemented::item);

        route.get("/packages/{id}/items", unimplemented::item);
        route.patch("/packages/{id}/items", unimplemented::item);
      });
    });

  route.fallback(async || laravel::abort(404));
}
