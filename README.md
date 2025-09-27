# Image Resize

## Config
Create `config/stages/dev.yml` (use the provides samples as inspiration)

```
profile: xxxxx # The named profile used to grant access to AWS services
region: eu-central-1 # Replace with your favorite region
org: abcde ## Your serverless.com organization
service: image-resize-demo ## Service name

cacheBucket: cache
srcBucket: originals

lambda:
  memorySize: 1024
  timeout: 28
  logRetention: 1
```

## Setup
```
npm i
```

## Deploy
```
npx sls deploy --stage dev
``` 