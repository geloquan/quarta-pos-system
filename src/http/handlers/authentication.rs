use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::Inertia;
use laravel::prelude::*;

use crate::http::handlers::web::back_office;
use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct Login {
  #[validate(required, max_length(255))]
  pub employee_id: String,
  #[validate(required)]
  pub password: Password,
}

pub async fn login(auth: Auth<User>, Valid(form): Valid<Login>) -> laravel::Result<Json<serde_json::Value>> {
  let user = auth.attempt(&form.employee_id, &form.password).await?;

  Ok(Json(serde_json::json!({
    "user": {
      "id": user.id,
      "name": user.name,
      "employee_id": user.employee_id,
      "role": user.role.as_str(),
    }
  })))
}

pub async fn web_login(auth: Auth<User>, Valid(form): Valid<Login>) -> laravel::Result<Redirect> {
  auth.attempt(&form.employee_id, &form.password).await?;

  Ok(Redirect::intended(back_office::show, ()))
}

pub async fn logout(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
  auth.logout().await?;
  inertia.clear_history();

  Ok(Redirect::to("/login"))
}
