output "api_url" {
  description = "Base URL of the scores API, without a final slash."
  value       = aws_apigatewayv2_api.this.api_endpoint
}

output "table_name" {
  description = "DynamoDB table with the scores."
  value       = aws_dynamodb_table.scores.name
}

output "function_name" {
  description = "Lambda function name."
  value       = aws_lambda_function.scores.function_name
}
