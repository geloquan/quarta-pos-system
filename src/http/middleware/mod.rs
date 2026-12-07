mod handle_inertia_requests;

use laravel::auth::Auth;
use laravel::http::{Next, middleware};
use laravel::prelude::*;

pub use handle_inertia_requests::HandleInertiaRequests;

use crate::models::{Role, User};

#[middleware]
pub async fn example_middleware(request: Request, next: Next) -> Response {
  next.run(request).await
}

#[middleware]
pub async fn ensure_role(auth: Auth<User>, request: Request, next: Next, role: Role) -> laravel::Result<Response> {
  let user = auth.user().await?;

  laravel::abort_unless(user.is_some_and(|user| user.role == role), 403)?;

  Ok(next.run(request).await)
}
