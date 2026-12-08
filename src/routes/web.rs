use crate::http::handlers::web;
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

pub fn routes(route: &mut Router) {
  route.get("/", web::welcome::show);
  route.get("/login", web::welcome::show);
  route.get("/bo", web::back_office::show);
  route.get("/bo/users", web::users::index);
  route.get("/pos", web::point_of_sale::show);

  route
    .fallback(async || laravel::abort(404))
    .without_middleware::<PreventRequestForgery>();
}
