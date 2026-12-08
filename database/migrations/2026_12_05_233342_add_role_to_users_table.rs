use laravel::db::AnyTransaction;
use crate::models::Role;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
  tx.schema()
    .alter("users", |table| {
      // table.string("role").default("staff");
      table.enumeration("role", Role::VARIANTS).default("staff");
    })
    .await
}
