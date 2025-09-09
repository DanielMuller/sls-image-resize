import { configError, fileNotFound } from '@@controllers/responses'
import { buildImage } from '@@services/image'
import type { APIGatewayProxyHandlerV2 } from 'aws-lambda'

const srcBucket = process.env.srcBucket
const cacheBucket = process.env.cacheBucket
const cacheDomain = process.env.cacheDomain

const main: APIGatewayProxyHandlerV2 = async (event) => {
  console.log(event)
  if (!srcBucket || !cacheBucket || !cacheDomain) {
    return configError
  }

  if (
    !event.pathParameters?.folder ||
    !event.pathParameters?.filename ||
    !event.pathParameters?.transformations ||
    !event.pathParameters?.imageName
  ) {
    return fileNotFound
  }

  const folder = decodeURIComponent(event.pathParameters.folder)
  const filename = decodeURIComponent(event.pathParameters.filename)
  const transformations = decodeURIComponent(event.pathParameters.transformations)
  const imageName = decodeURIComponent(event.pathParameters.imageName)
  const cacheKey = decodeURIComponent(event.rawPath).slice(1)

  try {
    return buildImage({
      folder,
      filename,
      transformations,
      imageName,
      cacheKey,
      srcBucket: srcBucket,
      dstBucket: cacheBucket,
      cacheDomain: cacheDomain,
    })
  } catch (err) {
    console.error(err)
    return fileNotFound
  }
}

export const handler = main
