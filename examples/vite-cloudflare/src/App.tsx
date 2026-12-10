import { useEffect, useState } from "react";

export default function App() {
  const [views, setViews] = useState<number | null>(null);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/views")
      .then((res) => res.json())
      .then((data) => setViews(data.views));
  }, []);

  async function send(message: string) {
    setError("");
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });

    if (res.status === 429) {
      const seconds = res.headers.get("Retry-After");
      setError(`Too many messages. Try again in ${seconds} seconds.`);
      return;
    }

    const data = await res.json();
    setReply(data.reply);
  }

  return (
    <main>
      <h1>{views === null ? "Loading..." : `${views} views`}</h1>
      <button onClick={() => send("Hello")}>Send a message</button>
      {error && <p>{error}</p>}
      {reply && <p>{reply}</p>}
    </main>
  );
}
