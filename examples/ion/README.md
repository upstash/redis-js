# SST Example

A Next.js page that counts visits in Upstash Redis, deployed to AWS with [SST](https://sst.dev) (version 3 and later, first released under the name Ion).

### Prerequisites

You need to have AWS credentials configured locally. The SST CLI is installed with the dependencies.

1. [Create an AWS account](https://aws.amazon.com/)
2. [Create an IAM user](https://guide.sst.dev/chapters/create-an-iam-user.html)
3. [Configure the AWS CLI](https://guide.sst.dev/chapters/configure-the-aws-cli.html)

### Project Setup

Clone the example and install dependencies

```shell
git clone https://github.com/upstash/redis-js.git
cd redis-js/examples/ion
npm install
```

### Database Setup

Create a Redis database using [Upstash Console](https://console.upstash.com) or [Upstash CLI](https://github.com/upstash/cli) and copy the `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` into your `.env` file.

```shell
cp .env.example .env
```

```shell .env
UPSTASH_REDIS_REST_URL=<YOUR_URL>
UPSTASH_REDIS_REST_TOKEN=<YOUR_TOKEN>
```

### Run

Run the SST app.

```shell
npx sst dev
```

Check `http://localhost:3000/`

### Deploy

Deploy with SST.

```shell
npx sst deploy --stage production
```

Check the output URL.
