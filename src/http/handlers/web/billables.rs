use crate::models::{Role, User};
use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};

pub async fn index(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
  if !matches!(user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  Ok(inertia::render("Billables/Index", props! {}))
}
