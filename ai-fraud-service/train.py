"""Train from an institution-reviewed CSV. Never use synthetic labels as production truth.

CSV columns: name_length,enrollment_length,purpose_length,issue_age_days,attachment_count,pdf_count,image_count,total_attachment_bytes,has_hash,has_signature,enrollment_duplicate_count,label
label: 0 = reviewed legitimate, 1 = confirmed fraudulent.
"""
import argparse
import os
import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report
from sklearn.pipeline import make_pipeline
from sklearn.impute import SimpleImputer

FEATURES = [
    "name_length", "enrollment_length", "purpose_length", "issue_age_days",
    "attachment_count", "pdf_count", "image_count", "total_attachment_bytes",
    "has_hash", "has_signature", "enrollment_duplicate_count"
]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", required=True, help="CSV containing reviewed certificate examples")
    parser.add_argument("--output", default="model/fraud_model.joblib")
    args = parser.parse_args()
    data = pd.read_csv(args.csv)
    required = FEATURES + ["label"]
    missing = [column for column in required if column not in data.columns]
    if missing:
        raise SystemExit(f"Missing columns: {', '.join(missing)}")
    data = data[required].dropna(subset=["label"])
    data["label"] = data["label"].astype(int)
    if set(data["label"].unique()) != {0, 1}:
        raise SystemExit("Training data must contain both label 0 (legitimate) and label 1 (confirmed fraud).")
    if len(data) < 50 or data["label"].value_counts().min() < 10:
        raise SystemExit("Use at least 50 reviewed records and at least 10 examples per class.")
    X_train, X_test, y_train, y_test = train_test_split(
        data[FEATURES], data["label"], test_size=0.2, random_state=42, stratify=data["label"]
    )
    estimator = make_pipeline(
        SimpleImputer(strategy="median"),
        RandomForestClassifier(n_estimators=300, class_weight="balanced", random_state=42)
    )
    estimator.fit(X_train, y_train)
    print(classification_report(y_test, estimator.predict(X_test), zero_division=0))
    os.makedirs(os.path.dirname(args.output) or ".", exist_ok=True)
    joblib.dump(estimator, args.output)
    print(f"Saved model: {args.output}")

if __name__ == "__main__":
    main()
