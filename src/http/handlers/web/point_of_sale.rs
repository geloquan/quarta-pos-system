use crate::config::services::PrintSettings;
use crate::models::{Role, User};
use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};

pub async fn show(Authenticated(user): Authenticated<User>) -> laravel::Result<Page> {
  if !matches!(user.role, Role::SuperAdmin | Role::Admin | Role::Manager | Role::Staff) {
    laravel::abort!(403);
  }

  let config = laravel::config();
  let settings = config.section::<PrintSettings>();
  let printer_width = settings.printer_width;
  let business_tin = settings.business_tin.clone();
  let business_name = settings.business_name.clone();
  let business_address = settings.business_address.clone();
  let business_phone = settings.business_phone.clone();
  let pos_supplier_name = settings.pos_supplier_name.clone();
  let pos_supplier_email = settings.pos_supplier_email.clone();
  let pos_supplier_address = settings.pos_supplier_address.clone();
  let pos_supplier_phone = settings.pos_supplier_phone.clone();
  let pos_license_number = settings.pos_license_number.clone();

  Ok(inertia::render(
    "POS/Index",
    props! {
      printer_width,
      business_tin,
      business_name,
      business_address,
      business_phone,
      pos_supplier_name,
      pos_supplier_email,
      pos_supplier_address,
      pos_supplier_phone,
      pos_license_number,
    },
  ))
}
