use laravel::db::{col, table, transaction};
use laravel::http::Created;
use laravel::model::{create, update as model_update};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::validation::{Rule, Rules, ValidatesRequest};
use serde::{Deserialize, Serialize};

use crate::models::{Product, Role, Service, ServicePackage, User};

#[derive(Clone, Copy, Debug, Deserialize, Serialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum BillableKind {
  Service,
  #[serde(alias = "service-package")]
  ServicePackage,
  Product,
}

#[laravel::query]
pub struct BillableFilters {
  #[serde(rename = "type")]
  #[validate(required)]
  pub kind: BillableKind,
  #[default = 1]
  #[validate(min_value(1))]
  pub page: u32,
  #[default = 20]
  #[validate(min_value(1), max_value(100))]
  pub per_page: u32,
  #[validate(max_length(255))]
  pub search: Option<String>,
}

pub async fn index(Query(filters): Query<BillableFilters>) -> laravel::Result<Json<serde_json::Value>> {
  let page = u64::from(filters.page);
  let per_page = u64::from(filters.per_page);
  let result = match filters.kind {
    BillableKind::Service => {
      let records = Service::query()
        .filter(Service::is_current.eq(true) & Service::deleted_at.is_null())
        .filter(
          filters
            .search
            .as_deref()
            .map(str::trim)
            .filter(|search| !search.is_empty())
            .map(|search| Service::name.contains(search)),
        )
        .order_by(Service::id.desc())
        .paginate(per_page)
        .page(Some(page))
        .await?
        .with_query_string();
      serialize(records)?
    }
    BillableKind::ServicePackage => {
      let records = ServicePackage::query()
        .filter(ServicePackage::is_current.eq(true) & ServicePackage::deleted_at.is_null())
        .with(ServicePackage::services)
        .filter(
          filters
            .search
            .as_deref()
            .map(str::trim)
            .filter(|search| !search.is_empty())
            .map(|search| ServicePackage::name.contains(search)),
        )
        .order_by(ServicePackage::id.desc())
        .paginate(per_page)
        .page(Some(page))
        .await?
        .with_query_string();
      serialize(records)?
    }
    BillableKind::Product => {
      let records = Product::query()
        .filter(Product::is_current.eq(true) & Product::deleted_at.is_null())
        .filter(
          filters
            .search
            .as_deref()
            .map(str::trim)
            .filter(|search| !search.is_empty())
            .map(|search| Product::name.contains(search)),
        )
        .order_by(Product::id.desc())
        .paginate(per_page)
        .page(Some(page))
        .await?
        .with_query_string();
      serialize(records)?
    }
  };

  Ok(Json(result))
}

#[laravel::input]
pub struct SaveBillable {
  #[serde(rename = "type")]
  #[validate(required)]
  pub kind: BillableKind,
  #[validate(required, max_length(255))]
  pub name: String,
  #[validate(max_length(255))]
  pub description: Option<String>,
  #[validate(required, min_value(0))]
  pub price: Decimal,
  #[validate(each(exists(Service::id)))]
  pub service_ids: Option<Vec<i64>>,
  pub vat_type: Option<String>,
  pub sc_pwd_eligible: Option<bool>,
}

impl ValidatesRequest for SaveBillable {
  async fn authorize(request: &Request) -> laravel::Result<bool> {
    Ok(request.authenticated().await?)
  }

  async fn rules(&self, _request: &Request, rules: Rules) -> laravel::Result<Rules> {
    match self.kind {
      BillableKind::Service | BillableKind::ServicePackage => {
        let rules = rules.field("description", [Rule::required(), Rule::max_length(255)]);
        if matches!(self.kind, BillableKind::ServicePackage) {
          Ok(rules.field("service_ids", [Rule::required(), Rule::min_items(3), Rule::distinct()]))
        } else {
          Ok(rules)
        }
      }
      BillableKind::Product => Ok(
        rules
          .field(
            "vat_type",
            [Rule::required(), Rule::one_of(["vatable", "exempt", "zero_rated"])],
          )
          .field("sc_pwd_eligible", [Rule::required()]),
      ),
    }
  }
}

pub async fn store(
  Authenticated(user): Authenticated<User>,
  Valid(input): Valid<SaveBillable>,
) -> laravel::Result<Created<serde_json::Value>> {
  authorize_management(&user)?;

  let billable = match input.kind {
    BillableKind::Service => create_service(input, &user).await?,
    BillableKind::ServicePackage => create_service_package(input, &user).await?,
    BillableKind::Product => create_product(input, &user).await?,
  };

  Ok(Created(billable))
}

