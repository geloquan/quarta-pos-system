use laravel::inertia::{self, Page, props};

pub async fn index() -> Page {
  inertia::render("Users/Index", props! {})
}
