use crate::models::{Role, User};
use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
  if !matches!(user.role, Role::SuperAdmin | Role::Admin | Role::Manager | Role::Staff) {
    laravel::abort!(403);
  }

  Ok(inertia::render("POS/Index", props! {}))
}
