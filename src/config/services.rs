use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Sentry {
  #[env("SENTRY_DSN")]
  pub dsn: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct PrintSettings {
  #[env("PRINTER_WIDTH", default = 58)]
  pub printer_width: u32,
  #[env("BUSINESS_TIN")]
  pub business_tin: Option<String>,
  #[env("BUSINESS_NAME")]
  pub business_name: Option<String>,
  #[env("BUSINESS_ADDRESS")]
  pub business_address: Option<String>,
  #[env("BUSINESS_PHONE")]
  pub business_phone: Option<String>,
  #[env("POS_SUPPLIER_NAME")]
  pub pos_supplier_name: Option<String>,
  #[env("POS_SUPPLIER_EMAIL")]
  pub pos_supplier_email: Option<String>,
  #[env("POS_SUPPLIER_ADDRESS")]
  pub pos_supplier_address: Option<String>,
  #[env("POS_SUPPLIER_PHONE")]
  pub pos_supplier_phone: Option<String>,
  #[env("POS_LICENSE_NUMBER")]
  pub pos_license_number: Option<String>,
}
