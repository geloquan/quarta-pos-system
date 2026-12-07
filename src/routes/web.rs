use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{dashboard, point_of_sale, welcome};

pub fn routes(route: &mut Router) {
  route.get("/", welcome::show);
  route.get("/login", welcome::show);
  route.get("/app", dashboard::show);
  route.get("/pos", point_of_sale::show);

  route
    .fallback(async || laravel::abort(404))
    .without_middleware::<PreventRequestForgery>();
}
