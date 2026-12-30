import Head from "next/head";
import { useState } from "react";

export default function Home() {
  const [count, setCount] = useState<number>();
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  async function increment() {
    setStatus("loading");
    try {
      const response = await fetch("/api/hello");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setCount((await response.json()).count);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <main>
      <Head>
        <title>SST v2 and Upstash Redis</title>
      </Head>
      <h1>SST v2 and Upstash Redis</h1>
      <p>
        The button calls <code>/api/hello</code>, which runs <code>INCR counter</code> on Upstash Redis.
      </p>
      <section>
        <p>Counter</p>
        <output>{count ?? "-"}</output>
        <button onClick={increment} disabled={status === "loading"}>
          {status === "loading" ? "Incrementing..." : "Increment"}
        </button>
        {status === "error" && <p role="alert">The request failed. Check the server logs.</p>}
      </section>
    </main>
  );
}
