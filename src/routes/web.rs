use crate::http::handlers::authentication;
use crate::http::handlers::web;
use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

pub fn routes(route: &mut Router) {
  route.middleware(RedirectIfAuthenticated).group(|route| {
    route.get("/", async || Redirect::to("/login"));
    route.get("/login", web::welcome::show);
    route.post("/login", authentication::web_login);
  });

  route.middleware(Authenticate).group(|route| {
    route.get("/bo", web::back_office::show);
    route.get("/bo/billables", web::billables::index);
    route.get("/bo/staffs", web::staffs::index);
    route.get("/bo/users", web::users::index);
    route.get("/pos", web::point_of_sale::show);
    route.post("/logout", authentication::logout);
  });

  route
    .fallback(async || laravel::abort(404))
    .without_middleware::<PreventRequestForgery>();
}
