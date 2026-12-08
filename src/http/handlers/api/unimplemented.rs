use laravel::prelude::*;
use serde_json::{Value, json};

fn not_implemented() -> (StatusCode, Json<Value>) {
  (
    StatusCode::NOT_IMPLEMENTED,
    Json(json!({
      "code": "not_implemented",
      "message": "This API endpoint is not implemented yet."
    })),
  )
}

pub async fn collection() -> (StatusCode, Json<Value>) {
  not_implemented()
}

pub async fn item(Params(_id): Params<i64>) -> (StatusCode, Json<Value>) {
  not_implemented()
}
