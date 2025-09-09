import type { APIGatewayProxyResultV2 } from 'aws-lambda'

export const configError: APIGatewayProxyResultV2 = {
  statusCode: 500,
  body: 'Configuration error',
}

export const fileNotFound: APIGatewayProxyResultV2 = {
  statusCode: 404,
  body: 'File not found',
}