pub async fn update(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<SaveBillable>,
) -> laravel::Result<Created<serde_json::Value>> {
  authorize_management(&user)?;

  let billable = match input.kind {
    BillableKind::Service => update_service(id, input, user).await?,
    BillableKind::ServicePackage => update_service_package(id, input, user).await?,
    BillableKind::Product => update_product(id, input, user).await?,
  };

  Ok(Created(billable))
}

#[laravel::input]
#[validate(authenticated)]
pub struct DeleteBillable {
  #[serde(rename = "type")]
  #[validate(required)]
  pub kind: BillableKind,
  #[serde(default)]
  #[serde(alias = "force")]
  pub force_delete: bool,
}

pub async fn destroy(
  Authenticated(user): Authenticated<User>,
  Params(id): Params<i64>,
  Valid(input): Valid<DeleteBillable>,
) -> laravel::Result<Json<serde_json::Value>> {
  authorize_management(&user)?;

  if input.force_delete && user.role != Role::SuperAdmin {
    laravel::abort!(403);
  }

  transaction(async move |_| {
    let deleted_at = laravel::now();
    match input.kind {
      BillableKind::Service => {
        let query = Service::query().filter(Service::id.eq(id));
        if input.force_delete {
          let service = query.lock_for_update().first_or_fail().await?;
          model_update!(Service::query().filter(Service::previous_id.eq(id)) {
            previous_id: service.previous_id,
          })
          .await?;
          table("service_package_items")
            .filter(col("service_id").eq(id))
            .delete()
            .await?;
          service.delete().await?;
        } else {
          let service = query
            .filter(Service::is_current.eq(true) & Service::deleted_at.is_null())
            .lock_for_update()
            .first_or_fail()
            .await?;
          model_update!(Service::query().filter(Service::id.eq(service.id)) {
            is_current: false,
            deleted_at: deleted_at.clone(),
            deleted_by: user.id,
          })
          .await?;
        }
      }
      BillableKind::ServicePackage => {
        let query = ServicePackage::query().filter(ServicePackage::id.eq(id));
        if input.force_delete {
          let service_package = query.lock_for_update().first_or_fail().await?;
          model_update!(ServicePackage::query().filter(ServicePackage::previous_id.eq(id)) {
            previous_id: service_package.previous_id,
          })
          .await?;
          table("service_package_items")
            .filter(col("service_package_id").eq(id))
            .delete()
            .await?;
          service_package.delete().await?;
        } else {
          let service_package = query
            .filter(ServicePackage::is_current.eq(true) & ServicePackage::deleted_at.is_null())
            .lock_for_update()
            .first_or_fail()
            .await?;
          model_update!(ServicePackage::query().filter(ServicePackage::id.eq(service_package.id)) {
            is_current: false,
            deleted_at: deleted_at.clone(),
            deleted_by: user.id,
          })
          .await?;
        }
      }
      BillableKind::Product => {
        let query = Product::query().filter(Product::id.eq(id));
        if input.force_delete {
          let product = query.lock_for_update().first_or_fail().await?;
          model_update!(Product::query().filter(Product::previous_id.eq(id)) {
            previous_id: product.previous_id,
          })
          .await?;
          table("product_category_products")
            .filter(col("product_id").eq(id))
            .delete()
            .await?;
          product.delete().await?;
        } else {
          let product = query
            .filter(Product::is_current.eq(true) & Product::deleted_at.is_null())
            .lock_for_update()
            .first_or_fail()
            .await?;
          model_update!(Product::query().filter(Product::id.eq(product.id)) {
            is_current: false,
            deleted_at: deleted_at.clone(),
            deleted_by: Some(user.id),
          })
          .await?;
        }
      }
    }

    Ok(())
  })
  .await?;

  Ok(Json(serde_json::json!({"deleted": true})))
}

async fn create_service(input: SaveBillable, user: &User) -> laravel::Result<serde_json::Value> {
  let service = create!(Service {
    name: input.name,
    description: required(input.description, "description")?,
    price: input.price,
    created_by: user.id,
    updated_by: user.id,
    previous_id: None,
    is_current: true,
  })
  .await?;

  serialize(service)
}

