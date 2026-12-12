use laravel::auth::Authenticate;
use laravel::cookie::EncryptCookies;
use laravel::http::middleware::{PreventRequestForgery, Throttle};
use laravel::prelude::*;
use laravel::session::StartSession;

use crate::http::handlers::api::{billables, commissions, customer_orders, customers, invoices, staffs, users};
use crate::http::handlers::authentication;

pub fn routes(route: &mut Router) {
  route
    .middleware((EncryptCookies::default(), StartSession, PreventRequestForgery::new()))
    .group(|route| {
      route
        .post("/login", authentication::login)
        .middleware(Throttle::per_minute(5).bucket("api-login"));

      route.middleware(Authenticate).group(|route| {
        route.get("/billables", billables::index);
        route.post("/billables", billables::store);
        route.patch("/billables/{id}", billables::update);
        route.get("/billables/{id}/commission-rules", billables::commission_rules);
        route.delete("/billables/{id}", billables::destroy);

        route.get("/staffs", staffs::index);
        route.post("/staffs", staffs::store);
        route.patch("/staffs/{id}", staffs::update);
        route.delete("/staffs/{id}", staffs::destroy);

        route.get("/commissions", commissions::index);
        route.post("/commissions/{id}/approve", commissions::approve);
        route.get("/commission-payouts", commissions::payouts);
        route.post("/commission-payouts", commissions::store_payout);

        route.get("/users", users::index);
        route.post("/users", users::store);
        route.patch("/users/{id}", users::update);
        route.delete("/users/{id}", users::destroy);

        route.get("/customers", customers::index);
        route.post("/customers", customers::store);
        route.patch("/customers/{id}", customers::update);

        route.get("/orders", customer_orders::index);
        route.post("/orders", customer_orders::store);
        route.get("/orders/{id}", customer_orders::show);
        route.patch("/orders/{id}", customer_orders::update);
        route.post("/orders/{id}/hold", customer_orders::hold);
        route.post("/orders/{id}/unhold", customer_orders::unhold);
        route.post("/orders/{id}/items", customer_orders::add_item);
        route.delete("/orders/{id}/items/{item_id}", customer_orders::remove_item);
        route.delete("/orders/{id}/items", customer_orders::clear_items);

        route.get("/invoices", invoices::index);
        route.post("/invoices", invoices::store);
        route.get("/invoices/{id}/reprint", invoices::reprint);
        route
          .post("/invoices/{id}/void", invoices::void)
          .middleware(Throttle::per_minute(5).bucket("invoice-void"));
      });
    });

  route.fallback(async || laravel::abort(404));
}
