import { Config, StackContext, NextjsSite } from "sst/constructs";

export function Default({ stack }: StackContext) {
  const UPSTASH_REDIS_REST_URL = new Config.Secret(stack, "UPSTASH_REDIS_REST_URL");
  const UPSTASH_REDIS_REST_TOKEN = new Config.Secret(stack, "UPSTASH_REDIS_REST_TOKEN");
  const site = new NextjsSite(stack, "site", {
    bind: [UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN],
    path: "packages/web",
    // The SST v2 defaults are Node.js 18 and an OpenNext version without Next.js 16 support
    runtime: "nodejs24.x",
    openNextVersion: "4.3.1",
  });
  stack.addOutputs({
    SiteUrl: site.url,
  });
}
