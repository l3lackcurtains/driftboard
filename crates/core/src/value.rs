//! Mapping between element JSON fields and Automerge values.

use automerge::ScalarValue;
use serde_json::{Number, Value};

/// Scalars map directly. Arrays and objects are stored as one opaque bytes
/// register, so values that must change together (e.g. `points`) never interleave.
pub(crate) fn to_scalar(value: &Value) -> ScalarValue {
    match value {
        Value::Null => ScalarValue::Null,
        Value::Bool(b) => ScalarValue::Boolean(*b),
        Value::Number(n) => match n.as_i64() {
            Some(i) => ScalarValue::Int(i),
            None => ScalarValue::F64(n.as_f64().unwrap_or(0.0)),
        },
        Value::String(s) => ScalarValue::Str(s.as_str().into()),
        Value::Array(_) | Value::Object(_) => ScalarValue::Bytes(value.to_string().into_bytes()),
    }
}

/// Returns `None` for scalar kinds this schema never writes.
pub(crate) fn from_scalar(scalar: &ScalarValue) -> Option<Value> {
    match scalar {
        ScalarValue::Null => Some(Value::Null),
        ScalarValue::Boolean(b) => Some(Value::Bool(*b)),
        ScalarValue::Int(i) => Some(Value::from(*i)),
        ScalarValue::Uint(u) => Some(Value::from(*u)),
        ScalarValue::F64(f) => Number::from_f64(*f).map(Value::Number),
        ScalarValue::Str(s) => Some(Value::String(s.to_string())),
        ScalarValue::Bytes(b) => serde_json::from_slice(b).ok(),
        _ => None,
    }
}
