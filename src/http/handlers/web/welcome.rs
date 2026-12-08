use laravel::inertia::{self, Page, props};

#[laravel::auth::page(login)]
pub async fn show() -> Page {
  inertia::render("Auth/Login", props! {})
}
