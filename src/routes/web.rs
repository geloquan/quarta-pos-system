use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;
use crate::http::handlers::web;

pub fn routes(route: &mut Router) {
  route.get("/", web::welcome::show);
  route.get("/login", web::welcome::show);
  route.get("/app", web::dashboard::show);
  route.get("/pos", web::point_of_sale::show);

  route
    .fallback(async || laravel::abort(404))
    .without_middleware::<PreventRequestForgery>();
}
