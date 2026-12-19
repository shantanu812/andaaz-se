#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-ap-south-1}"
UNIQUE_SUFFIX="${UNIQUE_SUFFIX:-$(date +%s)}"
BUCKET_NAME="${S3_BUCKET:-andaaz-se-media-${UNIQUE_SUFFIX}}"
DDB_TABLE="${DDB_TABLE:-AndaazRecipes}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Provisioning AWS resources in region: ${AWS_REGION}"
echo "S3 Bucket: ${BUCKET_NAME}"
echo "DynamoDB Table: ${DDB_TABLE}"

# 1. Create private S3 bucket
if [ "${AWS_REGION}" = "us-east-1" ]; then
  aws s3api create-bucket \
    --bucket "${BUCKET_NAME}" \
    --region "${AWS_REGION}"
else
  aws s3api create-bucket \
    --bucket "${BUCKET_NAME}" \
    --region "${AWS_REGION}" \
    --create-bucket-configuration LocationConstraint="${AWS_REGION}"
fi

# Block public access
aws s3api put-public-access-block \
  --bucket "${BUCKET_NAME}" \
  --public-access-block-configuration \
  "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# Apply CORS policy for direct browser uploads
aws s3api put-bucket-cors \
  --bucket "${BUCKET_NAME}" \
  --cors-configuration "file://${SCRIPT_DIR}/s3-cors.json"

# 2. Create DynamoDB table (Provisioned)
aws dynamodb create-table \
  --table-name "${DDB_TABLE}" \
  --attribute-definitions AttributeName=recipe_id,AttributeType=S \
  --key-schema AttributeName=recipe_id,KeyType=HASH \
  --billing-mode PROVISIONED \
  --provisioned-throughput ReadCapacityUnits=5,WriteCapacityUnits=5 \
  --region "${AWS_REGION}"

echo "Waiting for DynamoDB table to become active..."
aws dynamodb wait table-exists --table-name "${DDB_TABLE}" --region "${AWS_REGION}"

echo "Done! Set AWS_REGION=${AWS_REGION}, S3_BUCKET=${BUCKET_NAME}, and DDB_TABLE=${DDB_TABLE} in backend/.env"
