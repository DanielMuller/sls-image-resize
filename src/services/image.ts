import path from 'path'
import Sharp, { FitEnum, FormatEnum, ResizeOptions } from 'sharp'

import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { fileNotFound } from '@@controllers/responses'
import type { APIGatewayProxyResultV2 } from 'aws-lambda'

const client = new S3Client({ region: process.env.AWS_REGION })

export const buildImage = async (params: TransformImage): Promise<APIGatewayProxyResultV2> => {
  const transf = parseTransformations(params.transformations)
  const format = getFormat(params.imageName)
  const srcKey = getSrcKey(params.folder, params.filename)

  const getCommand = new GetObjectCommand({
    Bucket: params.srcBucket,
    Key: srcKey,
  })
  const item = await client.send(getCommand)
  if (!item || !item.Body) {
    return fileNotFound
  }
  const imageStream = await item.Body.transformToByteArray()

  const srcImage = Sharp(imageStream).rotate()

  return srcImage
    .metadata()
    .then((metadata) => {
      return {
        srcImage,
        width: metadata.width,
        height: metadata.height,
      }
    })
    .then(({ srcImage, width, height }) => {
      const resizeOptions = buildResizeOptions(transf, width, height)

      return srcImage.resize(resizeOptions).toFormat(format).toBuffer()
    })
    .then((buffer) => {
      const putCommand = new PutObjectCommand({
        Bucket: params.dstBucket,
        ContentType: 'image/' + format,
        CacheControl: 'max-age=31536000',
        Key: params.cacheKey,
        StorageClass: 'STANDARD',
        ACL: 'public-read',
        Body: buffer,
      })
      return client.send(putCommand)
    })
    .then((res) => {
      return {
        statusCode: 301,
        headers: {
          Location: `https://${params.cacheDomain}/${params.cacheKey}`,
        },
      }
    })
}

const parseTransformations = (transformations: string): Transf => {
  const cropModes: Record<string, string> = {
    scale: Sharp.fit.fill,
    crop: Sharp.fit.cover,
    fit: Sharp.fit.inside,
    fill: Sharp.fit.cover,
    pad: Sharp.fit.contain,
    cover: Sharp.fit.outside,
  }

  const els = transformations.split(',')
  const transf: Transf = {}

  els.forEach((el) => {
    const [key, val] = decodeURIComponent(el.toLowerCase()).split('_')
    if (key === 'w' || key === 'h') {
      const val2 = parseInt(val)
      if (val2 > 0) {
        transf[key] = val2
      }
    }
    if (key === 'dpr') {
      const val2 = parseFloat(val)
      if (val2 > 0) {
        transf[key] = val2
      }
    }
    if (key === 'ar') {
      let val2
      if (val.includes(':')) {
        const [a, b] = val.split(':').map(Number)
        val2 = a / b
      } else {
        val2 = parseFloat(val)
      }
      if (val2 > 0) {
        transf[key] = val2
      }
    }
    if (key === 'c') {
      if (cropModes[val]) {
        transf[key] = cropModes[val] as keyof FitEnum | undefined
      }
    }
    if (key === 'g') {
      if (
        [
          'top',
          'right top',
          'right',
          'right bottom',
          'bottom',
          'left bottom',
          'left',
          'left top',
          'north',
          'northeast',
          'east',
          'southeast',
          'south',
          'southwest',
          'west',
          'northwest',
          'center',
          'centre',
        ].includes(val)
      ) {
        transf[key] = val
      }
    }
    if (key === 'bg') {
      if (val.length === 6) {
        transf[key] = val
      }
    }
  })
  return transf
}

const getFormat = (filename: string): keyof FormatEnum => {
  let format = path.extname(filename).slice(1).toLowerCase()
  if (format !== 'webp' && format !== 'png') {
    format = 'jpeg'
  }
  return format as keyof FormatEnum
}

const getSrcKey = (folder: string, filename: string): string => {
  return [decodeURI(folder), decodeURI(filename)].join('/')
}

const buildResizeOptions = (transf: Transf, srcWidth: number, srcHeight: number): ResizeOptions => {
  let height = null
  let width = null

  const resizeOptions: ResizeOptions = {}
  if (transf.ar && transf.w && !transf.h) {
    height = Math.round(transf.w / transf.ar)
  }
  if (transf.ar && !transf.w && transf.h) {
    width = Math.round(transf.h * transf.ar)
  }
  if (width) {
    transf.w = width
  }
  if (height) {
    transf.h = height
  }
  if (transf.dpr) {
    if (transf.w) {
      transf.w = transf.w * transf.dpr
    }
    if (transf.h) {
      transf.h = transf.h * transf.dpr
    }
  }
  if (transf.w && transf.h && transf.c) {
    resizeOptions.fit = transf.c
  } else {
    delete transf.c
    if (transf.g) {
      resizeOptions.position = transf.g
    }
  }

  if (transf.w) {
    if (transf.w > srcWidth) {
      if (transf.h) {
        transf.h = Math.round((transf.h * srcWidth) / transf.w)
      }
      transf.w = srcWidth
    }
  }
  if (transf.h) {
    if (transf.h > srcHeight) {
      if (transf.w) {
        transf.w = Math.round((transf.w * srcHeight) / transf.h)
      }
      transf.h = srcHeight
    }
  }

  if (transf.w) {
    resizeOptions.width = Math.round(transf.w)
  }
  if (transf.h) {
    resizeOptions.height = Math.round(transf.h)
  }
  if (transf.c && ['cover', 'contain'].includes(transf.c) && transf.g) {
    resizeOptions.position = transf.g
  }
  if (transf.c === 'contain' && transf.bg) {
    resizeOptions.background = `#${transf.bg}`
  }

  return resizeOptions
}

interface TransformImage {
  folder: string
  filename: string
  transformations: string
  imageName: string
  cacheKey: string
  srcBucket: string
  dstBucket: string
  cacheDomain: string
}
interface Transf {
  w?: number
  h?: number
  dpr?: number
  ar?: number
  c?: keyof FitEnum | undefined
  g?: string
  bg?: string
}