async fn create_service_package(input: SaveBillable, user: &User) -> laravel::Result<serde_json::Value> {
  transaction(async move |_| {
    let service_ids = required(input.service_ids, "service_ids")?;
    let service_package = create!(ServicePackage {
      name: input.name,
      description: required(input.description, "description")?,
      price: input.price,
      created_by: user.id,
      updated_by: user.id,
      previous_id: None,
      is_current: true,
    })
    .await?;
    service_package.services().attach(&service_ids).await?;

    serialize(service_package)
  })
  .await
}

async fn create_product(input: SaveBillable, user: &User) -> laravel::Result<serde_json::Value> {
  let product = create!(Product {
    name: input.name,
    price: input.price,
    description: input.description,
    vat_type: required(input.vat_type, "vat_type")?,
    sc_pwd_eligible: input
      .sc_pwd_eligible
      .ok_or_else(|| laravel::Error::msg("sc_pwd_eligible is required"))?,
    created_by: Some(user.id),
    updated_by: Some(user.id),
    previous_id: None,
    is_current: true,
    deleted_at: None,
    deleted_by: None,
  })
  .await?;

  serialize(product)
}

async fn update_service(id: i64, input: SaveBillable, user: User) -> laravel::Result<serde_json::Value> {
  transaction(async move |_| {
    let existing = Service::query()
      .filter(Service::id.eq(id) & Service::is_current.eq(true) & Service::deleted_at.is_null())
      .lock_for_update()
      .first_or_fail()
      .await?;
    let service = create!(Service {
      name: input.name,
      description: required(input.description, "description")?,
      price: input.price,
      created_by: existing.created_by,
      updated_by: user.id,
      previous_id: Some(existing.id),
      is_current: true,
    })
    .await?;
    model_update!(Service::query().filter(Service::id.eq(existing.id)) {
      is_current: false,
    })
    .await?;

    serialize(service)
  })
  .await
}

async fn update_service_package(id: i64, input: SaveBillable, user: User) -> laravel::Result<serde_json::Value> {
  transaction(async move |_| {
    let service_ids = required(input.service_ids, "service_ids")?;
    let existing = ServicePackage::query()
      .filter(ServicePackage::id.eq(id) & ServicePackage::is_current.eq(true) & ServicePackage::deleted_at.is_null())
      .lock_for_update()
      .first_or_fail()
      .await?;
    let service_package = create!(ServicePackage {
      name: input.name,
      description: required(input.description, "description")?,
      price: input.price,
      created_by: existing.created_by,
      updated_by: user.id,
      previous_id: Some(existing.id),
      is_current: true,
    })
    .await?;
    service_package.services().attach(&service_ids).await?;
    model_update!(ServicePackage::query().filter(ServicePackage::id.eq(existing.id)) {
      is_current: false,
    })
    .await?;

    serialize(service_package)
  })
  .await
}

async fn update_product(id: i64, input: SaveBillable, user: User) -> laravel::Result<serde_json::Value> {
  transaction(async move |_| {
    let existing = Product::query()
      .filter(Product::id.eq(id) & Product::is_current.eq(true) & Product::deleted_at.is_null())
      .lock_for_update()
      .first_or_fail()
      .await?;
    let product = create!(Product {
      name: input.name,
      price: input.price,
      description: input.description,
      vat_type: required(input.vat_type, "vat_type")?,
      sc_pwd_eligible: input
        .sc_pwd_eligible
        .ok_or_else(|| laravel::Error::msg("sc_pwd_eligible is required"))?,
      created_by: existing.created_by,
      updated_by: Some(user.id),
      previous_id: Some(existing.id),
      is_current: true,
      deleted_at: None,
      deleted_by: None,
    })
    .await?;
    model_update!(Product::query().filter(Product::id.eq(existing.id)) {
      is_current: false,
    })
    .await?;

    serialize(product)
  })
  .await
}

fn authorize_management(user: &User) -> laravel::Result<()> {
  if !matches!(user.role, Role::Admin | Role::SuperAdmin) {
    laravel::abort!(403);
  }

  Ok(())
}

fn required<T>(value: Option<T>, field: &str) -> laravel::Result<T> {
  value.ok_or_else(|| laravel::Error::msg(format!("{field} is required")))
}

fn serialize(value: impl Serialize) -> laravel::Result<serde_json::Value> {
  serde_json::to_value(value).map_err(|error| laravel::Error::msg(error.to_string()))
}
